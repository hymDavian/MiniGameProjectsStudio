/**
 * Scarlet Oath procedural building kit (voxel-chibi style).
 * Inspired by RTS decorative / racial / neutral structures, but recolored,
 * reshaped, and re-ornamented — original geometry for this project.
 */
const MAT_CACHE = new Map();
const EDGE_MAT_CACHE = new Map();

function col(hex) {
  if (typeof hex === 'number') return hex;
  if (!hex) return 0xffffff;
  return parseInt(String(hex).replace('#', ''), 16);
}

function punchHex(hex, satMul = 1.32, litAdd = 0.04) {
  const n = col(hex);
  let r = ((n >> 16) & 255) / 255;
  let g = ((n >> 8) & 255) / 255;
  let b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  let l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      default: h = (r - g) / d + 4; break;
    }
    h /= 6;
  }
  s = Math.min(1, s * satMul);
  l = Math.max(0.1, Math.min(0.9, l + litAdd));
  const hue2rgb = (p, q, t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  if (s === 0) r = g = b = l;
  else {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h + 1 / 3);
    g = hue2rgb(p, q, h);
    b = hue2rgb(p, q, h - 1 / 3);
  }
  return (Math.round(r * 255) << 16) | (Math.round(g * 255) << 8) | Math.round(b * 255);
}

function mat(THREE, hex, opts = {}) {
  const punched = punchHex(hex, opts.satMul ?? 1.32, opts.litAdd ?? 0.04);
  const emSrc = opts.emissive != null ? punchHex(opts.emissive, 1.2, 0.02) : punched;
  const baseEm = opts.emissiveIntensity != null ? opts.emissiveIntensity : 0.12;
  const rough = opts.roughness ?? 0.55;
  const metal = opts.metalness ?? 0.12;
  const key = `${punched}|${rough}|${metal}|${emSrc}|${baseEm}|flat`;
  let m = MAT_CACHE.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color: punched,
      roughness: rough,
      metalness: metal,
      emissive: emSrc,
      emissiveIntensity: baseEm,
      flatShading: true,
    });
    m.userData.entityLit = true;
    m.userData.baseEmissiveIntensity = baseEm;
    MAT_CACHE.set(key, m);
  }
  return m;
}

function edgeMat(THREE) {
  let m = EDGE_MAT_CACHE.get('edge');
  if (!m) {
    m = new THREE.LineBasicMaterial({ color: 0x1a1410, transparent: true, opacity: 0.55, depthWrite: false });
    EDGE_MAT_CACHE.set('edge', m);
  }
  return m;
}

function box(THREE, w, h, d, color, x, y, z, opts) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(THREE, color, opts));
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  if (!opts?.noEdge) {
    const line = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 22), edgeMat(THREE));
    line.raycast = () => {};
    mesh.add(line);
  }
  return mesh;
}

function cyl(THREE, rTop, rBot, h, color, x, y, z, segs = 7, opts) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, segs), mat(THREE, color, opts));
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function cone(THREE, r, h, color, x, y, z, segs = 7, opts) {
  const mesh = new THREE.Mesh(new THREE.ConeGeometry(r, h, segs), mat(THREE, color, opts));
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function sphere(THREE, r, color, x, y, z, segs = 8, opts) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, segs, segs), mat(THREE, color, opts));
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function paletteOf(spec) {
  const p = spec?.palette || {};
  return {
    primary: p.primary || '#8d6e63',
    secondary: p.secondary || '#5d4037',
    accent: p.accent || '#c62828',
    roof: p.roof || '#455a64',
    trim: p.trim || '#eceff1',
    glow: p.glow || null,
  };
}

function basePlinth(THREE, root, pal, w = 2.2, d = 2.2, h = 0.18) {
  root.add(box(THREE, w, h, d, pal.secondary, 0, h * 0.5, 0));
}

function peakedRoof(THREE, root, pal, w, d, y, rise = 0.55) {
  root.add(box(THREE, w * 1.08, 0.12, d * 1.08, pal.roof, 0, y, 0));
  const left = box(THREE, w * 1.1, rise, d * 1.05, pal.roof, 0, y + rise * 0.45, 0);
  left.scale.set(1, 1, 1);
  left.rotation.z = 0.55;
  left.position.x = -w * 0.22;
  root.add(left);
  const right = box(THREE, w * 1.1, rise, d * 1.05, pal.roof, 0, y + rise * 0.45, 0);
  right.rotation.z = -0.55;
  right.position.x = w * 0.22;
  root.add(right);
  root.add(box(THREE, 0.12, rise * 0.9, d * 1.12, pal.trim, 0, y + rise * 0.55, 0));
}

function banner(THREE, root, pal, x, y, z) {
  root.add(cyl(THREE, 0.04, 0.05, 1.1, pal.trim, x, y, z, 5));
  root.add(box(THREE, 0.35, 0.45, 0.04, pal.accent, x + 0.22, y + 0.15, z));
}

