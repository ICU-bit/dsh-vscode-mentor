const test = require('node:test');
const assert = require('node:assert/strict');
const { ask } = require('../src/bridge');
const input = { language: 'python', code: 'def add(a,b):\n    result=a+b', question: 'why?' };
const delta = { type: 'text-delta', text: 'hint' };
const stop = { type: 'finish', reason: { kind: 'stop' } };

test('one model request with no tools or previous turns, only final text', async () => {
  const { hint } = await import('../bridge/runner.mjs');
  const output = await hint({ stream(request) {
    assert.deepEqual(request.tools, []);
    assert.equal(request.messages.length, 1);
    assert.deepEqual(JSON.parse(request.messages[0].content[0].text), input);
    assert.equal(request.model, 'test');
    return [{ type: 'reasoning-delta', text: 'private' }, delta, stop];
  } }, { provider: 'local', model: 'test' }, input);
  assert.equal(output, 'hint');
});

test('discard partial, failed, tool and empty responses', async () => {
  const { hint } = await import('../bridge/runner.mjs');
  for (const chunks of [[delta], [stop], [delta, {type:'finish', reason:{kind:'error'}}],
    [delta, { type: 'tool-call-delta' }, stop], [delta, { type: 'block-start', blockType: 'tool-call' }, stop]]) {
    await assert.rejects(hint({ stream: () => chunks }, {}, input));
  }
});

test('a missing runtime fails without another provider or a leaked snippet', async () => {
  await assert.rejects(ask(input, { node: 'mentor-missing-binary' }), /DSH/);
});
