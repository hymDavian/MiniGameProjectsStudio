/**
 * 横向城堡战场渲染：优先使用正式图片精灵，资源缺失时回退到原有程序化绘制。
 * 世界坐标、锚点和状态保持不变。
 */
import { getLanes, isLaneCell } from "../game/grid.js";
import { getArtImage, getArtAnimation, getArtBounds } from "./artAssets.js";
import { HERO_ACTION_ART_IDS } from "./artAssets.js";
import { drawSpriteAnimationFrame } from "../utils/spriteAnimation.js";

const TEAM = {
    player: { banner: "#65b6ff", ring: "rgba(126,202,255,0.85)", dark: "#143a63" },
    enemy: { banner: "#ff7c68", ring: "rgba(255,132,112,0.85)", dark: "#5c201a" },
};

// 原画默认按朝右绘制；个别精灵原画朝左，绘制时需水平翻转一次以对齐移动方向。
const UNIT_ART_FACE_LEFT = { grunt: true };

function clamp(value, min, max) {
    return value < min ? min : value > max ? max : value;
}

function hash(value) {
    const x = Math.sin(value * 127.1) * 43758.5453;
    return x - Math.floor(x);
}

function shade(hex, amount) {
    if (!hex || hex.charAt(0) !== "#") return hex;
    let body = hex.slice(1);
    if (body.length === 3) body = body[0] + body[0] + body[1] + body[1] + body[2] + body[2];
    if (body.length !== 6) return hex;
    const num = parseInt(body, 16);
    let r = (num >> 16) & 255;
    let g = (num >> 8) & 255;
    let b = num & 255;
    r = clamp(Math.round(r + 255 * amount), 0, 255);
    g = clamp(Math.round(g + 255 * amount), 0, 255);
    b = clamp(Math.round(b + 255 * amount), 0, 255);
    return "#" + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}

function withAlpha(hex, alpha) {
    if (!hex || hex.charAt(0) !== "#") return hex;
    let body = hex.slice(1);
    if (body.length === 3) body = body[0] + body[0] + body[1] + body[1] + body[2] + body[2];
    const num = parseInt(body, 16);
    return "rgba(" + ((num >> 16) & 255) + "," + ((num >> 8) & 255) + "," + (num & 255) + "," + alpha + ")";
}

function roundRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
}

function ellipse(ctx, x, y, rx, ry, fill) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
}

function poly(ctx, points, fill, stroke, strokeWidth) {
    ctx.beginPath();
    ctx.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    ctx.closePath();
    if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
    }
    if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = strokeWidth || 1;
        ctx.stroke();
    }
}

function miniBar(ctx, x, y, w, h, ratio, fill, bg) {
    ctx.fillStyle = bg || "rgba(6,10,18,0.72)";
    roundRect(ctx, x, y, w, h, h / 2);
    ctx.fill();
    if (ratio > 0) {
        ctx.fillStyle = fill;
        roundRect(ctx, x + 1, y + 1, Math.max(1, (w - 2) * clamp(ratio, 0, 1)), Math.max(1, h - 2), (h - 2) / 2);
        ctx.fill();
    }
}

function healthColor(ratio) {
    if (ratio > 0.55) return "#74d67c";
    if (ratio > 0.28) return "#f0bf55";
    return "#ef6355";
}

function drawFlag(ctx, x, y, w, h, color, trim, time, reverse) {
    const wave = Math.sin(time * 3 + x * 0.05) * 2;
    ctx.fillStyle = "#3a2a1b";
    ctx.fillRect(x - 1, y - h, 2, h);
    const dir = reverse ? -1 : 1;
    ctx.beginPath();
    ctx.moveTo(x, y - h + 1);
    ctx.quadraticCurveTo(x + dir * w * 0.55, y - h - 1 + wave, x + dir * w, y - h + 4);
    ctx.lineTo(x + dir * w * 0.82, y - h + h * 0.55);
    ctx.quadraticCurveTo(x + dir * w * 0.45, y - h + h * 0.5 - wave, x, y - h + h * 0.55);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = trim || "rgba(255,240,200,0.6)";
    ctx.lineWidth = 1;
    ctx.stroke();
}

function drawGround(ctx, state, theme, world) {
    const grad = ctx.createLinearGradient(0, 0, 0, world.height);
    grad.addColorStop(0, theme.groundTop);
    grad.addColorStop(1, theme.groundBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, world.width, world.height);

    // 大块深浅草地，构建俯视地表的层次
    ctx.save();
    for (let i = 0; i < 34; i += 1) {
        const x = hash(i * 3.1) * world.width;
        const y = hash(i * 7.7 + 2) * world.height;
        const rx = 80 + hash(i * 2.2) * 150;
        const ry = 26 + hash(i * 5.3) * 52;
        ctx.fillStyle = withAlpha(theme.grassDark, i % 2 === 0 ? 0.13 : 0.09);
        ellipse(ctx, x, y, rx, ry, ctx.fillStyle);
    }
    ctx.restore();

    for (let x = 24; x < world.width; x += 88) {
        for (let y = 26; y < world.height; y += 94) {
            const h1 = hash(x * 0.31 + y * 0.17);
            const gx = x + h1 * 44;
            const gy = y + hash(x * 0.11 + y * 0.27) * 40;
            ctx.strokeStyle = withAlpha(theme.grassLight, 0.25);
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(gx, gy);
            ctx.lineTo(gx - 3, gy - 5);
            ctx.moveTo(gx, gy);
            ctx.lineTo(gx + 3, gy - 6);
            ctx.stroke();
        }
    }
}

/** 地形：水洼减速带与阻挡岩脊，数据来自地图 terrain 段。 */
function drawTerrain(ctx, state, theme, world, time) {
    const terrain = state.map && state.map.terrain;
    if (!terrain) return;
    const waters = terrain.waters || [];
    const waterColor = theme.water || "#4d8fbf";
    for (let i = 0; i < waters.length; i += 1) {
        const water = waters[i];
        const rx = water.rx || water.r || 60;
        const ry = water.ry || water.r || 40;
        ctx.fillStyle = withAlpha(waterColor, 0.78);
        ellipse(ctx, water.x, water.y, rx, ry, ctx.fillStyle);
        ctx.fillStyle = withAlpha(waterColor, 0.5);
        ellipse(ctx, water.x, water.y - ry * 0.16, rx * 0.74, ry * 0.58, ctx.fillStyle);
        ctx.strokeStyle = withAlpha("#e8fbff", 0.3);
        ctx.lineWidth = 1.4;
        for (let w = 0; w < 3; w += 1) {
            const phase = (time * 0.32 + w * 0.33 + i * 0.21) % 1;
            const wr = rx * (0.22 + phase * 0.6);
            ctx.beginPath();
            if (ctx.ellipse) ctx.ellipse(water.x, water.y, wr, wr * (ry / rx), 0, 0, Math.PI * 2);
            else ctx.arc(water.x, water.y, wr, 0, Math.PI * 2);
            ctx.stroke();
        }
    }
}

function drawBlockedCells(ctx, state, theme, world) {
    const terrain = state.map && state.map.terrain;
    const list = terrain && terrain.blocked;
    if (!Array.isArray(list) || !list.length) return;
    const size = state.map.grid.size;
    const originY = state.map.grid.originY;
    const teams = ["player", "enemy"];
    for (let i = 0; i < list.length; i += 1) {
        const cell = list[i];
        for (let t = 0; t < teams.length; t += 1) {
            const zone = state.map.zones[teams[t]];
            const cx = zone.x + cell.gx * size + size / 2;
            const cy = originY + cell.gy * size + size / 2;
            ctx.fillStyle = withAlpha(theme.propTint || "#3a3a2a", 0.82);
            ellipse(ctx, cx, cy + 4, size * 0.4, size * 0.24, ctx.fillStyle);
            ctx.fillStyle = withAlpha("#d8d2a8", 0.26);
            ellipse(ctx, cx, cy - 2, size * 0.3, size * 0.19, ctx.fillStyle);
        }
    }
}

function drawCarts(ctx, state, time) {
    const carts = state.carts || [];
    if (!carts.length) return;
    ctx.save();
    for (let i = 0; i < carts.length; i += 1) {
        const cart = carts[i];
        if (cart.dead) continue;
        const y = cart.y + Math.sin(cart.bob || 0) * 1.6;
        ctx.fillStyle = "rgba(0,0,0,0.28)";
        ellipse(ctx, cart.x, cart.y + 7, 17, 6, ctx.fillStyle);
        ctx.fillStyle = "#6b4a24";
        ellipse(ctx, cart.x - 9, y + 3, 5, 5, ctx.fillStyle);
        ellipse(ctx, cart.x + 9, y + 3, 5, 5, ctx.fillStyle);
        ctx.fillStyle = cart.hitFlash > 0 ? "#fff1c8" : "#a9793f";
        roundRect(ctx, cart.x - 15, y - 14, 30, 17, 5);
        ctx.fill();
        ctx.strokeStyle = "rgba(70,44,18,0.75)";
        ctx.lineWidth = 1.6;
        roundRect(ctx, cart.x - 15, y - 14, 30, 17, 5);
        ctx.stroke();
        ctx.fillStyle = "#ffd76a";
        ellipse(ctx, cart.x, y - 6, 6.4, 5.2, ctx.fillStyle);
        ctx.fillStyle = "#8a5f18";
        ctx.font = "bold 8px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("$", cart.x, y - 3.4);
        const pct = Math.max(0, cart.hp / (cart.maxHp || 1));
        ctx.fillStyle = "rgba(0,0,0,0.45)";
        ctx.fillRect(cart.x - 16, y - 22, 32, 3.6);
        ctx.fillStyle = "#ffd76a";
        ctx.fillRect(cart.x - 16, y - 22, 32 * pct, 3.6);
    }
    ctx.restore();
}

/** 援军落地预警：与陨火区分的小范围橙色虚线圈。 */
function drawReinforceWarning(ctx, state) {
    const campaign = state && state.campaign;
    const warn = campaign && campaign.reinforceWarn;
    if (!warn) return;
    const total = warn.total > 0 ? warn.total : 1;
    const left = clamp(warn.timer / total, 0, 1);
    const radius = 42 + (1 - left) * 18;
    ctx.save();
    ctx.fillStyle = "rgba(255,140,90,0.12)";
    ctx.beginPath();
    ctx.arc(warn.x, warn.y, radius, 0, Math.PI * 2);
    ctx.fill();
    if (ctx.setLineDash) ctx.setLineDash([6, 6]);
    ctx.strokeStyle = "rgba(255,150,110,0.82)";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(warn.x, warn.y, radius, 0, Math.PI * 2);
    ctx.stroke();
    if (ctx.setLineDash) ctx.setLineDash([]);
    ctx.restore();
}

