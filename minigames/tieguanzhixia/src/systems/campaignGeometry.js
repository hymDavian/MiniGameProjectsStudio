// 战役纯坐标判定（第三批拆分）：只比较坐标与矩形/包围盒，不读 world 运行态。

export function inZone(zone, x, y) {
    return zone && x >= zone.x - zone.w / 2 && x <= zone.x + zone.w / 2 && y >= zone.y - zone.h / 2 && y <= zone.y + zone.h / 2;
}

// 逐个比对地形区：热路径上每帧调上百次，不再为每次判定新建闭包。
export function zoneHit(zones, x, y) {
    if (!zones) return false;
    for (let i = 0; i < zones.length; i++) {
        const zone = zones[i];
        if (zone && x >= zone.x - zone.w / 2 && x <= zone.x + zone.w / 2 && y >= zone.y - zone.h / 2 && y <= zone.y + zone.h / 2) return true;
    }
    return false;
}

export function rockBoxDistance(x, y, rock) {
    const dx = Math.max(Math.abs(x - rock.colX) - rock.colW / 2, 0);
    const dy = Math.max(Math.abs(y - rock.colY) - rock.colH / 2, 0);
    return Math.hypot(dx, dy);
}
