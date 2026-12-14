const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { askDesktop } = require('../src/desktop');

const input = { language: 'python', code: 'result = a + b', question: '为什么？' };
const approve = async () => true;

async function setup(t) {
  const { apply } = await import('../companion/index.mjs');
  const commands = new Map();
  const calls = [];
  const cleanup = [];
  const ctx = {
    effect: init => cleanup.push(init()),
    commands: { register(def) { commands.set(def.name, def); return () => commands.delete(def.name); } },
    agentDefaultModel: { currentSelection: () => ({ provider: 'local', model: 'tutor' }) },
    llm: { stream(req) {
      calls.push(req);
      return [{ type: 'text-delta', text: 'one hint' }, { type: 'finish', reason: { kind: 'stop' } }];
    } }
  };
  apply(ctx);
  const dispose = () => { while (cleanup.length) cleanup.pop()(); };
  t.after(dispose);
  const command = commands.get('mentor');
  assert.equal(command.name, 'mentor');
  const start = async () => {
    const out = await command.handler({ rawInput: '' });
    assert.equal(out.kind, 'success');
    return out.text.match(/mentor:\d+:[0-9a-f]{32}/)[0];
  };
  return { ctx, start, calls, dispose, command, commands };
}

test('a bare menu command can revoke a pending pairing', async t => {
  const { start, commands } = await setup(t);
  const ticket = await start();
  assert.ok(commands.has('mentor-stop'));
  await commands.get('mentor-stop').handler({ rawInput: '' });
  await assert.rejects(askDesktop(ticket, input, { confirm: approve }));
});

test('two minute expiry and explicit stop both revoke pending invitations', async t => {
  const { start, command, calls } = await setup(t);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const old = await start();
  t.mock.timers.tick(120000);
  t.mock.timers.reset();
  await assert.rejects(askDesktop(old, input, { confirm: approve }));
  const pending = await start();
  await command.handler({ rawInput: ' stop' });
  await assert.rejects(askDesktop(pending, input, { confirm: approve }));
  assert.equal(calls.length, 0);
});

test('desktop requires matching invitation and confirmation, then allows just one question', async t => {
  const { start, calls } = await setup(t);
  const ticket = await start();
  const wrong = ticket.slice(0, -1) + (ticket.endsWith('0') ? '1' : '0');
  let asked = false;
  await assert.rejects(askDesktop(wrong, input, { confirm() { asked = true; } }));
  assert.equal(asked, false);
  assert.equal(await askDesktop(ticket, input, { confirm: () => false }), undefined);
  assert.equal(calls.length, 0);
  const answer = await askDesktop(ticket, input, { confirm: route => {
    assert.equal(route, 'local / tutor');
    return true;
  } });
  assert.equal(answer, 'one hint');
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].tools, []);
  assert.equal(calls[0].messages.length, 1);
  assert.deepEqual(JSON.parse(calls[0].messages[0].content[0].text), input);
  await assert.rejects(askDesktop(ticket, input, { confirm: approve }));
});

test('new invitation and disposal invalidate earlier codes, malformed requests are rejected', async t => {
  const { start, calls, dispose } = await setup(t);
  const first = await start();
  const second = await start();
  await assert.rejects(askDesktop(first, input, { confirm: approve }));
  await assert.rejects(askDesktop(second, { ...input, tools: ['write'] }, { confirm: approve }));
  const third = await start();
  dispose();
  await assert.rejects(askDesktop(third, input, { confirm: approve }));
  assert.equal(calls.length, 0);
});

test('disconnect aborts the model, without a fallback attempt', { timeout: 5000 }, async t => {
  const { start, ctx } = await setup(t);
  const controller = new AbortController();
  const stopped = Promise.withResolvers();
  ctx.llm.stream = async function* ({ signal }) {
    controller.abort();
    await once(signal, 'abort');
    stopped.resolve();
  };
  assert.equal(await askDesktop(await start(), input, { confirm: approve, signal: controller.signal }), undefined);
  await stopped.promise;
});