function drawLaneBand(ctx, state, theme, world, lane, laneIndex) {
    const top = lane.y - lane.width / 2;
    const height = lane.width;
    const left = 22;
    const right = world.width - 22;
    ctx.fillStyle = withAlpha(theme.roadDark, 0.55);
    roundRect(ctx, left, top - 3, right - left, height + 6, 26);
    ctx.fill();
    const grad = ctx.createLinearGradient(0, top, 0, top + height);
    grad.addColorStop(0, shade(theme.road, 0.06));
    grad.addColorStop(0.5, theme.road);
    grad.addColorStop(1, shade(theme.road, -0.1));
    ctx.fillStyle = grad;
    roundRect(ctx, left, top, right - left, height, 22);
    ctx.fill();

    // 车辙与碎石
    ctx.strokeStyle = withAlpha(theme.roadDark, 0.55);
    ctx.lineWidth = 2;
    ctx.setLineDash([9, 11]);
    ctx.beginPath();
    ctx.moveTo(left + 16, lane.y - 16);
    ctx.lineTo(right - 16, lane.y - 16);
    ctx.moveTo(left + 16, lane.y + 16);
    ctx.lineTo(right - 16, lane.y + 16);
    ctx.stroke();
    ctx.setLineDash([]);

    for (let i = 0; i < 46; i += 1) {
        const x = left + 20 + hash(i * 5.1 + laneIndex * 11) * (right - left - 40);
        const y = lane.y - height / 2 + 8 + hash(i * 9.3 + laneIndex) * (height - 16);
        ctx.fillStyle = withAlpha(i % 3 === 0 ? theme.roadLine : theme.roadDark, 0.18);
        ellipse(ctx, x, y, 1.4 + hash(i) * 1.8, 1 + hash(i * 2) * 1.2, ctx.fillStyle);
    }

    // 中线箭头，强调横向推进
    ctx.strokeStyle = withAlpha(theme.roadLine, 0.32);
    ctx.lineWidth = 2;
    const step = 128;
    for (let x = 120; x < world.width - 80; x += step) {
        const dir = x < world.width / 2 ? 1 : -1;
        ctx.beginPath();
        ctx.moveTo(x - 9 * dir, lane.y - 5);
        ctx.lineTo(x, lane.y);
        ctx.lineTo(x - 9 * dir, lane.y + 5);
        ctx.stroke();
    }

    // 路边矮桩
    for (let x = 90; x < world.width - 60; x += 74) {
        ctx.fillStyle = withAlpha(theme.roadDark, 0.45);
        ellipse(ctx, x, top - 4, 5, 2.4, ctx.fillStyle);
        ellipse(ctx, x + 24, top + height + 4, 5, 2.4, ctx.fillStyle);
    }
}

function drawRoad(ctx, state, theme, world) {
    const lanes = getLanes(state.map);
    for (let i = 0; i < lanes.length; i += 1) {
        drawLaneBand(ctx, state, theme, world, lanes[i], i);
    }
}

function drawZone(ctx, state, team, theme, time) {
    const map = state.map;
    const zone = map.zones[team];
    const size = map.grid.size;
    const rows = map.grid.rows;
    const originY = map.grid.originY;
    const boundary = team === "player" ? theme.boundaryPlayer : theme.boundaryEnemy;
    const selectedGlow = state.selectedUid && team === "player";

    ctx.save();
    if (selectedGlow) {
        const pulse = 0.14 + Math.sin(time * 4) * 0.05;
        ctx.fillStyle = withAlpha(boundary, pulse);
        ctx.fillRect(zone.x, originY, zone.cols * size, rows * size);
    }
    for (let gx = 0; gx < zone.cols; gx += 1) {
        for (let gy = 0; gy < rows; gy += 1) {
            const x = zone.x + gx * size;
            const y = originY + gy * size;
            const inLane = isLaneCell(map, gy);
            if (!inLane) {
                ctx.fillStyle = (gx + gy) % 2 === 0 ? theme.gridA : theme.gridB;
                ctx.fillRect(x, y, size, size);
            }
        }
    }

    // 网格线
    ctx.strokeStyle = theme.gridLine;
    ctx.lineWidth = 1;
    for (let gx = 0; gx <= zone.cols; gx += 1) {
        const x = zone.x + gx * size;
        ctx.beginPath();
        ctx.moveTo(x, originY);
        ctx.lineTo(x, originY + rows * size);
        ctx.stroke();
    }
    for (let gy = 0; gy <= rows; gy += 1) {
        const y = originY + gy * size;
        ctx.beginPath();
        ctx.moveTo(zone.x, y);
        ctx.lineTo(zone.x + zone.cols * size, y);
        ctx.stroke();
    }

    // 主路穿过的两行用斜线提示不可建造
    for (let gy = 0; gy < rows; gy += 1) {
        const y = originY + gy * size;
        if (!isLaneCell(map, gy)) continue;
        ctx.save();
        ctx.beginPath();
        ctx.rect(zone.x, y, zone.cols * size, size);
        ctx.clip();
        ctx.strokeStyle = withAlpha(boundary, 0.18);
        ctx.lineWidth = 2;
        for (let x = zone.x - size; x < zone.x + zone.cols * size + size; x += 18) {
            ctx.beginPath();
            ctx.moveTo(x, y + size);
            ctx.lineTo(x + size, y);
            ctx.stroke();
        }
        ctx.restore();
    }

    ctx.strokeStyle = withAlpha(boundary, selectedGlow ? 0.9 : 0.55);
    ctx.lineWidth = selectedGlow ? 2.4 : 1.6;
    ctx.setLineDash([7, 5]);
    ctx.strokeRect(zone.x + 1, originY + 1, zone.cols * size - 2, rows * size - 2);
    ctx.setLineDash([]);

    // 四角标记
    ctx.strokeStyle = withAlpha(boundary, 0.9);
    ctx.lineWidth = 2;
    const corners = [
        [zone.x, originY, 1, 1],
        [zone.x + zone.cols * size, originY, -1, 1],
        [zone.x, originY + rows * size, 1, -1],
        [zone.x + zone.cols * size, originY + rows * size, -1, -1],
    ];
    for (let i = 0; i < corners.length; i += 1) {
        const c = corners[i];
        ctx.beginPath();
        ctx.moveTo(c[0] + c[2] * 12, c[1]);
        ctx.lineTo(c[0], c[1]);
        ctx.lineTo(c[0], c[1] + c[3] * 12);
        ctx.stroke();
    }
    ctx.restore();
}

function drawProp(ctx, prop, theme) {
    const s = prop.s || 1;
    const x = prop.x;
    const y = prop.y;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    if (prop.type === "tree") {
        ellipse(ctx, 0, 8, 17, 6, "rgba(5,18,10,0.28)");
        ctx.fillStyle = "#5a4026";
        ctx.fillRect(-2.5, -4, 5, 14);
        const light = theme.grassLight;
        const dark = theme.grassDark;
        ellipse(ctx, 0, -10, 18, 13, withAlpha(dark, 0.95));
        ellipse(ctx, -8, -4, 11, 9, withAlpha(light, 0.9));
        ellipse(ctx, 8, -3, 10, 8, withAlpha(light, 0.8));
        ellipse(ctx, 1, -16, 10, 8, withAlpha(light, 0.95));
        ctx.strokeStyle = "rgba(12,40,18,0.35)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(0, -8, 17, Math.PI * 0.9, Math.PI * 1.9);
        ctx.stroke();
    } else if (prop.type === "deadtree") {
        ellipse(ctx, 0, 8, 14, 5, "rgba(10,6,10,0.32)");
        ctx.strokeStyle = "#5b4540";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, 10);
        ctx.lineTo(-1, -10);
        ctx.lineTo(-9, -22);
        ctx.moveTo(-1, -10);
        ctx.lineTo(8, -19);
        ctx.moveTo(0, -3);
        ctx.lineTo(10, -8);
        ctx.stroke();
        ctx.strokeStyle = "rgba(255,150,80,0.25)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-1, -10);
        ctx.lineTo(-5, -17);
        ctx.stroke();
    } else if (prop.type === "crystal") {
        ellipse(ctx, 0, 10, 12, 4, "rgba(255,110,50,0.18)");
        poly(ctx, [0, -24, 8, -4, 2, 9, -7, 0], "#d97845", "rgba(255,190,120,0.6)", 1);
        poly(ctx, [2, -18, 7, -3, 2, 4, -2, -4], "#ffb066", null, 0);
        ctx.fillStyle = "rgba(255,170,90,0.25)";
        ellipse(ctx, 0, -6, 18, 22, ctx.fillStyle);
    } else if (prop.type === "rock") {
        ellipse(ctx, 0, 6, 16, 5, "rgba(0,0,0,0.24)");
        poly(ctx, [-13, 4, -9, -8, -1, -12, 10, -6, 13, 3, 4, 8], "#7c746c", "#4f4842", 1.2);
        poly(ctx, [-6, -5, -1, -9, 5, -5, 2, -1], "#a39a8d", null, 0);
        ctx.fillStyle = withAlpha(theme.grassDark, 0.6);
        ellipse(ctx, -8, 2, 5, 2, ctx.fillStyle);
    } else if (prop.type === "bush") {
        ellipse(ctx, 0, 5, 15, 5, "rgba(0,0,0,0.18)");
        ellipse(ctx, -6, 0, 9, 7, withAlpha(theme.grassDark, 0.95));
        ellipse(ctx, 5, -1, 10, 8, withAlpha(theme.grassLight, 0.85));
        ellipse(ctx, 0, -5, 8, 6, withAlpha(theme.grassLight, 0.7));
    } else if (prop.type === "flower") {
        ctx.fillStyle = "#f2d06b";
        for (let i = 0; i < 4; i += 1) {
            const a = (i / 4) * Math.PI * 2;
            ellipse(ctx, Math.cos(a) * 4, Math.sin(a) * 3, 2, 2, ctx.fillStyle);
        }
        ctx.fillStyle = "#f6f0d8";
        ellipse(ctx, 0, 0, 1.6, 1.6, ctx.fillStyle);
    } else if (prop.type === "bones") {
        ctx.strokeStyle = "rgba(238,229,205,0.55)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-11, 2);
        ctx.lineTo(10, -3);
        ctx.moveTo(-6, 7);
        ctx.lineTo(7, 5);
        ctx.stroke();
        ctx.fillStyle = "rgba(238,229,205,0.6)";
        ellipse(ctx, -12, 2, 2.4, 2.4, ctx.fillStyle);
        ellipse(ctx, 11, -3, 2.4, 2.4, ctx.fillStyle);
    }
    ctx.restore();
}

function buildingHeight(card) {
    if (card.kind === "tower") return 70;
    if (card.kind === "support") return 60;
    if (card.art === "roost" || card.art === "bansheeSpire" || card.art === "shamanHut" || card.art === "knightHall") return 58;
    if (card.kind === "income") return 40;
    return 48;
}

function paletteForBuilding(building) {
    const base = building.race.palette;
    const level = building.level || 1;
    if (level <= 1) return base;
    const amount = 0.06 * (level - 1);
    return Object.assign({}, base, {
        primary: shade(base.primary, amount),
        dark: shade(base.dark, -amount * 0.35),
        light: shade(base.light, amount),
        accent: shade(base.accent, amount * 0.8),
        trim: shade(base.trim, amount * 0.5),
    });
}

function levelTintColor(level) {
    if (level >= 3) return "#ffe08a";
    return "#bff0ff";
}

