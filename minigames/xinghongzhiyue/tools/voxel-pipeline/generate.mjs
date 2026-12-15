/**
 * Scarlet Oath voxel-chibi pipeline:
 * character-specs.json → characterSpecs.js + assets/models/manifest.json + preview.html refresh stamp
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '../..');
const specsPath = path.join(root, 'data', 'character-specs.json');
const jsPath = path.join(root, 'data', 'characterSpecs.js');
const manifestPath = path.join(root, 'assets', 'models', 'manifest.json');
const previewPath = path.join(__dirname, 'preview.html');

const raw = fs.readFileSync(specsPath, 'utf8');
const specs = JSON.parse(raw);
const ids = Object.keys(specs).filter((k) => k !== '_meta');

fs.writeFileSync(
  jsPath,
  `/** Auto-synced from character-specs.json — edit JSON then run tools/voxel-pipeline/generate.mjs */\n`
    + `export const CHARACTER_SPECS = ${JSON.stringify(specs, null, 2)};\n`
    + `export default CHARACTER_SPECS;\n`,
);

fs.mkdirSync(path.dirname(manifestPath), { recursive: true });
const manifest = {
  generatedAt: new Date().toISOString(),
  pipeline: 'scarlet-voxel-chibi',
  inspiredBy: 'Douglath voxel-chibi-character (Apache-2.0 software patterns)',
  runtimeKit: 'kits/VoxelChibiKit.js',
  specsFile: 'data/character-specs.json',
  count: ids.length,
  characters: ids.map((id) => {
    const s = specs[id];
    return {
      id,
      label: s.label,
      archetype: s.archetype,
      scale: s.scale,
      boss: !!s.boss,
      palette: s.palette,
      parts: s.parts,
      mesh: 'procedural:VoxelChibiKit',
    };
  }),
};
fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

const cards = ids.map((id) => {
  const s = specs[id];
  const swatches = Object.entries(s.palette || {})
    .map(([k, v]) => `<span class="sw" title="${k}" style="background:${v}"></span>`)
    .join('');
  return `<article class="card" data-id="${id}">
  <header><h2>${s.label}</h2><code>${id}</code></header>
  <canvas width="240" height="280" data-spec="${id}"></canvas>
  <p class="meta">${s.animClass || s.archetype} · scale ${s.scale}${s.boss ? ' · boss' : ''}</p>
  <div class="swatches">${swatches}</div>
  <div class="anim-btns" data-spec="${id}">
    <button type="button" data-clip="idle">idle</button>
    <button type="button" data-clip="walk">walk</button>
    <button type="button" data-clip="attack1">atk1</button>
    <button type="button" data-clip="crit">crit</button>
    <button type="button" data-clip="cast">cast</button>
  </div>
