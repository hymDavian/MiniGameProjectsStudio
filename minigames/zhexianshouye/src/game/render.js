import {
  BATTLE_HERO_SIZE,
  DESIGN_H,
  DESIGN_W,
  ENEMIES,
  GATE,
  HEROES,
  STAMINA_MAX,
  TOWN,
  WORK_SLOTS,
  WORKS,
} from './config.js';
import { ART_KEYS, drawArt, drawBackdrop, artImage, artContent } from './art.js';
import { lineupMarks } from './sim.js';
import { gateCap } from './stats.js';

const fontCache = new Map();
function fontFor(size) {
  let f = fontCache.get(size);
  if (!f) { f = `700 ${size}px sans-serif`; fontCache.set(size, f); }
  return f;
}

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function glyph(ctx, text, x, y, size, color) {
  ctx.fillStyle = color;
  ctx.font = fontFor(size);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

function drawHpBar(ctx, x, y, hp, maxHp, opts = {}) {
  if (hp == null || maxHp == null) return;
  const w = opts.w || 34;
  const h = opts.h || 6;
  const ratio = Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));
  const left = x - w / 2;
  const fill = opts.enemy
    ? (ratio < 0.35 ? '#e15a4a' : '#d9894a')
    : (ratio < 0.35 ? '#e0b04a' : '#6dce7a');
  ctx.fillStyle = 'rgba(8, 10, 16, 0.82)';
  ctx.fillRect(left - 1.5, y - 1.5, w + 3, h + 3);
  ctx.fillStyle = '#1a2030';
  ctx.fillRect(left, y, w, h);
  if (ratio > 0) {
    ctx.fillStyle = fill;
    ctx.fillRect(left, y, Math.max(h, w * ratio), h);
  }
}

function person(ctx, x, y, color, mark, hp, maxHp, faded) {
  ctx.save();
  ctx.globalAlpha = faded ? 0.35 : 1;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(x, y + 16, 11, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = color;
  roundRect(ctx, x - 11, y - 8, 22, 22, 7);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y - 16, 8, 0, Math.PI * 2);
  ctx.fill();
  glyph(ctx, mark, x, y + 3, 12, '#1b140c');
  ctx.restore();
  if (hp != null && maxHp != null) drawHpBar(ctx, x, y - 30, hp, maxHp, { w: 28 });
}

