import fs from 'node:fs';
import path from 'node:path';

function removePath(target) {
  if (!fs.existsSync(target)) return;
  fs.rmSync(target, { recursive: true, force: true });
}

/**
 * 构建结束后从 dist 删除「仅编辑用」的大图/WAV，减小上架 zip。
 *
 * @param {object} [options]
 * @param {string[]} [options.trimDirs] 相对 outDir 的目录，如 images/character
 * @param {boolean} [options.dropWavInBgm=true] 删除 audio/bgm 下 .wav
 */
export function trimRuntimeAssetsPlugin(options = {}) {
  const trimDirs = options.trimDirs || [];
  const dropWavInBgm = options.dropWavInBgm !== false;
  let outDir = '';

  return {
    name: 'pm-trim-runtime-assets',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      if (!outDir) return;
      for (const rel of trimDirs) {
        removePath(path.join(outDir, rel));
      }
      if (!dropWavInBgm) return;
      const bgmDir = path.join(outDir, 'audio/bgm');
      if (!fs.existsSync(bgmDir)) return;
      for (const name of fs.readdirSync(bgmDir)) {
        if (/\.wav$/i.test(name)) removePath(path.join(bgmDir, name));
      }
    },
  };
}