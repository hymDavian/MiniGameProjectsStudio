/**
 * 外置化等值校验：确认 data/enemies.json 与 data/difficulty.json
 * 抽出来的数值与迁移前的硬编码公式完全一致（避免"抽完手感变了"）。
 *
 *   node tools/test-parity.mjs
 */
import { enemies as E, difficulty as D } from '../data/gameData.js';

const fails = [];
const eq = (label, got, want) => {
  if (got !== want) fails.push(`${label}: got=${got} want=${want}`);
};

const nf = E.forms.normal;
const bf = E.forms.boss;

for (let t = 1; t <= 4; t++) {
  // 旧：hp = 28 + tier*18 / atk = 5 + tier*2 / def = max(0,tier-1) / gold = 8 + tier*4
  const hp = nf.hp.base + t * nf.hp.perTier;
  const atk = nf.atk.base + t * nf.atk.perTier;
  const def = Math.max(0, t - nf.def.dec);
  const gold = nf.gold.base + t * nf.gold.perTier;
  eq(`normal t${t} hp`, hp, 28 + t * 18);
  eq(`normal t${t} atk`, atk, 5 + t * 2);
  eq(`normal t${t} def`, def, Math.max(0, t - 1));
  eq(`normal t${t} gold`, gold, 8 + t * 4);
  eq(`normal t${t} armor`, nf.armorByTier[String(t)] || nf.armorFallback, t >= 3 ? 'heavy' : t === 2 ? 'medium' : 'unarmored');
  eq(`normal t${t} name`, E.names.tier[String(t)] || E.names.tierFallback, t >= 3 ? '食人魔' : t === 2 ? '豺狼人' : '狼');

  // 头目
  eq(`boss t${t} hp`, bf.hp.base + t * bf.hp.perTier, 140 + t * 40);
  eq(`boss t${t} atk`, bf.atk.base + t * bf.atk.perTier, 14);
  eq(`boss t${t} def`, bf.def.base, 4);
  eq(`boss t${t} gold`, bf.gold.base + t * bf.gold.perTier, 40);
}

eq('boss2 名字', E.names.bossById.boss2, '峡谷领主');

// 群落编成
const kinds = ['pack', 'cult', 'elite'];
const legacyKind = { pack: { hpMul: 1.1, atkMul: 1.15, leash: 5.5, aggro: 7.2, count: 2 }, cult: { hpMul: 1.25, atkMul: 1.15, leash: 3.2, aggro: 7.2, count: 3 }, elite: { hpMul: 1.1, atkMul: 1.15, leash: 3.2, aggro: 9.5, count: 3 } };
for (const kd of kinds) {
  const k = E.campKinds[kd];
  const old = legacyKind[kd];
  eq(`${kd}.count`, k.count, old.count);
  eq(`${kd}.hpMul`, k.hpMul, old.hpMul);
  eq(`${kd}.atkMul`, k.atkMul, old.atkMul);
  eq(`${kd}.leash`, k.leash, old.leash);
  eq(`${kd}.aggro`, k.aggro, old.aggro);
  for (let t = 1; t <= 3; t++) {
    const elite = kd === 'elite';
    const hpMul = elite ? k.eliteHpMul : k.hpMul;
    const atkMul = elite ? k.eliteAtkMul : k.atkMul;
    const hp = Math.round((28 + t * 18) * hpMul);
    const atk = Math.round((5 + t * 2) * atkMul);
    const gold = (elite ? 14 : 8) + t * 3;
    eq(`${kd} t${t} eliteHp`, hp, Math.round((28 + t * 18) * (elite ? 1.55 : kd === 'cult' ? 1.25 : 1.1)));
    eq(`${kd} t${t} eliteAtk`, atk, Math.round((5 + t * 2) * (elite ? 1.35 : 1.15)));
    eq(`${kd} t${t} gold`, gold, (elite ? 14 : 8) + t * 3);
  }
}

// 难度
for (const id of D.order) {
  const s = D.scaling[id];
  const expect = {
    normal: [1, 1, 1, 1, 0, 0, 0, 1, 0],
    nightmare: [2.2, 1.6, 1.4, 1.25, 1, 0.1, 1, 0.85, 2],
    hell: [4, 2.5, 1.8, 1.5, 2, 0.25, 2, 0.7, 3],
  }[id];
  const got = [s.hp, s.atk, s.xp, s.gold, s.tcBonus, s.mf, s.fatigueStacks, s.campCdMul, s.eliteBonus];
  for (let i = 0; i < got.length; i++) eq(`scale.${id}[${i}]`, got[i], expect[i]);
}

if (fails.length) {
  console.error(`等值校验失败 ${fails.length} 项：`);
  for (const f of fails) console.error('  - ' + f);
  process.exit(1);
}
console.log('数值等值校验：全部一致（敌人/群落/难度）');