#!/usr/bin/env node
// Shim that runs the TypeScript CLI via tsx (resolved relative to this package).
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as path from 'node:path';
import * as fs from 'node:fs';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const cli = path.join(root, 'src', 'cli.ts');
const tsxLoader = path.join(root, 'node_modules', 'tsx', 'dist', 'loader.mjs');
if (!fs.existsSync(tsxLoader)) {
  console.error('weekly-review: tsx not found. Run `npm install` in the weekly-review package first.');
  process.exit(1);
}
const child = spawn(process.execPath, ['--import', tsxLoader, cli, ...process.argv.slice(2)], { stdio: 'inherit' });
child.on('exit', (code) => process.exit(code ?? 0));