function windowPane(THREE, root, pal, x, y, z, w = 0.28, h = 0.32) {
  const glow = pal.glow
    ? { emissive: pal.glow, emissiveIntensity: 0.45 }
    : { emissive: '#ffecb3', emissiveIntensity: 0.25 };
  root.add(box(THREE, w, h, 0.06, '#263238', x, y, z));
  root.add(box(THREE, w * 0.72, h * 0.72, 0.07, pal.glow || '#ffe082', x, y, z + 0.01, glow));
}

function buildDecorShed(THREE, root, pal) {
  basePlinth(THREE, root, pal, 2.0, 1.6, 0.14);
  root.add(box(THREE, 1.7, 1.1, 1.3, pal.primary, 0, 0.7, 0));
  peakedRoof(THREE, root, pal, 1.9, 1.5, 1.3, 0.45);
  root.add(box(THREE, 0.45, 0.7, 0.08, pal.secondary, 0, 0.55, 0.66));
  root.add(box(THREE, 0.55, 0.35, 0.55, pal.accent, 0.85, 0.35, 0.15));
}

function buildDecorHay(THREE, root, pal) {
  root.add(box(THREE, 1.1, 0.7, 0.8, pal.primary, -0.35, 0.35, 0));
  root.add(box(THREE, 0.9, 0.55, 0.7, pal.secondary, 0.45, 0.28, 0.15));
  root.add(cyl(THREE, 0.35, 0.38, 0.7, pal.accent, 0.1, 0.85, -0.1, 8));
  root.add(box(THREE, 1.4, 0.08, 1.2, pal.trim, 0, 0.04, 0));
}

function buildDecorCrates(THREE, root, pal) {
  root.add(box(THREE, 0.7, 0.55, 0.7, pal.primary, -0.4, 0.28, 0.1));
  root.add(box(THREE, 0.55, 0.45, 0.55, pal.secondary, 0.35, 0.23, -0.15));
  root.add(box(THREE, 0.5, 0.4, 0.5, pal.accent, 0.05, 0.72, 0.05));
  root.add(box(THREE, 0.9, 0.12, 0.18, pal.trim, -0.4, 0.58, 0.1));
}

function buildDecorWell(THREE, root, pal) {
  basePlinth(THREE, root, pal, 1.6, 1.6, 0.12);
  root.add(cyl(THREE, 0.7, 0.78, 0.7, pal.primary, 0, 0.45, 0, 10));
  root.add(cyl(THREE, 0.45, 0.45, 0.2, '#1a237e', 0, 0.55, 0, 10, { metalness: 0.4, roughness: 0.35 }));
  root.add(box(THREE, 0.12, 1.1, 0.12, pal.trim, -0.55, 1.0, 0));
  root.add(box(THREE, 0.12, 1.1, 0.12, pal.trim, 0.55, 1.0, 0));
  root.add(box(THREE, 1.3, 0.1, 0.12, pal.secondary, 0, 1.55, 0));
  root.add(cone(THREE, 0.75, 0.45, pal.roof, 0, 1.85, 0, 6));
  root.add(cyl(THREE, 0.04, 0.04, 0.5, pal.accent, 0, 1.1, 0.35, 4));
}

function buildDecorLantern(THREE, root, pal) {
  root.add(cyl(THREE, 0.12, 0.18, 0.25, pal.secondary, 0, 0.12, 0, 6));
  root.add(cyl(THREE, 0.06, 0.07, 1.6, pal.trim, 0, 0.95, 0, 5));
  root.add(box(THREE, 0.35, 0.4, 0.35, '#263238', 0, 1.85, 0));
  root.add(box(THREE, 0.28, 0.3, 0.28, pal.glow || '#ffecb3', 0, 1.85, 0, {
    emissive: pal.glow || '#ffecb3', emissiveIntensity: 0.7,
  }));
  root.add(cone(THREE, 0.28, 0.22, pal.roof, 0, 2.15, 0, 5));
}

function buildDecorRuin(THREE, root, pal) {
  root.add(box(THREE, 0.55, 1.8, 0.45, pal.primary, -0.7, 0.9, 0));
  root.add(box(THREE, 0.55, 1.5, 0.45, pal.primary, 0.7, 0.75, 0));
  root.add(box(THREE, 1.9, 0.35, 0.5, pal.secondary, 0, 1.85, 0));
  root.add(box(THREE, 0.4, 0.55, 0.35, pal.accent, -0.15, 0.28, 0.35));
  root.add(box(THREE, 0.7, 0.2, 0.7, pal.trim, 0.35, 0.1, -0.4));
}