function drawHeroSprite(ctx, id, x, y, opts = {}) {
  const size = opts.size || 56;
  const bob = opts.bob || 0;
  const key = opts.down ? ART_KEYS.down(id) : ART_KEYS.hero(id);
  if (opts.shadow !== false) {
    ctx.save();
    ctx.fillStyle = 'rgba(20, 28, 16, 0.28)';
    ctx.beginPath();
    ctx.ellipse(x, y + 2, size * 0.28, size * 0.08, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const img = artImage(key);
  const tall = img && img.naturalHeight > img.naturalWidth * 1.15;
  let drawn = false;
  let barY = y + bob - size * 0.78;
  if (tall && img) {
    const box = artContent(key) || { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight };
    const targetH = size * 0.56;
    const fit = targetH / Math.max(1, box.h);
    const dw = img.naturalWidth * fit;
    const dh = img.naturalHeight * fit;
    const contentBottom = (box.y + box.h) * fit;
    const contentCx = (box.x + box.w / 2) * fit;
    const ground = y + bob - size * 0.2;
    const cx = x - contentCx + dw / 2;
    const cy = ground + (dh - contentBottom);
    drawn = drawArt(ctx, key, cx, cy, dw, dh, { alpha: opts.alpha ?? 1, rot: opts.rot || 0 });
    barY = cy - dh + box.y * fit - 8;
  } else {
    drawn = drawArt(ctx, key, x, y + bob, size, size, { alpha: opts.alpha ?? 1, rot: opts.rot || 0 });
  }
  if (!drawn) {
    const spec = HEROES[id];
    person(ctx, x, y, opts.down ? '#8d8478' : spec.color, spec.glyph, opts.hp, opts.maxHp, opts.alpha < 1);
  } else if (opts.hp != null && opts.maxHp != null && !opts.down) {
    drawHpBar(ctx, x, barY, opts.hp, opts.maxHp, { w: Math.max(28, size * 0.62) });
  }
  if (opts.levelLabel != null) glyph(ctx, String(opts.levelLabel), x, y + 12, 12, '#fff6d8');
}

function drawEnemySprite(ctx, kind, x, y, hp, maxHp) {
  const spec = ENEMIES[kind];
  const size = spec.boss || kind === 'king' ? 72 : kind === 'giant' || kind === 'tauren' || kind === 'abom' || kind === 'treant' ? 56 : 42;
  const img = artImage(ART_KEYS.enemy(kind));
  const tall = img && img.naturalHeight > img.naturalWidth * 1.15;
  const dw = tall ? size * 0.78 : size;
  const dh = tall ? size * 1.12 : size;
  const drawn = drawArt(ctx, ART_KEYS.enemy(kind), x, y, dw, dh);
  if (!drawn) {
    ctx.fillStyle = spec.color;
    ctx.beginPath();
    ctx.arc(x, y, spec.radius, 0, Math.PI * 2);
    ctx.fill();
    glyph(ctx, spec.glyph, x, y + 3, 12, '#1b140c');
    drawHpBar(ctx, x, y - spec.radius - 10, hp, maxHp, { w: Math.max(28, spec.radius * 2.2), enemy: true });
    return;
  }
  drawHpBar(ctx, x, y - size * 0.82, hp, maxHp, { w: Math.max(28, size * 0.58), enemy: true });
}

const GATE_DRAW_H = 132;
const GATE_DROP = 26;
const WALL_H = 46;

function drawWallSegment(ctx, x0, x1, top, bottom) {
  if (x1 - x0 < 4) return;
  const h = bottom - top;
  // 墙体
  const grad = ctx.createLinearGradient(0, top, 0, bottom);
  grad.addColorStop(0, '#f0d3a6');
  grad.addColorStop(0.55, '#dfbd8c');
  grad.addColorStop(1, '#bd9566');
  ctx.fillStyle = grad;
  ctx.fillRect(x0, top, x1 - x0, h);
  // 砖缝
  ctx.strokeStyle = 'rgba(122, 80, 48, 0.45)';
  ctx.lineWidth = 1;
  const rows = 3;
  const rowH = h / rows;
  for (let r = 1; r < rows; r += 1) {
    const y = top + r * rowH;
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.lineTo(x1, y);
    ctx.stroke();
  }
  for (let r = 0; r < rows; r += 1) {
    const y0 = top + r * rowH;
    const offset = (r % 2) * 15;
    for (let x = x0 + offset; x < x1; x += 30) {
      ctx.beginPath();
      ctx.moveTo(x, y0 + 1);
      ctx.lineTo(x, y0 + rowH - 1);
      ctx.stroke();
    }
  }
  // 顶部垛口
  const merlonW = 18;
  const merlonH = 11;
  for (let x = x0 + 4; x + merlonW <= x1 - 2; x += 30) {
    ctx.fillStyle = '#eccb9c';
    ctx.strokeStyle = '#7a5236';
    ctx.lineWidth = 1.2;
    roundRect(ctx, x, top - merlonH, merlonW, merlonH + 3, 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 244, 220, 0.45)';
    ctx.fillRect(x + 2, top - merlonH + 2, merlonW - 4, 2);
  }
  // 压顶线
  ctx.strokeStyle = '#7a5236';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x0, top);
  ctx.lineTo(x1, top);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 240, 214, 0.35)';
  ctx.fillRect(x0, top + 1, x1 - x0, 2);
}