function drawBuildingArt(ctx, building, time) {
    const card = building.card;
    const p = paletteForBuilding(building);
    const teamColor = TEAM[building.team].banner;
    const art = card.art;
    const trimmed = p.trim;
    const primary = p.primary;
    const dark = p.dark;
    const light = p.light;
    const accent = p.accent;

    const sprite = getArtImage("building", art);
    if (sprite) {
        const bounds = getArtBounds("building", art);
        const sourceWidth = bounds ? bounds.width : (sprite.naturalWidth || sprite.width);
        const sourceHeight = bounds ? bounds.height : (sprite.naturalHeight || sprite.height);
        const sourceX = bounds ? bounds.x : 0;
        const sourceY = bounds ? bounds.y : 0;
        const ratio = sourceWidth / sourceHeight || 1;
        const height = buildingHeight(card) + 20;
        const width = height * ratio;
        const baseY = 3;
        // 只用紧贴建筑底边的窄阴影，避免透明留白造成悬浮感
        ellipse(ctx, 0, baseY + 1, Math.max(12, width * 0.32), 3.4, "rgba(0,0,0,0.28)");
        ctx.drawImage(
            sprite,
            sourceX,
            sourceY,
            sourceWidth,
            sourceHeight,
            -width / 2,
            baseY - height,
            width,
            height
        );
        ctx.fillStyle = withAlpha(teamColor, 0.9);
        ctx.fillRect(-width * 0.36, baseY - 1, 5, 2);
        ctx.fillRect(width * 0.36 - 5, baseY - 1, 5, 2);
        return;
    }

    // 程序化建筑阴影
    ellipse(ctx, 0, 4, 24, 8, "rgba(0,0,0,0.26)");
    ctx.fillStyle = withAlpha(trimmed, 0.85);
    roundRect(ctx, -22, -4, 44, 12, 5);
    ctx.fill();
    ctx.fillStyle = withAlpha(shade(trimmed, 0.12), 0.9);
    ctx.fillRect(-20, -2, 40, 3);

    if (art === "farm") {
        ctx.fillStyle = "#d9c08a";
        ctx.fillRect(-17, -30, 34, 28);
        ctx.fillStyle = "#8e5d39";
        poly(ctx, [-21, -30, 0, -46, 21, -30], "#a8623b", "#6b3a22", 1.5);
        ctx.fillStyle = "#6b4326";
        ctx.fillRect(-5, -18, 10, 16);
        ctx.fillStyle = "#f0d36b";
        for (let i = 0; i < 5; i += 1) {
            const x = -14 + i * 7;
            ctx.fillRect(x, -36, 2, 8);
            ctx.fillRect(x - 2, -34, 6, 2);
        }
        drawFlag(ctx, 18, -32, 12, 15, teamColor, p.trim, time, building.team === "enemy");
    } else if (art === "graveyard") {
        ctx.strokeStyle = "#574c5e";
        ctx.lineWidth = 2;
        for (let i = 0; i < 4; i += 1) {
            const x = -18 + i * 12;
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, -22);
            ctx.stroke();
        }
        for (let i = 0; i < 3; i += 1) {
            const x = -14 + i * 13;
            ctx.fillStyle = i === 1 ? "#a49ab0" : "#877d92";
            roundRect(ctx, x - 5, -22, 10, 18, 4);
            ctx.fill();
            ctx.fillStyle = "#3a3241";
            ctx.fillRect(x - 1, -18, 2, 6);
            ctx.fillRect(x - 3, -16, 6, 2);
        }
        ctx.fillStyle = "rgba(127,240,207,0.14)";
        ellipse(ctx, 0, -22, 22, 16, ctx.fillStyle);
        drawFlag(ctx, 18, -26, 11, 14, teamColor, p.trim, time, building.team === "enemy");
    } else if (art === "burrow") {
        ctx.fillStyle = p.dark;
        ellipse(ctx, 0, -12, 24, 20, p.dark);
        ellipse(ctx, 0, -16, 18, 14, shade(p.dark, 0.12));
        ctx.fillStyle = "#1b100c";
        ellipse(ctx, 0, -6, 9, 7, "#1b100c");
        ctx.strokeStyle = "#e3b04b";
        ctx.lineWidth = 2;
        for (let i = 0; i < 4; i += 1) {
            const x = -20 + i * 13;
            ctx.beginPath();
            ctx.moveTo(x, -4);
            ctx.lineTo(x - 2, -17);
            ctx.stroke();
        }
        drawFlag(ctx, 20, -24, 12, 15, teamColor, p.trim, time, building.team === "enemy");
    } else if (art === "archerTower" || art === "spearTower" || art === "soulTower") {
        ctx.fillStyle = shade(dark, 0.06);
        roundRect(ctx, -14, -50, 28, 50, 3);
        ctx.fill();
        ctx.fillStyle = withAlpha(light, 0.55);
        roundRect(ctx, -11, -46, 8, 42, 2);
        ctx.fill();
        ctx.fillStyle = dark;
        ctx.fillRect(-18, -58, 36, 11);
        for (let i = 0; i < 4; i += 1) ctx.fillRect(-17 + i * 9, -63, 6, 7);
        ctx.fillStyle = "#20222c";
        ctx.fillRect(-2, -40, 4, 13);
        if (art === "archerTower") {
            ctx.strokeStyle = "#e7d6a6";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(0, -43, 7, -Math.PI * 0.9, Math.PI * 0.2);
            ctx.stroke();
        } else if (art === "spearTower") {
            ctx.strokeStyle = "#d9a24c";
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.moveTo(-8, -40);
            ctx.lineTo(8, -50);
            ctx.moveTo(-8, -50);
            ctx.lineTo(8, -40);
            ctx.stroke();
        } else {
            ctx.fillStyle = "rgba(179,147,255,0.9)";
            ellipse(ctx, 0, -43, 5, 6, ctx.fillStyle);
            ctx.fillStyle = "rgba(179,147,255,0.18)";
            ellipse(ctx, 0, -43, 14, 14, ctx.fillStyle);
        }
        drawFlag(ctx, 15, -56, 13, 16, teamColor, p.trim, time, building.team === "enemy");
    } else if (art === "chapel") {
        ctx.fillStyle = "#e7e0d0";
        ctx.fillRect(-17, -42, 34, 40);
        ctx.fillStyle = p.primary;
        poly(ctx, [-20, -42, 0, -62, 20, -42], p.primary, dark, 1.4);
        drawFlag(ctx, 0, -64, 13, 16, teamColor, p.trim, time, building.team === "enemy");
        ctx.fillStyle = "#9a8a68";
        ctx.fillRect(-5, -20, 10, 18);
        ctx.strokeStyle = "#7ecbff";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, -56);
        ctx.lineTo(0, -47);
        ctx.moveTo(-3.5, -52);
        ctx.lineTo(3.5, -52);
        ctx.stroke();
        ctx.fillStyle = "rgba(143,240,168,0.15)";
        ellipse(ctx, 0, -22, 28, 24, ctx.fillStyle);
    } else if (art === "frostTower") {
        ctx.fillStyle = "#2b3a52";
        roundRect(ctx, -16, -32, 32, 32, 6);
        ctx.fill();
        poly(ctx, [0, -70, 13, -37, 4, -16, -11, -28], "#8fe8ff", "rgba(190,248,255,0.75)", 1.3);
        poly(ctx, [2, -58, 9, -35, 2, -24, -3, -33], "rgba(230,255,255,0.9)", null, 0);
        ctx.fillStyle = "rgba(143,232,255,0.16)";
        ellipse(ctx, 0, -36, 30, 28, ctx.fillStyle);
        drawFlag(ctx, 17, -48, 12, 15, teamColor, "#d9fbff", time, building.team === "enemy");
    } else if (art === "warDrum" || art === "taurenTotem") {
        if (art === "warDrum") {
            ctx.fillStyle = "#6b4326";
            ctx.fillRect(-16, -22, 4, 26);
            ctx.fillRect(12, -22, 4, 26);
            ctx.fillStyle = p.primary;
            roundRect(ctx, -18, -38, 36, 20, 8);
            ctx.fill();
            ctx.strokeStyle = p.trim;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(-16, -33);
            ctx.lineTo(16, -23);
            ctx.moveTo(-16, -23);
            ctx.lineTo(16, -33);
            ctx.stroke();
            ctx.strokeStyle = "#efe3c3";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(19, -6);
            ctx.lineTo(25, -12);
            ctx.moveTo(22, -2);
            ctx.lineTo(27, -8);
            ctx.stroke();
        } else {
            ctx.fillStyle = shade(trimmed, 0.08);
            roundRect(ctx, -8, -54, 16, 54, 4);
            ctx.fill();
            ctx.fillStyle = p.primary;
            ctx.fillRect(-12, -42, 24, 5);
            ctx.fillRect(-10, -22, 20, 4);
            ctx.strokeStyle = "#efe3c3";
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(-6, -50);
            ctx.quadraticCurveTo(-20, -62, -17, -72);
            ctx.moveTo(6, -50);
            ctx.quadraticCurveTo(20, -62, 17, -72);
            ctx.stroke();
            ctx.fillStyle = "#efe3c3";
            ellipse(ctx, -17, -72, 3, 3, ctx.fillStyle);
            ellipse(ctx, 17, -72, 3, 3, ctx.fillStyle);
            ctx.fillStyle = p.accent;
            ellipse(ctx, 0, -34, 5, 5, ctx.fillStyle);
            drawFlag(ctx, 16, -58, 12, 15, teamColor, p.trim, time, building.team === "enemy");
        }
    } else if (art === "barracks" || art === "orcBarracks" || art === "crypt") {
        ctx.fillStyle = art === "crypt" ? "#4a3f56" : art === "orcBarracks" ? "#8a5a34" : "#d6c49a";
        roundRect(ctx, -21, -32, 42, 30, 3);
        ctx.fill();
        ctx.fillStyle = art === "crypt" ? "#5f5070" : primary;
        poly(ctx, [-25, -32, 0, -47, 25, -32], art === "crypt" ? "#5f5070" : primary, dark, 1.4);
        ctx.fillStyle = "#2b221c";
        ctx.fillRect(-6, -20, 12, 20);
        ctx.strokeStyle = withAlpha(light, 0.6);
        ctx.lineWidth = 2;
        if (art === "barracks") {
            ctx.beginPath();
            ctx.moveTo(-13, -24);
            ctx.lineTo(-7, -30);
            ctx.moveTo(-7, -24);
            ctx.lineTo(-13, -30);
            ctx.stroke();
        } else if (art === "orcBarracks") {
            ctx.strokeStyle = "#efe3c3";
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.moveTo(-14, -28);
            ctx.lineTo(-18, -38);
            ctx.moveTo(14, -28);
            ctx.lineTo(18, -38);
            ctx.stroke();
        } else {
            ctx.fillStyle = "rgba(179,147,255,0.7)";
            for (let i = 0; i < 3; i += 1) ellipse(ctx, -12 + i * 12, -27, 2.4, 2.4, ctx.fillStyle);
        }
        drawFlag(ctx, 22, -44, 13, 16, teamColor, p.trim, time, building.team === "enemy");
    } else if (art === "knightHall" || art === "abattoir") {
        ctx.fillStyle = art === "abattoir" ? "#5c4350" : "#d7d0bd";
        roundRect(ctx, -24, -34, 48, 32, 3);
        ctx.fill();
        ctx.fillStyle = art === "abattoir" ? "#6d3548" : primary;
        poly(ctx, [-28, -34, 0, -54, 28, -34], art === "abattoir" ? "#6d3548" : primary, dark, 1.4);
        ctx.fillStyle = "#2b221c";
        ctx.fillRect(-8, -22, 16, 22);
        if (art === "abattoir") {
            ctx.fillStyle = "#3b2a31";
            ctx.fillRect(13, -60, 9, 27);
            ctx.fillStyle = "rgba(255,120,100,0.2)";
            ellipse(ctx, 17, -62, 11, 8, ctx.fillStyle);
            ctx.strokeStyle = "rgba(240,220,200,0.55)";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(-16, -26);
            ctx.lineTo(16, -18);
            ctx.stroke();
        } else {
            ctx.fillStyle = p.accent;
            ellipse(ctx, 0, -43, 5, 5, ctx.fillStyle);
        }
        drawFlag(ctx, 24, -50, 12, 15, teamColor, p.trim, time, building.team === "enemy");
    } else if (art === "roost" || art === "shamanHut" || art === "bansheeSpire") {
        ctx.fillStyle = art === "shamanHut" ? "#7a5538" : art === "bansheeSpire" ? "#4b3a63" : "#c9b48d";
        roundRect(ctx, -15, -34, 30, 32, 8);
        ctx.fill();
        ctx.fillStyle = art === "bansheeSpire" ? "#8a63b8" : art === "shamanHut" ? p.primary : "#e0c78f";
        poly(ctx, [-20, -34, 0, -58, 20, -34], ctx.fillStyle, dark, 1.3);
        ctx.fillStyle = "#2b221c";
        ctx.fillRect(-5, -22, 10, 20);
        if (art === "roost") {
            ctx.strokeStyle = "#efe3c3";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(0, -58);
            ctx.quadraticCurveTo(-9, -66, -2, -72);
            ctx.moveTo(0, -58);
            ctx.quadraticCurveTo(9, -66, 2, -72);
            ctx.stroke();
        } else if (art === "shamanHut") {
            ctx.fillStyle = "rgba(143,232,255,0.9)";
            ellipse(ctx, 0, -46, 4, 4, ctx.fillStyle);
            ctx.fillStyle = "rgba(143,232,255,0.16)";
            ellipse(ctx, 0, -46, 14, 14, ctx.fillStyle);
        } else {
            ctx.fillStyle = "rgba(179,147,255,0.8)";
            ellipse(ctx, 0, -46, 5, 7, ctx.fillStyle);
            ctx.fillStyle = "rgba(179,147,255,0.16)";
            ellipse(ctx, 0, -44, 16, 16, ctx.fillStyle);
        }
        drawFlag(ctx, 18, -56, 12, 15, teamColor, p.trim, time, building.team === "enemy");
    } else {
        ctx.fillStyle = light;
        roundRect(ctx, -18, -28, 36, 26, 4);
        ctx.fill();
        ctx.fillStyle = primary;
        poly(ctx, [-22, -28, 0, -44, 22, -28], primary, dark, 1.2);
        drawFlag(ctx, 18, -40, 12, 14, teamColor, p.trim, time, building.team === "enemy");
    }

    // 队伍标识角旗
    ctx.fillStyle = withAlpha(teamColor, 0.9);
    ctx.fillRect(-22, 5, 6, 3);
    ctx.fillRect(16, 5, 6, 3);
}

