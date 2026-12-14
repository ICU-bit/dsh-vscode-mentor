const { mkdtempSync, mkdirSync, writeFileSync, readFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');
const { spawnSync } = require('node:child_process');

const temp = mkdtempSync(join(tmpdir(), 'mentor-host-'));
const workspace = join(temp, 'exercise');
mkdirSync(workspace);
writeFileSync(join(workspace, 'exercise.py'), 'def add(a, b):\n    result = a + b\n    return result\n');
const env = { ...process.env, MENTOR_FIXTURE: workspace, MENTOR_LIVE: process.argv.includes('--live') ? '1' : '0' };
env.MENTOR_DESKTOP = process.argv.includes('--desktop') ? '1' : '0';
if (env.MENTOR_DESKTOP === '1' && env.MENTOR_LIVE === '1') throw new Error('Desktop fixture is offline only');
delete env.ELECTRON_RUN_AS_NODE;
delete env.VSCODE_IPC_HOOK_CLI;
if (env.MENTOR_LIVE !== '1') {
  env.DSH_HOME = join(temp, 'dsh');
  mkdirSync(env.DSH_HOME);
  writeFileSync(join(env.DSH_HOME, 'cordis.patch.yml'), JSON.stringify([
    { id: 'agent-default-model', config: { provider: 'mentor-fixture', model: 'test' } },
    { insert: [{ id: 'mentor-fixture', name: join(__dirname, 'fixture.mjs') }] }
  ]));
}
const exe = env.VSCODE_EXE || join(env.LOCALAPPDATA, 'Programs/Microsoft VS Code/Code.exe');
const run = spawnSync(exe, [
  // Only this disposable profile opens the generated exercise folder.
  '--disable-workspace-trust', '--new-window', '--disable-extensions', '--disable-updates', '--skip-welcome', '--skip-release-notes',
  `--user-data-dir=${join(temp, 'profile')}`, `--extensions-dir=${join(temp, 'extensions')}`,
  `--extensionDevelopmentPath=${resolve(__dirname, '..')}`, `--extensionTestsPath=${join(__dirname, 'host.js')}`, workspace
], { env, timeout: 125000, stdio: 'inherit' });
if (run.error) throw run.error;
if (run.status !== 0) throw new Error(`Extension host failed: ${run.status}`);
console.log(readFileSync(join(temp, 'result.json'), 'utf8'));
