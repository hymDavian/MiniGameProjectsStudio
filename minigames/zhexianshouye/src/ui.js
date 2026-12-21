import {
  ACHIEVEMENTS,
  BATTLE_TABS,
  CAMP_TABS,
  CHAPTERS,
  DAILY_MODS,
  DAILY_SHARDS,
  ELEMENT_LABEL,
  ENEMIES,
  HEROES,
  HERO_ELEMENT,
  HERO_IDS,
  MONSTER_DEFENSE,
  NOTICES,
  RECRUIT_AD_MAX,
  RECRUIT_COST,
  RECRUIT_PITY,
  RECRUIT_TEN_COST,
  STALL_REFRESH_MAX,
  STAMINA_MAX,
  UNLOCK_SHARDS,
  WALL_MAX,
  WALL_WOOD_MAX,
  WALL_DAWN_MAX,
  WALL_FOOD_MAX,
  QUEST_NEED,
  QUEST_TEXT,
  SIGN_REWARDS,
  SKILLS,
  SLOT_NAME,
  TALENT_LINES,
  TECH,
  WORKS,
} from './game/config.js';
import { heroDamageNow, heroHpNow, sortieTarget } from './game/sim.js';
import { RARITY, ROGUE_AD_LIMIT } from './game/rogue.js';
import {
  chestState,
  featureOn,
  heroPowerLine,
  patrolPreview,
  stageOpen,
} from './game/account.js';
import {
  chapterStars,
  costText,
  dailyMod,
  dayKey,
  enhanceOffer,
  FOOD_COST,
  formatClock,
  gateCap,
  gearIcon,
  gearLabel,
  gearStatText,
  masteryOffer,
  medicOffer,
  hashString,
  skillIcon,
  skillOffer,
  skillState,
  skillText,
  stageById,
  staminaWait,
  stipendAmount,
  suggestPower,
  trainNeed,
  talentOffer,
  wallCap,
  wallCapNext,
  wallOffer,
  workBlurb,
  workCost,
} from './game/stats.js';
import { ART_KEYS, artUrl } from './game/art.js';

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function iconImg(key, className = 'ico') {
  const url = artUrl(key);
  if (!url) return null;
  const img = el('img', className);
  img.src = url;
  img.alt = '';
  img.draggable = false;
  return img;
}

function labeledIcon(key, label) {
  const wrap = el('span', 'ico-lab');
  const img = iconImg(key);
  if (img) wrap.append(img);
  wrap.append(document.createTextNode(label));
  return wrap;
}

function starText(n) {
  return `${'★'.repeat(n || 0)}${'☆'.repeat(3 - (n || 0))}`;
}

function lootLabel(item) {
  if (item.label) return item.label;
  if (item.kind === 'coin') return `夜巡币 +${item.n}`;
  if (item.kind === 'tooth') return `兽牙 +${item.n}`;
  if (item.kind === 'lamp') return `夜巡令 +${item.n}`;
  if (item.kind === 'shard') return `${item.id && HEROES[item.id] ? HEROES[item.id].name : ''}碎片 +${item.n}`;
  if (item.kind === 'gear') return item.label || '装备 +1';
  return `+${item.n || 1}`;
}

function lootIcon(item) {
  if (item.kind === 'coin') return ART_KEYS.res.coin;
  if (item.kind === 'tooth') return ART_KEYS.res.tooth;
  if (item.kind === 'lamp') return ART_KEYS.lampOn;
  if (item.kind === 'shard') return 'ui/shard';
  if (item.kind === 'gear') return item.key ? `ui/gear/${item.key}` : 'ui/gear_blade';
  if (item.kind === 'train') return item.id ? ART_KEYS.face(item.id) : ART_KEYS.res.coin;
  return ART_KEYS.res.coin;
}

function chestLootText(chapter, hard, stars) {
  if (!hard && stars === 6) return '80 夜巡币';
  if (!hard && stars === 12) return '1 兽牙和 1 碎片';
  if (!hard && stars === 15) return `${HEROES[CHAPTERS[chapter - 1].recommend].name}碎片 +3`;
  if (hard && stars === 6) return '1 兽牙';
  if (hard && stars === 12) return '120 夜巡币';
  if (hard && stars === 15) return '稀有装备';
  return '';
}

