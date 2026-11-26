const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { execSync } = require('node:child_process');
const { runTests } = require('@vscode/test-electron');

async function main() {
  let workspace = process.env.WR_WORKSPACE;
  let cleanup = false;
  if (!workspace) {
    workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'wr-vscode-ws-'));
    fs.writeFileSync(path.join(workspace, 'weekly-review.config.json'), JSON.stringify({
      gitRepos: [{ path: '.', name: 'ws' }],
      calendarFiles: [],
      focusFiles: [],
      dbPath: './weekly-review.db',
    }));
    try {
      execSync('git init -q . && git config user.email t@t && git config user.name T && echo x > a.txt && git add . && git commit -qm "feat: test"', { cwd: workspace, stdio: 'ignore' });
    } catch { /* git unavailable — extension still activates */ }
    cleanup = true;
  }
  const vscodeExecutablePath = process.env.VSCODE_EXECUTABLE || '/tmp/VSCode-linux-x64/code';
  const extensionDevelopmentPath = path.resolve(__dirname, '..', '..');
  const extensionTestsPath = path.resolve(__dirname, 'index.js');
  const code = await runTests({
    vscodeExecutablePath,
    extensionDevelopmentPath,
    extensionTestsPath,
    launchArgs: [workspace, '--no-sandbox', '--disable-gpu', '--disable-extensions'],
  });
  if (cleanup) fs.rmSync(workspace, { recursive: true, force: true });
  process.exit(code);
}
main().catch((err) => { console.error(err); process.exit(1); });
