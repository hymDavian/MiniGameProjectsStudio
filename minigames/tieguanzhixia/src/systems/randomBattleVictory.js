// 随机对战胜负规则：默认拆光敌方建筑；资源争夺图可走「占点 + 运回资源」计时胜（与战役目标隔离）。
import { livingKeepFactions, diplomacyStatusText } from './randomBattleDiplomacy.js';

const CAPTURE_KINDS = ['mine', 'lumberCamp', 'pass'];

export const DEFAULT_DESTROY_VICTORY = 'destroy-all';
export const RESOURCE_LEAD_VICTORY = 'resource-lead';
export const SURVIVE_WAVES_VICTORY = 'survive-waves';
export const BOSS_KILL_VICTORY = 'boss-kill';
export const CONTROL_HOLD_VICTORY = 'control-hold';
export const LAST_STANDING_VICTORY = 'last-standing';

/** 占点计时胜：占多数野外点并连续守满（不含运回资源分条件）。 */
export const CONTROL_HOLD_DEFAULTS = {
    minElapsed: 180,
    holdSeconds: 45,
    minPointRatio: 0.55,
};

/** 资源图胜负默认参数（可在 mapMeta.victoryConfig 覆写）。 */
export const RESOURCE_VICTORY_DEFAULTS = {
    minElapsed: 240,
    holdSeconds: 40,
    minPointRatio: 0.55,
    minDeliveredScore: 400,
};

/** 防守生存图：须出现并清空的目标波次数（mapMeta.victoryConfig.waveTarget 可覆写）。 */
export const SURVIVE_WAVES_DEFAULTS = { waveTarget: 6 };

export function victoryRuleOf(world) {
    const meta = world && world.mapMeta;
    const rule = meta && meta.victoryRule;
    if (rule === RESOURCE_LEAD_VICTORY) return RESOURCE_LEAD_VICTORY;
    if (rule === SURVIVE_WAVES_VICTORY) return SURVIVE_WAVES_VICTORY;
    if (rule === BOSS_KILL_VICTORY) return BOSS_KILL_VICTORY;
    if (rule === CONTROL_HOLD_VICTORY) return CONTROL_HOLD_VICTORY;
    if (rule === LAST_STANDING_VICTORY) return LAST_STANDING_VICTORY;
    return DEFAULT_DESTROY_VICTORY;
}

export function controlHoldConfigOf(world) {
    const meta = world && world.mapMeta;
    const raw = meta && meta.victoryConfig;
    const base = CONTROL_HOLD_DEFAULTS;
    if (!raw || typeof raw !== 'object') return { ...base };
    return {
        minElapsed: Number.isFinite(Number(raw.minElapsed)) ? Number(raw.minElapsed) : base.minElapsed,
        holdSeconds: Number.isFinite(Number(raw.holdSeconds)) ? Number(raw.holdSeconds) : base.holdSeconds,
        minPointRatio: Number.isFinite(Number(raw.minPointRatio)) ? Number(raw.minPointRatio) : base.minPointRatio,
    };
}

export function bossKillConfigOf(world) {
    const meta = world && world.mapMeta;
    const raw = meta && meta.victoryConfig;
    const fromMeta = meta && meta.bossHpMul;
    let bossHpMul = 1.35;
    if (raw && Number.isFinite(Number(raw.bossHpMul))) bossHpMul = Number(raw.bossHpMul);
    else if (Number.isFinite(Number(fromMeta))) bossHpMul = Number(fromMeta);
    return { bossHpMul: Math.max(1, bossHpMul) };
}

/** 本局中央 RAID 首领（野怪，带 raidBoss 标记）。 */
export function raidBossOf(world) {
    if (!world) return null;
    const id = world.raidBossId;
    if (id) {
        const tracked = (world.enemies || []).find(enemy => enemy.id === id);
        if (tracked) return tracked;
    }
    return (world.enemies || []).find(enemy => enemy.raidBoss && enemy.neutral) || null;
}

export function raidBossDefeated(world) {
    if (!world) return false;
    if (world.raidBossDefeated) return true;
    const boss = raidBossOf(world);
    return Boolean(boss && !boss.alive);
}

