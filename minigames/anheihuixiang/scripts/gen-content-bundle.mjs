import path from 'node:path';
import { spawnSync } from 'node:child_process';

const gameRoot = path.resolve(import.meta.dirname, '..');
const workspaceRoot = path.resolve(gameRoot, '../..');
const runner = path.join(workspaceRoot, 'shared', 'distribution', 'scripts', 'gen-content-bundle.mjs');
const result = spawnSync(process.execPath, [runner, gameRoot], { stdio: 'inherit' });
process.exit(result.status ?? 1);
