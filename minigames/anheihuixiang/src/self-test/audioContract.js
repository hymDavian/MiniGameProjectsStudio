/** 预览专用的音频原始证据；不在正式游戏中注册，也不模拟声卡播放。 */
import { getClass } from '../game/data/classes.js';
import { MUSIC, SKILL_AUDIO, SHOP_VOICE } from '../game/audioCatalog.js';

export function createAudioTestContract(getGame) {
    let assetReport = null;
    const audio = () => getGame().sfx || getGame().world.sfx;
    const state = () => audio().snapshot();
    const yes = value => value ? 'yes' : 'no';
    const assetsValid = () => assetReport?.expected === 19 && assetReport.decoded === 19
        && assetReport.nonSilent === 19 && assetReport.skillDecoded === 16
        && assetReport.failed === 0 && !assetReport.failedKeys;
    return {
        observations: {
            'audio.summary': state,
            'audio.unlocked': () => yes(state().unlocked),
            'audio.muted': () => yes(state().muted),
            'audio.music.menu': () => { const s = state(); return yes(s.musicRunning && s.playingMusic === 'menu' && s.menuTime > 0); },
            'audio.music.dungeon': () => { const s = state(); return yes(s.musicRunning && s.playingMusic === 'dungeon' && s.dungeonTime > 0); },
            'audio.music.stopped': () => yes(!state().musicRunning),
            'audio.output.nonzero': () => { const s = state(); return yes(s.unlocked && !s.muted && s.outputRms > 0.000001); },
            'audio.voice.count': () => String(state().voiceCount),
            'audio.voice.requests': () => String(state().voiceRequests),
            'audio.voice.active': () => yes(state().voiceActive),
            'audio.voice.idle': () => { const s = state(); return yes(!s.voiceActive && !s.voicePending); },
            'audio.voice.ducked': () => { const s = state(); return yes(s.voiceActive && s.musicBaseGain > 0 && s.musicGain <= s.musicBaseGain * 0.5); },
            'audio.skill.count': () => String(state().skillPlays),
            'audio.skill.requests': () => String(state().skillRequests),
            'audio.skill.last': () => state().lastSkill,
            'audio.skill.class': () => state().lastSkillClass,
            'audio.assets': () => assetReport || { expected: 19, decoded: 0, nonSilent: 0, skillDecoded: 0, failed: 0, failedKeys: 'not_run' },
            'audio.assets.valid': () => yes(assetsValid()),
            'audio.catalog.complete': () => {
                const keys = Object.keys(SKILL_AUDIO);
                const classes = ['sorceress', 'paladin', 'berserker', 'druid'];
                const expected = classes.flatMap(classId => getClass(classId).skills.map(skill => [classId, skill.id]));
                const paths = [MUSIC.menu.path, MUSIC.dungeon.path, SHOP_VOICE.path, ...keys.map(key => SKILL_AUDIO[key].path)];
                return yes(keys.length === 16 && new Set(paths).size === 19 && expected.every(([classId, id]) => SKILL_AUDIO[id]?.classId === classId));
            },
        },
        actions: {
            'audio.assets.inspect': async () => { assetReport = await audio().preflightAssets(); return assetReport; },
            'audio.buffers.prepare': async () => {
                const classId = getGame().app.store.get().profile?.classId || '';
                const ready = await audio().preloadClass(classId);
                return { classId, ready, loaded: state().loadedEffectsCount };
            },
            // 封闭的合法施法前态：只在隔离浏览器中准备当前角色26级并学习四技能。
            // 不替玩家施法；之后仍必须调用真实castSkill/输入并观察实际BufferSource播放。
            'audio.skills.prepare': async () => {
                const g = getGame();
                const w = g.app.store.get();
                if (!w.profile || !w.run) throw new Error('audio_fixture_requires_existing_run');
                const p = w.profile;
                const cls = getClass(p.classId);
                p.level = 26;
                p.tutorial = null;
                for (const skill of cls.skills) p.skills[skill.id] = 1;
                w.run.monsters = [];
                w.run.boss = null;
                g.world.refreshStats(w.run);
                w.run.player.hp = w.run.stats.maxLife;
                w.run.player.mana = w.run.stats.maxMana;
                w.run.player.skillCd = {};
                g.world.notify();
                const ready = await audio().preloadClass(p.classId);
                return { classId: p.classId, learned: cls.skills.length, ready, loaded: state().loadedEffectsCount };
            },
        },
        targets: {
            'audio.menu_toggle': '[data-ui-id="menu.soundBtn"]',
            'audio.hud_toggle': '[data-ui-id="hud.soundBtn"]',
            'audio.merchant': '[data-ui-id="camp.tab.merchant"]',
            'audio.ember': '[data-ui-id="camp.tab.ember"]',
        },
    };
}