function buildDecorStall(THREE, root, pal) {
  root.add(box(THREE, 1.8, 0.15, 1.0, pal.primary, 0, 0.75, 0));
  root.add(box(THREE, 0.1, 0.75, 0.1, pal.trim, -0.8, 0.38, 0.4));
  root.add(box(THREE, 0.1, 0.75, 0.1, pal.trim, 0.8, 0.38, 0.4));
  root.add(box(THREE, 0.1, 0.75, 0.1, pal.trim, -0.8, 0.38, -0.4));
  root.add(box(THREE, 0.1, 0.75, 0.1, pal.trim, 0.8, 0.38, -0.4));
  root.add(box(THREE, 2.0, 0.08, 1.2, pal.roof, 0, 1.35, 0));
  root.add(box(THREE, 2.0, 0.55, 0.08, pal.accent, 0, 1.1, -0.55));
  root.add(box(THREE, 0.35, 0.25, 0.35, pal.secondary, -0.4, 0.95, 0.1));
  root.add(box(THREE, 0.3, 0.22, 0.3, pal.glow || '#ffcc80', 0.35, 0.93, 0.05));
}

function buildDecorTent(THREE, root, pal) {
  root.add(cone(THREE, 1.05, 1.7, pal.primary, 0, 0.95, 0, 6));
  root.add(cone(THREE, 0.35, 0.45, pal.accent, 0, 1.85, 0, 5));
  root.add(box(THREE, 0.55, 0.7, 0.08, pal.secondary, 0, 0.45, 0.75));
  root.add(cyl(THREE, 0.05, 0.05, 1.9, pal.trim, 0, 0.95, 0, 4));
}

function buildHuHall(THREE, root, pal) {
  basePlinth(THREE, root, pal, 2.8, 2.4, 0.2);
  root.add(box(THREE, 2.4, 1.6, 2.0, pal.primary, 0, 1.0, 0));
  root.add(box(THREE, 1.2, 1.1, 0.9, pal.secondary, 0, 2.15, 0));
  peakedRoof(THREE, root, pal, 2.6, 2.2, 1.85, 0.65);
  root.add(cone(THREE, 0.35, 0.55, pal.accent, 0, 3.0, 0, 5));
  windowPane(THREE, root, pal, -0.7, 1.1, 1.02);
  windowPane(THREE, root, pal, 0.7, 1.1, 1.02);
  banner(THREE, root, pal, -1.15, 1.7, 0.95);
  banner(THREE, root, pal, 1.15, 1.7, 0.95);
  root.add(box(THREE, 0.55, 0.95, 0.12, pal.trim, 0, 0.65, 1.05));
}

function buildHuBarracks(THREE, root, pal) {
  basePlinth(THREE, root, pal, 2.5, 2.0, 0.16);
  root.add(box(THREE, 2.2, 1.35, 1.7, pal.primary, 0, 0.85, 0));
  peakedRoof(THREE, root, pal, 2.4, 1.9, 1.55, 0.5);
  root.add(box(THREE, 0.7, 1.0, 0.12, pal.secondary, 0, 0.65, 0.9));
  root.add(box(THREE, 0.85, 0.35, 0.55, pal.accent, 1.0, 0.35, 0.55));
  root.add(cyl(THREE, 0.08, 0.08, 1.4, pal.trim, -1.0, 1.4, 0.7, 4));
  root.add(box(THREE, 0.4, 0.25, 0.05, pal.accent, -1.0, 2.0, 0.7));
}

function buildHuFarm(THREE, root, pal) {
  basePlinth(THREE, root, pal, 2.2, 1.8, 0.12);
  root.add(box(THREE, 1.8, 1.0, 1.4, pal.primary, 0, 0.62, 0));
  peakedRoof(THREE, root, pal, 2.0, 1.6, 1.15, 0.48);
  root.add(box(THREE, 0.9, 0.55, 0.7, pal.secondary, 0.95, 0.35, 0.2));
  root.add(cyl(THREE, 0.28, 0.3, 0.55, pal.accent, -0.85, 0.4, 0.55, 7));
}

function buildHuTower(THREE, root, pal) {
  basePlinth(THREE, root, pal, 1.6, 1.6, 0.18);
  root.add(box(THREE, 1.25, 2.4, 1.25, pal.primary, 0, 1.35, 0));
  root.add(box(THREE, 1.55, 0.35, 1.55, pal.secondary, 0, 2.65, 0));
  for (const [x, z] of [[-0.65, -0.65], [0.65, -0.65], [-0.65, 0.65], [0.65, 0.65]]) {
    root.add(box(THREE, 0.28, 0.45, 0.28, pal.trim, x, 2.95, z));
  }
  root.add(cone(THREE, 0.55, 0.7, pal.roof, 0, 3.3, 0, 6));
  windowPane(THREE, root, pal, 0, 1.8, 0.64, 0.24, 0.3);
  banner(THREE, root, pal, 0.7, 2.2, 0.55);
}

