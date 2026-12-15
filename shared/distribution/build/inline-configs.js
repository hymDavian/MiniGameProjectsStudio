/**
 * 将 JSON 配置内联进 index.html，启动期不再批量 fetch。
 * 适用于弱网 / SystemJS 二次 import 易卡死的 H5 渠道包。
 */
import fs from 'node:fs';
import path from 'node:path';

/**
 * @param {string} configDir
 * @param {string[] | undefined} configFiles  不含扩展名的配置名；缺省时扫描目录下全部 .json
 * @param {{ skip?: Set<string> }} opts
 */
export function discoverConfigNames(configDir, configFiles, opts = {}) {
  if (configFiles && configFiles.length) return configFiles;
  const skip = opts.skip || new Set(['contentBundle']);
  if (!fs.existsSync(configDir)) return [];
  return fs
    .readdirSync(configDir)
    .filter((name) => name.endsWith('.json'))
    .map((name) => name.slice(0, -5))
    .filter((name) => !skip.has(name))
    .sort();
}

/**
 * @param {object} options
 * @param {string} [options.root] 子游戏根目录（含 src/config）
 * @param {string} [options.configDirRel='src/config']
 * @param {string[]} [options.configFiles]
 * @param {{ key: string, file: string }[]} [options.extraFiles] 额外内联文件，file 相对 root
 * @param {boolean} [options.strict=false] 缺文件时抛错
 */
export function inlineConfigsPlugin(options = {}) {
  const root = options.root || process.cwd();
  const configDirRel = options.configDirRel || 'src/config';
  const configDir = path.join(root, configDirRel);
  const names = discoverConfigNames(configDir, options.configFiles, options.discover);
  const extraFiles = options.extraFiles || [
    { key: 'src/runtime/project-meta.json', file: 'src/runtime/project-meta.json' },
  ];

  return {
    name: 'pm-inline-configs',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        const payload = {};
        for (const name of names) {
          const file = path.join(configDir, `${name}.json`);
          if (!fs.existsSync(file)) {
            if (options.strict) throw new Error(`[inline-configs] missing ${file}`);
            continue;
          }
          payload[`${configDirRel}/${name}.json`] = JSON.parse(fs.readFileSync(file, 'utf8'));
        }
        for (const extra of extraFiles) {
          const file = path.join(root, extra.file);
          if (!fs.existsSync(file)) {
            if (options.strict) throw new Error(`[inline-configs] missing ${file}`);
            continue;
          }
          payload[extra.key] = JSON.parse(fs.readFileSync(file, 'utf8'));
        }
        const json = JSON.stringify(payload).replace(/</g, '\\u003c');
        const tag = `<script>window.__PM_PROJECT_CONFIGS__=${json};</script>`;
        return html.replace('</head>', `${tag}\n</head>`);
      },
    },
  };
}