export function resourceVictoryConfigOf(world) {
    const meta = world && world.mapMeta;
    const raw = meta && meta.victoryConfig;
    const base = RESOURCE_VICTORY_DEFAULTS;
    if (!raw || typeof raw !== 'object') return { ...base };
    return {
        minElapsed: Number.isFinite(Number(raw.minElapsed)) ? Number(raw.minElapsed) : base.minElapsed,
        holdSeconds: Number.isFinite(Number(raw.holdSeconds)) ? Number(raw.holdSeconds) : base.holdSeconds,
        minPointRatio: Number.isFinite(Number(raw.minPointRatio)) ? Number(raw.minPointRatio) : base.minPointRatio,
        minDeliveredScore: Number.isFinite(Number(raw.minDeliveredScore)) ? Number(raw.minDeliveredScore) : base.minDeliveredScore,
    };
}

export function surviveWavesConfigOf(world) {
    const meta = world && world.mapMeta;
    const raw = meta && meta.victoryConfig;
    const base = SURVIVE_WAVES_DEFAULTS;
    if (!raw || typeof raw !== 'object') return { ...base };
    const target = Number(raw.waveTarget);
    return {
        waveTarget: Number.isFinite(target) && target >= 1 ? Math.floor(target) : base.waveTarget,
    };
}

/** @returns {{ cleared:number, spawned:number, waveTarget:number, repelled:boolean }} */
export function surviveWaveTally(world) {
    const cfg = surviveWavesConfigOf(world);
    const waveTarget = cfg.waveTarget;
    const spawned = Math.max(0, Math.floor((world.waves && world.waves.index) || 0));
    let cleared = 0;
    const enemies = world.enemies || [];
    for (let waveNo = 1; waveNo <= waveTarget; waveNo++) {
        if (waveNo > spawned) break;
        if (!enemies.some(enemy => enemy.alive && enemy.waveId === waveNo)) cleared++;
    }
    const repelled = spawned >= waveTarget && cleared >= waveTarget;
    if (world.waves) world.waves.cleared = cleared;
    return { cleared, spawned, waveTarget, repelled };
}

export function isRandomCapturePoint(item) {
    return Boolean(item && item.alive && CAPTURE_KINDS.indexOf(item.kind) !== -1);
}

export function capturePointTally(world) {
    const points = (world.structures || []).filter(isRandomCapturePoint);
    let player = 0;
    for (let i = 0; i < points.length; i++) {
        if (points[i].team === 'player') player++;
    }
    return { player, total: points.length };
}

/** 工人运回王城的累计卸货量加权分（只读 economy 台账，不改库存）。 */
export function deliveredResourceScore(world) {
    const e = world && world.economy;
    if (!e) return 0;
    return (Number(e.deliveredGold) || 0) * 1
        + (Number(e.deliveredWood) || 0) * 0.6
        + (Number(e.deliveredFood) || 0) * 0.5
        + (Number(e.deliveredStone) || 0) * 0.7;
}