function buildingArtHeight(card) {
    return getArtImage("building", card.art) ? buildingHeight(card) + 20 : buildingHeight(card);
}

function drawBuildingProgress(ctx, building) {
    const h = buildingArtHeight(building.card);
    const y = building.y - h - 18;
    const progress = clamp(building.buildElapsed / building.buildTime, 0, 1);
    miniBar(ctx, building.x - 21, y, 42, 6, progress, building.race.palette.accent, "rgba(8,10,16,0.78)");
    ctx.strokeStyle = "rgba(255,236,190,0.65)";
    ctx.lineWidth = 1;
    roundRect(ctx, building.x - 21, y, 42, 6, 3);
    ctx.stroke();
    ctx.fillStyle = "rgba(255,240,210,0.9)";
    ctx.font = "8px -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("建造中", building.x, y - 3);
}

/** 造兵进度：贴在建筑底部的细长条，出兵后回满。 */
function drawProduceProgress(ctx, building) {
    const card = building.card;
    const fallback = card && card.spawn ? card.spawn.interval : 0;
    const interval = building.spawnInterval || fallback;
    if (!interval || interval <= 0) return;
    const ratio = clamp(1 - (building.spawnTimer || 0) / interval, 0, 1);
    const width = 34;
    const x = building.x - width / 2;
    const y = building.y + 20;
    const tint = building.team === "player" ? "#7fe0ff" : "#ff9a6a";
    miniBar(ctx, x, y, width, 4, ratio, tint, "rgba(8,10,16,0.82)");
    ctx.strokeStyle = withAlpha(tint, 0.55);
    ctx.lineWidth = 1;
    roundRect(ctx, x, y, width, 4, 2);
    ctx.stroke();
    if (ratio >= 0.995) {
        ctx.strokeStyle = withAlpha(tint, 0.85);
        ctx.lineWidth = 1.2;
        roundRect(ctx, x - 1, y - 1, width + 2, 6, 3);
        ctx.stroke();
    }
}

function drawBuildingHealth(ctx, building) {
    if (building.hp >= building.maxHp - 0.01) return;
    const h = buildingArtHeight(building.card);
    const y = building.y - h - 12;
    const ratio = clamp(building.hp / building.maxHp, 0, 1);
    miniBar(ctx, building.x - 20, y, 40, 4, ratio, healthColor(ratio), "rgba(8,10,16,0.7)");
}

function drawBuildingLevel(ctx, building) {
    const level = building.level || 1;
    if (level <= 1 || !building.complete) return;
    const tint = levelTintColor(level);
    const x = building.x + 6;
    const y = building.y + 14;
    ctx.save();
    ctx.fillStyle = "rgba(8,11,17,0.78)";
    roundRect(ctx, x, y, 34, 12, 6);
    ctx.fill();
    ctx.strokeStyle = withAlpha(tint, 0.8);
    ctx.lineWidth = 1;
    roundRect(ctx, x, y, 34, 12, 6);
    ctx.stroke();
    ctx.fillStyle = tint;
    ctx.font = "bold 8px -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Lv." + level, x + 17, y + 9);
    ctx.restore();
}