</article>`;
}).join('\n');

const previewHtml = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>猩红之约 · 体素角色预览</title>
<style>
  :root { color-scheme: dark; --bg:#12161c; --card:#1b222c; --ink:#e8eef6; --muted:#8b98a8; }
  * { box-sizing: border-box; }
  body { margin:0; font-family: "Segoe UI", "PingFang SC", sans-serif; background:
    radial-gradient(1200px 600px at 10% -10%, #2a3a4a 0%, transparent 55%),
    linear-gradient(160deg, #0e1218, #18202a 50%, #10151c); color: var(--ink); }
  header.page { padding: 28px 24px 8px; max-width: 1200px; margin: 0 auto; }
  header.page h1 { margin:0 0 6px; font-size: 1.6rem; letter-spacing: .04em; }
  header.page p { margin:0; color: var(--muted); max-width: 62ch; line-height: 1.5; }
  .grid { display:grid; grid-template-columns: repeat(auto-fill,minmax(260px,1fr)); gap:16px;
    padding: 20px 24px 48px; max-width: 1200px; margin: 0 auto; }
  .card { background: color-mix(in srgb, var(--card) 92%, #000); border:1px solid #2c3744;
    border-radius: 14px; padding: 14px; box-shadow: 0 10px 28px rgba(0,0,0,.28); }
  .card header { display:flex; align-items:baseline; justify-content:space-between; gap:8px; }
  .card h2 { margin:0; font-size:1.05rem; }
  .card code { color: var(--muted); font-size:.75rem; }
  canvas { width:100%; height:auto; display:block; border-radius:10px; background:#0b0f14;
    margin: 10px 0; image-rendering: auto; }
  .meta { margin:0; color:var(--muted); font-size:.82rem; }
  .swatches { display:flex; gap:6px; margin:10px 0 6px; flex-wrap:wrap; }
  .sw { width:16px; height:16px; border-radius:4px; border:1px solid #0006; }
  .anim-btns { display:flex; flex-wrap:wrap; gap:4px; margin-top:8px; }
  .anim-btns button { font: inherit; font-size:.72rem; padding:4px 7px; border-radius:6px;
    border:1px solid #3a4656; background:#243041; color:#dce6f2; cursor:pointer; }
  .anim-btns button:hover { background:#314257; }
</style>
</head>
<body>
<header class="page">
  <h1>猩红之约 · 程序化体素角色</h1>
  <p>由 character-specs.json 驱动 VoxelChibiKit 运行时生成。生成时间 ${manifest.generatedAt}。思路参考 Douglath voxel-chibi 技能包，几何为本项目原创。</p>
</header>
<main class="grid">
${cards}
</main>
<script type="module">
import * as THREE from '../../vendor/three.module.min.js';
import { CHARACTER_SPECS } from '../../data/characterSpecs.js';
import { buildVoxelChibi } from '../../kits/VoxelChibiKit.js';
import { createAnimator } from '../../kits/VoxelAnimKit.js';

const controllers = new Map();
for (const canvas of document.querySelectorAll('canvas[data-spec]')) {
  const id = canvas.dataset.spec;
  const spec = CHARACTER_SPECS[id];
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(240, 280, false);
  renderer.setClearColor(0x0b0f14, 1);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xddeeff, 0x2a2018, 1.05));
  const sun = new THREE.DirectionalLight(0xffe6c0, 1.15);
  sun.position.set(2.5, 5, 3);
  scene.add(sun);
  const cam = new THREE.PerspectiveCamera(32, 240 / 280, 0.1, 40);
  cam.position.set(1.6, 1.55, 2.6);
  cam.lookAt(0, 0.75, 0);
  const model = buildVoxelChibi(THREE, spec);
  const ring = model.getObjectByName('selectRing');
  if (ring) ring.visible = false;
  const bar = model.getObjectByName('hpBar');
  if (bar) bar.visible = false;
  scene.add(model);
  const animator = createAnimator(model, model.userData.animClass || spec.animClass);
  animator.play('walk');
  controllers.set(id, { renderer, scene, cam, model, animator, last: performance.now() });
}
document.querySelectorAll('.anim-btns button').forEach((btn) => {
  btn.addEventListener('click', () => {
    const id = btn.parentElement.dataset.spec;
    const c = controllers.get(id);
    if (!c) return;
    c.animator.play(btn.dataset.clip, { force: true });
  });
});
function frame(now) {
  for (const c of controllers.values()) {
    const dt = Math.min(0.05, (now - c.last) / 1000);
    c.last = now;
    c.animator.update(dt);
    if (c.animator.clip === 'idle' || c.animator.clip === 'walk') c.model.rotation.y += dt * 0.5;
    c.renderer.render(c.scene, c.cam);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
</script>
</body>
</html>
`;

fs.writeFileSync(previewPath, previewHtml);

console.log(JSON.stringify({
  ok: true,
  characters: ids.length,
  wrote: [
    path.relative(root, jsPath),
    path.relative(root, manifestPath),
    path.relative(root, previewPath),
  ],
}, null, 2));