export function initRandomObjective(world, enemyBuildingCount) {
    const total = Math.max(0, enemyBuildingCount);
    const rule = victoryRuleOf(world);
    if (rule === LAST_STANDING_VICTORY) {
        const alive = livingKeepFactions(world);
        world.objective = {
            type: LAST_STANDING_VICTORY,
            victoryRule: rule,
            total,
            left: total,
            done: false,
            keepsAlive: alive.length,
            victoryCause: '',
            text: formatLastStandingObjectiveText(world, alive),
        };
        return;
    }
    if (rule === CONTROL_HOLD_VICTORY) {
        const cfg = controlHoldConfigOf(world);
        world.objective = {
            type: CONTROL_HOLD_VICTORY,
            victoryRule: rule,
            total,
            left: total,
            done: false,
            heldSeconds: 0,
            holdTarget: cfg.holdSeconds,
            minElapsed: cfg.minElapsed,
            minPointRatio: cfg.minPointRatio,
            pointsOwned: 0,
            pointsTotal: 0,
            victoryCause: '',
            text: formatControlHoldObjectiveText(world, 0, cfg.holdSeconds),
        };
        return;
    }
    if (rule === BOSS_KILL_VICTORY) {
        world.objective = {
            type: BOSS_KILL_VICTORY,
            victoryRule: rule,
            total,
            left: total,
            done: false,
            raidBossName: world.raidBossName || '中央首领',
            victoryCause: '',
            text: formatBossKillObjectiveText(world),
        };
        return;
    }
    if (rule === SURVIVE_WAVES_VICTORY) {
        const cfg = surviveWavesConfigOf(world);
        const tally = surviveWaveTally(world);
        world.objective = {
            type: SURVIVE_WAVES_VICTORY,
            victoryRule: rule,
            total,
            left: total,
            done: false,
            waveTarget: cfg.waveTarget,
            wavesSpawned: tally.spawned,
            wavesCleared: tally.cleared,
            victoryCause: '',
            text: formatSurviveWavesObjectiveText(world, tally),
        };
        return;
    }
    if (rule === RESOURCE_LEAD_VICTORY) {
        const cfg = resourceVictoryConfigOf(world);
        world.objective = {
            type: RESOURCE_LEAD_VICTORY,
            victoryRule: rule,
            total,
            left: total,
            done: false,
            heldSeconds: 0,
            holdTarget: cfg.holdSeconds,
            minElapsed: cfg.minElapsed,
            minPointRatio: cfg.minPointRatio,
            minDeliveredScore: cfg.minDeliveredScore,
            pointsOwned: 0,
            pointsTotal: 0,
            deliveredScore: 0,
            victoryCause: '',
            text: formatResourceObjectiveText(world, 0, cfg.holdSeconds),
        };
        return;
    }
    world.objective = {
        type: DEFAULT_DESTROY_VICTORY,
        victoryRule: rule,
        total,
        left: total,
        done: false,
        victoryCause: '',
        text: '目标：摧毁敌方全部建筑（剩余 ' + total + '/' + total + ' 座）',
    };
}

function formatLastStandingObjectiveText(world, aliveFactions) {
    const alive = aliveFactions || livingKeepFactions(world);
    const names = alive.map(f => (f.team === 'player' ? '我方' : f.name)).join('、') || '—';
    const dip = diplomacyStatusText(world);
    return '目标：三方混战 — 主寨最后存活者胜（亦可拆光所有敌营建筑）'
        + ' · 仍存活 ' + alive.length + ' 家：' + names
        + (dip ? ' · ' + dip : '');
}

function formatControlHoldObjectiveText(world, heldSeconds, holdTarget) {
    const tally = capturePointTally(world);
    const cfg = controlHoldConfigOf(world);
    const ratio = tally.total > 0 ? tally.player / tally.total : 0;
    const elapsed = Math.floor(world.elapsed || 0);
    const hold = Math.floor(heldSeconds || 0);
    return '目标：占多数野外分矿/林场/关隘并守满 ' + holdTarget + ' 秒（亦可拆光敌寨）'
        + ' · 占点 ' + tally.player + '/' + tally.total + '（≥' + Math.round(cfg.minPointRatio * 100) + '%，现 ' + Math.round(ratio * 100) + '%）'
        + ' · 占点计时 ' + hold + '/' + holdTarget + ' 秒'
        + (elapsed < cfg.minElapsed ? ' · ' + Math.max(0, cfg.minElapsed - elapsed) + ' 秒后可判胜' : '');
}

function formatBossKillObjectiveText(world) {
    const name = world.raidBossName || (raidBossOf(world) && raidBossOf(world).kindName) || '中央首领';
    if (raidBossDefeated(world)) {
        return '目标：' + name + ' 已击败（亦可拆光敌寨取胜）';
    }
    const boss = raidBossOf(world);
    const hpLine = boss && boss.alive
        ? Math.ceil(boss.health) + '/' + Math.round(boss.maxHealth)
        : '尚未出现';
    return '目标：击败地图中央 ' + name + '（生命 ' + hpLine + '），亦可拆光敌寨取胜';
}

function formatSurviveWavesObjectiveText(world, tally) {
    const t = tally || surviveWaveTally(world);
    return '目标：守住王城并击退 ' + t.waveTarget + ' 波反扑（已出现 ' + t.spawned + ' 波 · 已清空 ' + t.cleared + '/' + t.waveTarget + '）'
        + '，亦可拆光敌寨取胜';
}