function drawBuilding(ctx, state, building, time) {
    const aura = building.card.aura;
    ctx.save();
    if (aura) {
        ctx.strokeStyle = withAlpha(
            aura.type === "heal" ? "#8ff0a8" : aura.type === "haste" ? "#ffb066" : "#8fe8ff",
            0.2
        );
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 7]);
        ctx.beginPath();
        ctx.arc(building.x, building.y, aura.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = withAlpha(
            aura.type === "heal" ? "#8ff0a8" : aura.type === "haste" ? "#ffb066" : "#8fe8ff",
            0.045
        );
        ctx.beginPath();
        ctx.arc(building.x, building.y, aura.radius, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.globalAlpha = building.complete ? 1 : 0.76;
    ctx.save();
    ctx.translate(building.x, building.y + 14);
    drawBuildingArt(ctx, building, time);
    ctx.restore();
    const level = building.level || 1;
    if (building.complete && level > 1) {
        ctx.save();
        ctx.globalAlpha = 0.1 * (level - 1);
        ctx.fillStyle = levelTintColor(level);
        ellipse(ctx, building.x, building.y - 16, 28, 32, ctx.fillStyle);
        ctx.restore();
    }
    if (!building.complete) {
        // 施工脚手架
        ctx.strokeStyle = "rgba(255,220,150,0.55)";
        ctx.lineWidth = 1.2;
        const h = buildingHeight(building.card) + 6;
        ctx.beginPath();
        ctx.moveTo(building.x - 24, building.y + 16);
        ctx.lineTo(building.x - 20, building.y + 16 - h);
        ctx.moveTo(building.x + 24, building.y + 16);
        ctx.lineTo(building.x + 20, building.y + 16 - h);
        ctx.moveTo(building.x - 21, building.y - 6);
        ctx.lineTo(building.x + 21, building.y - 6);
        ctx.stroke();
    }
    if (building.flash > 0) {
        ctx.fillStyle = "rgba(255,240,190," + (building.flash * 2.4) + ")";
        ellipse(ctx, building.x, building.y - 8, 28, 26, ctx.fillStyle);
    }
    if (building.hitFlash > 0) {
        ctx.fillStyle = "rgba(255,255,255," + building.hitFlash * 2 + ")";
        ellipse(ctx, building.x, building.y - 12, 24, 24, ctx.fillStyle);
    }
    if (building.spawnFlash > 0) {
        ctx.strokeStyle = "rgba(255,240,190," + building.spawnFlash * 1.6 + ")";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(building.x, building.y + 6, 22 + (0.3 - building.spawnFlash) * 40, 0, Math.PI * 2);
        ctx.stroke();
    }
    if (!building.complete) {
        drawBuildingProgress(ctx, building);
    } else {
        drawBuildingHealth(ctx, building);
        drawBuildingLevel(ctx, building);
        if (building.card.kind === "producer" && building.card.spawn) drawProduceProgress(ctx, building);
    }
    ctx.restore();
}

const unitMotion = new WeakMap();
const attackPoseHold = new WeakMap();
// 攻击动作形象在出手后继续保持显示的时间，避免一闪而过看不清。
const ATTACK_POSE_HOLD_SECONDS = 0.32;
// 英雄动作图的角色占画布比例偏小，绘制时按动作类型补偿，保持与待机形象接近的体型。
const HERO_ATTACK_POSE_SCALE = 1.06;
const HERO_CAST_POSE_SCALE = 1.12;

/** 计算攻击动作形象的展示窗口：出手瞬间开始，持续到停顿结束后。 */
function resolveAttackPose(unit, time) {
    if (unit.swing > 0) {
        attackPoseHold.set(unit, { start: time, until: time + ATTACK_POSE_HOLD_SECONDS });
        return true;
    }
    const hold = attackPoseHold.get(unit);
    return !!(hold && time < hold.until);
}

function unitIsMoving(unit) {
    const previous = unitMotion.get(unit);
    let moving = false;
    if (previous) {
        moving = Math.abs(unit.x - previous.x) + Math.abs(unit.y - previous.y) > 0.35;
    }
    unitMotion.set(unit, { x: unit.x, y: unit.y });
    return moving;
}

function drawStaticUnitSprite(ctx, sprite, sx, sy, sw, sh, width, height, baseY, unit, moving, time, attackPose, casting) {
    const phase = time * 10 + unit.bob;
    ctx.save();
    ctx.translate(0, baseY);
    // 施法动作：保持站定的施法姿态，不再叠加攻击前冲与移动摆动。
    if (casting) {
        const breath = 1 + Math.sin(time * 6 + unit.bob) * 0.012;
        ctx.scale(1 / breath, breath);
        ctx.drawImage(sprite, sx, sy, sw, sh, -width / 2, -height, width, height);
        ctx.restore();
        return;
    }
    if (unit.air) {
        const hover = Math.sin(time * 3.4 + unit.bob) * 2.2;
        const tilt = Math.sin(time * 2.6 + unit.bob) * 0.025;
        ctx.translate(0, hover);
        ctx.rotate(tilt);
        ctx.drawImage(sprite, sx, sy, sw, sh, -width / 2, -height, width, height);
        ctx.restore();
        return;
    }
    if (unit.swing > 0 || attackPose) {
        const progress = unit.swing > 0 ? 1 - Math.min(1, unit.swing / 0.2) : 1;
        const lunge = Math.sin(progress * Math.PI) * 4.2;
        const tilt = -0.055 + progress * 0.11;
        ctx.translate(lunge, 0);
        ctx.rotate(tilt);
        ctx.drawImage(sprite, sx, sy, sw, sh, -width / 2, -height, width, height);
        ctx.restore();
        return;
    }
    if (moving) {
        const bounce = Math.abs(Math.sin(phase)) * 2.6;
        const sway = Math.sin(phase) * 0.045;
        ctx.fillStyle = "rgba(225,214,180,0.22)";
        ellipse(ctx, -width * 0.24, 1.5, 3.4, 1.5, ctx.fillStyle);
        ellipse(ctx, width * 0.2, 2, 2.6, 1.2, ctx.fillStyle);
        ctx.translate(0, -bounce);
        ctx.rotate(sway);
        const split = Math.round(height * 0.62);
        const legShift = Math.sin(phase) * 1.8;
        const legTilt = Math.sin(phase) * 0.055;
        // 下半身围绕髋部摆动
        ctx.save();
        ctx.beginPath();
        ctx.rect(-width, -height + split - 1, width * 2, height - split + 2);
        ctx.clip();
        ctx.translate(0, -height + split);
        ctx.rotate(legTilt);
        ctx.translate(legShift, height - split);
        ctx.drawImage(sprite, sx, sy, sw, sh, -width / 2, -height, width, height);
        ctx.restore();
        // 上半身覆盖接缝
        ctx.save();
        ctx.beginPath();
        ctx.rect(-width, -height, width * 2, split + 2);
        ctx.clip();
        ctx.drawImage(sprite, sx, sy, sw, sh, -width / 2, -height, width, height);
        ctx.restore();
        ctx.restore();
        return;
    }
    const breath = 1 + Math.sin(time * 2.4 + unit.bob) * 0.012;
    ctx.scale(1 / breath, breath);
    ctx.drawImage(sprite, sx, sy, sw, sh, -width / 2, -height, width, height);
    ctx.restore();
}

const ATTACK_SWING_TIME = 0.2;
// 远程兵种/英雄的攻击图案缩放，避免特效大过角色本身与箭矢。
const RANGED_ATTACK_PATTERN_SCALE = 0.5;

/**
 * 攻击图案：攻击发动瞬间在角色前方播放该角色的专属攻击图形。
 * 图案以“从左向右”为标准方向绘制，敌方一侧由 unit.dir 整体镜像。
 * 资源未就绪时返回 false，由调用方回退到原有弧线挥砍提示。
 */
function drawAttackPattern(ctx, unit, kind, key) {
    const sprite = getArtImage(kind, key);
    if (!sprite) return false;
    const bounds = getArtBounds(kind, key);
    const sourceWidth = bounds ? bounds.width : (sprite.naturalWidth || sprite.width);
    const sourceHeight = bounds ? bounds.height : (sprite.naturalHeight || sprite.height);
    const sourceX = bounds ? bounds.x : 0;
    const sourceY = bounds ? bounds.y : 0;
    const ratio = sourceWidth / sourceHeight || 1;
    const progress = clamp(1 - unit.swing / ATTACK_SWING_TIME, 0, 1);
    // 远程攻击图案只做枪口/弓弦的短促闪光，需明显小于角色本体与飞行中的投射物。
    const baseHeight = (unit.ranged ? 32 : 28) + unit.radius * 1.6;
    const height = unit.ranged ? baseHeight * RANGED_ATTACK_PATTERN_SCALE : baseHeight;
    const width = height * ratio;
    const centerX = (unit.ranged ? 12 : 10) + unit.radius * 0.6 + progress * 9;
    const centerY = unit.air ? -34 : -18 - unit.radius * 0.15;
    ctx.save();
    ctx.globalAlpha = clamp(1 - progress * 0.7, 0, 1);
    ctx.translate(centerX, centerY);
    const pop = 0.85 + progress * 0.3;
    ctx.scale(pop, pop);
    ctx.drawImage(sprite, sourceX, sourceY, sourceWidth, sourceHeight, -width / 2, -height / 2, width, height);
    ctx.restore();
    return true;
}

function drawUnitShape(ctx, unit, time) {
    const p = unit.palette;
    const art = unit.art;
    const bob = Math.sin(time * 6 + unit.bob) * (unit.air ? 3 : 1.2);
    const y = -22 + bob + (unit.air ? -10 : 0);

    const moving = unitIsMoving(unit);
    const action = unit.swing > 0 ? "attack" : moving ? "walk" : "idle";
    const animation = getArtAnimation(art, action);
    if (animation) {
        const frame = animation.manifest.frame_size;
        const ratio = frame && frame.height ? frame.width / frame.height : 1;
        const height = (unit.air ? 46 : 40) + unit.radius * 1.4;
        const width = height * ratio;
        const baseY = unit.air ? 10 : 14;
        const pivot = animation.manifest.pivot || { x: 0.5, y: 1 };
        const duration = Math.max(1, animation.durationMs || 1);
        const elapsed =
            action === "attack"
                ? (1 - Math.max(0, Math.min(1, unit.swing / 0.2))) * duration
                : (time * 1000 + unit.bob * 500) % duration;
        drawSpriteAnimationFrame(ctx, animation, elapsed, {
            x: -width * (pivot.x != null ? pivot.x : 0.5),
            y: baseY - height * (pivot.y != null ? pivot.y : 1),
            width: width,
            height: height,
        });
        return;
    }

    const heroAction = HERO_ACTION_ART_IDS[art] || null;
    const casting = !!heroAction && (unit.castPose || 0) > 0;
    const attackPose = casting ? false : resolveAttackPose(unit, time);
    let spriteKind = "unit";
    if (casting) spriteKind = "heroCast";
    else if (attackPose) spriteKind = heroAction ? "heroAction" : "action";
    const actionSprite = spriteKind === "unit" ? null : getArtImage(spriteKind, art);
    const sprite = actionSprite || getArtImage("unit", art);
    if (sprite) {
        const artKind = actionSprite ? spriteKind : "unit";
        const bounds = getArtBounds(artKind, art);
        const sourceWidth = bounds ? bounds.width : (sprite.naturalWidth || sprite.width);
        const sourceHeight = bounds ? bounds.height : (sprite.naturalHeight || sprite.height);
        const sourceX = bounds ? bounds.x : 0;
        const sourceY = bounds ? bounds.y : 0;
        const ratio = sourceWidth / sourceHeight || 1;
        // 英雄动作图内的角色占画布比例小于待机图，按动作类型小幅放大，避免施法/出手时看上去变小。
        const heroPoseScale = heroAction && actionSprite ? (casting ? HERO_CAST_POSE_SCALE : HERO_ATTACK_POSE_SCALE) : 1;
        const height = ((unit.air ? 40 : 34) + unit.radius * 1.1) * heroPoseScale;
        const width = height * ratio;
        const baseY = unit.air ? 10 : 14;
        // 静态精灵的朝向修正：原画朝左的兵种先翻转回“朝右”，再叠加 unit.dir 的阵营朝向。
        // 攻击动作图统一按朝右绘制，不再套用原画朝左修正。
        const artFlip = actionSprite ? 1 : (UNIT_ART_FACE_LEFT[art] ? -1 : 1);
        ctx.save();
        ctx.scale(artFlip, 1);
        drawStaticUnitSprite(
            ctx,
            sprite,
            sourceX,
            sourceY,
            sourceWidth,
            sourceHeight,
            width,
            height,
            baseY,
            unit,
            moving,
            time,
            attackPose,
            casting
        );
        ctx.restore();
        return;
    }

    if (art === "gryphon") {
        const flap = Math.sin(time * 9 + unit.bob) * 8;
        ctx.fillStyle = withAlpha(p.light, 0.95);
        poly(ctx, [-3, y + 2, -24, y - 4 - flap, -14, y + 10, -4, y + 8], p.light, p.dark, 1);
        poly(ctx, [3, y + 2, 24, y - 4 - flap, 14, y + 10, 4, y + 8], p.light, p.dark, 1);
        ellipse(ctx, 0, y + 7, 11, 8, p.primary);
        ctx.fillStyle = p.accent;
        ellipse(ctx, 11, y + 1, 5, 4, p.accent);
        poly(ctx, [15, y + 1, 20, y - 1, 18, y + 3], p.accent, null, 0);
        ctx.fillStyle = "#2b221c";
        ellipse(ctx, 13, y - 1, 1.4, 1.4, ctx.fillStyle);
        return;
    }
    if (art === "banshee") {
        const float = Math.sin(time * 4 + unit.bob) * 4;
        ctx.globalAlpha = 0.88;
        ctx.fillStyle = withAlpha(p.light, 0.8);
        ctx.beginPath();
        ctx.moveTo(0, y - 14 + float);
        ctx.quadraticCurveTo(-12, y - 2 + float, -7, y + 16 + float);
        ctx.quadraticCurveTo(0, y + 9 + float, 7, y + 16 + float);
        ctx.quadraticCurveTo(12, y - 2 + float, 0, y - 14 + float);
        ctx.fill();
        ctx.fillStyle = "#2a1f3d";
        ellipse(ctx, -3, y - 6 + float, 1.4, 2, ctx.fillStyle);
        ellipse(ctx, 3, y - 6 + float, 1.4, 2, ctx.fillStyle);
        ctx.fillStyle = "rgba(179,147,255,0.24)";
        ellipse(ctx, 0, y - 4 + float, 16, 18, ctx.fillStyle);
        return;
    }
    if (art === "abomination") {
        ellipse(ctx, 0, y + 12, 14, 9, p.dark);
        ctx.fillStyle = "#7e9b63";
        roundRect(ctx, -12, y - 4, 24, 16, 6);
        ctx.fill();
        ctx.fillStyle = "#8fae72";
        ellipse(ctx, 0, y - 10, 9, 8, ctx.fillStyle);
        ctx.strokeStyle = "#3e5130";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-7, y - 12);
        ctx.lineTo(7, y - 12);
        ctx.moveTo(-5, y - 6);
        ctx.lineTo(5, y - 6);
        ctx.stroke();
        ctx.fillStyle = "#2b221c";
        ellipse(ctx, -4, y - 11, 1.4, 1.4, ctx.fillStyle);
        ellipse(ctx, 4, y - 11, 1.4, 1.4, ctx.fillStyle);
        ctx.strokeStyle = "#e8dfc4";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-13, y + 4);
        ctx.lineTo(-20, y + 14);
        ctx.moveTo(13, y + 4);
        ctx.lineTo(20, y + 14);
        ctx.stroke();
        return;
    }
    if (art === "tauren") {
        ctx.fillStyle = p.dark;
        ellipse(ctx, 0, y + 12, 13, 8, p.dark);
        ctx.fillStyle = "#8a5a3a";
        roundRect(ctx, -11, y - 5, 22, 16, 5);
        ctx.fill();
        ctx.fillStyle = "#a36f48";
        ellipse(ctx, 0, y - 10, 8, 8, ctx.fillStyle);
        ctx.strokeStyle = "#efe3c3";
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(-6, y - 14);
        ctx.quadraticCurveTo(-16, y - 20, -18, y - 10);
        ctx.moveTo(6, y - 14);
        ctx.quadraticCurveTo(16, y - 20, 18, y - 10);
        ctx.stroke();
        ctx.fillStyle = "#2b221c";
        ellipse(ctx, -3, y - 10, 1.3, 1.3, ctx.fillStyle);
        ellipse(ctx, 3, y - 10, 1.3, 1.3, ctx.fillStyle);
        ctx.strokeStyle = "#efe3c3";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(10, y + 2);
        ctx.lineTo(20, y - 8);
        ctx.stroke();
        return;
    }
    if (art === "shaman") {
        ctx.fillStyle = p.primary;
        poly(ctx, [-8, y + 14, -5, y - 8, 5, y - 8, 8, y + 14], p.primary, p.dark, 1);
        ctx.fillStyle = p.light;
        ellipse(ctx, 0, y - 11, 6, 6, p.light);
        ctx.fillStyle = p.dark;
        poly(ctx, [-6, y - 14, 0, y - 20, 6, y - 14], p.dark, null, 0);
        ctx.strokeStyle = "#8fe8ff";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(9, y + 12);
        ctx.lineTo(11, y - 10);
        ctx.stroke();
        ctx.fillStyle = "rgba(143,232,255,0.9)";
        ellipse(ctx, 11, y - 12, 3.4, 3.4, ctx.fillStyle);
        ctx.fillStyle = "rgba(143,232,255,0.18)";
        ellipse(ctx, 11, y - 12, 9, 9, ctx.fillStyle);
        return;
    }
    if (art === "ghoul") {
        ctx.fillStyle = "#9a9a86";
        ellipse(ctx, 0, y + 11, 10, 6, "#8a8a74");
        ctx.fillStyle = "#b4b49c";
        roundRect(ctx, -8, y - 4, 16, 14, 4);
        ctx.fill();
        ctx.fillStyle = "#c9c9b2";
        ellipse(ctx, 3, y - 9, 6, 6, ctx.fillStyle);
        ctx.fillStyle = "#2b221c";
        ellipse(ctx, 5, y - 10, 1.2, 1.2, ctx.fillStyle);
        ctx.strokeStyle = "#cfcfb6";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-7, y + 2);
        ctx.lineTo(-14, y + 10);
        ctx.moveTo(7, y + 2);
        ctx.lineTo(14, y + 10);
        ctx.stroke();
        return;
    }
    if (art === "grunt") {
        ellipse(ctx, 0, y + 12, 11, 7, p.dark);
        ctx.fillStyle = "#6d8f4c";
        roundRect(ctx, -9, y - 5, 18, 16, 5);
        ctx.fill();
        ctx.fillStyle = "#87a95c";
        ellipse(ctx, 1, y - 10, 7, 7, ctx.fillStyle);
        ctx.strokeStyle = "#efe3c3";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-5, y - 7);
        ctx.lineTo(-8, y - 3);
        ctx.moveTo(5, y - 7);
        ctx.lineTo(8, y - 3);
        ctx.stroke();
        ctx.fillStyle = "#2b221c";
        ellipse(ctx, -2, y - 10, 1.3, 1.3, ctx.fillStyle);
        ellipse(ctx, 4, y - 10, 1.3, 1.3, ctx.fillStyle);
        ctx.strokeStyle = "#8a5a34";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(9, y + 3);
        ctx.lineTo(16, y - 10);
        ctx.stroke();
        ctx.fillStyle = "#c9c0b0";
        poly(ctx, [16, y - 10, 20, y - 15, 19, y - 8], "#c9c0b0", null, 0);
        return;
    }
    if (art === "knight") {
        ellipse(ctx, 0, y + 12, 12, 8, p.dark);
        ctx.fillStyle = "#c9ccd4";
        roundRect(ctx, -10, y - 6, 20, 17, 5);
        ctx.fill();
        ctx.fillStyle = p.primary;
        ctx.fillRect(-10, y + 2, 20, 4);
        ctx.fillStyle = "#d9dde8";
        ellipse(ctx, 0, y - 12, 8, 8, ctx.fillStyle);
        ctx.fillStyle = "#2b221c";
        ctx.fillRect(-5, y - 13, 10, 3);
        ctx.fillStyle = p.accent;
        poly(ctx, [-3, y - 20, 4, y - 24, 7, y - 18], p.accent, null, 0);
        ctx.fillStyle = p.primary;
        ellipse(ctx, -13, y + 2, 6, 9, p.primary);
        ctx.strokeStyle = "#e8e2d4";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(12, y + 4);
        ctx.lineTo(20, y - 12);
        ctx.stroke();
        return;
    }
    if (art === "militia") {
        ellipse(ctx, 0, y + 12, 10, 6, p.dark);
        ctx.fillStyle = p.primary;
        roundRect(ctx, -8, y - 4, 16, 15, 4);
        ctx.fill();
        ctx.fillStyle = "#e6c8a0";
        ellipse(ctx, 0, y - 9, 5.5, 5.5, ctx.fillStyle);
        ctx.fillStyle = "#d7e5f7";
        poly(ctx, [-7, y - 11, 0, y - 17, 7, y - 11], "#d7e5f7", p.dark, 1);
        ctx.strokeStyle = "#e8e2d4";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(9, y + 2);
        ctx.lineTo(16, y - 8);
        ctx.stroke();
        ctx.fillStyle = p.accent;
        ellipse(ctx, -11, y + 3, 5, 7, p.accent);
        return;
    }
    // 通用人形
    ctx.fillStyle = p.primary;
    roundRect(ctx, -7, y - 4, 14, 14, 4);
    ctx.fill();
    ctx.fillStyle = p.light;
    ellipse(ctx, 0, y - 9, 5, 5, p.light);
}