/** 城门两侧的城墙：左右一直铺到屏幕边缘，中间给城门塔楼留出接口。 */
function drawWallWings(ctx, baseY, gapLeft, gapRight) {
  const top = baseY - WALL_H;
  const bottom = baseY + 12;
  ctx.save();
  // 墙脚阴影
  ctx.fillStyle = 'rgba(20, 16, 12, 0.28)';
  ctx.beginPath();
  ctx.ellipse(DESIGN_W / 2, bottom - 2, DESIGN_W / 2 + 20, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  drawWallSegment(ctx, 0, Math.max(0, gapLeft), top, bottom);
  drawWallSegment(ctx, Math.min(DESIGN_W, gapRight), DESIGN_W, top, bottom);
  ctx.restore();
}

function drawGate(ctx, x, y, hp, maxHp) {
  const hurt = maxHp != null && hp != null && hp / Math.max(1, maxHp) < 0.4;
  const key = hurt ? ART_KEYS.gateHurt : ART_KEYS.gate;
  const baseY = y + 18;
  const gateBottom = baseY + GATE_DROP;
  const img = artImage(key);
  const box = img ? (artContent(key) || { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight }) : null;
  const dw = box ? box.w * (GATE_DRAW_H / Math.max(1, box.h)) : 130;
  drawWallWings(ctx, baseY, x - dw * 0.38, x + dw * 0.38);
  let drawn = false;
  if (img && box) {
    // 城门脚下阴影，落在城墙下方的地面上
    ctx.save();
    ctx.fillStyle = 'rgba(20, 16, 12, 0.3)';
    ctx.beginPath();
    ctx.ellipse(x, gateBottom - 6, dw * 0.4, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // 按有效像素裁掉原图四周留白，并向下压到城墙前的地面，避免像悬浮在墙上。
    ctx.drawImage(img, box.x, box.y, box.w, box.h, x - dw / 2, gateBottom - GATE_DRAW_H, dw, GATE_DRAW_H);
    drawn = true;
  }
  if (!drawn) {
    ctx.fillStyle = '#6e6254';
    ctx.fillRect(x - 78, y - 28, 22, 58);
    ctx.fillRect(x + 56, y - 28, 22, 58);
    ctx.fillStyle = '#8a7968';
    ctx.beginPath();
    ctx.moveTo(x - 84, y - 28);
    ctx.lineTo(x - 46, y - 46);
    ctx.lineTo(x - 46, y - 28);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + 84, y - 28);
    ctx.lineTo(x + 46, y - 46);
    ctx.lineTo(x + 46, y - 28);
    ctx.fill();
    ctx.fillStyle = '#3c4654';
    roundRect(ctx, x - 46, y - 18, 92, 40, 8);
    ctx.fill();
    ctx.fillStyle = '#241910';
    ctx.beginPath();
    ctx.moveTo(x - 28, y + 22);
    ctx.lineTo(x - 28, y - 4);
    ctx.quadraticCurveTo(x, y - 28, x + 28, y - 4);
    ctx.lineTo(x + 28, y + 22);
    ctx.fill();
  }
  if (hp != null && maxHp != null) {
    const barY = drawn ? gateBottom - GATE_DRAW_H - 8 : y - 52;
    drawHpBar(ctx, x, barY, hp, maxHp, { w: 72, h: 7 });
  }
}

function drawWork(ctx, slot, work, y) {
  const x = slot.x;
  ctx.save();
  ctx.translate(x, y);
  if (!work) {
    if (!drawArt(ctx, ART_KEYS.workSlot, 0, 12, 44, 44, { anchor: 'center' })) {
      ctx.strokeStyle = 'rgba(244,247,255,0.35)';
      ctx.setLineDash([3, 3]);
      ctx.strokeRect(-20, -20, 40, 40);
      glyph(ctx, '+', 0, 1, 18, 'rgba(244,247,255,0.45)');
    }
    ctx.restore();
    return;
  }
  const spec = WORKS[work.kind];
  const key = ART_KEYS.work(work.kind, work.level || 1, work.broken);
  const ok = drawArt(ctx, key, 0, 14, 64, 64, { anchor: 'center', alpha: work.broken ? 0.75 : 1 });
  if (!ok) {
    ctx.fillStyle = work.broken ? '#5c564e' : '#c4b092';
    if (work.kind === 'barricade') {
      ctx.strokeStyle = '#6b5340';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-16, -12);
      ctx.lineTo(16, 12);
      ctx.moveTo(16, -12);
      ctx.lineTo(-16, 12);
      ctx.stroke();
    } else if (work.kind === 'arrow') {
      roundRect(ctx, -12, -16, 24, 28, 4);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
    }
    glyph(ctx, spec.glyph, 0, 18, 11, '#f4f7ff');
  }
  if (work.kind === 'barricade' && !work.broken) {
    drawHpBar(ctx, 0, -32, work.hp, work.maxHp || work.hp, { w: 46, h: 6 });
  }
  ctx.restore();
}

