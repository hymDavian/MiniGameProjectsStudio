/**
 * Billboard VFX from prebaked pixelfx sprite sheets (MIT, patch-gg/pixelfx).
 * Plus lightweight procedural skill shapes (line wave / ground ring).
 */

const CATALOG = {
  'hit-spark': { file: 'hit-spark', scale: 2.1, y: 0.95 },
  'blunt-hit': { file: 'blunt-hit', scale: 2.4, y: 0.65 },
  'crit-hit': { file: 'crit-hit', scale: 2.6, y: 0.85 },
  'cartoon-pow': { file: 'cartoon-pow', scale: 3.0, y: 1.05 },
  'collect-burst': { file: 'collect-burst', scale: 2.0, y: 0.55 },
  poof: { file: 'poof', scale: 2.3, y: 0.6 },
  heal: { file: 'heal', scale: 2.5, y: 0.4 },
};

const MAX_LIVE = 22;

const LINE_VFX = new Set(['slash_line', 'moon_line', 'bolt_line', 'arrow_line']);

// 图集优先取 webp（体积约 PNG 的 1/4），老图或个别环境回退 png
function sheetUrls(base, id) {
  return [`${base}${id}/${id}.webp`, `${base}${id}/${id}.png`];
}
function metaUrl(base, id) {
  return `${base}${id}/${id}.json`;
}

function loadFirst(loader, urls) {
  return new Promise((resolve, reject) => {
    let i = 0;
    const next = () => {
      if (i >= urls.length) { reject(new Error(`fx sheet ${urls.join(' | ')}`)); return; }
      loader.load(urls[i++], resolve, undefined, next);
    };
    next();
  });
}

function applyFrame(tex, fr, sheetW, sheetH) {
  tex.repeat.set(fr.w / sheetW, fr.h / sheetH);
  tex.offset.set(fr.x / sheetW, 1 - (fr.y + fr.h) / sheetH);
  tex.needsUpdate = true;
}

function trimLive(live, retire) {
  while (live.length >= MAX_LIVE) {
    const old = live.shift();
    retire(old);
  }
}