function formatResourceObjectiveText(world, heldSeconds, holdTarget) {
    const tally = capturePointTally(world);
    const score = Math.floor(deliveredResourceScore(world));
    const cfg = resourceVictoryConfigOf(world);
    const ratio = tally.total > 0 ? tally.player / tally.total : 0;
    const elapsed = Math.floor(world.elapsed || 0);
    const hold = Math.floor(heldSeconds || 0);
    const lines = [
        '目标：占多数野外分矿/林场/关隘，工人运回资源领先并守满 ' + holdTarget + ' 秒（亦可拆光敌寨）',
        '占点 ' + tally.player + '/' + tally.total + '（≥' + Math.round(cfg.minPointRatio * 100) + '%）'
            + ' · 运回分 ' + score + '/' + cfg.minDeliveredScore
            + ' · 领先计时 ' + hold + '/' + holdTarget + ' 秒'
            + (elapsed < cfg.minElapsed ? ' · ' + Math.max(0, cfg.minElapsed - elapsed) + ' 秒后可判胜' : ''),
    ];
    return lines.join(' · ');
}

export function syncRandomObjectiveText(world) {
    if (!world || !world.objective) return;
    const enemyBuildings = world.structures.filter(item => item.team === 'enemy');
    const left = enemyBuildings.filter(item => item.alive).length;
    world.objective.total = enemyBuildings.length;
    world.objective.left = left;
    if (world.objective.type === LAST_STANDING_VICTORY) {
        const alive = livingKeepFactions(world);
        world.objective.keepsAlive = alive.length;
        world.objective.text = formatLastStandingObjectiveText(world, alive);
        return;
    }
    if (world.objective.type === CONTROL_HOLD_VICTORY) {
        const tally = capturePointTally(world);
        world.objective.pointsOwned = tally.player;
        world.objective.pointsTotal = tally.total;
        world.objective.text = formatControlHoldObjectiveText(world, world.objective.heldSeconds, world.objective.holdTarget);
        return;
    }
    if (world.objective.type === BOSS_KILL_VICTORY) {
        world.objective.raidBossName = world.raidBossName || (raidBossOf(world) && raidBossOf(world).kindName) || world.objective.raidBossName;
        world.objective.text = formatBossKillObjectiveText(world);
        return;
    }
    if (world.objective.type === SURVIVE_WAVES_VICTORY) {
        const waveTally = surviveWaveTally(world);
        world.objective.wavesSpawned = waveTally.spawned;
        world.objective.wavesCleared = waveTally.cleared;
        world.objective.waveTarget = waveTally.waveTarget;
        world.objective.text = formatSurviveWavesObjectiveText(world, waveTally);
        return;
    }
    if (world.objective.type === RESOURCE_LEAD_VICTORY) {
        const tally = capturePointTally(world);
        world.objective.pointsOwned = tally.player;
        world.objective.pointsTotal = tally.total;
        world.objective.deliveredScore = Math.floor(deliveredResourceScore(world));
        world.objective.text = formatResourceObjectiveText(world, world.objective.heldSeconds, world.objective.holdTarget);
        return;
    }
    world.objective.text = '目标：摧毁敌方全部建筑（剩余 ' + left + '/' + enemyBuildings.length + ' 座）';
}

export function stepAlternateVictoryProgress(world, dt) {
    stepResourceVictoryProgress(world, dt);
    stepControlHoldProgress(world, dt);
    stepSurviveWavesProgress(world);
}

export function stepControlHoldProgress(world, dt) {
    if (!world || world.outcome || !world.objective || world.objective.type !== CONTROL_HOLD_VICTORY) return;
    const cfg = controlHoldConfigOf(world);
    const tally = capturePointTally(world);
    const ratio = tally.total > 0 ? tally.player / tally.total : 0;
    const elapsed = world.elapsed || 0;
    const dominating = tally.total > 0 && ratio >= cfg.minPointRatio && elapsed >= cfg.minElapsed;
    let held = Number(world.objective.heldSeconds) || 0;
    if (dominating) held = Math.min(cfg.holdSeconds, held + dt);
    else held = Math.max(0, held - dt * 1.5);
    world.objective.heldSeconds = held;
    world.objective.pointsOwned = tally.player;
    world.objective.pointsTotal = tally.total;
}