function buildHuForge(THREE, root, pal) {
  basePlinth(THREE, root, pal, 2.3, 2.0, 0.16);
  root.add(box(THREE, 2.0, 1.2, 1.6, pal.primary, 0, 0.76, 0));
  peakedRoof(THREE, root, pal, 2.2, 1.8, 1.4, 0.42);
  root.add(cyl(THREE, 0.28, 0.32, 1.5, pal.secondary, 0.7, 1.7, -0.35, 8));
  root.add(box(THREE, 0.7, 0.45, 0.7, pal.accent, -0.55, 0.45, 0.7, {
    emissive: pal.glow || '#ff6d00', emissiveIntensity: 0.55,
  }));
  root.add(box(THREE, 0.55, 0.8, 0.1, pal.trim, 0, 0.55, 0.85));
}

function buildHuSanctum(THREE, root, pal) {
  basePlinth(THREE, root, pal, 2.2, 2.2, 0.16);
  root.add(box(THREE, 1.6, 1.5, 1.6, pal.primary, 0, 0.95, 0));
  root.add(cyl(THREE, 0.55, 0.7, 0.9, pal.secondary, 0, 2.1, 0, 8));
  root.add(sphere(THREE, 0.38, pal.glow || '#80deea', 0, 2.75, 0, 10, {
    emissive: pal.glow || '#80deea', emissiveIntensity: 0.65,
  }));
  for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
    root.add(box(THREE, 0.25, 1.2, 0.25, pal.trim, Math.cos(a) * 0.95, 0.7, Math.sin(a) * 0.95));
  }
  windowPane(THREE, root, pal, 0, 1.1, 0.82, 0.3, 0.45);
}

function buildOrHall(THREE, root, pal) {
  basePlinth(THREE, root, pal, 2.8, 2.5, 0.22);
  root.add(box(THREE, 2.5, 1.4, 2.1, pal.primary, 0, 0.9, 0));
  root.add(box(THREE, 1.4, 1.0, 1.2, pal.secondary, 0, 2.0, 0));
  // asymmetric tusks / spikes instead of neat human roof
  root.add(box(THREE, 2.7, 0.35, 2.3, pal.roof, 0, 1.7, 0));
  root.add(cone(THREE, 0.25, 0.7, pal.trim, -1.0, 2.35, 0.9, 4));
  root.add(cone(THREE, 0.25, 0.7, pal.trim, 1.0, 2.35, 0.9, 4));
  root.add(cone(THREE, 0.35, 0.9, pal.accent, 0, 2.85, 0, 5));
  root.add(box(THREE, 0.7, 1.0, 0.15, pal.secondary, 0, 0.65, 1.1));
  banner(THREE, root, pal, -1.2, 1.5, 1.0);
}

function buildOrBarracks(THREE, root, pal) {
  basePlinth(THREE, root, pal, 2.4, 2.0, 0.16);
  root.add(box(THREE, 2.1, 1.25, 1.6, pal.primary, 0, 0.8, 0));
  root.add(box(THREE, 2.3, 0.3, 1.8, pal.roof, 0, 1.5, 0));
  root.add(cone(THREE, 0.2, 0.55, pal.trim, -0.8, 1.9, 0.6, 4));
  root.add(cone(THREE, 0.2, 0.55, pal.trim, 0.8, 1.9, 0.6, 4));
  root.add(box(THREE, 0.8, 0.9, 0.12, '#3e2723', 0, 0.6, 0.85));
  root.add(box(THREE, 0.55, 0.4, 0.55, pal.accent, 1.0, 0.35, 0.5));
}

function buildOrBurrow(THREE, root, pal) {
  root.add(sphere(THREE, 1.05, pal.primary, 0, 0.7, 0, 10));
  root.add(box(THREE, 1.6, 0.35, 1.6, pal.secondary, 0, 0.2, 0));
  root.add(cyl(THREE, 0.45, 0.55, 0.55, pal.roof, 0, 1.45, 0, 8));
  root.add(box(THREE, 0.55, 0.45, 0.2, '#212121', 0, 0.55, 0.95));
  root.add(cone(THREE, 0.18, 0.4, pal.trim, -0.7, 1.35, 0.5, 4));
  root.add(cone(THREE, 0.18, 0.4, pal.trim, 0.7, 1.35, 0.5, 4));
}

function buildOrTower(THREE, root, pal) {
  basePlinth(THREE, root, pal, 1.5, 1.5, 0.16);
  root.add(cyl(THREE, 0.55, 0.7, 2.3, pal.primary, 0, 1.3, 0, 7));
  root.add(box(THREE, 1.4, 0.3, 1.4, pal.secondary, 0, 2.5, 0));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    root.add(cone(THREE, 0.14, 0.45, pal.trim, Math.cos(a) * 0.65, 2.85, Math.sin(a) * 0.65, 4));
  }
  root.add(box(THREE, 0.35, 0.35, 0.12, pal.accent, 0, 1.6, 0.65, {
    emissive: pal.glow || '#ff8a65', emissiveIntensity: 0.35,
  }));
}

