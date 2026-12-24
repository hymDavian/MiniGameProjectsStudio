#!/usr/bin/env node
/**
 * 运行子游戏全部 Node 自测：按文件名排序串行执行 tests/self-test-*.mjs 与 tests/smoke-import.mjs。
 * 每个脚本在独立子进程中运行，避免彼此共享的 globalThis/localStorage 状态互相污染。
 * 用法：npm test
 */
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TESTS_DIR = join(ROOT, 'tests');
const files = readdirSync(TESTS_DIR)
    .filter(name => /^self-test-.*\.mjs$/.test(name))
    .sort()
    .concat('smoke-import.mjs');
const started = Date.now();
const failed = [];
for (const name of files) {
    const t0 = Date.now();
    process.stdout.write(`\n===== ${name} =====\n`);
    const result = spawnSync(process.execPath, [join(TESTS_DIR, name)], {
        cwd: ROOT,
        stdio: 'inherit',
        env: process.env,
    });
    const seconds = ((Date.now() - t0) / 1000).toFixed(1);
    if (result.error) {
        console.error(`[self-test] ${name} 无法启动：${result.error.message}`);
        failed.push(name);
    } else if (result.status !== 0) {
        console.error(`[self-test] ${name} 失败（exit ${result.status}，${seconds}s）`);
        failed.push(name);
    } else {
        console.log(`[self-test] ${name} 通过（${seconds}s）`);
    }
}
const total = ((Date.now() - started) / 1000).toFixed(1);
console.log(`\n========== 自测汇总 ==========`);
console.log(`脚本 ${files.length} 个，失败 ${failed.length} 个，总计 ${total}s`);
if (failed.length) {
    console.error('失败脚本：' + failed.join(', '));
    process.exitCode = 1;
}
