const { spawn } = require('node:child_process');
const { createInterface } = require('node:readline');
const path = require('node:path');

const folder = path.resolve(__dirname, '../bridge');
const failure = 'DSH 未能完成检查。请确认本机 CLI、模型配置与登录状态。';

// The prototype uses the Windows npm installation, never a workspace command.
function ask(input, { node, confirm = () => false, signal } = {}) {
  const exe = node || path.join(process.env.ProgramFiles || 'C:\\Program Files', 'nodejs/node.exe');
  const cli = path.join(process.env.APPDATA || '', 'npm/node_modules/@deepseek-ai/dsh/lib/bin.js');
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return resolve();
    const child = spawn(exe, [cli, 'headless', '--patch', 'mentor.yml', '-'], {
      cwd: folder, windowsHide: true, stdio: ['pipe', 'pipe', 'ignore']
    });
    let state = 'boot';
    let result;
    const lines = createInterface({ input: child.stdout });
    const timer = setTimeout(() => finish(new Error(failure)), 90000);
    function cancel() { finish(); }
    function finish(error, text) {
      if (state === 'done') return;
      state = 'done';
      clearTimeout(timer);
      signal?.removeEventListener('abort', cancel);
      lines.close();
      if (child.exitCode === null) child.kill();
      if (error) reject(error);
      else resolve(text);
    }
    const fail = () => finish(new Error(`${failure} (${state})`));
    signal?.addEventListener('abort', cancel, { once: true });
    child.once('error', fail);
    child.stdin.on('error', fail);
    child.once('close', code => code === 0 && state === 'reply' ? finish(null, result) : fail());
    lines.on('line', async line => {
      try {
        const msg = JSON.parse(line);
        if (state === 'boot' && msg.ready === 'mentor-v1' && msg.model && msg.provider) {
          state = 'confirm';
          const ok = await confirm(`${msg.provider} / ${msg.model}`);
          if (state !== 'confirm') return;
          if (!ok) return cancel();
          state = 'waiting';
          child.stdin.end(JSON.stringify(input) + '\n');
        } else if (state === 'waiting' && typeof msg.failure === 'string') {
          finish(new Error(`${failure} (${msg.failure})`));
        } else if (state === 'waiting' && typeof msg.text === 'string' && msg.text.trim()) {
          state = 'reply';
          result = msg.text;
        } else fail();
      } catch { fail(); }
    });
  });
}

module.exports = { ask };