function drawUnit(ctx, state, unit, time) {
    const y = unit.y + (unit.air ? -6 : 0);
    ctx.save();
    // 影子
    ellipse(ctx, unit.x, unit.y + (unit.air ? 16 : 11), unit.radius + 2, 4, "rgba(0,0,0,0.24)");
    // 队伍环
    ctx.strokeStyle = TEAM[unit.team].ring;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(unit.x, unit.y + (unit.air ? 15 : 10), unit.radius + 2, 3.6, 0, 0, Math.PI * 2);
    ctx.stroke();
    if (unit.slowTimer > 0) {
        ctx.strokeStyle = "rgba(143,232,255,0.8)";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(unit.x, unit.y + (unit.air ? 15 : 10), unit.radius + 1, 3, 0, 0, Math.PI * 2);
        ctx.stroke();
    }
    ctx.save();
    ctx.translate(unit.x, y);
    ctx.scale(unit.dir, 1);
    drawUnitShape(ctx, unit, time);
    const patternDrawn = unit.swing > 0 && drawAttackPattern(ctx, unit, "attack", unit.art);
    if (unit.swing > 0 && !patternDrawn) {
        ctx.strokeStyle = "rgba(255,236,180," + Math.min(0.8, unit.swing * 4) + ")";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(5, -16, 13, -Math.PI * 0.65, -Math.PI * 0.1);
        ctx.stroke();
    }
    if (unit.hitFlash > 0) {
        ctx.fillStyle = "rgba(255,255,255," + unit.hitFlash * 2.6 + ")";
        ellipse(ctx, 0, -12, unit.radius + 5, unit.radius + 5, ctx.fillStyle);
    }
    ctx.restore();
    if (unit.hp < unit.maxHp - 0.01) {
        const ratio = clamp(unit.hp / unit.maxHp, 0, 1);
        miniBar(ctx, unit.x - 11, y - (unit.air ? 42 : 33), 22, 3, ratio, healthColor(ratio), "rgba(5,8,14,0.7)");
    }
    ctx.restore();
}

