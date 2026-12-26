const lane = (squad, dir) => ({ squad, dir });
export const MAGMA_EMPIRE_TACTICS = [
    { id: 1, opening: '矿道', hint: '工兵跟紧迫击炮组。', waves: [{ name: '试探', brief: '正面。', lanes: [lane('keep', 'center')] }] },
    { id: 2, opening: '补给线', hint: '占矿后补兵营。', waves: [{ name: '反扑', brief: '矿道。', lanes: [lane('flank-mine', 'north'), lane('keep', 'center')] }] },
    { id: 3, opening: '烟幕', hint: '火枪手掩护工兵布雷。', waves: [{ name: '夜袭', brief: '林缘。', lanes: [lane('keep', 'center')] }] },
    { id: 4, opening: '阵地', hint: '铁锤步兵守线。', waves: [{ name: '北压', brief: '北线。', lanes: [lane('keep', 'north')] }, { name: '南压', brief: '南线。', lanes: [lane('keep', 'south')] }] },
    { id: 5, opening: '火力', hint: '攻城坦克拆前哨。', waves: [{ name: '牵制', brief: '正面。', lanes: [lane('keep', 'center')] }, { name: '炮击', brief: '分矿。', lanes: [lane('flank-mine', 'north')] }] },
    { id: 6, opening: '守城', hint: '末波多线同时要工兵修理。', waves: [{ name: '前锋', brief: '推进。', lanes: [lane('keep', 'center')] }, { name: '合围', brief: '王城。', lanes: [lane('keep', 'center'), lane('flank-pass', 'center')] }] },
];