function hudChip(ctx, x, y, w, text, iconKey) {
  const h = 28;
  ctx.save();
  ctx.fillStyle = 'rgba(12, 16, 26, 0.86)';
  roundRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = '#e2c27a';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 14);
  ctx.stroke();
  let textX = x + w / 2;
  if (iconKey && artImage(iconKey)) {
    ctx.fillStyle = 'rgba(255, 214, 120, 0.16)';
    ctx.beginPath();
    ctx.arc(x + 16, y + h / 2, 11, 0, Math.PI * 2);
    ctx.fill();
    drawArt(ctx, iconKey, x + 16, y + h / 2, 20, 20, { anchor: 'center' });
    textX = x + 30 + (w - 34) / 2;
  }
  glyph(ctx, text, textX, y + h / 2, 13, '#fff6d8');
  ctx.restore();
}

const labelWidth = new Map();
function hudRow(ctx, items) {
  let x = DESIGN_W - 8;
  ctx.font = fontFor(13);
  for (let i = items.length - 1; i >= 0; i -= 1) {
    const item = items[i];
    const label = item.label ? `${item.label} ${item.text}` : item.text;
    let measured = labelWidth.get(label);
    if (measured == null) {
      if (labelWidth.size > 240) labelWidth.clear();
      measured = ctx.measureText(label).width;
      labelWidth.set(label, measured);
    }
    const w = Math.max(76, Math.ceil(measured) + (item.icon ? 42 : 18));
    x -= w;
    hudChip(ctx, x, 8, w, label, item.icon);
    x -= 6;
  }
}

const hudTown = [
  { label: '币', text: '', icon: ART_KEYS.res.coin },
  { label: '牙', text: '', icon: ART_KEYS.res.tooth },
];
const hudField = [
  { label: '木', text: '', icon: ART_KEYS.res.wood },
  { label: '粮', text: '', icon: ART_KEYS.res.food },
  { label: '金', text: '', icon: ART_KEYS.res.gold },
];

function showName(unit, units) {
  for (const other of units) {
    if (other === unit) continue;
    if (other.y > unit.y && Math.hypot(other.x - unit.x, other.y - unit.y) < 38) return false;
  }
  return true;
}

function chapterId(battle) {
  if (!battle?.stageId) return 1;
  return Number(String(battle.stageId).split('-')[0]) || 1;
}

function fieldBgKey(battle) {
  const chapter = chapterId(battle);
  return ART_KEYS.mood[chapter] || ART_KEYS.fieldNight;
}

