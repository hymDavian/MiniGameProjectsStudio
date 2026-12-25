import { loadJsonDetailed, writeRawSave } from './core/save.js';

// 迁移需要保留原文和错误码。沿用本游戏已有的项目隔离键，不另建存储命名空间。
export const host = {
    id: 'anheihuixiang',
    capabilities: { 'storage.local': true },
    storageGet: (key) => loadJsonDetailed(key, null),
    storageSet: (key, raw) => writeRawSave(key, raw),
};
