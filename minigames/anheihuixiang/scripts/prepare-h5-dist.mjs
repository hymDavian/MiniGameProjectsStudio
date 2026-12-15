/**
 * 233 H5 上架包整理：在 build:release 之后处理 dist。
 * - 删除平台缓存预览（*.233pmpreview）与未引用的备用模型
 * - 将运行时 GLB 重命名为 .bin（233 zip 白名单不含 .glb，Three GLTFLoader 仍可加载）
 * - 同步替换打包产物里的模型路径字符串
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const DIST = path.join(ROOT, 'dist');

const KEEP_MODELS = new Set([
    'hero-sorceress-970b3d13.glb',
    'hero-paladin-c76c79eb.glb',
    'hero-berserker-d18dc3a2.glb',
    'hero-druid-b2d835c3.glb',
    'wolf-b170b16e.glb',
    'monster-skeleton-c1.glb',
    'unit-gargoyle-brute.glb',
    'unit-zombie-ogre.glb',
    'unit-goat-demon.glb',
    'unit-hooded-archer.glb',
    'unit-treant-elder.glb',
    'unit-giant-spider.glb',
    'unit-hellhound.glb',
    // 本批新普通怪
    'unit-drowned.glb',
    'unit-leech-swarm.glb',
    'unit-ash-penitent.glb',
    'unit-flayer.glb',
    'unit-mirror-stalker.glb',
    'unit-frost-banshee.glb',
    // 本批新 Boss
    'boss-ethelin.glb',
    'boss-sevil.glb',
    // 本批怪物手持武器
    'weapon-mirror-blade.glb',
    'weapon-ash-censer.glb',
    'weapon-drowned-spear.glb',
    'weapon-ethelin-scepter.glb',
]);

function walk(dir, onFile) {
    if (!fs.existsSync(dir)) return;
    for (const name of fs.readdirSync(dir)) {
        const full = path.join(dir, name);
        const stat = fs.statSync(full);
        if (stat.isDirectory()) walk(full, onFile);
        else onFile(full);
    }
}

function patchBundles() {
    const assets = path.join(DIST, 'assets');
    if (!fs.existsSync(assets)) return 0;
    let files = 0;
    for (const name of fs.readdirSync(assets)) {
        if (!/\.js$/i.test(name)) continue;
        const file = path.join(assets, name);
        let text = fs.readFileSync(file, 'utf8');
        const next = text.replace(/public\/models\/[^"']+\.glb/g, (m) => m.replace(/\.glb$/, '.bin'));
        if (next !== text) {
            fs.writeFileSync(file, next, 'utf8');
            files += 1;
        }
    }
    return files;
}

function main() {
    if (!fs.existsSync(DIST)) {
        console.error('[prepare-h5-dist] 缺少 dist，请先 npm run build:release');
        process.exit(1);
    }
    let removed = 0;
    let renamed = 0;
    const modelsDir = path.join(DIST, 'models');
    walk(DIST, (file) => {
        const base = path.basename(file);
        if (file.endsWith('.233pmpreview')) {
            fs.unlinkSync(file);
            removed += 1;
            return;
        }
        if (!file.startsWith(modelsDir)) return;
        if (!base.endsWith('.glb')) return;
        if (!KEEP_MODELS.has(base)) {
            fs.unlinkSync(file);
            removed += 1;
            return;
        }
        const target = file.slice(0, -4) + '.bin';
        fs.renameSync(file, target);
        renamed += 1;
    });
    const patched = patchBundles();
    console.log(`[prepare-h5-dist] removed=${removed} modelsRenamed=${renamed} jsPatched=${patched}`);
}

main();