export function stepSurviveWavesProgress(world) {
    if (!world || world.outcome || !world.objective || world.objective.type !== SURVIVE_WAVES_VICTORY) return;
    const waveTally = surviveWaveTally(world);
    world.objective.wavesSpawned = waveTally.spawned;
    world.objective.wavesCleared = waveTally.cleared;
    world.objective.waveTarget = waveTally.waveTarget;
}

export function stepResourceVictoryProgress(world, dt) {
    if (!world || world.outcome || !world.objective || world.objective.type !== RESOURCE_LEAD_VICTORY) return;
    const cfg = resourceVictoryConfigOf(world);
    const tally = capturePointTally(world);
    const score = deliveredResourceScore(world);
    const ratio = tally.total > 0 ? tally.player / tally.total : 0;
    const elapsed = world.elapsed || 0;
    const dominating = tally.total > 0
        && ratio >= cfg.minPointRatio
        && score >= cfg.minDeliveredScore
        && elapsed >= cfg.minElapsed;
    let held = Number(world.objective.heldSeconds) || 0;
    if (dominating) held = Math.min(cfg.holdSeconds, held + dt);
    else held = Math.max(0, held - dt * 1.5);
    world.objective.heldSeconds = held;
    world.objective.pointsOwned = tally.player;
    world.objective.pointsTotal = tally.total;
    world.objective.deliveredScore = Math.floor(score);
}

export function evaluateRandomBattleOutcome(world) {
    const keep = world.structures.find(item => item.team === 'player' && item.kind === 'keep');
    if (keep && !keep.alive) return 'defeat';

    const enemyBuildings = world.structures.filter(item => item.team === 'enemy');
    const left = enemyBuildings.filter(item => item.alive).length;
    world.objective.total = enemyBuildings.length;
    world.objective.left = left;

    if (enemyBuildings.length > 0 && left === 0) {
        world.objective.victoryCause = DEFAULT_DESTROY_VICTORY;
        return 'victory';
    }

    if (world.objective && world.objective.type === RESOURCE_LEAD_VICTORY) {
        const cfg = resourceVictoryConfigOf(world);
        const held = Number(world.objective.heldSeconds) || 0;
        if (held >= cfg.holdSeconds) {
            world.objective.victoryCause = RESOURCE_LEAD_VICTORY;
            return 'victory';
        }
    }

    if (world.objective && world.objective.type === SURVIVE_WAVES_VICTORY) {
        const waveTally = surviveWaveTally(world);
        if (waveTally.repelled) {
            world.objective.victoryCause = SURVIVE_WAVES_VICTORY;
            world.objective.wavesCleared = waveTally.cleared;
            world.objective.wavesSpawned = waveTally.spawned;
            return 'victory';
        }
    }

    if (world.objective && world.objective.type === BOSS_KILL_VICTORY && raidBossDefeated(world)) {
        world.objective.victoryCause = BOSS_KILL_VICTORY;
        return 'victory';
    }

    if (world.objective && world.objective.type === CONTROL_HOLD_VICTORY) {
        const cfg = controlHoldConfigOf(world);
        const held = Number(world.objective.heldSeconds) || 0;
        if (held >= cfg.holdSeconds) {
            world.objective.victoryCause = CONTROL_HOLD_VICTORY;
            return 'victory';
        }
    }

    if (world.objective && world.objective.type === LAST_STANDING_VICTORY) {
        const alive = livingKeepFactions(world);
        // 玩家阵营（player+ally）主寨仍在、且所有敌方主寨都倒了，即末家存活。
        // 盟友主寨还在不阻止这条胜利；玩家主寨已在函数开头判负。
        const playerAlive = alive.some(f => f.team === 'player');
        const enemyKeepAlive = alive.some(f => f.team === 'enemy');
        if (playerAlive && !enemyKeepAlive) {
            world.objective.victoryCause = LAST_STANDING_VICTORY;
            world.objective.keepsAlive = alive.length;
            return 'victory';
        }
    }

    return '';
}

