const vscode = require('vscode');
const { selection, review } = require('./mentor');
const { ask } = require('./bridge');
const { askDesktop } = require('./desktop');

const { workspace, window, commands } = vscode;

async function askSelection(controller, ui = window, desktop = false) {
  const { signal } = controller;
  const cancel = () => controller.abort();
  const editor = window.activeTextEditor;
  if (!workspace.isTrusted || vscode.env.remoteName || !editor || !workspace.getWorkspaceFolder(editor.document.uri))
    throw new Error('请在受信任的本地项目中打开文件。');
  const folder = workspace.getWorkspaceFolder(editor.document.uri);
  const source = selection(editor, '检查');
  const range = editor.selection;
  const version = editor.document.version;
  let invalidated = false;
  // VS Code can deliver an earlier selection event after the command starts.
  function invalidate() {
    if (window.activeTextEditor !== editor || version !== editor.document.version ||
        editor.selections.length !== 1 || !range.isEqual(editor.selection)) {
      if (!signal.aborted) invalidated = true;
      cancel();
    }
  }
  const listeners = [
    workspace.onDidChangeTextDocument(invalidate),
    window.onDidChangeActiveTextEditor(invalidate),
    window.onDidChangeTextEditorSelection(invalidate)
  ];
  try {
    const question = await ui.showInputBox({
      title: desktop ? 'DSH Mentor · 向桌面端提问' : 'DSH Mentor · 询问选中代码 (CLI)', prompt: '你卡在哪里？',
      value: '请指出一个值得检查的地方，先别给答案。',
      validateInput: value => value.trim() && value.length <= 500 ? null : '请输入 1 至 500 字的问题。'
    });
    if (!question || signal.aborted) return;
    const ticket = desktop && await ui.showInputBox({
      title: 'DSH Mentor · 连接桌面端', password: true, ignoreFocusOut: true,
      prompt: '请在本机 DSH 中执行 /mentor，粘贴 2 分钟内生成的单次配对码。不要输入 API Key。',
      validateInput: value => /^mentor:\d{4,5}:[0-9a-f]{32}$/.test(value.trim()) ? null : '仅粘贴 mentor: 开头的一行。'
    });
    if ((desktop && !ticket) || signal.aborted) return;
    const request = desktop ? (input, options) => askDesktop(ticket, input, options) : ask;
    const text = await window.withProgress({
      location: vscode.ProgressLocation.Notification, title: 'DSH Mentor · 连接本机 DSH', cancellable: true
    }, async (_, token) => {
      const listener = token.onCancellationRequested(cancel);
      try {
        return await review(editor, question, () => window.activeTextEditor, (input, current) => request(input, {
          signal,
          async confirm(route) {
            const action = await ui.showInformationMessage(`向默认模型 ${route} 发送以下内容？`, {
              modal: true, detail: `可能发送到云端并产生费用。请先移除敏感信息。\n\n问题：${question}\n语言：${input.language}\n当前选区（含未保存修改）：\n${input.code}`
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
    if (invalidated) window.showInformationMessage('文档或选区已变化，本次检查已取消。请重新选中代码。');
  }
}

exports.askSelection = askSelection;
exports.activate = context => {
  let pending;
  async function run(desktop) {
    if (pending) return;
    pending = new AbortController();
    try { await askSelection(pending, window, desktop); }
    catch (error) { await window.showErrorMessage(error.message); }
    finally { pending = undefined; }
  }
  context.subscriptions.push({ dispose: () => pending?.abort() },
    commands.registerCommand('dshMentor.ask', () => run(false)),
    commands.registerCommand('dshMentor.desktop', () => run(true)));
};
