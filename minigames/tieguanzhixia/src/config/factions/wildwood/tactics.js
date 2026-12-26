const lane = (squad, dir) => ({ squad, dir });
export const WILDWOOD_TACTICS = [
    { id: 1, opening: '林缘', hint: '隐身贴林绕侧。', waves: [{ name: '焚烧', brief: '正面压迫。', lanes: [lane('keep', 'center')] }] },
    { id: 2, opening: '月井', hint: '占矿与扎根轮换。', waves: [{ name: '抢矿', brief: '矿道压力。', lanes: [lane('flank-mine', 'north'), lane('keep', 'center')] }] },
    { id: 3, opening: '夜雾', hint: '斥候先手。', waves: [{ name: '雾袭', brief: '林缘来袭。', lanes: [lane('keep', 'center')] }] },
    { id: 4, opening: '古树', hint: '多单位扎根守线。', waves: [{ name: '北线', brief: '北线。', lanes: [lane('keep', 'north')] }, { name: '南线', brief: '南线。', lanes: [lane('keep', 'south')] }] },
    { id: 5, opening: '合围', hint: '角鹰反隐掩护推进。', waves: [{ name: '牵制', brief: '正面。', lanes: [lane('keep', 'center')] }, { name: '侧击', brief: '分矿。', lanes: [lane('flank-mine', 'north')] }] },
    { id: 6, opening: '盟约', hint: '末波多线。', waves: [{ name: '前锋', brief: '推进。', lanes: [lane('keep', 'center')] }, { name: '合围', brief: '主攻王城。', lanes: [lane('keep', 'center'), lane('flank-pass', 'center')] }] },
];