export function createUi(opts) {
  const { sheet, pop, night, speed, toast, modal, fx } = opts;
  let signature = '';
  let lastPoint = { x: window.innerWidth / 2, y: window.innerHeight / 2 };

  function spawnRipple(x, y) {
    if (!fx) return;
    const rect = fx.getBoundingClientRect();
    const dot = el('span', 'ripple');
    dot.style.left = `${x - rect.left}px`;
    dot.style.top = `${y - rect.top}px`;
    fx.append(dot);
    setTimeout(() => dot.remove(), 450);
  }

  function btn(label, className, action, data) {
    const node = el('button', className, label || null);
    node.type = 'button';
    node.addEventListener('pointerdown', (event) => {
      lastPoint = { x: event.clientX, y: event.clientY };
      node.classList.add('press');
      spawnRipple(event.clientX, event.clientY);
    });
    const release = () => node.classList.remove('press');
    node.addEventListener('pointerup', release);
    node.addEventListener('pointerleave', release);
    node.addEventListener('click', (event) => {
      event.stopPropagation();
      node.classList.remove('punch');
      void node.offsetWidth;
      node.classList.add('punch');
      opts.onAction(action, data);
    });
    return node;
  }

  function actBtn(label, className, action, data) {
    return btn(label, `${className} act`, action, data);
  }

  function row(...nodes) {
    const node = el('div', 'row');
    node.append(...nodes);
    return node;
  }

  function subHead(body, title) {
    const head = el('div', 'subhead');
    head.append(btn('返回', 'ghost back-btn', 'back'), el('strong', 'sub-title', title), el('span'));
    body.append(head);
  }

  function wornByOther(account, itemId, heroId) {
    for (const [id, worn] of Object.entries(account.gear.worn || {})) {
      if (id === heroId) continue;
      for (const slot of ['blade', 'armor', 'trinket']) {
        if (worn?.[slot]?.id === itemId) return true;
      }
    }
    return false;
  }

  function gearCopy(item) {
    const wrap = el('span', 'grow gear-copy');
    wrap.append(el('span', `rarity-${item.rarity}`, gearLabel(item)));
    wrap.append(el('span', 'gear-stat', gearStatText(item)));
    return wrap;
  }

  function gearSlot(account, session, id, slot) {
    const item = account.gear?.worn?.[id]?.[slot];
    const node = btn('', `gear-slot rarity-${item?.rarity || 'empty'}`, 'gearSlot', slot);
    const img = iconImg(item ? gearIcon(item) : `ui/gear_${slot}`, 'gear-ico');
    if (img) node.append(img);
    node.append(el('span', '', item ? (item.plus ? `+${item.plus}` : SLOT_NAME[slot]) : SLOT_NAME[slot]));
    if (item) node.append(el('span', 'gear-stat', gearStatText(item)));
    if (session.heroCard?.slot === slot) node.classList.add('pick');
    return node;
  }

  function heroCard(account, session) {
    const info = session.heroCard;
    if (!info || !account.owned.includes(info.id)) return null;
    const id = info.id;
    const mode = info.mode === 'battle' ? 'battle' : 'camp';
    const battle = session.battle;
    const line = heroPowerLine(account, id);
    const open = featureOn(account, 'gear');
    const card = el('div', `hero-card${session.cardPulse && performance.now() - session.cardPulse < 280 ? ' nudge' : ''}`);
    card.addEventListener('pointerdown', (event) => event.stopPropagation());
    const head = el('div', 'hero-head');
    const faceUrl = artUrl(ART_KEYS.face(id));
    if (faceUrl) {
      const face = el('div', 'hero-face');
      face.style.backgroundImage = `url("${faceUrl}")`;
      head.append(face);
    }
    const meta = el('div', 'grow');
    meta.append(el('strong', '', line.name));
    const heroEl = HERO_ELEMENT[id];
    if (heroEl && heroEl !== 'none') meta.append(el('p', 'muted', `元素 · ${ELEMENT_LABEL[heroEl]}`));
    meta.append(el('p', 'muted', line.role));
    head.append(meta);
    head.append(btn('关闭', 'ghost', 'cardClose'));
    card.append(head);

    const stats = el('div', 'hero-stats');
    const statMain = el('div', 'hero-stats-main');
    if (open && mode !== 'battle') {
      const train = account.train?.[id] || { level: 0, exp: 0 };
      const need = trainNeed(train.level);
      const bar = el('div', 'train-bar');
      const fill = el('i');
      fill.style.width = `${need ? Math.min(100, (train.exp / need) * 100) : 100}%`;
      bar.append(fill);
      statMain.append(el('p', '', `培养 ${train.level}${need ? ` · ${train.exp}/${need}` : ' · 满'}`));
      statMain.append(bar);
    }
    statMain.append(el('p', '', `${'★'.repeat(line.star || 0)}${'☆'.repeat(Math.max(0, 5 - (line.star || 0)))} · 碎片 ${line.shards}`));
    statMain.append(el('p', '', `血 ${line.hp} · 伤害 ${line.damage} · 间隔 ${line.interval.toFixed(2)}`));
    if (mode === 'battle' && battle) {
      statMain.append(el('p', 'muted', `本局 ${battle.levels[id] || 1} 级 · 当前血 ${heroHpNow(battle, id)} · 伤害 ${heroDamageNow(battle, id)}`));
    }

    const side = el('div', 'hero-acts');
    if (line.star < 5) side.append(actBtn(`升星 ${line.next}`, 'ghost', 'star', id));
    const list = mode === 'battle' && battle ? battle.deploy : account.deployed;
    if (list.includes(id)) side.append(actBtn('换下', 'ghost', 'deploy', { id, mode }));
    else side.append(actBtn('上场', 'primary', 'deploy', { id, mode }));
    if (mode === 'battle' && battle) {
      const level = battle.levels[id] || 1;
      if (level < 5) {
        const short = battle.food < FOOD_COST;
        side.append(actBtn(short ? `差 ${FOOD_COST - battle.food} 粮` : `分配口粮 ${FOOD_COST} 粮`, short ? 'dim' : 'primary', 'feed', id));
      }
    }
    stats.append(statMain, side);
    card.append(stats);

    const body = el('div', 'hero-card-main');
    if (open) {
      const slots = el('div', 'gear-row');
      for (const slot of ['blade', 'armor', 'trinket']) slots.append(gearSlot(account, session, id, slot));
      body.append(slots);
      if (info.slot) {
        const pane = el('div', 'gear-pane');
        const worn = account.gear.worn?.[id]?.[info.slot];
        pane.append(el('strong', '', `${SLOT_NAME[info.slot]}${worn ? ` · ${gearLabel(worn)}` : ' · 空'}`));
        if (worn) pane.append(el('p', 'gear-stat', gearStatText(worn)));
        if (worn) {
          const wornRow = el('div', 'row');
          wornRow.append(actBtn('卸下', 'ghost', 'unequip', { heroId: id, slot: info.slot }));
          const offer = enhanceOffer(worn.plus || 0);
          if (offer) wornRow.append(actBtn(`强化 ${offer.coins} 币`, 'ghost', 'enhance', worn.id));
          pane.append(wornRow);
        }
        const bag = account.gear.bag.filter((item) => item.slot === info.slot && !wornByOther(account, item.id, id));
        for (const item of bag) {
          const row = el('div', 'gear-line');
          const img = iconImg(gearIcon(item), 'gear-ico');
          if (img) row.append(img);
          row.append(gearCopy(item));
          row.append(actBtn('穿上', 'primary', 'equip', { heroId: id, itemId: item.id }));
          const offer = enhanceOffer(item.plus || 0);
          if (offer) row.append(actBtn('强化', 'ghost', 'enhance', item.id));
          row.append(actBtn('分解', 'ghost', 'salvage', item.id));
          pane.append(row);
        }
        if (!bag.length) pane.append(el('p', 'muted', '这个部位没有闲着的装备'));
        pane.append(actBtn('回到详情', 'ghost', 'gearBack'));
        body.append(pane);
      } else {
        const skill = skillState(account, id);
        for (const branch of ['a', 'b']) {
          const row = el('div', `skill-row${skill.branch === branch ? ' on' : ''}`);
          const pick = btn('', 'skill-pick', 'skillBranch', { id, branch });
          const img = iconImg(skillIcon(id, branch), 'skill-ico');
          if (img) pick.append(img);
          const text = el('span', 'grow');
          const lv = branch === 'a' ? skill.a : skill.b;
          text.append(el('strong', '', `${SKILLS[id][branch].name} ${lv}`));
          text.append(el('span', 'muted', skillText(id, branch, lv)));
          pick.append(text);
          row.append(pick);
          if (skill.branch === branch) {
            const offer = skillOffer(skill.level);
            const label = offer ? `升级 ${offer.shards} 碎片 + ${offer.coins} 夜巡币` : '满级';
            row.append(actBtn(label, offer ? 'ghost' : 'dim', 'skillUp', id));
          }
          body.append(row);
        }
      }
    }
    card.append(body);
    return card;
  }

  function avatar(id, mode, account, battle) {
    const spec = HEROES[id];
    const deployed = mode === 'battle' ? battle.deploy : account.deployed;
    const node = btn('', `avatar${deployed.includes(id) ? ' on' : ''}`, 'hero', { id, mode });
    const face = artUrl(ART_KEYS.face(id));
    if (face) {
      node.style.backgroundImage = `url("${face}")`;
      node.classList.add('has-art');
    } else {
      node.style.background = spec.color;
      node.append(el('b', '', spec.glyph));
    }
    const mark = mode === 'battle'
      ? String(battle.levels[id] || 1)
      : String(account.train?.[id]?.level || 0);
    node.append(el('i', '', mark));
    node.append(el('span', 'avatar-name', spec.name));
    if (deployed.includes(id)) {
      const off = el('span', 'tick', '×');
      off.addEventListener('pointerdown', (event) => event.stopPropagation());
      off.addEventListener('click', (event) => {
        event.stopPropagation();
        opts.onAction('undeploy', { id, mode });
      });
      node.append(off);
    }
    return node;
  }

  function lockedHeroCard(id, account) {
    const spec = HEROES[id];
    const have = account.shards[id] || 0;
    const enough = have >= UNLOCK_SHARDS;
    const node = el('div', `avatar locked${enough ? ' ready' : ''}`);
    const face = artUrl(ART_KEYS.face(id));
    if (face) {
      node.style.backgroundImage = `url("${face}")`;
      node.classList.add('has-art');
      if (!enough) node.style.filter = 'grayscale(1) brightness(0.55)';
    } else {
      node.style.background = '#3a3f4a';
      node.append(el('b', '', spec.glyph));
    }
    node.append(el('i', '', `${Math.min(have, UNLOCK_SHARDS)}/${UNLOCK_SHARDS}`));
    node.append(el('span', 'avatar-name', spec.name));
    if (enough) {
      node.append(actBtn('解锁', 'primary', 'unlockHero', { id }));
    } else {
      node.append(el('span', 'tick', '·'));
    }
    return node;
  }

  function renderMarch(body, account, session) {
    const tools = el('div', 'tools');
    const add = (label, name) => {
      const node = btn('', 'tool', 'sub', { name });
      const key = ART_KEYS.entry[name];
      node.append(labeledIcon(key, label));
      tools.append(node);
    };
    add('签到', 'sign');
    add('记事', 'notice');
    if (featureOn(account, 'codex')) add('图鉴', 'codex');
    if (featureOn(account, 'patrol')) add('巡逻', 'patrol');
    if (featureOn(account, 'daily3')) add('每日', 'daily');
    if (featureOn(account, 'stall')) add('货摊', 'stall');
    if (featureOn(account, 'daily')) add('挑战', 'challenge');
    if (featureOn(account, 'endless')) add('无尽', 'endless');
    if (session.flags.achievements) add('成就', 'achieve');
    if (session.flags.leaderboard && featureOn(account, 'endless')) {
      const node = btn('', 'tool', 'rank');
      node.append(labeledIcon(ART_KEYS.entry.rank, '排行'));
      tools.append(node);
    }
    body.append(tools);
    const pay = stipendAmount(account);
    if (!account.day.stipend) {
      const row = el('div', 'claim-row info-card');
      row.append(el('strong', 'grow', '今日军饷'), actBtn(`领 ${pay}`, 'primary', 'stipend'));
      body.append(row);
    } else if (session.flags.ads && !account.day.stipendAd) {
      const row = el('div', 'claim-row info-card');
      row.append(el('strong', 'grow', '军饷再领'), actBtn(`再领 ${pay}`, 'ghost', 'stipendAd'));
      body.append(row);
    }
    const chapter = CHAPTERS[(session.chapter || 1) - 1];
    const index = Math.max(0, Math.min(4, session.stageIndex || 0));
    const nights = chapter.nights[index];
    const id = `${chapter.id}-${index + 1}`;
    const open = stageOpen(account, id);
    const rec = account.stages[id] || {};
    const got = rec.normal || 0;
    const stage = stageById(id);
    const chapterBar = el('div', 'chapter-bar');
    const prevCh = btn('‹', 'nav-orb', 'chapter', chapter.id - 1);
    const nextCh = btn('›', 'nav-orb', 'chapter', chapter.id + 1);
    if (chapter.id <= 1) prevCh.classList.add('dim');
    if (chapter.id >= CHAPTERS.length) nextCh.classList.add('dim');
    const starsHave = chapterStars(account, chapter.id, false);
    const chestReady = [false, true].some((hard) => chestState(account, chapter.id, hard).some((box) => box.ready && !box.claimed));
    const head = el('div', 'chapter-head');
    const chest = btn('', `ghost chest-btn${chestReady ? ' ready' : ''}`, 'chest', chapter.id);
    chest.setAttribute('aria-label', '章节箱子');
    chest.title = '章节箱子';
    const chestArt = iconImg(starsHave >= 15 ? ART_KEYS.chestOpen : ART_KEYS.chestClosed, 'chest-ico');
    if (chestArt) chest.append(chestArt);
    else chest.textContent = '箱';
    head.append(el('span', 'chest-slot'), el('strong', 'chapter-title', chapter.name), chest);
    chapterBar.append(prevCh, head, nextCh);
    body.append(chapterBar);
    if (chapter.rule) body.append(el('p', 'muted center', chapter.rule));
    const pager = el('div', 'stage-pager');
    const prev = btn('‹', 'nav-orb', 'stageStep', -1);
    const next = btn('›', 'nav-orb', 'stageStep', 1);
    if (index <= 0) prev.classList.add('dim');
    if (index >= 4) next.classList.add('dim');
    const card = el('div', `stage-card${open ? '' : ' locked'}`);
    const bgKey = chapter.id > 1 ? (ART_KEYS.mood[chapter.id] || ART_KEYS.fieldNight) : ART_KEYS.townDawn;
    const bg = artUrl(bgKey);
    if (bg) {
      const banner = el('div', 'stage-banner');
      banner.style.backgroundImage = `url("${bg}")`;
      card.append(banner);
    }
    card.addEventListener('click', (event) => {
      if (event.target.closest('button')) return;
      opts.onAction(open ? 'sortie' : 'locked', open ? { id, hard: false } : null);
    });
    card.append(el('strong', 'stage-id', `${id} 关`));
    card.append(el('span', 'stage-name', `${chapter.name} · ${nights} 夜${stage.boss ? ' · 首领' : ''}`));
    if (stage.rule) card.append(el('span', 'muted', stage.rule));
    if (stage.recommend && HEROES[stage.recommend]) {
      card.append(el('span', 'muted', `推荐上阵：${HEROES[stage.recommend].name}`));
    }
    const stars = el('span', 'node-stars');
    for (let i = 0; i < 3; i += 1) {
      const star = iconImg(i < got ? ART_KEYS.starOn : ART_KEYS.starOff, 'star-ico');
      if (star) stars.append(star);
      else stars.append(document.createTextNode(i < got ? '★' : '☆'));
    }
    card.append(stars);
    if (featureOn(account, 'hard') && got >= 3) {
      card.append(el('span', 'muted', `困难 ${starText(rec.hard || 0)}`));
    } else if (featureOn(account, 'hard') && open) {
      card.append(el('span', 'muted', '普通三星后可打困难'));
    }
    card.append(el('span', 'muted', `建议战力 ${suggestPower(account)}`));
    const dots = el('div', 'stage-dots');
    for (let i = 0; i < 5; i += 1) {
      const sid = `${chapter.id}-${i + 1}`;
      dots.append(el('span', `dot${i === index ? ' on' : ''}${stageOpen(account, sid) ? '' : ' off'}`));
    }
    card.append(dots);
    if (!open) {
      card.append(el('span', 'muted', '还没打开'));
    } else if (account.stamina <= 0) {
      card.append(el('p', 'stamina-miss', '缺少夜巡令'));
      card.append(el('p', 'muted', `${formatClock(staminaWait(account, Date.now()))} 后恢复 1 点`));
      if (session.flags.ads && account.day.ads.stamina < 3) card.append(btn('看视频 +1 夜巡令', 'primary wide', 'staminaAd'));
    } else {
      card.append(el('p', 'muted', `夜巡令 ${account.stamina}/${STAMINA_MAX} · 出征消耗 1 点`));
      card.append(btn('出征', 'primary wide sortie-btn', 'sortie', { id, hard: false }));
      const extra = el('div', 'stage-extra');
      if (featureOn(account, 'hard') && got >= 3) extra.append(btn('困难', 'ghost', 'sortie', { id, hard: true }));
      if (featureOn(account, 'sweep') && got >= 3) extra.append(btn('扫荡', 'ghost', 'sweep', id));
      if (extra.childNodes.length) card.append(extra);
    }
    pager.append(prev, card, next);
    body.append(pager);
  }

  function renderHeroes(body, account, session, mode, battle) {
    if (mode === 'camp') {
      const offer = masteryOffer(account.mastery);
      const meta = el('div', 'claim-row');
      meta.append(actBtn(`修为 ${account.mastery}${offer ? ` · ${costText(offer)}` : ''}`, 'ghost', 'sub', { name: 'mastery' }));
      if (featureOn(account, 'gear')) meta.append(actBtn(`背包 ${account.gear.bag.length}/30`, 'ghost', 'sub', { name: 'bag' }));
      body.append(meta);
    }
    const grid = el('div', 'grid');
    const ids = mode === 'battle' ? battle.deploy : account.owned;
    for (const id of HERO_IDS) {
      if (!ids.includes(id)) continue;
      grid.append(avatar(id, mode, account, battle));
    }
    body.append(grid);
    if (session.swapId) body.append(el('p', 'muted center', '点上方要换下的人'));
  }

  function renderWall(body, account) {
    const cap = wallCap(account);
    const wall = wallOffer(account.wallHp, cap);
    const nextCap = wallCapNext(account);
    const medic = medicOffer(account.medic);
    const wallCard = el('div', 'info-card card-split');
    const wallHead = el('div', 'gate-row grow');
    const gateArt = iconImg(ART_KEYS.gate, 'gate-mini');
    if (gateArt) wallHead.append(gateArt);
    const wallMeta = el('div', 'grow');
    wallMeta.append(el('strong', '', `城门耐久 ${account.wallHp}/${cap}`));
    wallMeta.append(el('p', 'muted', `进局城门 ${gateCap(account, false)}`));
    wallMeta.append(el('p', 'muted', `每级 +8 · 最高 ${WALL_MAX} 级`));
    if (account.wallHp >= cap && cap < WALL_MAX && nextCap) {
      wallMeta.append(el('p', 'muted', `通过 ${nextCap.stage.id} 后上限到 ${nextCap.cap}`));
    }
    wallHead.append(wallMeta);
    const wallLabel = wall ? `升级 ${wall.coins} 币` : (account.wallHp >= WALL_MAX ? '已满' : '上限未开');
    wallCard.append(wallHead, actBtn(wallLabel, wall ? 'primary' : 'dim', 'wall'));
    body.append(wallCard);
    const medicCard = el('div', 'info-card card-split');
    const medicHead = el('div', 'gate-row grow');
    const medicArt = iconImg(ART_KEYS.medic, 'gate-mini');
    if (medicArt) medicHead.append(medicArt);
    const medicMeta = el('div', 'grow');
    medicMeta.append(el('strong', '', `城卫 ${account.medic}`));
    medicMeta.append(el('p', 'muted', '扶回去后恢复更快'));
    medicHead.append(medicMeta);
    medicCard.append(medicHead, actBtn(medic ? '升级 1 牙' : '已满', medic ? 'ghost' : 'dim', 'medic'));
    body.append(medicCard);

    const woodLevel = account.wallWood || 0;
    const woodOffer = woodLevel < WALL_WOOD_MAX;
    const woodCard = el('div', 'info-card card-split');
    const woodHead = el('div', 'gate-row grow');
    const woodArt = iconImg(ART_KEYS.municipal.wood, 'gate-mini');
    if (woodArt) woodHead.append(woodArt);
    const woodMeta = el('div', 'grow');
    woodMeta.append(el('strong', '', `木料库 +${woodLevel}`));
    woodMeta.append(el('p', 'muted', `每级 +1 开局木材 · 最高 ${WALL_WOOD_MAX} 级`));
    woodHead.append(woodMeta);
    woodCard.append(woodHead, actBtn(woodOffer ? `升级 ${35 * (woodLevel + 1)} 币` : '已满', woodOffer ? 'ghost' : 'dim', 'wallWood'));
    body.append(woodCard);

    const dawnLevel = account.wallDawn || 0;
    const dawnOffer = dawnLevel < WALL_DAWN_MAX;
    const dawnCard = el('div', 'info-card card-split');
    const dawnHead = el('div', 'gate-row grow');
    const dawnArt = iconImg(ART_KEYS.municipal.lumber, 'gate-mini');
    if (dawnArt) dawnHead.append(dawnArt);
    const dawnMeta = el('div', 'grow');
    dawnMeta.append(el('strong', '', `伐木场 +${dawnLevel}`));
    dawnMeta.append(el('p', 'muted', `每级 +1 天亮带回木材 · 最高 ${WALL_DAWN_MAX} 级`));
    dawnHead.append(dawnMeta);
    dawnCard.append(dawnHead, actBtn(dawnOffer ? `升级 ${35 * (dawnLevel + 1)} 币` : '已满', dawnOffer ? 'ghost' : 'dim', 'wallDawn'));
    body.append(dawnCard);

    const foodLevel = account.wallFood || 0;
    const foodOffer = foodLevel < WALL_FOOD_MAX;
    const foodCard = el('div', 'info-card card-split');
    const foodHead = el('div', 'gate-row grow');
    const foodArt = iconImg(ART_KEYS.municipal.granary, 'gate-mini');
    if (foodArt) foodHead.append(foodArt);
    const foodMeta = el('div', 'grow');
    foodMeta.append(el('strong', '', `粮仓 +${foodLevel}`));
    foodMeta.append(el('p', 'muted', `每级 +1 天亮带回粮食 · 最高 ${WALL_FOOD_MAX} 级`));
    foodHead.append(foodMeta);
    foodCard.append(foodHead, actBtn(foodOffer ? `升级 ${35 * (foodLevel + 1)} 币` : '已满', foodOffer ? 'ghost' : 'dim', 'wallFood'));
    body.append(foodCard);

    if (featureOn(account, 'talent')) body.append(actBtn('天赋', 'ghost', 'sub', { name: 'talent' }));
  }

  function renderRecruit(body, account, session) {
    const back = artUrl('ui/recruit_back');
    if (back) {
      const card = el('div', 'recruit-card');
      card.style.backgroundImage = `url("${back}")`;
      body.append(card);
    }
    const adsUsed = account.day.ads.recruit || 0;
    const bank = account.bank || 0;
    if (bank >= RECRUIT_TEN_COST) {
      body.append(btn(`十连招募 ${RECRUIT_TEN_COST} 夜巡币`, 'primary wide', 'recruitTen'));
    }
    if (bank >= RECRUIT_COST) {
      body.append(btn(`招募 ${RECRUIT_COST} 夜巡币`, bank >= RECRUIT_TEN_COST ? 'ghost wide' : 'primary wide', 'recruitPay'));
      if (bank < RECRUIT_TEN_COST) body.append(el('p', 'muted center', `十连还差 ${RECRUIT_TEN_COST - bank} 夜巡币`));
    } else if (session.flags.ads && adsUsed < RECRUIT_AD_MAX) {
      body.append(btn(`看广告招募（今日剩余 ${RECRUIT_AD_MAX - adsUsed} 次）`, 'primary wide', 'recruitAd'));
      body.append(el('p', 'muted center', `还差 ${RECRUIT_COST - bank} 夜巡币`));
    } else if (adsUsed >= RECRUIT_AD_MAX) {
      body.append(el('p', 'muted center', '夜巡币不够，今天的广告招募已满 10 次'));
    } else {
      body.append(el('p', 'muted center', `还差 ${RECRUIT_COST - bank} 夜巡币`));
    }
    body.append(el('p', 'muted center', `单抽 ${RECRUIT_COST} 夜巡币，十连 ${RECRUIT_TEN_COST}。夜巡币不够单抽时可以看广告，每天最多 ${RECRUIT_AD_MAX} 次`));
    body.append(el('p', 'muted center', `名册 ${account.owned.length} / ${HERO_IDS.length} 人。抽到的人不会自动上场，最多上场 6 人`));
    const freshCount = HERO_IDS.length - account.owned.length;
    if (freshCount > 0) {
      const pityLeft = Math.max(0, RECRUIT_PITY - (account.pity || 0));
      body.append(el('p', 'muted center', `距保底新英雄还剩 ${pityLeft} 抽；碎片攒够 ${UNLOCK_SHARDS} 也可直接解锁`));
    }
    const grid = el('div', 'grid');
    for (const id of HERO_IDS) {
      if (account.owned.includes(id)) grid.append(avatar(id, 'camp', account, null));
      else grid.append(lockedHeroCard(id, account));
    }
    body.append(grid);
  }

  function renderRogueMask(session) {
    const battle = session.battle;
    const root = sheet.parentNode;
    const old = root.querySelector('.rogue-mask');
    if (old) old.remove();
    const offers = battle?.rogueOffers || [];
    if (!offers.length) return;

    const limit = battle.roguePick2 ? 2 : 1;
    const left = Math.max(0, limit - (battle.roguePicked || 0));

    const mask = el('div', 'rogue-mask');
    const panel = el('div', 'rogue-panel');
    panel.append(el('h3', '', '夜间斩获 · 选择强化'));
    panel.append(el('p', 'rogue-left center', left > 1 ? `还可选择 ${left} 张` : '选择 1 张强化'));

    const row = el('div', 'rogue-row');
    for (const card of offers) {
      const rar = RARITY[card.c];
      const node = btn('', `rogue-card ${card.c}`, 'roguePick', card);
      node.style.borderColor = rar.color;
      node.append(el('strong', '', HEROES[card.heroId]?.name || card.heroId));
      node.append(el('p', 'rogue-name', card.n));
      node.append(el('p', 'muted', card.d));
      node.append(el('span', 'rogue-rarity', rar.name));
      row.append(node);
    }
    panel.append(row);

    const ops = el('div', 'rogue-ops');
    const rerollLeft = ROGUE_AD_LIMIT.reroll - (battle.rogueAds?.reroll || 0);
    if (rerollLeft > 0) ops.append(actBtn(`看广告重随（剩 ${rerollLeft}）`, 'ghost', 'rogueRerollAd'));
    const pick2Left = ROGUE_AD_LIMIT.pick2 - (battle.rogueAds?.pick2 || 0);
    if (pick2Left > 0 && !battle.roguePick2) ops.append(actBtn('看广告再选一张', 'ghost', 'roguePick2Ad'));
    panel.append(ops);

    mask.append(panel);
    root.append(mask);
  }

  function renderDawn(body, account, session) {
    const battle = session.battle;
    const nightBar = el('div', 'night-bar');
    nightBar.append(btn('天黑了', 'primary wide night-go', 'night'));
    body.append(nightBar);
    if ((session.battleTab || 'hero') === 'defense') {
      const full = battle.gate >= battle.gateMax - 0.01;
      const hurt = battle.gate / Math.max(1, battle.gateMax) < 0.4;
      const gateRow = el('div', 'gate-row');
      const gateArt = iconImg(hurt ? ART_KEYS.gateHurt : ART_KEYS.gate, 'gate-mini');
      if (gateArt) gateRow.append(gateArt);
      const gateInfo = el('div', 'grow');
      gateInfo.append(el('strong', '', `城门 ${Math.ceil(battle.gate)}/${battle.gateMax}`));
      if (!full && !battle.repaired) {
        const hammer = btn('', 'ghost hammer', 'repair');
        const ham = iconImg(ART_KEYS.hammer, 'hammer-ico');
        if (ham) hammer.append(ham);
        hammer.append(document.createTextNode('修缮 4 木'));
        gateInfo.append(hammer);
      }
      gateRow.append(gateInfo);
      const techBtn = btn('', 'ghost tech-raise', 'sub', { name: 'tech' });
      techBtn.append(labeledIcon(ART_KEYS.hammer, '工事改进'));
      gateRow.append(techBtn);
      body.append(gateRow);
      body.append(el('div', 'slots', null));
      const slots = body.lastChild;
      battle.buildings.forEach((work, index) => {
        const node = btn('', 'slot', 'work', index);
        if (work) {
          const art = iconImg(ART_KEYS.work(work.kind, work.level || 1, work.broken), 'work-ico');
          if (art) node.append(art);
          node.append(document.createTextNode(`${WORKS[work.kind].name}${work.level}`));
        } else {
          const empty = iconImg(ART_KEYS.workSlot, 'work-ico');
          if (empty) node.append(empty);
          node.append(document.createTextNode('+'));
        }
        slots.append(node);
      });
      const tip = el('div', 'info-card');
      tip.append(el('strong', '', '左、中、右三个工事位'));
      tip.append(el('p', 'muted', '点空位放下已解锁的工事。点已有的可以升级或更换。工事改进里还能开霜塔、矛塔和战鼓'));
      body.append(tip);
      return;
    }
    renderHeroes(body, account, session, 'battle', battle);
  }

  function trainProgressRow(row, account, index = 0) {
    const name = HEROES[row.id]?.name || row.id;
    const cur = account.train?.[row.id] || { level: row.level, exp: 0 };
    const finalLevel = cur.level ?? row.level;
    const finalExp = cur.exp || 0;
    const need = trainNeed(finalLevel);
    const maxed = need <= 0;
    const finalPct = maxed ? 100 : Math.max(0, Math.min(100, (finalExp / need) * 100));
    const beforeLevel = row.beforeLevel ?? Math.max(0, finalLevel - (row.up || 0));
    const beforeExp = row.beforeExp ?? 0;
    const leveled = finalLevel > beforeLevel;
    const beforeNeed = trainNeed(beforeLevel);
    const basePct = leveled
      ? 0
      : (beforeNeed > 0 ? Math.min(finalPct, Math.min(100, (beforeExp / beforeNeed) * 100)) : 100);
    const addPct = Math.max(0, finalPct - basePct);
    if (!leveled && addPct <= 0.01 && !row.exp) return null;
    const line = el('div', 'result-train');
    const face = iconImg(ART_KEYS.face(row.id), 'train-face');
    if (face) line.append(face);
    line.append(el('strong', 'result-train-name', name));
    const bar = el('div', 'result-train-bar');
    if (basePct > 0) {
      const oldFill = el('i', 'train-old');
      oldFill.style.width = `${basePct}%`;
      bar.append(oldFill);
    }
    if (addPct > 0) {
      const addFill = el('i', 'train-add');
      addFill.style.left = `${basePct}%`;
      addFill.style.setProperty('--add', `${addPct}%`);
      addFill.style.animationDelay = `${0.12 + index * 0.1}s`;
      bar.append(addFill);
    }
    line.append(bar);
    if (leveled) line.append(el('span', 'train-up', `培养等级 +${row.up || 1} 级`));
    return line;
  }

  function renderResult(body, session) {
    const battle = session.battle;
    const rewards = battle.rewards || { coins: 0, teeth: 0, stars: [false, false, false], notes: [], shards: [] };
    body.append(el('h2', '', rewards.title || '这一局结束了'));
    const panel = el('div', 'info-card result-card');
    if (!battle.endless && !battle.daily) {
      const stars = el('div', 'row stars');
      rewards.stars.forEach((got, index) => {
        const node = btn('', got ? 'star on' : 'star', 'starTap', index);
        node.style.animationDelay = `${index * 0.22}s`;
        const img = iconImg(got ? ART_KEYS.starOn : ART_KEYS.starOff, 'star-ico');
        if (img) node.append(img);
        else node.textContent = got ? '★' : '☆';
        stars.append(node);
      });
      panel.append(stars);
    }
    const loot = [`夜巡币 ${rewards.coins}`];
    if (rewards.teeth) loot.push(`兽牙 ${rewards.teeth}`);
    panel.append(el('p', 'center', loot.join(' · ')));
    for (const shard of rewards.shards || []) {
      panel.append(el('p', 'center', `${HEROES[shard.id].name}碎片 +${shard.n}`));
    }
    const account = opts.getAccount();
    let trainIndex = 0;
    for (const row of rewards.train || []) {
      const line = trainProgressRow(row, account, trainIndex);
      if (!line) continue;
      panel.append(line);
      trainIndex += 1;
    }
    for (const drop of rewards.drops || []) {
      const line = el('div', 'gear-line center');
      if (drop.item) {
        const img = iconImg(gearIcon(drop.item), 'gear-ico');
        if (img) line.append(img);
      }
      if (drop.item) line.append(gearCopy(drop.item));
      else line.append(el('span', '', drop.label));
      if (drop.sold) line.append(el('span', 'muted', drop.label));
      panel.append(line);
    }
    if (rewards.tip && session.tipUntil > performance.now()) {
      panel.append(el('p', 'muted fail-tip', rewards.tip));
    }
    body.append(panel);
    if (!rewards.doubled && session.flags.ads && (rewards.baseCoins || rewards.baseTeeth)) {
      const parts = [];
      if (rewards.baseCoins) parts.push('夜巡币');
      if (rewards.baseTeeth) parts.push('兽牙');
      body.append(btn(`看视频，${parts.join('和')}翻倍`, 'primary wide', 'double'));
    }
    body.append(actBtn('回营地', 'ghost', 'home'));
  }

  const TECH_BRANCHES = [
    {
      title: '城门',
      rows: [['repair'], ['reinforce', 'farm'], ['chapel', 'drum']],
      links: ['split', 'pair'],
    },
    {
      title: '工事',
      rows: [['barricade'], ['arrow'], ['oil', 'spear'], ['frost', '']],
      links: ['one', 'split', 'left'],
    },
  ];

  function techTile(node, battle) {
    const owned = node.start || battle.tech[node.id];
    const locked = !!(node.need && !battle.tech[node.need] && !owned);
    const state = owned ? ' owned' : (locked ? ' locked' : ' ready');
    const tile = btn('', `tech-tile${state}`, 'tech', node.id);
    const art = iconImg(ART_KEYS.tech(node.id), 'tech-ico');
    if (art) tile.append(art);
    else tile.append(el('b', '', node.name.slice(0, 1)));
    tile.append(el('span', 'tech-name', node.name));
    tile.append(el('i', '', owned ? '已有' : (locked ? '未开' : '可解锁')));
    return tile;
  }

  function techBranch(branch, battle) {
    const wrap = el('div', 'tech-branch');
    wrap.append(el('strong', 'tech-branch-title', branch.title));
    branch.rows.forEach((row, index) => {
      const line = el('div', `tech-row${row.length === 1 ? ' one' : ' two'}`);
      for (const id of row) {
        if (!id) {
          line.append(el('div', 'tech-tile-spacer'));
          continue;
        }
        const node = TECH.find((entry) => entry.id === id);
        if (node) line.append(techTile(node, battle));
      }
      wrap.append(line);
      if (branch.links[index]) wrap.append(el('div', `tech-link ${branch.links[index]}`));
    });
    return wrap;
  }

  function renderSub(body, account, session) {
    const name = session.sub?.name;
    const battle = session.battle;
    if (name === 'tech') {
      subHead(body, '工事改进');
      const forest = el('div', 'tech-forest');
      for (const branch of TECH_BRANCHES) forest.append(techBranch(branch, battle));
      body.append(forest);
      body.append(el('p', 'muted center', '亮框可以解锁。暗格要先点亮上面连着的那一格'));
      return;
    }
    if (name === 'mastery') {
      subHead(body, `修为 ${account.mastery}`);
      const offer = masteryOffer(account.mastery);
      if (!offer) {
        body.append(el('p', '', '已经 30 级'));
        return;
      }
      body.append(el('p', 'muted', '血和伤害再高一截'));
      if (session.sub.pick) {
        for (const id of session.sub.options || []) {
          body.append(btn(`用${HEROES[id].name}碎片`, 'ghost', 'mastery', id));
        }
        return;
      }
      body.append(btn(costText(offer), 'primary', 'mastery'));
      return;
    }
    if (name === 'talent') {
      subHead(body, '天赋');
      const wrap = el('div', 'talents');
      for (const line of TALENT_LINES) {
        const col = el('div', 'col');
        const talentPic = iconImg(ART_KEYS.talent[line.id], 'sub-ico');
        if (talentPic) col.append(talentPic);
        col.append(el('strong', '', line.name));
        line.nodes.forEach((text, index) => {
          const got = (account.talents[line.id] || 0) > index;
          const next = (account.talents[line.id] || 0) === index;
          col.append(btn(text, got || !next ? 'dim' : 'ghost', next ? 'talent' : 'noop', line.id));
        });
        wrap.append(col);
      }
      body.append(wrap);
      return;
    }
    if (name === 'sign') {
      subHead(body, '签到');
      const pack = account.day.signed ? account.day.signReward : SIGN_REWARDS[account.signIndex];
      const card = el('div', 'info-card claim-row');
      const signPic = iconImg(ART_KEYS.entry.sign, 'row-ico');
      if (signPic) card.append(signPic);
      card.append(el('strong', 'grow', pack ? costText(pack) : '今天领过了'));
      if (!account.day.signed) card.append(actBtn('领取', 'primary', 'sign'));
      else if (session.flags.ads && !account.day.signDoubled) card.append(actBtn('翻倍', 'ghost', 'signAd'));
      body.append(card);
      return;
    }
    if (name === 'notice') {
      subHead(body, '记事');
      for (const line of NOTICES) {
        const item = el('div', 'claim-row info-card');
        const pic = iconImg(ART_KEYS.entry.notice, 'row-ico');
        if (pic) item.append(pic);
        item.append(el('span', 'grow', line));
        body.append(item);
      }
      return;
    }
    if (name === 'codex') {
      subHead(body, '图鉴');
      const enemyIds = Object.keys(ENEMIES);
      body.append(el('p', 'muted center', `敌人图鉴 ${account.codex.claimedEnemies.length}/${enemyIds.length} · 带宝箱角标的可领 10 夜巡币`));
      const enemyGrid = el('div', 'tile-grid');
      for (const id of enemyIds) {
        const spec = ENEMIES[id];
        const known = account.codex.enemies.includes(id);
        const claimed = account.codex.claimedEnemies.includes(id);
        const claimable = known && !claimed;
        const card = claimable
          ? btn('', 'tile', 'codex', { kind: 'enemy', id })
          : el('div', `tile${known ? ' done' : ' locked'}`);
        if (known) {
          const pic = iconImg(ART_KEYS.enemy(id), 'tile-pic');
          if (pic) card.append(pic);
          else card.append(el('b', 'tile-glyph', spec.glyph || '？'));
          card.append(el('strong', 'tile-name', spec.name));
          const def = MONSTER_DEFENSE[id];
          const parts = [];
          if (def?.weak) parts.push(`弱 ${Object.keys(def.weak).map((key) => ELEMENT_LABEL[key]).join('/')}`);
          if (def?.resist) parts.push(`抗 ${Object.keys(def.resist).map((key) => ELEMENT_LABEL[key]).join('/')}`);
          const subText = parts.length ? parts.join(' · ') : (spec.blurb || '');
          if (subText) card.append(el('span', 'tile-sub', subText));
          card.title = spec.blurb || spec.name;
        } else {
          card.append(el('b', 'tile-glyph', '？'), el('strong', 'tile-name', '未发现'), el('span', 'tile-sub', '还没见过'));
        }
        if (claimable) {
          const badge = el('span', 'tile-badge hot');
          const chest = iconImg(ART_KEYS.chestClosed);
          if (chest) badge.append(chest);
          else badge.textContent = '币';
          card.append(badge);
        } else if (known) {
          card.append(el('span', 'tile-tag', '已领'));
        }
        enemyGrid.append(card);
      }
      body.append(enemyGrid);

      body.append(el('p', 'muted center', `英雄图鉴 ${account.codex.claimedHeroes.length}/${HERO_IDS.length}`));
      const heroGrid = el('div', 'tile-grid');
      for (const id of HERO_IDS) {
        const spec = HEROES[id];
        const known = account.codex.heroes.includes(id);
        const claimed = account.codex.claimedHeroes.includes(id);
        const claimable = known && !claimed;
        const card = claimable
          ? btn('', 'tile', 'codex', { kind: 'hero', id })
          : el('div', `tile${known ? ' done' : ' locked'}`);
        if (known) {
          const pic = iconImg(ART_KEYS.face(id), 'tile-pic face');
          if (pic) card.append(pic);
          else card.append(el('b', 'tile-glyph', spec.glyph || '？'));
          card.append(el('strong', 'tile-name', spec.name));
          const elLabel = HERO_ELEMENT[id] && HERO_ELEMENT[id] !== 'none' ? ELEMENT_LABEL[HERO_ELEMENT[id]] : '';
          const subText = elLabel ? `${elLabel} · ${spec.role}` : spec.role;
          if (subText) card.append(el('span', 'tile-sub', subText));
          card.title = spec.role || spec.name;
        } else {
          card.append(el('b', 'tile-glyph', '？'), el('strong', 'tile-name', '未发现'), el('span', 'tile-sub', '还没拥有'));
        }
        if (claimable) {
          const badge = el('span', 'tile-badge hot');
          const chest = iconImg(ART_KEYS.chestClosed);
          if (chest) badge.append(chest);
          else badge.textContent = '币';
          card.append(badge);
        } else if (known) {
          card.append(el('span', 'tile-tag', '已领'));
        }
        heroGrid.append(card);
      }
      body.append(heroGrid);
      return;
    }
    if (name === 'patrol') {
      subHead(body, '巡逻');
      const preview = patrolPreview(account, Date.now());
      const card = el('div', 'info-card claim-row');
      const patrolPic = iconImg(ART_KEYS.entry.patrol, 'row-ico');
      if (patrolPic) card.append(patrolPic);
      card.append(el('strong', 'grow', `${preview.hours.toFixed(1)} 小时 · ${preview.coins} 夜巡币`));
      card.append(actBtn('领取', preview.coins > 0 ? 'primary' : 'dim', 'patrol'));
      body.append(card);
      if (session.patrolBonus && session.flags.ads && account.day.ads.patrol < 2) {
        const extra = el('div', 'claim-row info-card');
        const coinPic = iconImg(ART_KEYS.res.coin, 'row-ico');
        if (coinPic) extra.append(coinPic);
        extra.append(el('strong', 'grow', `再领 ${session.patrolBonus}`), actBtn('翻倍', 'ghost', 'patrolAd'));
        body.append(extra);
      }
      return;
    }
    if (name === 'daily') {
      subHead(body, '每日三事');
      const questIcons = {
        sortie: ART_KEYS.tab.march,
        kills: ART_KEYS.enemy('beast'),
        grow: ART_KEYS.res.tooth,
        clear: ART_KEYS.chestClosed,
        patrol: ART_KEYS.entry.patrol,
        enhance: ART_KEYS.hammer,
      };
      for (const id of account.day.quests) {
        const have = account.day.progress[id] || 0;
        const need = QUEST_NEED[id];
        const claimed = account.day.claimed[id];
        const line = el('div', 'claim-row info-card');
        const pic = iconImg(questIcons[id], 'row-ico');
        if (pic) line.append(pic);
        line.append(el('strong', 'grow', `${QUEST_TEXT[id]} ${Math.min(have, need)}/${need}`));
        if (claimed) line.append(el('span', 'muted', '已领'));
        else line.append(actBtn(have >= need ? '领取' : '未完成', have >= need ? 'primary' : 'dim', 'quest', id));
        body.append(line);
      }
      return;
    }
    if (name === 'stall') {
      subHead(body, '货摊');
      const grid = el('div', 'tile-grid');
      const freeState = !!account.day.stall.free;
      const free = freeState ? el('div', 'tile done') : btn('', 'tile', 'stallFree');
      const coinPic = iconImg(ART_KEYS.res.coin, 'tile-pic');
      if (coinPic) free.append(coinPic);
      free.append(el('strong', 'tile-name', '免费 20 夜巡币'));
      free.append(el('span', 'tile-sub', freeState ? '今天领过了' : '点开领取'));
      if (!freeState) {
        const badge = el('span', 'tile-badge hot');
        const chest = iconImg(ART_KEYS.chestClosed);
        if (chest) badge.append(chest);
        free.append(badge);
      }
      grid.append(free);

      const tooth = hashString(dayKey(Date.now())) % 2 === 0;
      const videoUsed = !!account.day.stall.video;
      const videoOpen = !videoUsed && session.flags.ads;
      const video = videoOpen ? btn('', 'tile', 'stallAd') : el('div', `tile${videoUsed || !session.flags.ads ? ' done' : ''}`);
      const videoPic = iconImg(tooth ? ART_KEYS.res.tooth : 'ui/shard', 'tile-pic');
      if (videoPic) video.append(videoPic);
      video.append(el('strong', 'tile-name', tooth ? '兽牙 ×1' : '英雄碎片 ×1'));
      video.append(el('span', 'tile-sub', videoUsed ? '今天换过了' : (session.flags.ads ? '看视频兑换' : '暂无视频')));
      if (videoOpen) {
        const badge = el('span', 'tile-badge hot');
        const chest = iconImg(ART_KEYS.chestClosed);
        if (chest) badge.append(chest);
        video.append(badge);
      }
      grid.append(video);

      const gearSold = !!account.day.stall.gear;
      const gearCard = gearSold ? el('div', 'tile done') : btn('', 'tile', 'stallGear');
      const gearPic = iconImg('ui/gear_blade', 'tile-pic');
      if (gearPic) gearCard.append(gearPic);
      gearCard.append(el('strong', 'tile-name', '随机装备'));
      gearCard.append(el('span', 'tile-price', gearSold ? '卖完了' : '80 夜巡币'));
      grid.append(gearCard);

      (account.day.stall.shards || []).forEach((offer, index) => {
        const hero = HEROES[offer.id];
        const card = offer.bought ? el('div', 'tile done') : btn('', 'tile', 'stallShard', index);
        const face = iconImg(ART_KEYS.face(offer.id), 'tile-pic face');
        if (face) card.append(face);
        card.append(el('strong', 'tile-name', `${hero?.name || '英雄'}碎片`));
        card.append(el('span', 'tile-price', offer.bought ? '卖完了' : `${offer.cost} 夜巡币`));
        card.append(el('span', 'tile-tag', `×${offer.n}`));
        if (!offer.bought) {
          const badge = el('span', 'tile-badge');
          const shardPic = iconImg('ui/shard');
          if (shardPic) badge.append(shardPic);
          card.append(badge);
        }
        grid.append(card);
      });
      body.append(grid);

      const refreshUsed = account.day.ads.stallRefresh || 0;
      if (session.flags.ads && refreshUsed < STALL_REFRESH_MAX) {
        body.append(btn(`看广告刷新货摊（今日剩余 ${STALL_REFRESH_MAX - refreshUsed} 次）`, 'primary wide', 'stallRefreshAd'));
      } else if (refreshUsed >= STALL_REFRESH_MAX) {
        body.append(el('p', 'muted center', '今天的货摊刷新已用完'));
      }
      body.append(el('p', 'muted center', '刷新会重摆装备和三格碎片。免费币和视频兑换仍是每天一次'));
      return;
    }
    if (name === 'challenge') {
      subHead(body, '每日挑战');
      const mod = DAILY_MODS.find((item) => item.id === dailyMod(account.day.key));
      const challengePic = iconImg(ART_KEYS.entry.challenge, 'sub-ico');
      if (challengePic) body.append(challengePic);
      body.append(el('p', '', `${mod.name} · ${mod.rule}`));
      body.append(el('p', 'muted', account.day.dailyClaimed ? '今天的奖励已经领过' : `第一次守住：60 夜巡币和 ${DAILY_SHARDS} 碎片`));
      if (account.stamina <= 0) {
        body.append(el('p', 'stamina-miss', '缺少夜巡令'));
        body.append(el('p', 'muted', `0/${STAMINA_MAX} · ${formatClock(staminaWait(account, Date.now()))} 后恢复 1 点`));
        if (session.flags.ads && account.day.ads.stamina < 3) body.append(btn('看视频 +1 夜巡令', 'primary', 'staminaAd'));
      } else {
        body.append(el('p', 'muted', `夜巡令 ${account.stamina}/${STAMINA_MAX} · 出征消耗 1 点`));
        body.append(btn('出征', 'primary wide', 'dailyGo'));
      }
      return;
    }
    if (name === 'endless') {
      subHead(body, '无尽');
      const endlessPic = iconImg(ART_KEYS.entry.endless, 'sub-ico');
      if (endlessPic) body.append(endlessPic);
      body.append(el('p', '', `最好 ${account.endlessBest} 夜`));
      body.append(el('p', 'muted', '从第 1 夜一直守到城门被攻破。成绩按守住的夜数算'));
      if (account.stamina <= 0) {
        body.append(el('p', 'stamina-miss', '缺少夜巡令'));
        body.append(el('p', 'muted', `0/${STAMINA_MAX} · ${formatClock(staminaWait(account, Date.now()))} 后恢复 1 点`));
        if (session.flags.ads && account.day.ads.stamina < 3) body.append(btn('看视频 +1 夜巡令', 'primary', 'staminaAd'));
      } else {
        body.append(el('p', 'muted', `夜巡令 ${account.stamina}/${STAMINA_MAX} · 出征消耗 1 点`));
        body.append(btn('出征', 'primary wide', 'endlessGo'));
      }
      return;
    }
    if (name === 'achieve') {
      subHead(body, '成就');
      const grid = el('div', 'tile-grid two');
      for (const ach of ACHIEVEMENTS) {
        const got = account.achievementsClaimed.includes(ach.id);
        const card = el('div', `tile${got ? ' done' : ' locked'}`);
        const pic = iconImg(ART_KEYS.entry.achieve, 'tile-pic');
        if (pic) card.append(pic);
        card.append(el('strong', 'tile-name', ach.name));
        card.append(el('span', 'tile-sub', got ? '已达成并领取' : '未达成'));
        if (got) card.append(el('span', 'tile-tag', '已领'));
        grid.append(card);
      }
      body.append(grid);
      return;
    }
    if (name === 'rank') {
      subHead(body, '无尽排行');
      const entries = session.ranks || [];
      if (!entries.length) {
        const empty = el('div', 'info-card claim-row');
        const rankPic = iconImg(ART_KEYS.entry.rank, 'row-ico');
        if (rankPic) empty.append(rankPic);
        empty.append(el('span', 'grow muted', '还没有记录'));
        body.append(empty);
      }
      entries.forEach((entry, index) => {
        const line = el('div', 'info-card claim-row');
        const rankPic = iconImg(ART_KEYS.entry.rank, 'row-ico');
        if (rankPic) line.append(rankPic);
        line.append(el('strong', 'grow', `${entry.rank || index + 1} · ${entry.score} 夜`));
        body.append(line);
      });
      return;
    }
    if (name === 'bag' || name === 'gear') {
      subHead(body, '背包');
      body.append(el('p', 'muted', '要穿上，先打开那名英雄的详情卡'));
      for (const item of account.gear.bag) {
        const line = el('div', 'gear-line');
        const img = iconImg(gearIcon(item), 'gear-ico');
        if (img) line.append(img);
        line.append(gearCopy(item));
        if (enhanceOffer(item.plus || 0)) line.append(btn('强化', 'ghost', 'enhance', item.id));
        line.append(btn('分解', 'ghost', 'salvage', item.id));
        body.append(line);
      }
      if (!account.gear.bag.length) body.append(el('p', 'muted', '背包是空的'));
    }
  }

  function fillPop(card, account, session) {
    const item = session.pop;
    if (!item) return;
    if (item.kind === 'hero') {
      const line = heroPowerLine(account, item.id);
      const battle = session.battle;
      const run = item.mode === 'battle';
      card.append(el('strong', '', line.name));
      card.append(el('p', '', line.role));
      if (run) {
        const level = battle.levels[item.id] || 1;
        card.append(el('p', '', `血 ${heroHpNow(battle, item.id)} · 伤害 ${heroDamageNow(battle, item.id)} · ${level} 级`));
        if (level < 5) {
          const short = battle.food < FOOD_COST;
          card.append(actBtn(short ? `差 ${FOOD_COST - battle.food} 粮` : `分配口粮 ${FOOD_COST} 粮`, short ? 'dim' : 'primary', 'feed', item.id));
        }
      } else {
        card.append(el('p', '', `血 ${line.hp} · 伤害 ${line.damage} · ${line.star} 星`));
        if (line.star < 5) card.append(actBtn(`升星 ${line.next}`, 'ghost', 'star', item.id));
        if (featureOn(account, 'gear')) card.append(actBtn('装备', 'ghost', 'sub', { name: 'gear', id: item.id }));
      }
      const list = run ? battle.deploy : account.deployed;
      if (list.includes(item.id)) card.append(actBtn('换下', 'ghost', 'deploy', { id: item.id, mode: item.mode }));
      else card.append(actBtn('上场', 'primary', 'deploy', { id: item.id, mode: item.mode }));
      return;
    }
    if (item.kind === 'work') {
      const battle = session.battle;
      const work = battle.buildings[item.index];
      if (!work) {
        card.append(el('strong', '', '放一座'));
        for (const id of Object.keys(WORKS)) {
          const open = id === 'barricade' || battle.tech[id];
          if (!open) continue;
          card.append(actBtn(`${WORKS[id].name} ${costText(workCost(id, 1))}`, 'ghost', 'place', { index: item.index, kind: id }));
        }
        return;
      }
      card.append(el('strong', '', `${WORKS[work.kind].name} ${work.level}`));
      card.append(el('p', '', workBlurb(work.kind, work.level)));
      if (work.level < 3) {
        card.append(actBtn(`升级 ${costText(workCost(work.kind, work.level + 1))}`, 'primary', 'upgrade', item.index));
      }
      card.append(el('p', 'muted', '更换会先退回一半花费'));
      for (const id of Object.keys(WORKS)) {
        if (id === work.kind) continue;
        const open = id === 'barricade' || battle.tech[id];
        if (!open) continue;
        card.append(actBtn(WORKS[id].name, 'ghost', 'replace', { index: item.index, kind: id }));
      }
      return;
    }
    if (item.kind === 'chest') {
      card.append(el('strong', '', '章节箱子'));
      for (const hard of [false, true]) {
        card.append(el('p', '', hard ? '困难' : '普通'));
        for (const box of chestState(account, item.chapter, hard)) {
          const line = el('div', 'claim-row');
          const meta = el('div', 'grow');
          meta.append(el('strong', '', `${box.stars} 星`));
          meta.append(el('p', 'muted', chestLootText(item.chapter, hard, box.stars)));
          line.append(meta);
          if (box.claimed) line.append(el('span', 'muted', '已领'));
          else line.append(actBtn('领取', box.ready ? 'primary' : 'dim', 'claimChest', {
            chapter: item.chapter,
            hard,
            stars: box.stars,
          }));
          card.append(line);
        }
      }
      return;
    }
    if (item.kind === 'sweep') {
      const sweep = session.sweep || {};
      card.append(el('strong', '', '扫荡'));
      card.append(el('p', '', `夜巡币 ${sweep.coins || 0}${sweep.teeth ? ` · 兽牙 ${sweep.teeth}` : ''}`));
      let trainIndex = 0;
      for (const row of sweep.train || []) {
        const line = trainProgressRow(row, account, trainIndex);
        if (!line) continue;
        card.append(line);
        trainIndex += 1;
      }
      for (const drop of sweep.drops || []) {
        if (drop.item) {
          const line = el('div', 'gear-line');
          line.append(gearCopy(drop.item));
          if (drop.sold) line.append(el('span', 'muted', drop.label));
          card.append(line);
        } else card.append(el('p', '', drop.label));
      }
      if (!sweep.doubled && session.flags.ads) card.append(actBtn('翻倍', 'primary', 'sweepAd'));
      return;
    }
    if (item.kind === 'lamps') {
      card.append(el('strong', '', `夜巡令 ${account.stamina}/${STAMINA_MAX}`));
      card.append(el('p', 'muted', '城门旁的灯笼就是夜巡令。出征、扫荡、每日和无尽都花 1 点'));
      if (account.stamina <= 0) {
        card.append(el('p', 'stamina-miss', '缺少夜巡令'));
        card.append(el('p', '', `${formatClock(staminaWait(account, Date.now()))} 后恢复 1 点`));
      } else if (account.stamina < STAMINA_MAX) {
        card.append(el('p', '', `${formatClock(staminaWait(account, Date.now()))} 后恢复 1 点`));
      }
      if (session.flags.ads && account.stamina < STAMINA_MAX && account.day.ads.stamina < 3) {
        card.append(btn('看视频 +1 夜巡令', 'primary', 'staminaAd'));
      }
      return;
    }
    if (item.kind === 'inspect') {
      const spec = HEROES[item.id] || WORKS[item.id];
      card.append(el('strong', '', spec?.name || ''));
      if (spec?.role) card.append(el('p', '', spec.role));
      return;
    }
    if (item.kind === 'tech') {
      const battle = session.battle;
      const node = TECH.find((entry) => entry.id === item.id);
      if (!node || !battle) return;
      const owned = node.start || battle.tech[node.id];
      const locked = node.need && !battle.tech[node.need] && !owned;
      card.append(el('strong', '', node.name));
      card.append(el('p', '', node.text));
      if (owned) card.append(el('p', 'muted', '已有'));
      else if (locked) {
        const need = TECH.find((entry) => entry.id === node.need);
        card.append(el('p', 'muted', need ? `先解锁${need.name}` : '还没解锁'));
      }
      else card.append(btn(`解锁 ${costText(node.cost) || ''}`.trim(), 'primary', 'techBuy', node.id));
    }
  }

  function placePop(card, item) {
    const layout = opts.getLayout();
    if (!layout || item.x == null) {
      card.style.left = '12px';
      card.style.top = '40%';
      return;
    }
    const x = layout.ox + item.x * layout.scale;
    const y = layout.oy + item.y * layout.scale;
    const width = Math.min(280, layout.rect.width - 16);
    card.style.left = `${Math.max(8, Math.min(x, layout.rect.width - width - 8))}px`;
    card.style.top = `${Math.max(8, Math.min(y, layout.rect.height - 40))}px`;
  }

  function renderPop(account, session) {
    pop.replaceChildren();
    if (!session.pop || session.busy) {
      pop.hidden = true;
      return;
    }
    pop.hidden = false;
    const card = el('div', 'pop');
    fillPop(card, account, session);
    pop.append(card);
    placePop(card, session.pop);
  }

  function renderNight(session) {
    const battle = session.battle;
    const hero = battle ? sortieTarget(battle) : null;
    if (!hero || session.screen !== 'battle') {
      night.hidden = true;
      night.replaceChildren();
      return;
    }
    night.hidden = false;
    night.replaceChildren();
    const label = `让${HEROES[hero.id].name}出击`;
    if (session.flags.ads) night.append(btn(label, 'primary', 'revive'));
    else {
      const today = new Date();
      const key = `${today.getFullYear()}-${today.getMonth() + 1}-${today.getDate()}`;
      if (opts.getAccount().freeReviveDay !== key) night.append(btn(label, 'primary', 'freeRevive'));
    }
  }

  function renderSpeed(session) {
    if (!speed) return;
    const battle = session.battle;
    const on = session.screen === 'battle' && battle && battle.phase === 'night';
    if (!on) {
      speed.hidden = true;
      speed.replaceChildren();
      return;
    }
    speed.hidden = false;
    speed.replaceChildren();
    const rate = session.battleSpeed || 1;
    speed.append(btn(`${rate}倍`, rate > 1 ? 'primary speed-btn hot' : 'primary speed-btn', 'speed'));
  }

  function renderSheet(account, session) {
    const battle = session.battle;
    const nightPhase = session.screen === 'battle' && battle && battle.phase === 'night';
    sheet.hidden = !!nightPhase;
    if (nightPhase) {
      sheet.replaceChildren();
      const stale = sheet.parentNode.querySelector('.rogue-mask');
      if (stale) stale.remove();
      return;
    }
    const body = el('div', 'body');
    const showTabs = !session.sub && session.screen !== 'result';
    if (session.screen === 'result') renderResult(body, session);
    else if (session.sub) renderSub(body, account, session);
    else if (session.screen === 'battle') renderDawn(body, account, session);
    else if (session.tab === 'hero') renderHeroes(body, account, session, 'camp', null);
    else if (session.tab === 'wall') renderWall(body, account);
    else if (session.tab === 'recruit') renderRecruit(body, account, session);
    else renderMarch(body, account, session);
    sheet.replaceChildren(body);
    const card = session.screen !== 'result' && !session.sub ? heroCard(account, session) : null;
    if (card) sheet.append(card);
    if (showTabs) {
      const tabs = el('div', 'tabs');
      const list = session.screen === 'battle' ? BATTLE_TABS.filter((tab) => tab.on) : CAMP_TABS;
      for (const tab of list) {
        const current = session.screen === 'battle' ? (session.battleTab || 'hero') : session.tab;
        const node = btn('', current === tab.id ? 'tab on' : 'tab', 'tab', tab.id);
        const key = ART_KEYS.tab[tab.id];
        node.append(labeledIcon(key, tab.title));
        tabs.append(node);
      }
      sheet.append(tabs);
    }
    renderRogueMask(session);
  }

  function live() {
    const session = opts.getSession();
    const account = opts.getAccount();
    const battle = session.battle;
    if (battle && battle.phase === 'night' && session.screen === 'battle') {
      return [
        'night',
        session.rev,
        session.battleSpeed || 1,
        session.toast || '',
        session.busy ? 1 : 0,
        session.pop?.kind || '',
        battle.nightIndex,
        battle.revivesUsed,
        sortieTarget(battle)?.id || '',
        account.freeReviveDay || '',
        session.flags?.ads ? 1 : 0,
      ].join('|');
    }
    const clock = account.stamina <= 0 || (session.tipUntil && performance.now() < session.tipUntil)
      ? Math.floor(performance.now() / 1000)
      : 0;
    return [
      session.rev,
      session.screen,
      session.tab,
      session.heroPick,
      session.heroCard?.id || '',
      session.heroCard?.slot || '',
      session.cardPulse || 0,
      session.chapter,
      session.stageIndex,
      session.battleTab,
      session.battleSpeed || 1,
      session.sub?.name,
      session.sub?.id,
      session.pop?.kind,
      session.pop?.id,
      session.pop?.index,
      session.swapId,
      session.toast,
      session.busy ? 1 : 0,
      clock,
      account.bank,
      account.teeth,
      account.stamina,
      account.mastery,
      account.wallHp,
      account.medic,
      account.deployed.join(','),
      account.owned.join(','),
      account.day.key,
      account.day.signed ? 1 : 0,
      account.day.stipend ? 1 : 0,
      account.bank,
      account.day.ads.recruit || 0,
      account.day.ads.stamina,
      account.gear.bag.length,
      JSON.stringify(account.train || {}),
      JSON.stringify(account.skill || {}),
      JSON.stringify(account.gear.worn || {}),
      account.gear.bag.map((item) => `${item.id}:${item.plus}`).join(','),
      battle ? (() => {
        const common = [
          battle.phase,
          battle.nightIndex,
          battle.deploy.join(','),
          JSON.stringify(battle.levels),
          JSON.stringify(battle.tech),
          battle.repaired ? 1 : 0,
          battle.revivesUsed,
          battle.rewards?.coins,
          battle.rewards?.doubled ? 1 : 0,
          sortieTarget(battle)?.id || '',
        ];
        // 夜战中资源/城门/工事血量由 Canvas HUD 绘制，底部 DOM 面板隐藏，
        // 不纳入签名，避免这些每帧波动的数值导致隐藏面板每帧重建。
        if (battle.phase === 'night') return common.join(';');
        return common.concat([
          battle.wood,
          battle.food,
          battle.gold,
          Math.ceil(battle.gate),
          battle.buildings.map((work) => (work ? `${work.kind}${work.level}${work.broken ? 1 : 0}` : '0')).join(','),
        ]).join(';');
      })() : '',
    ].join('|');
  }

  return {
    sync() {
      const session = opts.getSession();
      if (session.busy) return;
      const next = live();
      const account = opts.getAccount();
      if (session.toast && performance.now() < session.toastUntil) {
        toast.hidden = false;
        toast.textContent = session.toast;
      } else if (!toast.hidden) {
        toast.hidden = true;
      }
      if (next === signature) {
        // 夜战没有弹窗：不做 DOM 查询，避免每帧无谓地遍历节点。
        if (session.pop) {
          const card = pop.querySelector('.pop');
          if (card) placePop(card, session.pop);
        }
        return;
      }
      const previous = sheet.querySelector('.body');
      const scroll = previous ? previous.scrollTop : 0;
      const prevCard = sheet.querySelector('.hero-card');
      const cardScroll = prevCard ? prevCard.scrollTop : 0;
      const cardId = session.heroCard?.id || '';
      const prevGrid = sheet.querySelector('.grid');
      const gridScroll = prevGrid ? prevGrid.scrollTop : 0;
      const prevPop = pop.querySelector('.pop');
      const popScroll = prevPop ? prevPop.scrollTop : 0;
      signature = next;
      renderNight(session);
      renderSpeed(session);
      renderPop(account, session);
      renderSheet(account, session);
      const body = sheet.querySelector('.body');
      if (body) body.scrollTop = scroll;
      const card = sheet.querySelector('.hero-card');
      if (card && cardId) card.scrollTop = cardScroll;
      const grid = sheet.querySelector('.grid');
      if (grid) grid.scrollTop = gridScroll;
      const nextPop = pop.querySelector('.pop');
      if (nextPop) nextPop.scrollTop = popScroll;
    },
    pulse() {
      sheet.classList.remove('flash');
      void sheet.offsetWidth;
      sheet.classList.add('flash');
    },
    playLoot(items) {
      if (!fx || !items || !items.length) return;
      const rect = fx.getBoundingClientRect();
      const originX = lastPoint.x - rect.left;
      const originY = lastPoint.y - rect.top;
      const banner = el('div', 'loot-banner');
      banner.append(el('strong', '', '获得奖励'));
      const row = el('div', 'loot-row');
      for (const item of items) {
        const chip = el('div', 'loot-chip');
        const img = iconImg(lootIcon(item), 'loot-ico');
        if (img) chip.append(img);
        chip.append(el('span', '', lootLabel(item)));
        row.append(chip);
      }
      banner.append(row);
      fx.append(banner);
      const layout = opts.getLayout();
      const targetX = layout ? layout.rect.width - 36 : rect.width - 36;
      const targetY = layout ? 28 : 28;
      items.forEach((item, index) => {
        const fly = el('div', 'loot-fly');
        const img = iconImg(lootIcon(item));
        if (img) fly.append(img);
        fly.append(document.createTextNode(lootLabel(item)));
        fly.style.left = `${originX}px`;
        fly.style.top = `${originY}px`;
        fly.style.setProperty('--dx', `${targetX - originX}px`);
        fly.style.setProperty('--dy', `${targetY - originY}px`);
        fly.style.animationDelay = `${0.55 + index * 0.08}s`;
        fx.append(fly);
      });
      setTimeout(() => banner.remove(), 900);
      setTimeout(() => {
        fx.querySelectorAll('.loot-fly').forEach((node) => node.remove());
      }, 1700);
    },
    playRecruit(result) {
      const pulls = result?.ten && Array.isArray(result.pulls) ? result.pulls : (result?.id ? [result] : []);
      if (!pulls.length) return Promise.resolve();
      const ten = pulls.length > 1;
      modal.hidden = false;
      modal.classList.add('recruit-open');
      modal.replaceChildren();
      const stage = el('div', `recruit-reveal${ten ? ' ten' : (pulls[0].ownedNew ? ' new' : ' dup')}`);
      stage.append(el('div', 'recruit-burst'));
      const backUrl = artUrl('ui/recruit_back');
      const makeFlip = (pull, index) => {
        const spec = HEROES[pull.id] || { name: '英雄' };
        const flip = el('div', `recruit-flip${pull.ownedNew ? ' new' : ' dup'}`);
        if (ten) flip.style.setProperty('--i', String(index));
        const back = el('div', 'recruit-face back');
        if (backUrl) back.style.backgroundImage = `url("${backUrl}")`;
        const front = el('div', 'recruit-face front');
        const face = artUrl(ART_KEYS.hero(pull.id));
        if (face) {
          const img = el('img');
          img.src = face;
          img.alt = '';
          front.append(img);
        } else {
          front.style.background = spec.color || '#243044';
        }
        const copy = el('div', 'recruit-copy');
        copy.append(el('strong', '', spec.name));
        copy.append(el('div', 'muted', pull.ownedNew ? '加入名册' : `碎片 +${pull.shards || 2}`));
        front.append(copy);
        flip.append(back, front);
        return flip;
      };
      if (ten) {
        const grid = el('div', 'recruit-ten');
        pulls.forEach((pull, index) => grid.append(makeFlip(pull, index)));
        stage.append(grid);
      } else {
        stage.append(makeFlip(pulls[0], 0));
      }
      stage.append(el('p', '', result.msg || (pulls[0].ownedNew ? `${HEROES[pulls[0].id]?.name || '英雄'}加入名册` : `${HEROES[pulls[0].id]?.name || '英雄'}碎片`)));
      const close = btn('收下', 'primary wide', 'noop');
      stage.append(close);
      modal.append(stage);
      close.disabled = true;
      const armAt = ten ? 2400 : 1300;
      const closeAt = ten ? 9800 : 6500;
      return new Promise((resolve) => {
        let done = false;
        let armed = false;
        const finish = () => {
          if (done || !armed) return;
          done = true;
          modal.hidden = true;
          modal.classList.remove('recruit-open');
          modal.replaceChildren();
          resolve();
        };
        close.addEventListener('click', finish);
        modal.addEventListener('click', (event) => {
          if (event.target === modal) finish();
        });
        setTimeout(() => {
          armed = true;
          close.disabled = false;
          stage.classList.add('shown');
        }, armAt);
        setTimeout(finish, closeAt);
      });
    },
    mockAd() {
      modal.hidden = false;
      modal.replaceChildren();
      const panel = el('section', 'panel');
      panel.append(el('h2', '', '广告播放中'));
      panel.append(el('p', '', '看完才发奖。中途关掉就没有。'));
      const bar = el('div', 'ad-bar');
      bar.append(el('span'));
      panel.append(bar);
      const cancel = btn('放弃奖励', 'ghost', 'noop');
      panel.append(cancel);
      modal.append(panel);
      return new Promise((resolve) => {
        const timer = setTimeout(() => {
          modal.hidden = true;
          resolve(true);
        }, 3200);
        cancel.addEventListener('click', () => {
          clearTimeout(timer);
          modal.hidden = true;
          resolve(false);
        }, { once: true });
      });
    },
  };
}
