const vscode = require('vscode');

async function run() {
  const ext = vscode.extensions.getExtension('weekly-review.weekly-review');
  if (!ext) throw new Error('Extension not found');
  await ext.activate();
  const commands = await vscode.commands.getCommands(true);
  if (!commands.includes('weekly-review.generate')) throw new Error('weekly-review.generate not registered');
  if (!commands.includes('weekly-review.open')) throw new Error('weekly-review.open not registered');
  // Execute both commands against the workspace folder passed via launchArgs
  await vscode.commands.executeCommand('weekly-review.open');
  await vscode.commands.executeCommand('weekly-review.generate');
  console.log('EXTENSION TESTS PASSED');
}

module.exports = { run };