function buildOrLodge(THREE, root, pal) {
  basePlinth(THREE, root, pal, 2.2, 2.0, 0.14);
  root.add(box(THREE, 1.8, 1.15, 1.5, pal.primary, 0, 0.75, 0));
  root.add(cone(THREE, 1.15, 1.1, pal.roof, 0, 1.85, 0, 6));
  root.add(sphere(THREE, 0.28, pal.glow || '#aed581', 0, 2.5, 0, 8, {
    emissive: pal.glow || '#aed581', emissiveIntensity: 0.55,
  }));
  root.add(cyl(THREE, 0.12, 0.15, 1.3, pal.trim, -0.95, 0.9, 0.55, 5));
  root.add(cyl(THREE, 0.12, 0.15, 1.3, pal.trim, 0.95, 0.9, 0.55, 5));
  root.add(box(THREE, 0.45, 0.65, 0.1, pal.secondary, 0, 0.5, 0.8));
}

function buildNeTree(THREE, root, pal) {
  root.add(cyl(THREE, 0.55, 0.85, 1.6, pal.primary, 0, 0.9, 0, 8));
  root.add(sphere(THREE, 1.15, pal.secondary, 0, 2.2, 0, 10));
  root.add(sphere(THREE, 0.7, pal.accent, 0.55, 2.55, 0.2, 8));
  root.add(sphere(THREE, 0.55, pal.roof, -0.5, 2.4, -0.25, 8));
  root.add(box(THREE, 0.5, 0.75, 0.15, '#1b5e20', 0, 0.55, 0.75));
  root.add(sphere(THREE, 0.22, pal.glow || '#b39ddb', 0.2, 2.9, 0.4, 6, {
    emissive: pal.glow || '#b39ddb', emissiveIntensity: 0.5,
  }));
  for (const a of [0.2, 2.1, 4.0]) {
    root.add(cyl(THREE, 0.12, 0.18, 0.9, pal.trim, Math.cos(a) * 0.9, 0.5, Math.sin(a) * 0.9, 5));
  }
}

function buildNeAncient(THREE, root, pal) {
  root.add(cyl(THREE, 0.7, 1.0, 1.3, pal.primary, 0, 0.75, 0, 8));
  root.add(box(THREE, 1.8, 0.9, 1.1, pal.secondary, 0, 1.7, 0));
  // branch-arms
  const armL = box(THREE, 1.2, 0.35, 0.35, pal.primary, -1.1, 1.85, 0);
  armL.rotation.z = 0.35;
  root.add(armL);
  const armR = box(THREE, 1.2, 0.35, 0.35, pal.primary, 1.1, 1.85, 0);
  armR.rotation.z = -0.35;
  root.add(armR);
  root.add(sphere(THREE, 0.35, pal.accent, -1.7, 2.15, 0, 7));
  root.add(sphere(THREE, 0.35, pal.accent, 1.7, 2.15, 0, 7));
  root.add(cone(THREE, 0.55, 0.7, pal.roof, 0, 2.5, 0, 6));
}

function buildNeMoonwell(THREE, root, pal) {
  basePlinth(THREE, root, pal, 2.0, 2.0, 0.14);
  root.add(cyl(THREE, 0.95, 1.05, 0.55, pal.primary, 0, 0.4, 0, 10));
  root.add(cyl(THREE, 0.7, 0.7, 0.25, pal.glow || '#81d4fa', 0, 0.55, 0, 10, {
    emissive: pal.glow || '#81d4fa', emissiveIntensity: 0.7, metalness: 0.3, roughness: 0.25,
  }));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    root.add(cyl(THREE, 0.08, 0.1, 1.4, pal.trim, Math.cos(a) * 0.95, 1.0, Math.sin(a) * 0.95, 5));
    root.add(sphere(THREE, 0.12, pal.accent, Math.cos(a) * 0.95, 1.75, Math.sin(a) * 0.95, 6, {
      emissive: pal.accent, emissiveIntensity: 0.4,
    }));
  }
  root.add(cone(THREE, 0.45, 0.35, pal.roof, 0, 1.55, 0, 5));
}

