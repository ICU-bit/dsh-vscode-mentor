const { join } = require('node:path');
const { spawn } = require('node:child_process');
const { createInterface } = require('node:readline');
const { once } = require('node:events');

let child, closed;
exports.pair = async () => {
  child = spawn(join(process.env.ProgramFiles, 'nodejs/node.exe'), [
    join(process.env.APPDATA, 'npm/node_modules/@deepseek-ai/dsh/lib/bin.js'),
    'headless', '--patch', 'desktop.yml', '-'
  ], { cwd: __dirname, timeout: 30000, stdio: ['pipe', 'pipe', 'inherit'] });
  closed = once(child, 'close');
  const lines = createInterface({ input: child.stdout });
  const [ticket] = await Promise.race([once(lines, 'line'), closed]);
  if (typeof ticket !== 'string' || !ticket.startsWith('mentor:')) throw new Error('DSH pairing not ready');
  return ticket;
};
exports.stop = async () => {
  if (!child) return;
  child.stdin.end();
  const [code] = await closed;
  if (code !== 0) throw new Error('DSH test host failed to close cleanly');
};
