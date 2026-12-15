import fs from 'node:fs';
import path from 'node:path';

const packageDir = process.argv[2];
const mapPaths = process.argv.slice(3);
if (!packageDir || !mapPaths.length) {
  console.error('usage: node apply-material-urls.mjs <packageDir> <map1.json> [map2.json ...]');
  process.exit(2);
}

const map = {};
for (const mapPath of mapPaths) {
  let text = fs.readFileSync(mapPath, 'utf8');
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  Object.assign(map, JSON.parse(text));
}

const manifestPath = path.join(packageDir, 'data', 'asset_manifest.json');
if (!fs.existsSync(manifestPath)) {
  console.error(`missing manifest: ${manifestPath}`);
  process.exit(2);
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const slots = Array.isArray(manifest.slots) ? manifest.slots : [];
const optRoot = path.join(packageDir, 'images', 'opt');
const existingOptFiles = [];

function walk(dir, relBase) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, rel);
    else if (entry.isFile()) existingOptFiles.push(`public/images/opt/${rel.replace(/\\/g, '/')}`);
  }
}
if (fs.existsSync(optRoot)) walk(optRoot, '');

let replaced = 0;
const missing = [];
for (const slot of slots) {
  for (const field of ['path', 'runtime_path']) {
    const local = slot[field];
    if (!local || !map[local]) continue;
    slot[field] = map[local];
    replaced += 1;
  }
  for (const field of ['path', 'runtime_path']) {
    const local = slot[field];
    if (local && local.startsWith('public/images/opt/') && !map[local]) {
      missing.push(local);
    }
  }
}

if (missing.length) {
  console.error(`refuse: ${missing.length} opt files have no material URL`);
  for (const item of missing.slice(0, 20)) console.error('  ', item);
  process.exit(3);
}

fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
if (fs.existsSync(optRoot)) {
  fs.rmSync(optRoot, { recursive: true, force: true });
}

console.log(JSON.stringify({
  replaced,
  manifestSlots: slots.length,
  removedOptFiles: existingOptFiles.length,
  remoteUrls: Object.keys(map).length,
}, null, 2));