function drawHero(ctx, state, unit, time) {
    const scale = unit.scale || 1.4;
    const color = unit.color || "#ffd166";
    const active = !!state.heroMode;
    const y = unit.y;
    ctx.save();
    ellipse(ctx, unit.x, unit.y + 13, unit.radius + 8, 5.5, "rgba(0,0,0,0.32)");
    ctx.strokeStyle = withAlpha(color, active ? 0.95 : 0.58);
    ctx.lineWidth = active ? 2.6 : 1.6;
    ctx.beginPath();
    ctx.ellipse(unit.x, unit.y + 12, unit.radius + 9, 5, 0, 0, Math.PI * 2);
    ctx.stroke();
    if (active) {
        const pulse = 1 + Math.sin(time * 5) * 0.12;
        ctx.strokeStyle = withAlpha(color, 0.38);
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(unit.x, unit.y + 12, (unit.radius + 15) * pulse, 7 * pulse, 0, 0, Math.PI * 2);
        ctx.stroke();
    }
    if (state.heroState && state.heroState.buffDmgTimer > 0) {
        ctx.fillStyle = withAlpha("#ffd76a", 0.16);
        ellipse(ctx, unit.x, y - 16, 26, 30, ctx.fillStyle);
    }
    ctx.save();
    ctx.translate(unit.x, y);
    ctx.scale(unit.dir * scale, scale);
    drawUnitShape(ctx, unit, time);
    const patternDrawn = unit.swing > 0 && drawAttackPattern(ctx, unit, "heroAttack", unit.typeId);
    if (unit.swing > 0 && !patternDrawn) {
        ctx.strokeStyle = "rgba(255,236,180," + Math.min(0.9, unit.swing * 4) + ")";
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(6, -17, 15, -Math.PI * 0.65, -Math.PI * 0.1);
        ctx.stroke();
    }
    if (unit.hitFlash > 0) {
        ctx.fillStyle = "rgba(255,255,255," + unit.hitFlash * 2.6 + ")";
        ellipse(ctx, 0, -14, unit.radius + 7, unit.radius + 7, ctx.fillStyle);
    }
    ctx.restore();
    // 英雄金冠与等级
    ctx.fillStyle = withAlpha(color, 0.95);
    poly(ctx, [unit.x - 8, y - 44, unit.x - 3, y - 52, unit.x, y - 45, unit.x + 3, y - 52, unit.x + 8, y - 44], color, "#3a2708", 1);
    const badgeX = unit.x + 19;
    const badgeY = y - 35;
    ctx.fillStyle = "rgba(8,11,17,0.82)";
    ctx.beginPath();
    ctx.arc(badgeX, badgeY, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = withAlpha(color, 0.9);
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = "#ffe6a0";
    ctx.font = "bold 8px -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(String(unit.heroLevel || 1), badgeX, badgeY + 3);
    // 名字与血条
    ctx.font = "bold 9px -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.strokeStyle = "rgba(8,10,16,0.7)";
    ctx.lineWidth = 3;
    ctx.strokeText(unit.name || "英雄", unit.x, y - 57);
    ctx.fillStyle = "#ffecc2";
    ctx.fillText(unit.name || "英雄", unit.x, y - 57);
    const ratio = clamp(unit.hp / unit.maxHp, 0, 1);
    miniBar(ctx, unit.x - 17, y - 52, 34, 4, ratio, healthColor(ratio), "rgba(5,8,14,0.76)");
    if (active) {
        ctx.fillStyle = withAlpha(color, 0.95);
        poly(ctx, [unit.x - 4, y - 66, unit.x + 4, y - 66, unit.x, y - 61], color, null, 0);
    }
    ctx.restore();
}

function drawBase(ctx, state, base, isPlayer, time, showBar) {
    if (!base) return;
    const race = isPlayer ? state.race : state.enemyRace;
    const p = race.palette;
    const teamColor = TEAM[isPlayer ? "player" : "enemy"].banner;
    const y = base.y;
    const x = base.x;
    const dir = isPlayer ? 1 : -1;
    const groundY = y + 34;
    const castleSprite = getArtImage("castle", race.id);
    let barY = y - 128;

    ctx.save();
    if (castleSprite) {
        const bounds = getArtBounds("castle", race.id);
        const sourceWidth = bounds ? bounds.width : (castleSprite.naturalWidth || castleSprite.width);
        const sourceHeight = bounds ? bounds.height : (castleSprite.naturalHeight || castleSprite.height);
        const sourceX = bounds ? bounds.x : 0;
        const sourceY = bounds ? bounds.y : 0;
        const ratio = sourceWidth / sourceHeight || 1;
        let height = 150;
        let width = height * ratio;
        if (width > 150) {
            width = 150;
            height = width / ratio;
        }
        // 城堡略微向战场内侧让位，避免贴住世界边缘被裁切
        const drawX = x + dir * 7;
        // 只绘制紧贴底边的窄阴影，避免透明留白造成悬浮感
        ellipse(ctx, drawX, groundY + 1, Math.max(30, width * 0.38), 8, "rgba(0,0,0,0.34)");
        ctx.drawImage(
            castleSprite,
            sourceX,
            sourceY,
            sourceWidth,
            sourceHeight,
            drawX - width / 2,
            groundY - height,
            width,
            height
        );
        // 队伍识别角标
        ctx.fillStyle = withAlpha(teamColor, 0.92);
        ctx.fillRect(drawX - width * 0.34, groundY - 1, 8, 3);
        ctx.fillRect(drawX + width * 0.34 - 8, groundY - 1, 8, 3);

        if (base.flash > 0) {
            ctx.fillStyle = "rgba(255,235,190," + base.flash * 1.6 + ")";
            ellipse(ctx, drawX, groundY - height * 0.5, width * 0.5, height * 0.44, ctx.fillStyle);
        }
        barY = groundY - height - 16;
        ctx.restore();
    } else {
        ellipse(ctx, x, y + 34, 46, 14, "rgba(0,0,0,0.32)");
        // 城墙
        ctx.fillStyle = "#8a8272";
        roundRect(ctx, x - 37, y - 40, 74, 74, 6);
        ctx.fill();
        ctx.fillStyle = "#a49b88";
        roundRect(ctx, x - 34, y - 37, 68, 68, 5);
        ctx.fill();
        // 砖缝
        ctx.strokeStyle = "rgba(70,62,50,0.45)";
        ctx.lineWidth = 1;
        for (let row = 0; row < 4; row += 1) {
            const ry = y - 34 + row * 16;
            ctx.beginPath();
            ctx.moveTo(x - 32, ry);
            ctx.lineTo(x + 32, ry);
            ctx.stroke();
        }
        for (let col = 0; col < 4; col += 1) {
            const cx = x - 28 + col * 18;
            ctx.beginPath();
            ctx.moveTo(cx, y - 34);
            ctx.lineTo(cx, y + 30);
            ctx.stroke();
        }
        // 主塔
        ctx.fillStyle = p.dark;
        roundRect(ctx, x - 20, y - 78, 40, 52, 5);
        ctx.fill();
        ctx.fillStyle = p.primary;
        roundRect(ctx, x - 17, y - 75, 34, 46, 4);
        ctx.fill();
        ctx.fillStyle = p.accent;
        poly(ctx, [x - 22, y - 78, x, y - 98, x + 22, y - 78], p.accent, p.dark, 1.4);
        // 城门
        ctx.fillStyle = "#2c231c";
        roundRect(ctx, x - 13, y - 2, 26, 34, 12);
        ctx.fill();
        ctx.strokeStyle = "#5a4632";
        ctx.lineWidth = 2;
        for (let i = 0; i < 3; i += 1) {
            ctx.beginPath();
            ctx.moveTo(x - 10 + i * 9, y + 2);
            ctx.lineTo(x - 10 + i * 9, y + 28);
            ctx.stroke();
        }
        // 侧塔
        ctx.fillStyle = "#9a917f";
        roundRect(ctx, x - 46, y - 52, 20, 66, 4);
        ctx.fill();
        roundRect(ctx, x + 26, y - 52, 20, 66, 4);
        ctx.fill();
        ctx.fillStyle = p.dark;
        ctx.fillRect(x - 48, y - 58, 24, 8);
        ctx.fillRect(x + 24, y - 58, 24, 8);
        // 窗
        ctx.fillStyle = "rgba(255,201,110,0.85)";
        ctx.fillRect(x - 8, y - 62, 5, 10);
        ctx.fillRect(x + 3, y - 62, 5, 10);
        // 旗帜
        drawFlag(ctx, x + 20, y - 96, 20, 24, teamColor, p.trim, time, dir < 0);
        drawFlag(ctx, x - 20, y - 88, 16, 20, teamColor, p.trim, time * 1.1, dir < 0);

        if (base.flash > 0) {
            ctx.fillStyle = "rgba(255,235,190," + base.flash * 1.6 + ")";
            ellipse(ctx, x, y - 28, 48, 60, ctx.fillStyle);
        }
        ctx.restore();
    }
    if (!showBar) return;

    // 城堡血条
    const ratio = clamp(base.hp / base.maxHp, 0, 1);
    const barW = 104;
    ctx.save();
    ctx.fillStyle = "rgba(8,11,18,0.78)";
    roundRect(ctx, x - barW / 2, barY - 12, barW, 25, 7);
    ctx.fill();
    ctx.strokeStyle = withAlpha(teamColor, 0.8);
    ctx.lineWidth = 1.2;
    roundRect(ctx, x - barW / 2, barY - 12, barW, 25, 7);
    ctx.stroke();
    miniBar(ctx, x - barW / 2 + 8, barY, barW - 16, 6, ratio, healthColor(ratio), "rgba(0,0,0,0.5)");
    ctx.fillStyle = "rgba(255,240,210,0.92)";
    ctx.font = "9px -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(isPlayer ? "我方城堡" : "敌方城堡", x, barY + 11);
    ctx.fillStyle = "rgba(255,255,255,0.72)";
    ctx.font = "8px -apple-system, sans-serif";
    ctx.fillText(Math.ceil(base.hp) + " / " + Math.ceil(base.maxHp), x, barY - 3);
    ctx.restore();
}

function drawProjectiles(ctx, state) {
    const projectiles = state.projectiles;
    for (let i = 0; i < projectiles.length; i += 1) {
        const projectile = projectiles[i];
        const color =
            projectile.kind === "soul"
                ? "#b393ff"
                : projectile.kind === "bolt"
                ? "#8fe8ff"
                : projectile.kind === "spear"
                ? "#e5c68e"
                : "#ffe0a0";
        ctx.save();
        if (projectile.kind === "arrow" || projectile.kind === "spear") {
            ctx.strokeStyle = color;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(projectile.x, projectile.y);
            ctx.lineTo(projectile.x - Math.cos(projectile.angle) * 10, projectile.y - Math.sin(projectile.angle) * 10);
            ctx.stroke();
        } else {
            ctx.fillStyle = withAlpha(color, 0.18);
            ellipse(ctx, projectile.x, projectile.y, 8, 8, ctx.fillStyle);
            ctx.fillStyle = color;
            ellipse(ctx, projectile.x, projectile.y, 2.6, 2.6, ctx.fillStyle);
        }
        ctx.restore();
    }
}

/** 陨火落点预警：外圈虚线 + 内圈收缩 + 中心十字，圈内区域随剩余时间收紧。 */
function drawMeteorWarning(ctx, state) {
    const campaign = state && state.campaign;
    const warn = campaign && campaign.meteorWarn;
    if (!warn) return;
    const total = warn.total > 0 ? warn.total : 1;
    const left = clamp(warn.timer / total, 0, 1);
    const radius = warn.radius || 96;
    const pulse = 0.55 + 0.45 * Math.sin((1 - left) * Math.PI * 6);
    ctx.save();
    ctx.fillStyle = "rgba(255,96,64,0.10)";
    ctx.beginPath();
    ctx.arc(warn.x, warn.y, radius, 0, Math.PI * 2);
    ctx.fill();
    if (ctx.setLineDash) ctx.setLineDash([7, 7]);
    ctx.strokeStyle = "rgba(255,120,90," + (0.45 + 0.4 * pulse).toFixed(3) + ")";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(warn.x, warn.y, radius, 0, Math.PI * 2);
    ctx.stroke();
    if (ctx.setLineDash) ctx.setLineDash([]);
    ctx.strokeStyle = "rgba(255,214,150,0.9)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(warn.x, warn.y, Math.max(2, radius * left), 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,150,110,0.9)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(warn.x - 11, warn.y);
    ctx.lineTo(warn.x + 11, warn.y);
    ctx.moveTo(warn.x, warn.y - 11);
    ctx.lineTo(warn.x, warn.y + 11);
    ctx.stroke();
    ctx.restore();
}

function drawEffects(ctx, state) {
    const effects = state.effects;
    for (let i = 0; i < effects.length; i += 1) {
        const effect = effects[i];
        const t = clamp(effect.age / effect.duration, 0, 1);
        const alpha = 1 - t;
        ctx.save();
        if (effect.type === "aura") {
            ctx.strokeStyle = withAlpha(effect.color, alpha * 0.35);
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(effect.x, effect.y, 8 + effect.size * t, 0, Math.PI * 2);
            ctx.stroke();
        } else if (effect.type === "spawn" || effect.type === "complete") {
            ctx.strokeStyle = withAlpha(effect.color, alpha * 0.8);
            ctx.lineWidth = effect.type === "complete" ? 2.6 : 1.6;
            ctx.beginPath();
            ctx.arc(effect.x, effect.y, 6 + effect.size * t, 0, Math.PI * 2);
            ctx.stroke();
            if (effect.type === "complete") {
                ctx.fillStyle = withAlpha(effect.color, alpha * 0.22);
                ellipse(ctx, effect.x, effect.y - 16, effect.size * (1 + t), effect.size * (0.5 + t * 0.5), ctx.fillStyle);
            }
        } else if (effect.type === "slash") {
            ctx.strokeStyle = withAlpha(effect.color, alpha);
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.arc(effect.x, effect.y - 8, 12 + t * 6, -Math.PI * 0.2 * effect.dir, Math.PI * 0.6 * effect.dir, effect.dir < 0);
            ctx.stroke();
        } else if (effect.type === "death" || effect.type === "rubble" || effect.type === "build") {
            ctx.fillStyle = withAlpha(effect.color, alpha * 0.55);
            for (let pIndex = 0; pIndex < 5; pIndex += 1) {
                const a = (pIndex / 5) * Math.PI * 2 + effect.x * 0.02;
                const d = (effect.size + 6) * t;
                ellipse(ctx, effect.x + Math.cos(a) * d, effect.y + Math.sin(a) * d * 0.6, 3.4 * (1 - t) + 1, 2.6 * (1 - t) + 1, ctx.fillStyle);
            }
        } else if (effect.type === "explode") {
            ctx.fillStyle = withAlpha(effect.color, alpha * 0.5);
            ellipse(ctx, effect.x, effect.y - 20, effect.size * (0.3 + t), effect.size * (0.22 + t * 0.8), ctx.fillStyle);
            ctx.strokeStyle = withAlpha("#fff2c7", alpha * 0.9);
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.arc(effect.x, effect.y - 20, effect.size * t, 0, Math.PI * 2);
            ctx.stroke();
        } else if (effect.type === "shockwave") {
            const radius = 14 + effect.size * t;
            ctx.strokeStyle = withAlpha(effect.color, alpha * 0.9);
            ctx.lineWidth = 3.2;
            ctx.beginPath();
            ctx.arc(effect.x, effect.y, radius, 0, Math.PI * 2);
            ctx.stroke();
            ctx.strokeStyle = withAlpha("#fff6dc", alpha * 0.45);
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.arc(effect.x, effect.y, radius * 0.72, 0, Math.PI * 2);
            ctx.stroke();
            for (let s = 0; s < 8; s += 1) {
                const angle = (s / 8) * Math.PI * 2 + effect.x * 0.01;
                ctx.strokeStyle = withAlpha(effect.color, alpha * 0.55);
                ctx.lineWidth = 1.6;
                ctx.beginPath();
                ctx.moveTo(effect.x + Math.cos(angle) * radius * 0.55, effect.y + Math.sin(angle) * radius * 0.55);
                ctx.lineTo(effect.x + Math.cos(angle) * radius, effect.y + Math.sin(angle) * radius);
                ctx.stroke();
            }
        } else if (effect.type === "healring") {
            const radius = 10 + effect.size * t;
            ctx.strokeStyle = withAlpha(effect.color, alpha * 0.75);
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.arc(effect.x, effect.y, radius, 0, Math.PI * 2);
            ctx.stroke();
            ctx.fillStyle = withAlpha(effect.color, alpha * 0.4);
            for (let s = 0; s < 6; s += 1) {
                const angle = (s / 6) * Math.PI * 2 + t * 2;
                ellipse(
                    ctx,
                    effect.x + Math.cos(angle) * radius * 0.7,
                    effect.y - 6 + Math.sin(angle) * radius * 0.25,
                    3 * (1 - t) + 1,
                    4 * (1 - t) + 1,
                    ctx.fillStyle
                );
            }
        } else if (effect.type === "meteor") {
            const startX = effect.x - 60;
            const startY = effect.y - 220;
            ctx.strokeStyle = withAlpha(effect.color, Math.max(0.15, alpha * 0.9));
            ctx.lineWidth = 4.5 * (1 - t * 0.4);
            ctx.beginPath();
            ctx.moveTo(startX + (effect.x - startX) * t, startY + (effect.y - startY) * t);
            ctx.lineTo(effect.x, effect.y);
            ctx.stroke();
            ctx.fillStyle = withAlpha("#fff0c0", alpha * 0.55);
            ellipse(ctx, effect.x, effect.y, 8 + effect.size * t, 8 + effect.size * t, ctx.fillStyle);
            ctx.strokeStyle = withAlpha(effect.color, alpha * 0.9);
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.arc(effect.x, effect.y, effect.size * t * 1.2, 0, Math.PI * 2);
            ctx.stroke();
        } else if (effect.type === "upgrade") {
            ctx.strokeStyle = withAlpha(effect.color, alpha);
            ctx.lineWidth = 2.2;
            for (let s = 0; s < 3; s += 1) {
                const offset = t * 30 + s * 9;
                ctx.beginPath();
                ctx.moveTo(effect.x - 11, effect.y - 20 - offset);
                ctx.lineTo(effect.x, effect.y - 30 - offset);
                ctx.lineTo(effect.x + 11, effect.y - 20 - offset);
                ctx.stroke();
            }
        } else {
            ctx.fillStyle = withAlpha(effect.color, alpha * 0.9);
            ellipse(ctx, effect.x, effect.y, effect.size * (0.4 + t * 0.8), effect.size * (0.4 + t * 0.8), ctx.fillStyle);
        }
        ctx.restore();
    }

    const floaters = state.floaters;
    for (let i = 0; i < floaters.length; i += 1) {
        const floater = floaters[i];
        const alpha = 1 - clamp(floater.age / floater.duration, 0, 1);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = "bold 11px -apple-system, sans-serif";
        ctx.textAlign = "center";
        ctx.strokeStyle = "rgba(8,10,16,0.7)";
        ctx.lineWidth = 3;
        ctx.strokeText(floater.text, floater.x, floater.y);
        ctx.fillStyle = floater.color;
        ctx.fillText(floater.text, floater.x, floater.y);
        ctx.restore();
    }
}

function drawPlacement(ctx, state, time) {
    const placing = state.placing;
    if (!placing || !placing.card) return;
    const map = state.map;
    const size = map.grid.size;
    const zone = map.zones.player;
    const x = zone.x + placing.gx * size;
    const y = map.grid.originY + placing.gy * size;
    const color = placing.valid ? (placing.upgrade ? "#ffd76a" : "#7cf08b") : "#ff6b5e";
    ctx.save();
    ctx.fillStyle = withAlpha(color, placing.upgrade ? 0.34 : 0.28);
    ctx.fillRect(x, y, size, size);
    ctx.strokeStyle = color;
    ctx.lineWidth = placing.upgrade ? 2.6 : 2;
    ctx.strokeRect(x + 1, y + 1, size - 2, size - 2);
    const cx = x + size / 2;
    const cy = y + size / 2;
    ctx.globalAlpha = 0.55;
    const ghost = {
        team: "player",
        race: state.race,
        card: placing.card,
        complete: true,
        level: placing.upgrade ? (placing.upgradeLevel || 1) + 1 : 1,
        x: cx,
        y: cy,
        hp: placing.card.hp,
        maxHp: placing.card.hp,
    };
    ctx.save();
    ctx.translate(cx, cy + 14);
    drawBuildingArt(ctx, ghost, time);
    ctx.restore();
    ctx.globalAlpha = 1;
    if (!placing.valid) {
        ctx.strokeStyle = "#ff6b5e";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx - 10, cy - 10);
        ctx.lineTo(cx + 10, cy + 10);
        ctx.moveTo(cx + 10, cy - 10);
        ctx.lineTo(cx - 10, cy + 10);
        ctx.stroke();
    } else if (placing.upgrade) {
        ctx.fillStyle = "rgba(8,11,17,0.82)";
        roundRect(ctx, cx - 26, cy - 22, 52, 14, 7);
        ctx.fill();
        ctx.strokeStyle = withAlpha("#ffd76a", 0.85);
        ctx.lineWidth = 1;
        roundRect(ctx, cx - 26, cy - 22, 52, 14, 7);
        ctx.stroke();
        ctx.fillStyle = "#ffe6a0";
        ctx.font = "bold 9px -apple-system, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("↑ 升级 Lv." + ((placing.upgradeLevel || 1) + 1), cx, cy - 12);
    }
    ctx.restore();
}