function buildNeHall(THREE, root, pal) {
  basePlinth(THREE, root, pal, 2.4, 2.2, 0.14);
  root.add(box(THREE, 2.0, 1.2, 1.7, pal.primary, 0, 0.8, 0));
  root.add(box(THREE, 1.2, 0.9, 1.0, pal.secondary, 0, 1.7, 0));
  peakedRoof(THREE, root, pal, 2.2, 1.9, 1.45, 0.55);
  root.add(cyl(THREE, 0.15, 0.18, 1.6, pal.trim, -1.0, 1.1, 0.75, 5));
  root.add(cyl(THREE, 0.15, 0.18, 1.6, pal.trim, 1.0, 1.1, 0.75, 5));
  root.add(sphere(THREE, 0.2, pal.glow || '#ce93d8', 0, 2.55, 0, 7, {
    emissive: pal.glow || '#ce93d8', emissiveIntensity: 0.55,
  }));
  windowPane(THREE, root, pal, 0, 1.0, 0.9, 0.35, 0.4);
}

function buildUdNecro(THREE, root, pal) {
  basePlinth(THREE, root, pal, 2.6, 2.4, 0.18);
  root.add(box(THREE, 2.2, 1.1, 2.0, pal.primary, 0, 0.7, 0));
  root.add(box(THREE, 1.5, 1.4, 1.4, pal.secondary, 0, 1.85, 0));
  root.add(cone(THREE, 0.85, 1.1, pal.roof, 0, 3.0, 0, 4));
  root.add(sphere(THREE, 0.3, pal.glow || '#80cbc4', 0, 3.55, 0, 8, {
    emissive: pal.glow || '#80cbc4', emissiveIntensity: 0.7,
  }));
  for (const x of [-1.0, 1.0]) {
    root.add(box(THREE, 0.35, 1.6, 0.35, pal.trim, x, 1.0, 0.95));
    root.add(cone(THREE, 0.18, 0.4, pal.accent, x, 1.95, 0.95, 4));
  }
  root.add(box(THREE, 0.5, 0.85, 0.12, '#212121', 0, 0.55, 1.05));
}

function buildUdCrypt(THREE, root, pal) {
  basePlinth(THREE, root, pal, 2.3, 2.0, 0.14);
  root.add(box(THREE, 2.0, 1.0, 1.6, pal.primary, 0, 0.65, 0));
  root.add(box(THREE, 1.5, 0.7, 1.2, pal.secondary, 0, 1.45, 0));
  root.add(box(THREE, 2.2, 0.25, 1.8, pal.roof, 0, 1.9, 0));
  root.add(box(THREE, 0.6, 0.7, 0.12, '#111', 0, 0.5, 0.85));
  root.add(box(THREE, 0.35, 0.9, 0.2, pal.trim, -0.9, 1.0, 0.7));
  root.add(box(THREE, 0.35, 0.9, 0.2, pal.trim, 0.9, 1.0, 0.7));
  root.add(sphere(THREE, 0.18, pal.glow || '#b2dfdb', 0, 2.2, 0, 6, {
    emissive: pal.glow || '#b2dfdb', emissiveIntensity: 0.5,
  }));
}

function buildUdZig(THREE, root, pal) {
  root.add(box(THREE, 2.2, 0.45, 2.2, pal.primary, 0, 0.25, 0));
  root.add(box(THREE, 1.7, 0.45, 1.7, pal.secondary, 0, 0.7, 0));
  root.add(box(THREE, 1.2, 0.45, 1.2, pal.primary, 0, 1.15, 0));
  root.add(box(THREE, 0.75, 0.55, 0.75, pal.accent, 0, 1.65, 0));
  root.add(sphere(THREE, 0.28, pal.glow || '#4dd0e1', 0, 2.15, 0, 8, {
    emissive: pal.glow || '#4dd0e1', emissiveIntensity: 0.75,
  }));
  root.add(box(THREE, 0.35, 0.7, 0.15, pal.trim, 0, 0.55, 1.15));
}

function buildUdGrave(THREE, root, pal) {
  root.add(box(THREE, 2.0, 0.2, 1.6, pal.secondary, 0, 0.1, 0));
  for (const [x, z] of [[-0.6, 0.2], [0.5, -0.15], [0.1, 0.45], [-0.2, -0.4]]) {
    root.add(box(THREE, 0.35, 0.7, 0.12, pal.primary, x, 0.45, z));
    root.add(box(THREE, 0.55, 0.12, 0.12, pal.trim, x, 0.85, z));
  }
  root.add(cyl(THREE, 0.35, 0.45, 0.5, pal.accent, 0.7, 0.35, 0.5, 7));
  root.add(sphere(THREE, 0.2, pal.glow || '#80cbc4', -0.7, 0.95, -0.3, 6, {
    emissive: pal.glow || '#80cbc4', emissiveIntensity: 0.4,
  }));
}

