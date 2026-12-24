/**
 * 初始世界状态工厂：纯内存快照构造，不读取存档、不挂载平台。
 * 抽到独立模块便于自测夹具与主文件共用同一份初始结构。
 */
import {
    BASE_SLOT_COUNT, emptyLeaderboardState,
} from './worldUtils.js';

/** 构造菜单态的空世界快照；profile/run/camp 均为 null，由后续流程填充。 */
export function createInitialWorld() {
    return {
        screen: 'menu',
        area: 'menu',
        demoState: null,
        profile: null,
        run: null,
        // 独立营地区域：固定布局、独立角色与相机；不随 run 销毁。
        camp: null,
        lastSave: null,
        // 层间检查点摘要：只用于营地“继续上次远征”，完整数据按槽从存储读取。
        runCheckpoint: null,
        meta: {
            saveExists: false,
            savedProfile: null,
            version: 2,
            slots: [],
            activeSlot: 0,
            baseSlots: BASE_SLOT_COUNT,
            maxSlots: BASE_SLOT_COUNT,
            characterSlotBonus: 0,
        },
        ui: {
            openPanel: null,
            // 面板关闭后回到哪里：camp=可行走营地，dungeon=原远征。
            panelReturn: null,
            panelRev: 0,
            // S06 余烬之声与回响录：只保存展示状态，去重真源仍是 profile.quest.seenHints。
            voice: null,
            voiceUntil: 0,
            codexPage: 0,
            codexHistoryPage: 0,
            codexReturn: '',
            cube: [],
            cubeRecipe: null,
            shopStock: [],
            shopBuilt: false,
            campAccess: false,
            death: null,
            finale: null,
            // 回响祝福：选择草稿/构筑面板只存在内存，不写入存档。
            blessingDraft: null,
            blessingPanel: false,
            muted: false,
            paid: {
                ready: false,
                starting: false,
                error: '',
                catalog: [],
                wallet: { revision: 0, items: [] },
                orders: [],
                pendingOrder: null,
                busy: false,
                last: null,
                lastService: null,
                mock: false,
            },
            ads: {
                ready: false,
                starting: false,
                error: '',
                count: 0,
                limit: 10,
                reward: 30,
                supported: false,
                mock: false,
                busy: false,
                last: null,
            },
            // 挑战榜：平台排行榜的读取、打开与最近一次提交状态。
            // 只保存展示状态，不进入角色存档；成绩由真实结算触发提交。
            leaderboard: emptyLeaderboardState(),
        },
        view: {
            time: 0,
            shake: 0,
            damageFlash: 0,
            levelUpFlash: 0,
            prompt: '',
            canPickup: false,
            skillAim: null,
        },
    };
}