function paintTown(ctx, view, account, battle) {
  ctx.fillStyle = '#d7e4b4';
  ctx.fillRect(0, 0, DESIGN_W, 380);
  if (!drawBackdrop(ctx, view, ART_KEYS.townDawn, 0, 0, DESIGN_W, 380, 'cover', 'bottom', 1.22)) {
    const sky = ctx.createLinearGradient(0, 0, 0, 380);
    sky.addColorStop(0, '#f0b07a');
    sky.addColorStop(0.55, '#e7d7c4');
    sky.addColorStop(1, '#8ea0b8');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, DESIGN_W, 380);
    ctx.fillStyle = '#6d8a62';
    ctx.beginPath();
    ctx.moveTo(0, 168);
    ctx.lineTo(DESIGN_W, 150);
    ctx.lineTo(DESIGN_W, 380);
    ctx.lineTo(0, 380);
    ctx.fill();
  }

  const gateHp = battle ? Math.ceil(battle.gate) : gateCap(account, false);
  drawGate(ctx, 195, TOWN.gateY, gateHp, battle ? battle.gateMax : gateHp);

  const ids = battle ? battle.deploy : account.deployed;
  for (const mark of lineupMarks(ids)) {
    if (!mark.id) {
      if (!drawArt(ctx, ART_KEYS.slotEmpty, mark.x, mark.y + 8, 36, 36, { anchor: 'center', alpha: 0.55 })) {
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.setLineDash([3, 4]);
        ctx.beginPath();
        ctx.arc(mark.x, mark.y, 16, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      continue;
    }
    const level = battle ? (battle.levels[mark.id] || 1) : (account.train?.[mark.id]?.level || 0);
    drawHeroSprite(ctx, mark.id, mark.x, mark.y + 10, {
      size: 58,
      levelLabel: `${level}`,
    });
    ctx.fillStyle = 'rgba(120, 24, 24, 0.9)';
    ctx.beginPath();
    ctx.arc(mark.x + 18, mark.y - 16, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff6ee';
    ctx.font = '16px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('×', mark.x + 18, mark.y - 15);
  }

  if (battle) {
    battle.buildings.forEach((work, index) => drawWork(ctx, WORK_SLOTS[index], work, TOWN.workY));
    glyph(ctx, String(battle.nightIndex + 1), 28, 28, 22, '#1a1208');
    hudField[0].text = `${battle.wood}`;
    hudField[1].text = `${battle.food}`;
    hudField[2].text = `${battle.gold}`;
    hudRow(ctx, hudField);
  } else {
    const lit = account.stamina || 0;
    ctx.save();
    ctx.fillStyle = 'rgba(12, 16, 26, 0.72)';
    roundRect(ctx, 148, TOWN.lampY - 22, 94, 16, 8);
    ctx.fill();
    ctx.restore();
    glyph(ctx, `夜巡令 ${lit}/${STAMINA_MAX}`, 195, TOWN.lampY - 14, 11, lit > 0 ? '#fff6d8' : '#ffb4b4');
    const lampTotal = 5;
    const litLamps = Math.ceil((lit / STAMINA_MAX) * lampTotal);
    for (let i = 0; i < lampTotal; i += 1) {
      const key = i < litLamps ? ART_KEYS.lampOn : ART_KEYS.lampOff;
      if (!drawArt(ctx, key, 155 + i * 20, TOWN.lampY + 6, 18, 18, { anchor: 'center' })) {
        ctx.beginPath();
        ctx.arc(155 + i * 20, TOWN.lampY, 6, 0, Math.PI * 2);
        ctx.fillStyle = i < lit ? '#f0c36a' : '#3a4254';
        ctx.fill();
      }
    }
    hudTown[0].text = `${account.bank}`;
    hudTown[1].text = `${account.teeth}`;
    hudRow(ctx, hudTown);
  }
  ctx.fillStyle = '#10151f';
  ctx.fillRect(0, 380, DESIGN_W, DESIGN_H - 380);
}

function paintFx(ctx, battle) {
  for (const spark of battle.fx) {
    const maxLife = spark.kind === 'impact' ? 0.22 : 0.16;
    const life = Math.max(0, spark.life / maxLife);
    if (spark.kind === 'impact') {
      const r = 6 + (1 - life) * 18;
      ctx.globalAlpha = life;
      ctx.strokeStyle = spark.color || '#fff6d8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(spark.x, spark.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = `${spark.color || '#fff6d8'}55`;
      ctx.beginPath();
      ctx.arc(spark.x, spark.y, r * 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      continue;
    }
    ctx.globalAlpha = life;
    const mx = (spark.x + spark.tx) / 2;
    const my = (spark.y + spark.ty) / 2;
    const kind = spark.kind || 'hit';
    const key = ART_KEYS.fx[kind] || ART_KEYS.fx.hit;
    if (!drawArt(ctx, key, mx, my, 36, 36, { anchor: 'center', alpha: life })) {
      ctx.strokeStyle = '#f7f3ea';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(spark.x, spark.y);
      ctx.lineTo(spark.tx, spark.ty);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}

const PROJECTILE_STYLE = {
  arrow: { color: '#d7ecff', tail: 'rgba(160,210,255,0.5)', size: 7 },
  bolt: { color: '#f0d0a0', tail: 'rgba(240,180,110,0.5)', size: 9 },
  orb: { color: '#f0a8c4', tail: 'rgba(240,168,196,0.45)', size: 8 },
  acid: { color: '#9bd87a', tail: 'rgba(155,216,122,0.45)', size: 8 },
  heal: { color: '#9be7b8', tail: 'rgba(155,231,184,0.45)', size: 8 },
  spear: { color: '#e8e0c0', tail: 'rgba(232,224,192,0.5)', size: 9 },
};

function paintProjectiles(ctx, battle) {
  for (const p of battle.projectiles || []) {
    const style = PROJECTILE_STYLE[p.kind] || PROJECTILE_STYLE.arrow;
    const ang = Math.atan2(p.ty - p.y, p.tx - p.x);
    // 拖尾
    ctx.strokeStyle = style.tail;
    ctx.lineWidth = p.kind === 'bolt' || p.kind === 'spear' ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(p.x - Math.cos(ang) * 14, p.y - Math.sin(ang) * 14);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(ang);
    if (p.kind === 'orb' || p.kind === 'acid' || p.kind === 'heal') {
      ctx.fillStyle = style.color;
      ctx.beginPath();
      ctx.arc(0, 0, style.size * 0.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.beginPath();
      ctx.arc(-1.5, -1.5, style.size * 0.25, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = style.color;
      ctx.fillRect(-style.size, -1.2, style.size * 1.4, 2.4);
      ctx.beginPath();
      ctx.moveTo(style.size, 0);
      ctx.lineTo(style.size - 5, -3.2);
      ctx.lineTo(style.size - 5, 3.2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

const unitBuf = [];
const unitSorted = [];
const byUnitY = (a, b) => a.y - b.y;

function paintField(ctx, view, battle) {
  const bg = fieldBgKey(battle);
  if (battle.phase === 'night' && battle.nightTime < 0.7) {
    drawBackdrop(ctx, view, ART_KEYS.townDawn, 0, 0, DESIGN_W, DESIGN_H, 'cover');
    ctx.globalAlpha = Math.min(1, battle.nightTime / 0.7);
  }
  if (!drawBackdrop(ctx, view, bg, 0, 0, DESIGN_W, DESIGN_H, 'cover')) {
    if (!drawBackdrop(ctx, view, ART_KEYS.fieldNight, 0, 0, DESIGN_W, DESIGN_H, 'cover')) {
      const sky = ctx.createLinearGradient(0, 0, 0, DESIGN_H);
      sky.addColorStop(0, '#12182a');
      sky.addColorStop(0.45, '#1a2436');
      sky.addColorStop(1, '#10140f');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, DESIGN_W, DESIGN_H);
      ctx.fillStyle = '#243028';
      ctx.fillRect(0, 150, DESIGN_W, 520);
    }
  }
  ctx.globalAlpha = 1;

  drawGate(ctx, GATE.x, GATE.y, Math.ceil(Math.max(0, battle.gate)), battle.gateMax);
  battle.buildings.forEach((work, index) => drawWork(ctx, WORK_SLOTS[index], work, WORK_SLOTS[index].y));
  paintFx(ctx, battle);

  const t = performance.now() / 1000;
  const units = unitBuf;
  let unitCount = 0;
  const pushUnit = (kind, x, y, ref) => {
    const slot = units[unitCount] || (units[unitCount] = { kind: '', x: 0, y: 0, ref: null });
    slot.kind = kind;
    slot.x = x;
    slot.y = y;
    slot.ref = ref;
    unitCount += 1;
  };
  for (const enemy of battle.enemies) {
    if (enemy.hp <= 0) continue;
    pushUnit('enemy', enemy.x, enemy.y, enemy);
  }
  for (const hero of battle.heroes) {
    if (hero.status === 'recover') continue;
    const x = hero.status === 'carried' && battle.medic ? battle.medic.x : hero.x;
    const y = hero.status === 'carried' && battle.medic ? battle.medic.y - 16 : hero.y;
    pushUnit('hero', x, y, hero);
  }
  if (battle.medic) pushUnit('medic', battle.medic.x, battle.medic.y, battle.medic);
  for (let i = 0; i < unitCount; i += 1) unitSorted[i] = units[i];
  unitSorted.length = unitCount;
  unitSorted.sort(byUnitY);

  for (const unit of unitSorted) {
    if (unit.kind === 'enemy') {
      const spec = ENEMIES[unit.ref.kind];
      drawEnemySprite(ctx, unit.ref.kind, unit.x, unit.y, unit.ref.hp, unit.ref.maxHp);
      if (showName(unit, unitSorted)) glyph(ctx, spec.name, unit.x, unit.y + 18, 12, '#f4f7ff');
    } else if (unit.kind === 'medic') {
      const carry = battle.heroes.some((hero) => hero.status === 'carried');
      const key = carry ? ART_KEYS.medicCarry : ART_KEYS.medic;
      if (!drawArt(ctx, key, unit.x, unit.y + 4, 48, 48)) {
        person(ctx, unit.x, unit.y, '#f4efe4', '卫', null, null, false);
      }
      if (showName(unit, unitSorted)) glyph(ctx, '城卫', unit.x, unit.y - 30, 12, '#f4f7ff');
    } else {
      const hero = unit.ref;
      const spec = HEROES[hero.id];
      const down = hero.status === 'down' || hero.status === 'carried';
      const idle = hero.status === 'idle' || hero.status === 'fight' || hero.status === 'walk';
      const bob = idle && !down ? Math.sin(t * 4 + hero.x * 0.05) * 1.5 : 0;
      drawHeroSprite(ctx, hero.id, unit.x, unit.y, {
        size: BATTLE_HERO_SIZE,
        down,
        bob,
        hp: down ? null : hero.hp,
        maxHp: down ? null : hero.maxHp,
        rot: hero.status === 'down' ? 0 : 0,
      });
      if (showName(unit, unitSorted)) {
        const tag = hero.status === 'down' ? '倒下' : hero.status === 'carried' ? '扶回' : spec.name;
        glyph(ctx, tag, unit.x, unit.y - (down ? 42 : BATTLE_HERO_SIZE + 8), 12, '#f4f7ff');
      }
    }
  }

  paintProjectiles(ctx, battle);

  let recovering = '';
  for (const hero of battle.heroes) {
    if (hero.status === 'recover') recovering += HEROES[hero.id].glyph;
  }
  if (recovering) glyph(ctx, recovering, GATE.x, GATE.y + 8, 12, '#d6ecff');

  const shown = battle.phase === 'result' && battle.result === 'win' ? battle.cleared : battle.nightIndex + 1;
  glyph(ctx, String(shown), 28, 28, 22, '#f4f7ff');
  hudField[0].text = `${battle.wood}`;
  hudField[1].text = `${battle.food}`;
  hudField[2].text = `${battle.gold}`;
  hudRow(ctx, hudField);
}

function paintFloats(ctx, battle) {
  if (!battle || !battle.floats || !battle.floats.length) return;
  // 所有飘字都是 13px 居中：字体态设一次，循环里只改颜色与透明度。
  ctx.font = fontFor(13);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const spark of battle.floats) {
    ctx.globalAlpha = Math.max(0, Math.min(1, spark.life));
    ctx.fillStyle = spark.color || '#fff6d8';
    ctx.fillText(spark.text, spark.x, spark.y);
    ctx.globalAlpha = 1;
  }
}

export function paint(ctx, view, screen, account, battle) {
  const { width, height, dpr, scale, ox, oy } = view;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#05060c';
  ctx.fillRect(0, 0, width, height);
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, ox * dpr, oy * dpr);
  const field = battle && (battle.phase === 'night' || battle.phase === 'result');
  if (field) paintField(ctx, view, battle);
  else paintTown(ctx, view, account, screen === 'battle' ? battle : null);
  if (battle) paintFloats(ctx, battle);
}

export function hitTargets(screen, account, battle) {
  const list = [];
  const town = screen === 'camp' || (battle && battle.phase === 'dawn');
  if (town) {
    const ids = battle && screen === 'battle' ? battle.deploy : account.deployed;
    for (const mark of lineupMarks(ids)) {
      if (mark.id) {
        list.push({
          kind: 'lineup',
          index: mark.index,
          id: mark.id,
          off: true,
          x: mark.x + 18,
          y: mark.y - 16,
          r: 16,
        });
      }
      list.push({
        kind: 'lineup',
        index: mark.index,
        id: mark.id,
        x: mark.x,
        y: mark.y,
        r: 28,
      });
    }
  }
  if (screen === 'camp') {
    list.push({ kind: 'lamps', x: 195, y: TOWN.lampY - 4, r: 36 });
    list.push({ kind: 'gate', x: 195, y: TOWN.gateY, r: 40 });
  }
  if (battle && battle.phase === 'dawn') {
    WORK_SLOTS.forEach((slot, index) => {
      list.push({ kind: 'work', index, x: slot.x, y: TOWN.workY, r: 28 });
    });
  }
  if (battle && battle.phase === 'night') {
    for (const hero of battle.heroes) {
      if (hero.status === 'recover') continue;
      const x = hero.status === 'carried' && battle.medic ? battle.medic.x : hero.x;
      const y = hero.status === 'carried' && battle.medic ? battle.medic.y : hero.y;
      list.push({ kind: 'hero', id: hero.id, x, y, r: 20 });
    }
    battle.buildings.forEach((work, index) => {
      if (!work) return;
      list.push({ kind: 'work', index, x: WORK_SLOTS[index].x, y: WORK_SLOTS[index].y, r: 28 });
    });
  }
  return list;
}