function drawAmbient(ctx, state, theme, world, time) {
    const isEmber = state.map.id === "blackstone_gorge";
    for (let i = 0; i < 18; i += 1) {
        const speed = 6 + hash(i * 3.7) * 12;
        const x = ((hash(i * 9.1) * world.width + time * speed * (isEmber ? 0.4 : 1)) % (world.width + 40)) - 20;
        const y = 40 + hash(i * 4.3) * (world.height - 80) + Math.sin(time * 0.7 + i) * 10;
        ctx.fillStyle = isEmber
            ? "rgba(255,140,70," + (0.18 + hash(i) * 0.22) + ")"
            : "rgba(255,244,190," + (0.12 + hash(i) * 0.16) + ")";
        ellipse(ctx, x, y, isEmber ? 1.4 : 1.2, isEmber ? 1.4 : 1.2, ctx.fillStyle);
    }
}

function drawVignette(ctx, state, width, height, view) {
    const theme = state.map ? state.map.theme : null;
    const fog = theme ? theme.fog : "#0d1018";
    const grad = ctx.createRadialGradient(
        width * 0.5,
        height * 0.5,
        Math.min(width, height) * 0.35,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.75
    );
    grad.addColorStop(0, "rgba(0,0,0,0)");
    grad.addColorStop(1, withAlpha(fog, 0.55));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // 顶部/底部压暗，给 HUD 与手牌留出视觉层次
    const topGrad = ctx.createLinearGradient(0, 0, 0, 64);
    topGrad.addColorStop(0, withAlpha(fog, 0.6));
    topGrad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, width, 64);
    const bottomGrad = ctx.createLinearGradient(0, height - 54, 0, height);
    bottomGrad.addColorStop(0, "rgba(0,0,0,0)");
    bottomGrad.addColorStop(1, withAlpha(fog, 0.5));
    ctx.fillStyle = bottomGrad;
    ctx.fillRect(0, height - 54, width, 54);

    if (state.active && !state.result && !state.heroMode) {
        const visibleW = state.view && state.view.viewW ? state.view.viewW : width / (state.view ? state.view.scale || 1 : 1);
        const maxX = Math.max(0, state.map.world.width - visibleW);
        ctx.font = "9px -apple-system, sans-serif";
        ctx.textAlign = "center";
        if (state.view.cameraX > 6) {
            ctx.fillStyle = "rgba(8,12,20,0.55)";
            roundRect(ctx, 8, height * 0.5 - 13, 44, 26, 13);
            ctx.fill();
            ctx.fillStyle = "rgba(180,215,255,0.8)";
            ctx.fillText("◀ 基地", 30, height * 0.5 + 3);
        }
        if (state.view.cameraX < maxX - 6) {
            ctx.fillStyle = "rgba(8,12,20,0.55)";
            roundRect(ctx, width - 52, height * 0.5 - 13, 44, 26, 13);
            ctx.fill();
            ctx.fillStyle = "rgba(255,190,170,0.85)";
            ctx.fillText("敌营 ▶", width - 30, height * 0.5 + 3);
        }
    }
}

export function drawBattlefield(ctx, state, view) {
    const width = view.width;
    const height = view.height;
    ctx.clearRect(0, 0, width, height);
    if (!state || !state.map) {
        ctx.fillStyle = "#0d1018";
        ctx.fillRect(0, 0, width, height);
        return;
    }
    const map = state.map;
    const world = map.world;
    const theme = map.theme;
    const scale = state.view && state.view.scale ? state.view.scale : height / world.height;
    const originY = (height - world.height * scale) / 2;
    const cameraX = state.view ? state.view.cameraX : 0;
    const time = state.time || 0;

    ctx.fillStyle = theme.fog || "#0d1018";
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.translate(0, originY);
    ctx.scale(scale, scale);
    ctx.translate(-cameraX, 0);

    drawGround(ctx, state, theme, world);
    drawRoad(ctx, state, theme, world);
    drawTerrain(ctx, state, theme, world, time);
    drawBlockedCells(ctx, state, theme, world);
    drawZone(ctx, state, "player", theme, time);
    drawZone(ctx, state, "enemy", theme, time);

    const props = map.props || [];
    for (let i = 0; i < props.length; i += 1) drawProp(ctx, props[i], theme);
    drawAmbient(ctx, state, theme, world, time);

    const showBars = state.mode !== "menu";
    drawBase(ctx, state, state.playerBase, true, time, showBars);
    drawBase(ctx, state, state.enemyBase, false, time, showBars);

    const drawables = [];
    for (let i = 0; i < state.buildings.length; i += 1) {
        const building = state.buildings[i];
        if (building.dead) continue;
        drawables.push({ y: building.y, type: "building", item: building });
    }
    for (let i = 0; i < state.units.length; i += 1) {
        const unit = state.units[i];
        if (unit.dead) continue;
        drawables.push({ y: unit.y, type: "unit", item: unit });
    }
    drawables.sort(function (a, b) { return a.y - b.y; });
    for (let i = 0; i < drawables.length; i += 1) {
        const entry = drawables[i];
        if (entry.type === "building") drawBuilding(ctx, state, entry.item, time);
        else if (entry.item.isHero) drawHero(ctx, state, entry.item, time);
        else drawUnit(ctx, state, entry.item, time);
    }

    drawCarts(ctx, state, time);
    drawProjectiles(ctx, state);
    drawMeteorWarning(ctx, state);
    drawReinforceWarning(ctx, state);
    drawEffects(ctx, state);
    drawPlacement(ctx, state, time);

    ctx.restore();

    drawVignette(ctx, state, width, height, view);
}

export function createBattleRenderer() {
    return function render(ctx, state, view) {
        drawBattlefield(ctx, state, view);
    };
}
