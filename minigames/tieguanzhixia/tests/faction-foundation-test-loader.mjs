/**
 * 仅用于 tests/self-test-faction-foundation.mjs 的 --multi 子进程。
 *
 * 目的：在不改产品注册表 src/config/factions/registry.js 的前提下，把合成阵营
 * 追加进模块内的 FACTION_REGISTRY 数组，验证“新增阵营只加配置即可被解析/存档/云存档感知”。
 * 做法：Node ESM loader 在内存中读取 registry.js 源码，把 `export const FACTION_REGISTRY = <expr>;`
 * 改写成 `export const FACTION_REGISTRY = [...(<expr>), ...合成阵营];`；绝不写回磁盘。
 *
 * 合成阵营数据通过环境变量 FACTION_FOUNDATION_SYNTHETIC（JSON）传入，避免落临时文件。
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const REGISTRY_SUFFIX = '/src/config/factions/registry.js';
const MARKER = 'export const FACTION_REGISTRY';

/** 从 start 起找到深度为 0 的分号（忽略字符串与注释），返回其下标。 */
function findStatementEnd(source, start) {
  let depth = 0;
  let state = 'code';
  for (let i = start; i < source.length; i += 1) {
    const ch = source[i];
    const next = source[i + 1];
    if (state === 'code') {
      if (ch === "'" || ch === '"' || ch === '`') { state = ch; continue; }
      if (ch === '/' && next === '/') { state = 'line-comment'; i += 1; continue; }
      if (ch === '/' && next === '*') { state = 'block-comment'; i += 1; continue; }
      if (ch === '(' || ch === '[' || ch === '{') depth += 1;
      else if (ch === ')' || ch === ']' || ch === '}') depth -= 1;
      else if (ch === ';' && depth === 0) return i;
    } else if (state === 'line-comment') {
      if (ch === '\n') state = 'code';
    } else if (state === 'block-comment') {
      if (ch === '*' && next === '/') { state = 'code'; i += 1; }
    } else if (ch === '\\') {
      i += 1;
    } else if (ch === state) {
      state = 'code';
    }
  }
  return -1;
}

/**
 * 把合成阵营追加到 registry 源码的 FACTION_REGISTRY 导出表达式。
 * 找不到该导出（产品代码改了形态）时抛出可读错误，由测试报告为“验证工具需同步”，
 * 而不是静默跳过。
 */
export function injectRegistrySource(source, synthetics) {
  const idx = source.indexOf(MARKER);
  if (idx === -1) throw new Error('测试注入失败：registry.js 未找到 `' + MARKER + '` 导出，请同步 tests/faction-foundation-test-loader.mjs');
  const eq = source.indexOf('=', idx + MARKER.length);
  if (eq === -1) throw new Error('测试注入失败：FACTION_REGISTRY 导出缺少 `=`');
  const end = findStatementEnd(source, eq + 1);
  if (end === -1) throw new Error('测试注入失败：无法定位 FACTION_REGISTRY 语句结尾');
  const expression = source.slice(eq + 1, end).trim();
  // 注册表把 [ironCrown] 映射成 { id, config, ... } 条目；合成阵营是完整 config 定义，
  // 必须插进 map 之前的数组，交给同一套映射逻辑，才能得到与产品阵营一致的注册条目。
  const baseArray = /\[[\s\S]*?\]\s*\.map\s*\(/;
  if (!baseArray.test(expression)) {
    throw new Error('测试注入失败：FACTION_REGISTRY 表达式中未找到阵营数组 `.map(...)` 形态（产品注册表变了，请同步 tests/faction-foundation-test-loader.mjs）');
  }
  const injectedExpression = expression.replace(
    /(\[[\s\S]*?)(\]\s*\.map\s*\()/,
    (_, arrayBody, mapTail) => `${arrayBody}, ...${JSON.stringify(synthetics || [])}${mapTail}`,
  );
  return source.slice(0, eq + 1) + ' ' + injectedExpression + source.slice(end);
}

export async function load(url, context, nextLoad) {
  if (url.startsWith('file:') && url.endsWith(REGISTRY_SUFFIX)) {
    const synthetics = JSON.parse(process.env.FACTION_FOUNDATION_SYNTHETIC || '[]');
    const source = readFileSync(fileURLToPath(url), 'utf8');
    return { format: 'module', source: injectRegistrySource(source, synthetics), shortCircuit: true };
  }
  return nextLoad(url, context);
}
