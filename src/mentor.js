const { basename } = require('node:path');

function selection(editor, question) {
  const doc = editor?.document;
  if (!doc || doc.uri.scheme !== 'file' || editor.selections.length !== 1 || editor.selection.isEmpty)
    throw new Error('请先在本地文件中选中一段代码。');
  if (/^(?:\.env(?:$|\.)|id_(?:rsa|dsa|ecdsa|ed25519)|\.npmrc$|\.netrc$)|\.(?:pem|key|p12|pfx|env)$/i.test(basename(doc.fileName)))
    throw new Error('此文件不适合发送给模型。');
  const { start, end } = editor.selection;
  if (doc.offsetAt(end) - doc.offsetAt(start) > 4096)
    throw new Error('选区请控制在 4096 个字符以内。');
  const code = doc.getText(editor.selection);
  if (!code.trim() || !question?.trim() || question.length > 500 || /-----BEGIN [^\n]*PRIVATE KEY-----/.test(code + question))
    throw new Error('请检查选区与问题，移除敏感内容，问题限 500 字。');
  return { language: doc.languageId, code, question };
}

async function review(editor, question, active, request) {
  const { document, selection: range } = editor;
  const version = document.version;
  const current = () => active() === editor && !document.isClosed && document.version === version &&
    (range === editor.selection || range.isEqual?.(editor.selection));
  const response = await request(selection(editor, question), current);
  return current() ? response : undefined;
}

// Timing probe only: the manual extension does not subscribe to typing events.
function schedule(submit) {
  let timer, last;
  function pause() { clearTimeout(timer); }
  return { pause, edit(mode, key, relevant, delay = mode === 'smart' ? 5000 : 2000) {
    pause();
    if (key === last || !(mode === 'full' || (mode === 'smart' && relevant))) return;
    timer = setTimeout(() => { last = key; submit(key); }, delay);
  } };
}

module.exports = { selection, review, schedule };
