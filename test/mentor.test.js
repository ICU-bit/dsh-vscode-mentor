const test = require('node:test');
const assert = require('node:assert/strict');
const { selection, review, schedule } = require('../src/mentor');

function fixture(code = 'def add(a, b):\n    result = a + b', fileName = '/sample/add.py') {
  const range = { isEmpty: false };
  const document = {
    version: 2, languageId: 'python', fileName, uri: { scheme: 'file' },
    getText: r => r === range ? code : 'whole file', offsetAt: p => p === 0 ? 0 : code.length
  };
  return { document, selection: Object.assign(range, { start: 0, end: 1 }), selections: [range] };
}

test('only the bounded current buffer selection leaves the editor', () => {
  assert.deepEqual(selection(fixture('edited'), 'why'), { language: 'python', code: 'edited', question: 'why' });
  const editor = fixture();
  editor.selection.isEmpty = true;
  assert.throws(() => selection(editor, 'why'));
  for (const name of ['.env.local', 'keys.pem', 'id_rsa', 'demo.key', '.env', 'secret.pfx']) {
    assert.throws(() => selection(fixture('ignored', name), 'why'));
  }
  for (const code of [' ', 'a'.repeat(4097), '-----BEGIN PRIVATE KEY-----']) {
    assert.throws(() => selection(fixture(code), 'why'));
  }
});

test('do not show an old reply after typing or switching editors', async () => {
  for (const change of ['edit', 'switch']) {
    let current = fixture();
    const result = await review(current, 'why', () => current, async () => {
      if (change === 'edit') current.document.version++;
      else current = fixture();
      return 'obsolete';
    });
    assert.equal(result, undefined);
  }
});

test('pause cancels pending work; quiet never submits; intelligent filters and deduplicates', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const sent = [];
  const timer = schedule(key => sent.push(key));
  timer.edit('quiet', 'a', true);
  timer.edit('smart', 'b', false);
  t.mock.timers.tick(6000);
  assert.deepEqual(sent, []);
  timer.edit('smart', 'c', true);
  t.mock.timers.tick(4000);
  timer.edit('smart', 'd', true);
  t.mock.timers.tick(4999);
  assert.deepEqual(sent, []);
  t.mock.timers.tick(1);
  timer.edit('smart', 'd', true);
  t.mock.timers.tick(5000);
  timer.edit('full', 'e', false);
  t.mock.timers.tick(2000);
  timer.edit('full', 'f', false);
  timer.pause();
  t.mock.timers.tick(3000);
  assert.deepEqual(sent, ['d', 'e']);
});
