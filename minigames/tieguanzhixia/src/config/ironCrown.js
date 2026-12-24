import { readHeroCombatConfig } from './heroCombatDefaults.js';
// 配置由原 boot 链统一加载；兼容字段包装与旧版原始值。
function unwrap(value) {
    if (Array.isArray(value)) return value.map(unwrap);
    if (value && typeof value === 'object') {
        if (Object.prototype.hasOwnProperty.call(value, 'value')) return unwrap(value.value);
        const result = {};
        Object.keys(value).forEach(key => { result[key] = unwrap(value[key]); });
        return result;
    }
    return value;
}
export function readBattleConfig() {
    const configs = window.__PM_PROJECT_CONFIGS__ || {};
    const values = unwrap(configs['src/config/battle.json'] || {});
    const config = values.battle;
    if (!config) throw new Error('战场配置尚未加载，请重新进入游戏');
    const number = (key, min, max) => {
        const value = config[key];
        if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error('战场配置无效：' + key);
        return Math.max(min, Math.min(max, value));
    };
    const cooldowns = config.skillCooldowns;
    if (!Array.isArray(cooldowns) || cooldowns.length < 2 || cooldowns.slice(0, 3).some(v => !Number.isFinite(v) || v <= 0)) {
        throw new Error('技能冷却配置必须包含至少两个正数');
    }
    const skillCooldowns = cooldowns.slice(0, 3);
    while (skillCooldowns.length < 3) skillCooldowns.push(Math.max(24, (skillCooldowns[1] || 16) + 8));
    return Object.assign({}, config, readHeroCombatConfig(values.combat || {}), {
        heroSpeed: number('heroSpeed', 20, 400),
        heroHealth: number('heroHealth', 1, 10000),
        heroAttack: number('heroAttack', 0, 1000),
        skillCooldowns,
        // 新采集运输分类沿原boot/unwrap链消费；旧配置缺失时由物流模块安全回退。
        workerEconomy: values.economy && typeof values.economy === 'object' ? values.economy : {},
    });
}