export function createPixelFxSystem(THREE, parent, opts = {}) {
  const base = opts.baseUrl || './assets/fx/';
  const loader = new THREE.TextureLoader();
  const packs = new Map();
  const live = [];
  let ready = false;
  let loadPromise = null;

  async function loadOne(id) {
    const def = CATALOG[id];
    if (!def) return null;
    const [img, json] = await Promise.all([
      loadFirst(loader, sheetUrls(base, def.file)),
      fetch(metaUrl(base, def.file)).then((r) => {
        if (!r.ok) throw new Error(`fx meta ${id}`);
        return r.json();
      }),
    ]);
    img.magFilter = THREE.NearestFilter;
    img.minFilter = THREE.NearestFilter;
    img.generateMipmaps = false;
    if (THREE.SRGBColorSpace) img.colorSpace = THREE.SRGBColorSpace;
    img.wrapS = THREE.ClampToEdgeWrapping;
    img.wrapT = THREE.ClampToEdgeWrapping;
    const pf = json.meta?.pixelfx || {};
    const sheetW = json.meta?.size?.w || img.image.width;
    const sheetH = json.meta?.size?.h || img.image.height;
    const frames = (json.frames || []).map((f) => ({
      ...f.frame,
      duration: (f.duration || 33) / 1000,
    }));
    const pack = {
      id,
      def,
      tex: img,
      frames,
      sheetW,
      sheetH,
      pivot: pf.pivot || [frames[0]?.w / 2 || 32, frames[0]?.h || 32],
      fps: pf.fps || 30,
    };
    packs.set(id, pack);
    return pack;
  }

  function ensureLoaded() {
    if (loadPromise) return loadPromise;
    loadPromise = Promise.all(Object.keys(CATALOG).map((id) => loadOne(id).catch(() => null)))
      .then(() => { ready = true; })
      .catch(() => { ready = packs.size > 0; });
    return loadPromise;
  }

  function retire(entry) {
    if (entry.sprite?.parent) entry.sprite.parent.remove(entry.sprite);
    if (entry.mesh?.parent) entry.mesh.parent.remove(entry.mesh);
    if (entry.kind === 'wave' || entry.kind === 'ring') {
      entry.geo?.dispose?.();
      entry.mat?.dispose?.();
    } else {
      // 帧动画用的是 pack.tex.clone()，与图集共享 Source。
      // 若 dispose clone.map，通关后长期战斗会把图集弄坏，后续特效全灭。
      if (entry.mat) {
        entry.mat.map = null;
        entry.mat.dispose?.();
      }
    }
    entry.dead = true;
  }

  function spawn(id, x, y, z, extra = {}) {
    const pack = packs.get(id);
    if (!pack || !pack.frames.length) return null;
    trimLive(live, retire);
    const tex = pack.tex.clone();
    tex.needsUpdate = true;
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      // 不与战争迷雾平面抢深度，避免换章后特效被雾片挡住
      depthTest: false,
      opacity: extra.opacity != null ? extra.opacity : 0.95,
      color: extra.color != null ? extra.color : 0xffffff,
    });
    const sprite = new THREE.Sprite(mat);
    const fr0 = pack.frames[0];
    const [pvx, pvy] = pack.pivot;
    sprite.center.set(pvx / fr0.w, 1 - pvy / fr0.h);
    const sc = (extra.scale || pack.def.scale) * (fr0.w / 64);
    sprite.scale.set(sc, sc * (fr0.h / fr0.w), 1);
    sprite.position.set(x, y + (extra.yLift != null ? extra.yLift : pack.def.y), z);
    sprite.renderOrder = 24;
    applyFrame(tex, fr0, pack.sheetW, pack.sheetH);
    parent.add(sprite);
    const entry = {
      kind: 'sprite',
      pack,
      sprite,
      mat,
      tex,
      frame: 0,
      acc: 0,
      dead: false,
      vx: extra.vx || 0,
      vz: extra.vz || 0,
      age: 0,
      life: extra.life != null ? extra.life : null,
    };
    live.push(entry);
    return entry;
  }

  function spawnSlashWave(x, y, z, ang, range, style = {}) {
    trimLive(live, retire);
    const tint = style.color != null ? style.color : 0xffe082;
    const w = style.width != null ? style.width : 1.35;
    const h = style.height != null ? style.height : 0.48;
    const speed = style.speed != null ? style.speed : 12;
    const geo = new THREE.PlaneGeometry(w, h);
    const mat = new THREE.MeshBasicMaterial({
      color: tint,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    const ox = Math.cos(ang) * 0.45;
    const oz = Math.sin(ang) * 0.45;
    mesh.position.set(x + ox, y + (style.yLift != null ? style.yLift : 0.72), z + oz);
    mesh.rotation.order = 'YXZ';
    mesh.rotation.y = -ang + Math.PI / 2;
    mesh.rotation.x = -0.28;
    mesh.renderOrder = 13;
    parent.add(mesh);
    const life = Math.max(0.18, (range || 3) / speed);
    live.push({
      kind: 'wave',
      mesh,
      mat,
      geo,
      vx: Math.cos(ang) * speed,
      vz: Math.sin(ang) * speed,
      age: 0,
      life,
      dead: false,
      trailAcc: 0,
      trailId: style.trail || 'hit-spark',
      trailEvery: style.trailEvery != null ? style.trailEvery : 0.05,
      groundY: y,
    });
    // muzzle flash at cast
    spawn(style.muzzle || 'crit-hit', x, y, z, {
      scale: style.muzzleScale || 1.6,
      yLift: 0.55,
    });
  }

  function spawnGroundRing(x, y, z, radius, style = {}) {
    trimLive(live, retire);
    const r = Math.max(0.8, radius || 2);
    const geo = new THREE.RingGeometry(r * 0.35, r, 24);
    const mat = new THREE.MeshBasicMaterial({
      color: style.color != null ? style.color : 0xffab40,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y + 0.08, z);
    mesh.renderOrder = 11;
    parent.add(mesh);
    live.push({
      kind: 'ring',
      mesh,
      mat,
      geo,
      age: 0,
      life: style.life != null ? style.life : 0.45,
      dead: false,
      grow: style.grow != null ? style.grow : 1.35,
    });
    spawn('blunt-hit', x, y, z, { scale: 2.2, yLift: 0.35 });
    spawn(style.burst || 'cartoon-pow', x, y, z, { scale: 1.8, yLift: 0.45 });
  }

  function playLineSkill(x, y, z, ev) {
    const ang = Number.isFinite(ev.aim) ? ev.aim : 0;
    const range = ev.range || 3.2;
    const vfx = ev.vfx || '';
    const moon = vfx === 'moon_line' || ev.skill === 'moon';
    spawnSlashWave(x, y, z, ang, range, {
      color: moon ? 0xb39ddb : 0xffe082,
      width: moon ? 1.7 : 1.25,
      height: moon ? 0.58 : 0.42,
      speed: moon ? 14 : 12,
      yLift: 0.78,
      muzzle: moon ? 'crit-hit' : 'hit-spark',
      muzzleScale: moon ? 2.1 : 1.55,
      trail: moon ? 'crit-hit' : 'hit-spark',
    });
  }

  function playCircleSkill(x, y, z, ev) {
    const r = ev.radius || 2.2;
    const ally = (ev.shape === 'ally_circle') || ev.skill === 'ward' || ev.skill === 'rally';
    spawnGroundRing(x, y, z, r, {
      color: ally ? 0x80cbc4 : 0xff8a65,
      burst: ally ? 'heal' : 'cartoon-pow',
    });
  }

  function playSelfSkill(x, y, z, ev) {
    spawn('heal', x, y, z, { scale: 2.2, yLift: 0.25 });
    spawn('collect-burst', x, y, z, { scale: 1.4, yLift: 0.5 });
  }

  function playTaggedFx(x, y, z, ev) {
    const id = ev.vfx || ev.id || '';
    if (LINE_VFX.has(id)) {
      playLineSkill(x, y, z, { ...ev, vfx: id, range: ev.range || 3.2 });
      return;
    }
    if (id.includes('circle') || id.includes('quake') || id.includes('slam') || id.includes('nova')) {
      playCircleSkill(x, y, z, ev);
      return;
    }
    if (id.includes('heal') || id.includes('buff') || id.includes('ward')) {
      playSelfSkill(x, y, z, ev);
      return;
    }
    spawn('crit-hit', x, y, z, { scale: 1.8, yLift: 0.6 });
  }

  function update(dt) {
    for (let i = live.length - 1; i >= 0; i--) {
      const e = live[i];
      if (e.dead) { live.splice(i, 1); continue; }

      if (e.kind === 'wave') {
        e.age += dt;
        e.mesh.position.x += e.vx * dt;
        e.mesh.position.z += e.vz * dt;
        const t = e.age / e.life;
        e.mat.opacity = Math.max(0, 0.92 * (1 - t * t));
        const stretch = 1 + t * 0.55;
        e.mesh.scale.set(stretch, 1 - t * 0.25, 1);
        e.trailAcc = (e.trailAcc || 0) + dt;
        if (e.trailAcc >= e.trailEvery && e.age < e.life * 0.85) {
          e.trailAcc = 0;
          spawn(e.trailId, e.mesh.position.x, e.groundY, e.mesh.position.z, {
            scale: 1.1,
            yLift: 0.55,
          });
        }
        if (e.age >= e.life) {
          retire(e);
          live.splice(i, 1);
        }
        continue;
      }

      if (e.kind === 'ring') {
        e.age += dt;
        const t = e.age / e.life;
        const s = 1 + t * (e.grow - 1);
        e.mesh.scale.set(s, s, s);
        e.mat.opacity = Math.max(0, 0.85 * (1 - t));
        if (e.age >= e.life) {
          retire(e);
          live.splice(i, 1);
        }
        continue;
      }

      // sprite billboards
      if (e.vx || e.vz) {
        e.sprite.position.x += e.vx * dt;
        e.sprite.position.z += e.vz * dt;
      }
      if (e.life != null) {
        e.age += dt;
        if (e.age >= e.life) {
          retire(e);
          live.splice(i, 1);
          continue;
        }
        if (e.mat) e.mat.opacity = Math.max(0, 0.95 * (1 - e.age / e.life));
      }

      const frames = e.pack.frames;
      e.acc += dt;
      const dur = frames[e.frame]?.duration || (1 / e.pack.fps);
      while (e.acc >= dur && !e.dead) {
        e.acc -= dur;
        e.frame += 1;
        if (e.frame >= frames.length) {
          retire(e);
          live.splice(i, 1);
          break;
        }
        const fr = frames[e.frame];
        applyFrame(e.tex, fr, e.pack.sheetW, e.pack.sheetH);
        const sc = e.sprite.scale.x;
        e.sprite.scale.y = sc * (fr.h / fr.w);
      }
    }
  }

  function playEvent(kind, x, y, z, ev = {}) {
    if (!ready && packs.size === 0 && kind !== 'skill' && kind !== 'fx') return;
    const hy = y;
    if (kind === 'hit') {
      // 仅暴击：华丽命中片；普通命中由客户端跳过 playEvent
      if (!ev.crit) return;
      if (ev.school === 'magic') spawn('crit-hit', x, hy, z, { scale: 2.2 });
      else if (ev.school === 'pierce') spawn('crit-hit', x, hy, z, { scale: 2.0 });
      else spawn('crit-hit', x, hy, z);
      return;
    }
    if (kind === 'kill') {
      spawn(ev.boss ? 'cartoon-pow' : 'poof', x, hy, z);
      return;
    }
    if (kind === 'skill') {
      const shape = ev.shape || 'none';
      if (shape === 'line' || LINE_VFX.has(ev.vfx)) {
        playLineSkill(x, hy, z, ev);
        return;
      }
      if (shape === 'circle' || shape === 'ally_circle') {
        playCircleSkill(x, hy, z, ev);
        return;
      }
      // self / none buffs — soft aura at feet, not head boom
      if (shape === 'none' || ev.target === 'self') {
        playSelfSkill(x, hy, z, ev);
        return;
      }
      spawn('crit-hit', x, hy, z, { scale: 1.8, yLift: 0.55 });
      return;
    }
    if (kind === 'fx') {
      // skip line tags if skill event already owns presentation; still allow direct fx
      playTaggedFx(x, hy, z, ev);
      return;
    }
    if (kind === 'heal' || kind === 'revive') {
      spawn('heal', x, hy, z);
      return;
    }
    if (kind === 'loot' || kind === 'chest') {
      spawn('collect-burst', x, hy, z);
      return;
    }
    if (kind === 'phase') {
      spawn('cartoon-pow', x, hy, z, { scale: 2.4 });
    }
  }

  ensureLoaded();

  return {
    catalog: CATALOG,
    ensureLoaded,
    spawn,
    playEvent,
    update,
    get ready() { return ready; },
    get liveCount() { return live.length; },
  };
}
