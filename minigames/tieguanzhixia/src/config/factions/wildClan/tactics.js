const lane = (squad, dir) => ({ squad, dir });
export const WILD_CLAN_TACTICS = [
    { id: 1, opening: '氏族内战', hint: '顶线推进前哨。', waves: [{ name: '叛旗', brief: '正面压迫。', lanes: [lane('keep', 'center')] }] },
    { id: 2, opening: '猎场', hint: '占矿后守备计时。', waves: [{ name: '反扑', brief: '矿点方向压力。', lanes: [lane('flank-mine', 'north'), lane('keep', 'center')] }] },
    { id: 3, opening: '夜雾', hint: '先探路再进攻。', waves: [{ name: '伏击', brief: '林间来援。', lanes: [lane('keep', 'center')] }] },
    { id: 4, opening: '王庭讨伐', hint: '南北分路守王城。', waves: [{ name: '北线', brief: '浅滩来援。', lanes: [lane('keep', 'north')] }, { name: '南线', brief: '南线合围。', lanes: [lane('keep', 'south')] }, { name: '末波', brief: '两翼合围。', lanes: [lane('keep', 'north'), lane('keep', 'south')] }] },
    { id: 5, opening: '关隘', hint: '双线经营。', waves: [{ name: '牵制', brief: '正面。', lanes: [lane('keep', 'center')] }, { name: '侧击', brief: '矿林分路。', lanes: [lane('flank-mine', 'north'), lane('keep', 'center')] }] },
    { id: 6, opening: '结盟', hint: '末波重甲压迫。', waves: [{ name: '前锋', brief: '推进。', lanes: [lane('keep', 'center')] }, { name: '合围', brief: '分矿与王城。', lanes: [lane('flank-mine', 'north'), lane('keep', 'center')] }, { name: '决战', brief: '主攻王城。', lanes: [lane('keep', 'center'), lane('flank-pass', 'center')] }] },
];