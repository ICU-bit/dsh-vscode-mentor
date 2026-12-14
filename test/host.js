const vscode = require('vscode');
const assert = require('node:assert/strict');
const { readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

exports.run = async () => {
  const workspace = process.env.MENTOR_FIXTURE;
  const live = process.env.MENTOR_LIVE === '1';
  const desktop = process.env.MENTOR_DESKTOP === '1';
  const interactive = desktop && live;
  assert.equal(vscode.workspace.workspaceFolders[0].uri.fsPath.toLowerCase(), workspace.toLowerCase());
  assert.ok(vscode.workspace.isTrusted, 'Expected a trusted test fixture');
  const ext = vscode.extensions.getExtension('icu-bit.dsh-vscode-mentor');
  assert.ok(ext, 'Missing mentor extension');
  await ext.activate();
  assert.ok((await vscode.commands.getCommands()).includes('dshMentor.ask'));
  if (desktop) assert.ok((await vscode.commands.getCommands()).includes('dshMentor.desktop'));
  const file = join(workspace, 'exercise.py');
  const saved = readFileSync(file, 'utf8');
  assert.equal(saved, 'def add(a, b):\n    result = a + b\n    return result\n');
  const document = await vscode.workspace.openTextDocument(file);
  const editor = await vscode.window.showTextDocument(document);
  const edited = 'def add(a, b):\n    result = a + b\n';
  try {
    assert.ok(await editor.edit(edit => edit.delete(document.lineAt(2).rangeIncludingLineBreak)));
    editor.selection = new vscode.Selection(0, 0, 2, 0);
    assert.ok(document.isDirty);
    const { askSelection } = require('../src/extension');
    assert.equal(typeof askSelection, 'function');
    let model, answer;
    const question = '为什么调用这个函数拿不到结果？先别给答案。';
    const controller = new AbortController();
    const prompts = [];
    const ui = {
      showInputBox: async options => {
        prompts.push(options.password ? 'ticket' : 'question');
        if (!options.password) return question;
        if (!interactive) return require('./start-fixture').pair();
        const token = new vscode.CancellationTokenSource();
        const timeout = setTimeout(() => token.cancel(), 240000);
        try { return await vscode.window.showInputBox(options, token.token); }
        finally { clearTimeout(timeout); token.dispose(); }
      },
      async showInformationMessage(title, options, send) {
        if (!send) { answer = options.detail; return; }
        assert.ok(options.detail.endsWith(edited));
        assert.ok(options.detail.includes('python'));
        model = title;
        if (interactive) {
          assert.equal(document.getText(), edited);
          assert.ok(options.detail.includes(question));
          assert.doesNotMatch(title, /mentor-fixture/);
          // Extension test hosts refuse modal dialogs. Keep confirmation explicit.
          const choice = await vscode.window.showQuickPick([
            { label: '取消', detail: '不发送任何代码' },
            { label: send, description: 'Python · 可能产生云端费用', detail: question }
          ], { title, placeHolder: '仅发送当前选中的两行练习代码、语言和问题', ignoreFocusOut: true });
          return choice?.label === send ? send : undefined;
        }
        if (!live) assert.match(title, /mentor-fixture \/ test/);
        return send;
      }
    };
    if (!live && !desktop) {
      let confirmations = 0;
      await askSelection(new AbortController(), { ...ui, showInformationMessage: async (_, __, send) => {
        assert.ok(send);
        confirmations++;
        return undefined;
      } });
      assert.equal(confirmations, 1);
    }
    prompts.length = 0;
    await askSelection(controller, ui, desktop);
    assert.deepEqual(prompts, desktop ? ['question', 'ticket'] : ['question']);
    assert.ok(answer, 'No answer: pairing or model confirmation was cancelled or expired');
    assert.equal(document.getText(), edited);
    assert.equal(readFileSync(file, 'utf8'), saved);
    assert.ok(document.isDirty);
    // Keep transport evidence even when the response needs human review.
    writeFileSync(join(workspace, '..', 'result.json'), JSON.stringify({
      vscode: vscode.version, desktop, live, model, answer, bufferUnchanged: true, diskUnchanged: true
    }));
    if (live) require('./check-add-hint').checkAddHint(answer);
    else assert.equal(answer, 'fixture: 检查返回值');
  } finally {
    if (desktop && !live) await require('./start-fixture').stop();
    await vscode.commands.executeCommand('workbench.action.revertAndCloseActiveEditor');
  }
};
