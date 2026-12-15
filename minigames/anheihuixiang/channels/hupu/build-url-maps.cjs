/**
 * 由 sync-material-map.cjs 的结果生成虎扑外链映射：
 * activity/material-url-map.json（模型）与 activity/audio-url-map.json（音频）。
 * 用法：node build-url-maps.cjs
 */
const fs = require('node:fs');
const path = require('node:path');

const root = __dirname;
const resolved = JSON.parse(fs.readFileSync(path.join(root, 'activity', 'material-resolved.json'), 'utf8'));

const models = {};
const audio = {};
for (const [key, value] of Object.entries(resolved)) {
    if (!value || !value.url) continue;
    if (key.startsWith('public/models/')) models[key] = value.url;
    else if (key.startsWith('public/audio/')) audio[key] = value.url;
}

const write = (name, map) => {
    fs.writeFileSync(path.join(root, 'activity', name), `${JSON.stringify(map, null, 2)}\n`, 'utf8');
    console.log(`${name}: ${Object.keys(map).length} 条`);
};
write('material-url-map.json', models);
write('audio-url-map.json', audio);