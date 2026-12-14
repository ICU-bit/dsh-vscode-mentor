const vscode = require('vscode');
const { selection, review } = require('./mentor');
const { ask } = require('./bridge');

const { workspace, window, commands } = vscode;

async function askSelection(controller, ui = window) {
  const { signal } = controller;
  const cancel = () => controller.abort();
  const editor = window.activeTextEditor;
  if (!workspace.isTrusted || vscode.env.remoteName || !editor || !workspace.getWorkspaceFolder(editor.document.uri))
    throw new Error('请在受信任的本地项目中打开文件。');
  const folder = workspace.getWorkspaceFolder(editor.document.uri);
  const source = selection(editor, '检查');
  const range = editor.selection;
  const version = editor.document.version;
  // VS Code can deliver an earlier selection event after the command starts.
  function invalidate() {
    if (window.activeTextEditor !== editor || version !== editor.document.version ||
        editor.selections.length !== 1 || !range.isEqual(editor.selection)) cancel();
  }
  const listeners = [
    workspace.onDidChangeTextDocument(invalidate),
    window.onDidChangeActiveTextEditor(invalidate),
    window.onDidChangeTextEditorSelection(invalidate)
  ];
  try {
    const question = await ui.showInputBox({
      title: 'DSH Mentor · 询问选中代码', prompt: '你卡在哪里？',
      value: '请指出一个值得检查的地方，先别给答案。',
      validateInput: value => value.trim() && value.length <= 500 ? null : '请输入 1 至 500 字的问题。'
    });
    if (!question || signal.aborted) return;
    const text = await window.withProgress({
      location: vscode.ProgressLocation.Notification, title: 'DSH Mentor · 连接本机模型服务', cancellable: true
    }, async (_, token) => {
      const listener = token.onCancellationRequested(cancel);
      try {
        return await review(editor, question, () => window.activeTextEditor, (input, current) => ask(input, {
          signal,
          async confirm(route) {
            const action = await ui.showInformationMessage(`向 ${route} 发送问题和以下选区？`, {
              modal: true, detail: `可能发送到云端并产生费用。请先移除敏感信息。\n\n${question}\n\n${source.code}`
            }, '仅发送这一次');
            return action === '仅发送这一次' && current() && workspace.isTrusted &&
              workspace.getWorkspaceFolder(editor.document.uri)?.uri.toString() === folder.uri.toString() && input.code === source.code;
          }
        }));
      } finally { listener.dispose(); }
    });
    if (text && !signal.aborted) await ui.showInformationMessage('DSH Mentor · 提示', { modal: true, detail: text });
  } finally {
    for (const listener of listeners) listener.dispose();
  }
}

exports.askSelection = askSelection;
exports.activate = context => {
  let pending;
  context.subscriptions.push({ dispose: () => pending?.abort() }, commands.registerCommand('dshMentor.ask', async () => {
    if (pending) return;
    pending = new AbortController();
    try { await askSelection(pending); }
    catch (error) { await window.showErrorMessage(error.message); }
    finally { pending = undefined; }
  }));
};