export function randomVictoryFeedback(world, result) {
    if (result === 'defeat') return '我方王城被攻破，随机对战失败。';
    if (result !== 'victory') return '';
    if (world.objective && world.objective.victoryCause === RESOURCE_LEAD_VICTORY) {
        return '野外资源领先并守满计时，随机对战胜利！';
    }
    if (world.objective && world.objective.victoryCause === SURVIVE_WAVES_VICTORY) {
        return '全部反扑波次已击退，王城仍然屹立，随机对战胜利！';
    }
    if (world.objective && world.objective.victoryCause === BOSS_KILL_VICTORY) {
        const name = world.raidBossName || world.objective.raidBossName || '中央首领';
        return name + ' 已被击败，首领挑战胜利！';
    }
    if (world.objective && world.objective.victoryCause === CONTROL_HOLD_VICTORY) {
        return '占点优势并守满计时，随机对战胜利！';
    }
    if (world.objective && world.objective.victoryCause === LAST_STANDING_VICTORY) {
        return '三方混战：我方主寨最后屹立，随机对战胜利！';
    }
    return '敌方建筑全部被摧毁，随机对战胜利！';
}

export function randomResultDetailLine(world, report) {
    if (!report) return '';
    if (report.victoryMode === SURVIVE_WAVES_VICTORY) {
        const cleared = report.wavesCleared != null ? report.wavesCleared : '—';
        const target = report.waveTarget != null ? report.waveTarget : '—';
        return '击退 ' + target + ' 波反扑（已清空 ' + cleared + '/' + target + '）。';
    }
    if (report.victoryMode === LAST_STANDING_VICTORY) {
        return '三方混战，主寨最后存活。';
    }
    if (report.victoryMode === CONTROL_HOLD_VICTORY) {
        const hold = report.holdSeconds != null ? report.holdSeconds : '—';
        return '占点守满 ' + hold + ' 秒达标。';
    }
    if (report.victoryMode === BOSS_KILL_VICTORY) {
        return '击败中央首领 ' + (report.raidBossName || '首领') + '。';
    }
    if (report.victoryMode === RESOURCE_LEAD_VICTORY) {
        return '占点与运回资源领先达标。';
    }
    if (report.result === 'victory') return '敌方建筑全部被摧毁。';
    return '我方王城被攻破。';
}

// ── 大厅胜负选项：可覆盖地图默认 rule；map-default 时沿用 archetype 配置。 ──
export const LOBBY_VICTORY_MAP_DEFAULT = 'map-default';

const LOBBY_VICTORY_RULE_IDS = [
    DEFAULT_DESTROY_VICTORY,
    RESOURCE_LEAD_VICTORY,
    CONTROL_HOLD_VICTORY,
    SURVIVE_WAVES_VICTORY,
    BOSS_KILL_VICTORY,
    LAST_STANDING_VICTORY,
];

export function normalizeLobbyVictoryChoice(id) {
    const key = String(id || LOBBY_VICTORY_MAP_DEFAULT).trim();
    if (key === LOBBY_VICTORY_MAP_DEFAULT) return LOBBY_VICTORY_MAP_DEFAULT;
    return LOBBY_VICTORY_RULE_IDS.indexOf(key) !== -1 ? key : LOBBY_VICTORY_MAP_DEFAULT;
}

export function listVictoryLobbyOptions() {
    return [
        { id: LOBBY_VICTORY_MAP_DEFAULT, name: '随地图推荐' },
        { id: DEFAULT_DESTROY_VICTORY, name: '拆光敌寨' },
        { id: CONTROL_HOLD_VICTORY, name: '占点计时' },
        { id: RESOURCE_LEAD_VICTORY, name: '资源领先' },
        { id: SURVIVE_WAVES_VICTORY, name: '坚守波次' },
        { id: BOSS_KILL_VICTORY, name: '首领击杀' },
        { id: LAST_STANDING_VICTORY, name: '末家存活' },
    ];
}

export function victoryRuleDisplayName(ruleId) {
    const item = listVictoryLobbyOptions().find(opt => opt.id === ruleId);
    if (item) return item.name;
    const map = {
        [DEFAULT_DESTROY_VICTORY]: '拆光敌寨',
        [RESOURCE_LEAD_VICTORY]: '资源领先',
        [CONTROL_HOLD_VICTORY]: '占点计时',
        [SURVIVE_WAVES_VICTORY]: '坚守波次',
        [BOSS_KILL_VICTORY]: '首领击杀',
        [LAST_STANDING_VICTORY]: '末家存活',
    };
    return map[ruleId] || '拆光敌寨';
}