function buildUdTemple(THREE, root, pal) {
  basePlinth(THREE, root, pal, 2.4, 2.2, 0.16);
  root.add(box(THREE, 1.9, 1.3, 1.7, pal.primary, 0, 0.85, 0));
  root.add(cyl(THREE, 0.5, 0.65, 1.0, pal.secondary, 0, 2.0, 0, 6));
  root.add(cone(THREE, 0.7, 0.85, pal.roof, 0, 2.85, 0, 4));
  root.add(box(THREE, 0.45, 0.9, 0.12, '#111', 0, 0.6, 0.9));
  windowPane(THREE, root, pal, -0.55, 1.1, 0.88, 0.22, 0.35);
  windowPane(THREE, root, pal, 0.55, 1.1, 0.88, 0.22, 0.35);
  root.add(sphere(THREE, 0.22, pal.glow || '#26c6da', 0, 3.35, 0, 7, {
    emissive: pal.glow || '#26c6da', emissiveIntensity: 0.65,
  }));
}

function buildNuMerc(THREE, root, pal) {
  basePlinth(THREE, root, pal, 2.4, 2.0, 0.14);
  root.add(box(THREE, 2.0, 1.1, 1.5, pal.primary, 0, 0.7, 0));
  root.add(box(THREE, 2.2, 0.2, 1.7, pal.roof, 0, 1.35, 0));
  root.add(cone(THREE, 0.9, 0.7, pal.accent, 0, 1.85, 0, 5));
  root.add(box(THREE, 0.7, 0.85, 0.1, pal.secondary, 0, 0.55, 0.8));
  banner(THREE, root, pal, -1.0, 1.3, 0.7);
  banner(THREE, root, pal, 1.0, 1.3, 0.7);
  root.add(box(THREE, 0.4, 0.35, 0.4, pal.trim, 0.85, 0.35, 0.55));
}

function buildNuLab(THREE, root, pal) {
  basePlinth(THREE, root, pal, 2.2, 2.0, 0.14);
  root.add(box(THREE, 1.8, 1.15, 1.5, pal.primary, 0, 0.75, 0));
  root.add(cyl(THREE, 0.35, 0.4, 1.3, pal.secondary, 0.7, 1.6, -0.3, 8));
  root.add(sphere(THREE, 0.28, pal.glow || '#ffd54f', 0.7, 2.4, -0.3, 8, {
    emissive: pal.glow || '#ffd54f', emissiveIntensity: 0.6,
  }));
  root.add(box(THREE, 0.9, 0.5, 0.7, pal.accent, -0.55, 0.45, 0.65));
  root.add(box(THREE, 0.35, 0.55, 0.08, pal.trim, 0.2, 0.9, 0.78));
  peakedRoof(THREE, root, pal, 2.0, 1.7, 1.4, 0.4);
}

function buildNuTavern(THREE, root, pal) {
  basePlinth(THREE, root, pal, 2.5, 2.2, 0.16);
  root.add(box(THREE, 2.2, 1.35, 1.8, pal.primary, 0, 0.85, 0));
  peakedRoof(THREE, root, pal, 2.4, 2.0, 1.55, 0.55);
  root.add(box(THREE, 0.6, 0.95, 0.12, pal.secondary, 0, 0.6, 0.95));
  windowPane(THREE, root, pal, -0.75, 1.0, 0.92);
  windowPane(THREE, root, pal, 0.75, 1.0, 0.92);
  root.add(box(THREE, 0.7, 0.25, 0.08, pal.accent, 0, 1.55, 0.95));
  root.add(cyl(THREE, 0.12, 0.14, 0.9, pal.trim, 1.1, 1.4, 0.7, 5));
}

function buildNuFountain(THREE, root, pal, mana = false) {
  basePlinth(THREE, root, pal, 1.8, 1.8, 0.12);
  root.add(cyl(THREE, 0.85, 0.95, 0.45, pal.primary, 0, 0.35, 0, 10));
  const liquid = mana ? (pal.glow || '#82b1ff') : (pal.glow || '#69f0ae');
  root.add(cyl(THREE, 0.65, 0.65, 0.2, liquid, 0, 0.5, 0, 10, {
    emissive: liquid, emissiveIntensity: 0.65, metalness: 0.25, roughness: 0.2,
  }));
  root.add(cyl(THREE, 0.18, 0.22, 1.0, pal.trim, 0, 1.0, 0, 6));
  root.add(sphere(THREE, 0.32, pal.accent, 0, 1.65, 0, 8, {
    emissive: pal.accent, emissiveIntensity: 0.55,
  }));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.3;
    root.add(box(THREE, 0.2, 0.55, 0.2, pal.secondary, Math.cos(a) * 0.85, 0.45, Math.sin(a) * 0.85));
  }
}

