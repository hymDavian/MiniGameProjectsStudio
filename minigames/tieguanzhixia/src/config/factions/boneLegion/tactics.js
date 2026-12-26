const lane = (squad, dir) => ({ squad, dir });
export const BONE_LEGION_TACTICS = [
    { id: 1, opening: '墓园', hint: '收尸后迅速补骷髅。', waves: [{ name: '苏醒', brief: '正面压迫。', lanes: [lane('keep', 'center')] }] },
    { id: 2, opening: '边境矿', hint: '占矿守计时。', waves: [{ name: '反扑', brief: '矿道压力。', lanes: [lane('flank-mine', 'north'), lane('keep', 'center')] }] },
    { id: 3, opening: '夜雾瘟疫', hint: '尸巫先手叠瘟疫。', waves: [{ name: '疫雾', brief: '林缘来袭。', lanes: [lane('keep', 'center')] }] },
    { id: 4, opening: '王庭援军', hint: '分路守王城。', waves: [{ name: '北援', brief: '北线。', lanes: [lane('keep', 'north')] }, { name: '南援', brief: '南线。', lanes: [lane('keep', 'south')] }] },
    { id: 5, opening: '围王庭', hint: '骨巨像拆寨。', waves: [{ name: '牵制', brief: '正面。', lanes: [lane('keep', 'center')] }, { name: '侧击', brief: '分矿。', lanes: [lane('flank-mine', 'north')] }] },
    { id: 6, opening: '联军', hint: '末波多线。', waves: [{ name: '前锋', brief: '推进。', lanes: [lane('keep', 'center')] }, { name: '合围', brief: '主攻王城。', lanes: [lane('keep', 'center'), lane('flank-pass', 'center')] }] },
];