/** 根据地图 archetype 配置 + 大厅选项，得到本局实际胜负 rule。 */
export function resolveLobbyVictoryRule(archetype, lobbyChoice) {
    const choice = normalizeLobbyVictoryChoice(lobbyChoice);
    if (choice === LOBBY_VICTORY_MAP_DEFAULT) {
        return (archetype && archetype.victoryRule) || DEFAULT_DESTROY_VICTORY;
    }
    return choice;
}

function defaultVictoryConfigForRule(ruleId) {
    if (ruleId === RESOURCE_LEAD_VICTORY) return { ...RESOURCE_VICTORY_DEFAULTS };
    if (ruleId === CONTROL_HOLD_VICTORY) return { ...CONTROL_HOLD_DEFAULTS };
    if (ruleId === SURVIVE_WAVES_VICTORY) return { ...SURVIVE_WAVES_DEFAULTS };
    if (ruleId === BOSS_KILL_VICTORY) return { bossHpMul: 1.35 };
    return null;
}

/** 在 resolveMapGeneration 写入 archetype 默认值之后调用，应用大厅覆盖。 */
export function applyLobbyVictoryToMeta(meta, archetype, lobbyChoice) {
    if (!meta) return;
    const choice = normalizeLobbyVictoryChoice(lobbyChoice);
    meta.lobbyVictoryChoice = choice;
    if (choice === LOBBY_VICTORY_MAP_DEFAULT) return;
    meta.victoryRule = choice;
    meta.bossRaid = choice === BOSS_KILL_VICTORY;
    meta.diplomacyFfa = choice === LAST_STANDING_VICTORY;
    const archetypeRule = (archetype && archetype.victoryRule) || DEFAULT_DESTROY_VICTORY;
    meta.victoryConfig = choice === archetypeRule && archetype && archetype.victoryConfig
        ? archetype.victoryConfig
        : defaultVictoryConfigForRule(choice);
    meta.bossHpMul = meta.victoryConfig && meta.victoryConfig.bossHpMul;
}

/** 敌营不足 2 家时，末家存活与三方外交无法成立：回退拆光敌寨并关闭外交。 */
export function applyEnemyCampVictoryGate(meta, enemyCampCount) {
    if (!meta) return meta;
    const count = Math.max(0, Math.floor(Number(enemyCampCount) || 0));
    if (count >= 2) return meta;
    if (meta.victoryRule === LAST_STANDING_VICTORY) {
        meta.victoryRule = DEFAULT_DESTROY_VICTORY;
        meta.victoryConfig = null;
        meta.bossRaid = false;
        meta.bossHpMul = undefined;
    }
    meta.diplomacyFfa = false;
    return meta;
}

/** 大厅摘要：主胜负说明（各规则均可拆寨备选）。 */
export function victoryRuleSummaryLine(effectiveRuleId) {
    const rule = effectiveRuleId || DEFAULT_DESTROY_VICTORY;
    if (rule === RESOURCE_LEAD_VICTORY) return '主胜：占点运回资源领先计时（亦可拆寨）';
    if (rule === SURVIVE_WAVES_VICTORY) return '主胜：击退全部反扑波次（亦可拆寨）';
    if (rule === BOSS_KILL_VICTORY) return '主胜：击败中央野怪首领（亦可拆寨）';
    if (rule === CONTROL_HOLD_VICTORY) return '主胜：占多数分点守满计时（亦可拆寨）';
    if (rule === LAST_STANDING_VICTORY) return '主胜：主寨最后存活（亦可拆光敌营）';
    return '主胜：拆光敌方建筑';
}

export function recommendedVictoryLabel(archetype) {
    if (!archetype || !archetype.victoryRule || archetype.victoryRule === DEFAULT_DESTROY_VICTORY) {
        return '拆光敌寨';
    }
    return victoryRuleDisplayName(archetype.victoryRule);
}