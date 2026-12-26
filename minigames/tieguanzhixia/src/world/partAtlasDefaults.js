// 部位图集手工装配：默认身高、攻击曲线键、骨骼模板（与 unit-rigs 开局三人组同构）。
export const RIG_SPACE = 256;

export const BONE_OPTIONS = [
    { id: 'torso', label: '躯干' },
    { id: 'head', label: '头' },
    { id: 'armFront', label: '前手' },
    { id: 'armBack', label: '后手' },
    { id: 'legFront', label: '前腿' },
    { id: 'legBack', label: '后腿' },
    { id: 'weapon', label: '武器' },
    { id: 'shield', label: '盾' },
    { id: 'cloth', label: '披风/附着（绑躯干）' },
];

export const DEFAULT_BONES = [
    { id: 'root', parent: null, x: 128, y: 234 },
    { id: 'hip', parent: 'root', x: 120, y: 212 },
    { id: 'torso', parent: 'hip', x: 120, y: 212 },
    { id: 'head', parent: 'torso', x: 136, y: 105 },
    { id: 'armFront', parent: 'torso', x: 90, y: 144 },
    { id: 'armBack', parent: 'torso', x: 157, y: 136 },
    { id: 'legFront', parent: 'root', x: 156, y: 198 },
    { id: 'legBack', parent: 'root', x: 90, y: 200 },
    { id: 'weapon', parent: 'armFront', x: 85, y: 179 },
    { id: 'shield', parent: 'armBack', x: 157, y: 164 },
];

const CAST = ['cleric', 'lich', 'banshee', 'prophet', 'shaman', 'druid', 'warlock', 'flame-priest', 'arch-druid', 'priest'];
const BOW = ['archer', 'scout', 'musket', 'wolf-mother', 'gunner', 'fire-bomber', 'musketeer', 'wind-runner'];
const MELEE = ['rider', 'knight', 'ram', 'catapult', 'mortar', 'siege-tank', 'beast', 'golem', 'lancer', 'beastlord', 'siege-lord', 'ancient', 'hammer', 'wolf-rider'];

export function attackStyleForKey(key) {
    const low = String(key || '').toLowerCase();
    if (CAST.some(t => low.includes(t))) return 'cast';
    if (BOW.some(t => low.includes(t))) return 'bow';
    if (MELEE.some(t => low.includes(t))) return 'melee';
    return 'swing';
}

const HEIGHT = {
    ally_militia: 36, ally_scout: 36, ally_engineer: 36, ally_warlock: 36,
    ally_knight: 46, ally_catapult: 42, ally_ram: 42,
    'ally_wild-clan_wolf-rider': 46,
    'ally_bone-legion_bone-archer': 36, 'ally_bone-legion_bone-golem': 50,
    ally_wildwood_druid: 36, 'ally_wildwood_ancient-guardian': 52,
    'ally_magma-empire_hammer-infantry': 36, 'ally_magma-empire_musketeer': 36,
    'ally_magma-empire_mortar': 42, 'ally_magma-empire_siege-tank': 46,
    'ally_magma-empire_sapper': 36, 'ally_magma-empire_fire-bomber': 36,
    'ally_magma-empire_magma-beast': 50,
    'hero_iron-crown_cleric': 67, 'hero_iron-crown_lancer': 71,
    'hero_iron-crown_gunner': 67, 'hero_iron-crown_commander': 69,
    'hero_wild-clan_blood-chief': 69, 'hero_wild-clan_wolf-mother': 67,
    'hero_wild-clan_prophet-shaman': 67, 'hero_wild-clan_beastlord': 75,
    'hero_bone-legion_bone-lord': 69, 'hero_bone-legion_lich': 67,
    'hero_bone-legion_banshee-queen': 69, 'hero_bone-legion_death-prince': 73,
    'hero_wildwood_wood-warden': 69, 'hero_wildwood_wind-runner': 67,
    'hero_wildwood_arch-druid': 67, 'hero_wildwood_ancient-one': 76,
    'hero_magma-empire_forge-prince': 69, 'hero_magma-empire_musket-captain': 67,
    'hero_magma-empire_flame-priest': 67, 'hero_magma-empire_siege-lord': 75,
};

export function displayHeightForKey(key) {
    return HEIGHT[key] || (String(key).startsWith('hero_') ? 68 : 36);
}

export function boneIdForPart(bone) {
    return bone === 'cloth' ? 'torso' : bone;
}

export function buildRigDefFromBindings(key, entry, state, options = {}) {
    const bindings = (state.bindings || []).filter(b => b.box && b.bone);
    const bones = state.bones && state.bones.length ? state.bones : DEFAULT_BONES.slice();
    const root = bones.find(b => b.id === 'root');
    const foot = state.foot || (root ? [root.x, root.y] : [128, 234]);
    const contentHeight = state.contentHeight || Math.max(120, foot[1] - 20);
    const parts = bindings
        .slice()
        .sort((a, b) => (a.z || 0) - (b.z || 0))
        .map((b, i) => ({
            id: b.id || `p${i}`,
            bone: boneIdForPart(b.bone),
            box: b.box.slice(0, 4),
            at: b.at && b.at.length === 2 ? b.at.slice() : [128, 128],
        }));
    const def = {
        atlas: entry.atlas,
        size: [RIG_SPACE, RIG_SPACE],
        foot: foot.slice(),
        height: state.height || displayHeightForKey(key),
        contentHeight,
        attackStyle: state.attackStyle || attackStyleForKey(key),
        bones,
        parts,
    };
    if (state.animationMode === 'sprite') def.animationMode = 'sprite';
    const partScale = state.atlasPartScale > 0 ? state.atlasPartScale : options.atlasPartScale;
    if (partScale != null && Number.isFinite(partScale) && partScale > 0 && partScale !== 1) {
        def.atlasPartScale = partScale;
    }
    return def;
}