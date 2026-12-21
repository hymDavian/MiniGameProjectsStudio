/**
 * 公共美术库导入辅助：统一复制文件、计算 sha256、按 id upsert catalog、写 sources 摘要。
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const WORKSPACE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const ART_ROOT = path.join(WORKSPACE_ROOT, 'shared', 'art');
export const CATALOG_PATH = path.join(ART_ROOT, 'catalog.json');

export function sha256(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

/** 小写、非字母数字转连字符，用于文件名与 id 片段 */
export function slug(value) {
  return String(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'x';
}

/** id 片段：保留下划线，非法字符转下划线 */
export function idPart(value) {
  return String(value)
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'x';
}

export function readCatalog() {
  if (!fs.existsSync(CATALOG_PATH)) return { version: 1, assets: [] };
  return JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf8'));
}

export function walkFiles(dir, { skipDir = () => false, accept = () => true } = {}) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  const stack = [dir];
  while (stack.length) {
    const current = stack.pop();
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        if (!skipDir(entry.name, full)) stack.push(full);
      } else if (entry.isFile() && accept(entry.name, full)) {
        out.push(full);
      }
    }
  }
  return out.sort();
}

/**
 * 执行导入。
 * entries: [{ src, id, kind, rel, title, tags }]
 * - apply=false 时只统计，不写文件
 */
export function runImport({ sourceGame, sourcePath, entries, manifestName, excluded = {}, notes = {}, apply = true }) {
  const seen = new Map();
  for (const entry of entries) {
    if (!/^[a-z0-9][a-z0-9._-]*$/.test(entry.id)) {
      throw new Error(`非法资源 id：${entry.id}`);
    }
    if (seen.has(entry.id)) {
      throw new Error(`重复资源 id：${entry.id}（${seen.get(entry.id).src} vs ${entry.src}）`);
    }
    if (!fs.existsSync(entry.src)) throw new Error(`源文件不存在：${entry.src}`);
    seen.set(entry.id, entry);
  }

  const catalog = readCatalog();
  const before = catalog.assets.length;
  const known = new Set(catalog.assets.map((a) => a.id));
  let added = 0;
  let updated = 0;

  const nextEntries = [];
  for (const entry of entries) {
    if (known.has(entry.id)) updated += 1;
    else added += 1;

    const dest = path.join(ART_ROOT, entry.rel.split('/').join(path.sep));
    let digest = sha256(entry.src);
    if (apply) {
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      const same = fs.existsSync(dest) && sha256(dest) === digest;
      if (!same) fs.copyFileSync(entry.src, dest);
      digest = sha256(dest);
    }

    nextEntries.push({
      id: entry.id,
      kind: entry.kind,
      path: entry.rel,
      title: entry.title || entry.id,
      sourceGame,
      license: 'project-internal',
      tags: entry.tags || [],
      sha256: digest,
    });
  }

  const countsByKind = {};
  const countsByDir = {};
  for (const entry of nextEntries) {
    countsByKind[entry.kind] = (countsByKind[entry.kind] || 0) + 1;
    const dir = entry.path.split('/').slice(0, -1).join('/');
    countsByDir[dir] = (countsByDir[dir] || 0) + 1;
  }

  const manifest = {
    importedAt: new Date().toISOString(),
    sourceGame,
    sourcePath,
    apply,
    entryCount: nextEntries.length,
    added,
    updated,
    counts: countsByKind,
    directories: countsByDir,
    ...(Object.keys(excluded).length ? { excluded } : {}),
    ...(Object.keys(notes).length ? { notes } : {}),
    usage: 'node tools/pipeline.mjs copy-art --game <id> --asset <catalog id>',
  };

  if (!apply) {
    console.log('[干跑] 未写入公共库');
    console.log(JSON.stringify(manifest, null, 2));
    return manifest;
  }

  const incoming = new Set(nextEntries.map((e) => e.id));
  catalog.assets = [
    ...catalog.assets.filter((a) => !incoming.has(a.id)),
    ...nextEntries,
  ].sort((a, b) => a.id.localeCompare(b.id));
  fs.writeFileSync(CATALOG_PATH, `${JSON.stringify(catalog, null, 2)}\n`, 'utf8');

  const sourcesDir = path.join(ART_ROOT, 'sources');
  fs.mkdirSync(sourcesDir, { recursive: true });
  fs.writeFileSync(path.join(sourcesDir, manifestName), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

  console.log(JSON.stringify({ ...manifest, catalogBefore: before, catalogAfter: catalog.assets.length }, null, 2));
  return manifest;
}