function buildNuMarket(THREE, root, pal) {
  basePlinth(THREE, root, pal, 2.6, 2.2, 0.14);
  root.add(box(THREE, 2.3, 1.0, 1.7, pal.primary, 0, 0.65, 0));
  root.add(box(THREE, 2.5, 0.15, 1.9, pal.roof, 0, 1.25, 0));
  root.add(box(THREE, 2.5, 0.7, 0.1, pal.accent, 0, 1.0, -0.9));
  root.add(box(THREE, 0.5, 0.4, 0.5, pal.secondary, -0.7, 1.0, 0.2));
  root.add(box(THREE, 0.45, 0.35, 0.45, pal.trim, 0.15, 0.98, 0.25));
  root.add(box(THREE, 0.4, 0.3, 0.4, pal.glow || '#ffcc80', 0.75, 0.95, 0.1));
  root.add(cyl(THREE, 0.08, 0.08, 1.5, pal.trim, -1.15, 1.2, 0.75, 4));
  root.add(cyl(THREE, 0.08, 0.08, 1.5, pal.trim, 1.15, 1.2, 0.75, 4));
}

function buildNuGate(THREE, root, pal) {
  basePlinth(THREE, root, pal, 2.0, 1.4, 0.14);
  root.add(box(THREE, 0.45, 2.0, 0.45, pal.primary, -0.75, 1.1, 0));
  root.add(box(THREE, 0.45, 2.0, 0.45, pal.primary, 0.75, 1.1, 0));
  root.add(box(THREE, 1.9, 0.35, 0.4, pal.secondary, 0, 2.2, 0));
  root.add(cyl(THREE, 0.55, 0.55, 0.2, pal.glow || '#b388ff', 0, 1.2, 0, 10, {
    emissive: pal.glow || '#b388ff', emissiveIntensity: 0.8, metalness: 0.4, roughness: 0.3,
  }));
  root.add(cone(THREE, 0.25, 0.4, pal.accent, -0.75, 2.55, 0, 4));
  root.add(cone(THREE, 0.25, 0.4, pal.accent, 0.75, 2.55, 0, 4));
}

function buildWall(THREE, root, pal) {
  root.add(box(THREE, 1.5, 1.6, 0.4, pal.primary, 0, 0.8, 0));
  root.add(box(THREE, 1.6, 0.25, 0.5, pal.secondary, 0, 1.7, 0));
  root.add(box(THREE, 0.35, 0.4, 0.35, pal.trim, -0.55, 1.95, 0));
  root.add(box(THREE, 0.35, 0.4, 0.35, pal.trim, 0.55, 1.95, 0));
}

function buildHut(THREE, root, pal) {
  buildDecorShed(THREE, root, pal);
}

const BUILDERS = {
  decor_shed: buildDecorShed,
  decor_hay: buildDecorHay,
  decor_crates: buildDecorCrates,
  decor_well: buildDecorWell,
  decor_lantern: buildDecorLantern,
  decor_ruin: buildDecorRuin,
  decor_stall: buildDecorStall,
  decor_tent: buildDecorTent,
  hu_hall: buildHuHall,
  hu_barracks: buildHuBarracks,
  hu_farm: buildHuFarm,
  hu_tower: buildHuTower,
  hu_forge: buildHuForge,
  hu_sanctum: buildHuSanctum,
  or_hall: buildOrHall,
  or_barracks: buildOrBarracks,
  or_burrow: buildOrBurrow,
  or_tower: buildOrTower,
  or_lodge: buildOrLodge,
  ne_tree: buildNeTree,
  ne_ancient: buildNeAncient,
  ne_moonwell: buildNeMoonwell,
  ne_hall: buildNeHall,
  ud_necro: buildUdNecro,
  ud_crypt: buildUdCrypt,
  ud_zig: buildUdZig,
  ud_grave: buildUdGrave,
  ud_temple: buildUdTemple,
  nu_merc: buildNuMerc,
  nu_lab: buildNuLab,
  nu_tavern: buildNuTavern,
  nu_fountain_hp: (THREE, root, pal) => buildNuFountain(THREE, root, pal, false),
  nu_fountain_mp: (THREE, root, pal) => buildNuFountain(THREE, root, pal, true),
  nu_market: buildNuMarket,
  nu_gate: buildNuGate,
  wall: buildWall,
  hut: buildHut,
  building: buildHut,
  tower: buildHuTower,
};

export const BUILDING_IDS = Object.keys(BUILDERS).filter((k) => !['wall', 'hut', 'building', 'tower'].includes(k));

export function buildVoxelBuilding(THREE, kitId, opts = {}) {
  const specs = opts.specs || {};
  const spec = specs[kitId] || { id: kitId, palette: {} };
  const pal = paletteOf(spec);
  const root = new THREE.Group();
  root.name = `building:${kitId}`;
  root.userData.kitId = kitId;
  root.userData.isBuilding = true;
  const scale = spec.scale || 1;
  const fn = BUILDERS[kitId] || BUILDERS.decor_shed;
  fn(THREE, root, pal);
  root.scale.setScalar(scale);
  return root;
}
