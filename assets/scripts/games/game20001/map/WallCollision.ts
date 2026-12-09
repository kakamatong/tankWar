/**
 * @file WallCollision.ts
 * @description 坦克大战：墙线碰撞检测（只依赖 WallMap，纯数学，可复现）
 * @category 游戏 20001 / 地图
 *
 * ── 坐标系 ─────────────────────────────────────────────────────────
 *   与 CompCubeMap 一致：格子 120px，原点在地图左上角，
 *   V(c, r) 是 x = c*120 的竖线段，H(c, r) 是 y = r*120 的横线段。
 *
 * ── 坦克形状 ───────────────────────────────────────────────────────
 *   坦克 44×80，不是圆。这里用「沿车身方向排 3 个圆」近似：
 *     前 / 中 / 后三个圆，半径 = 半宽，圆心沿车头方向偏移 ±(半高 - 半径)
 *   这样长边不会穿墙，短边也不过紧，且计算量小（每个圆只做点到线段距离）。
 *
 * ── 墙体厚度 ───────────────────────────────────────────────────────
 *   粗线 16px、细线 8px，按「线段 + 半厚」的胶囊处理，
 *   所以贴墙时视觉上不会陷进线里。
 */

import { WallMap, WallStyle } from "./WallMap";

/** 格子边长（与 CompCubeMap 保持一致） */
export const CELL_SIZE = 120;
/** 粗线视觉宽度 16px → 半厚 8 */
const THICK_HALF = 8;
/** 细线视觉宽度 8px → 半厚 4 */
const THIN_HALF = 4;

/** 一条墙线段：x1,y1 → x2,y2，half 为半厚 */
export interface WallSegment {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    half: number;
}

/** 缓存每个 WallMap 展开后的线段，地图不变就不重复算 */
const segmentCache = new WeakMap<WallMap, WallSegment[]>();

/**
 * @function getSegments
 * @description 把墙线数据展开成线段数组（结果按 WallMap 实例缓存）
 */
export function getSegments(map: WallMap): WallSegment[] {
    const cached = segmentCache.get(map);
    if (cached) {
        return cached;
    }
    const list: WallSegment[] = [];

    for (let r = 0; r < map.rows; r++) {
        for (let c = 0; c <= map.cols; c++) {
            const style = map.getV(c, r);
            if (style === WallStyle.NONE) {
                continue;
            }
            list.push({
                x1: c * CELL_SIZE,
                y1: r * CELL_SIZE,
                x2: c * CELL_SIZE,
                y2: (r + 1) * CELL_SIZE,
                half: style === WallStyle.THICK ? THICK_HALF : THIN_HALF,
            });
        }
    }

    for (let r = 0; r <= map.rows; r++) {
        for (let c = 0; c < map.cols; c++) {
            const style = map.getH(c, r);
            if (style === WallStyle.NONE) {
                continue;
            }
            list.push({
                x1: c * CELL_SIZE,
                y1: r * CELL_SIZE,
                x2: (c + 1) * CELL_SIZE,
                y2: r * CELL_SIZE,
                half: style === WallStyle.THICK ? THICK_HALF : THIN_HALF,
            });
        }
    }

    segmentCache.set(map, list);
    return list;
}

/**
 * @function pointSegmentDistance
 * @description 点到线段的最短距离
 */
export function pointSegmentDistance(
    px: number, py: number,
    x1: number, y1: number,
    x2: number, y2: number,
): number {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    let t = 0;
    if (lenSq > 0) {
        t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
    }
    const cx = x1 + dx * t;
    const cy = y1 + dy * t;
    return Math.sqrt((px - cx) * (px - cx) + (py - cy) * (py - cy));
}

/**
 * @function circleHitsWalls
 * @description 圆是否碰到任意墙面
 */
export function circleHitsWalls(map: WallMap, x: number, y: number, radius: number): boolean {
    for (const seg of getSegments(map)) {
        // 快速剔除：线段包围盒扩大 radius 后仍不相交就跳过
        if (x + radius < Math.min(seg.x1, seg.x2) - seg.half ||
            x - radius > Math.max(seg.x1, seg.x2) + seg.half ||
            y + radius < Math.min(seg.y1, seg.y2) - seg.half ||
            y - radius > Math.max(seg.y1, seg.y2) + seg.half) {
            continue;
        }
        if (pointSegmentDistance(x, y, seg.x1, seg.y1, seg.x2, seg.y2) <= radius + seg.half) {
            return true;
        }
    }
    return false;
}

/**
 * @function tankBlocked
 * @description 坦克在 (x,y,heading) 是否与墙重叠（三圆近似）
 */
export function tankBlocked(
    map: WallMap,
    x: number, y: number, heading: number,
    halfWidth: number, halfHeight: number,
): boolean {
    const radius = halfWidth;
    const offset = Math.max(0, halfHeight - radius);
    const cos = Math.cos(heading);
    const sin = Math.sin(heading);

    // 前 / 中 / 后
    for (let i = -1; i <= 1; i++) {
        const cx = x + cos * offset * i;
        const cy = y + sin * offset * i;
        if (circleHitsWalls(map, cx, cy, radius)) {
            return true;
        }
    }
    return false;
}

/** 移动结果 */
export interface MoveResult {
    x: number;
    y: number;
    /** 是否被墙挡住（true 表示发生了碰撞，位置可能被部分修正） */
    blocked: boolean;
}

/**
 * @function moveWithCollision
 * @description 带滑墙的位移：先整体试，不行再拆成 x / y 两个方向
 *              拆轴滑动是游戏里最常用的做法，手感好且可复现。
 */
export function moveWithCollision(
    map: WallMap,
    x: number, y: number, heading: number,
    dx: number, dy: number,
    halfWidth: number, halfHeight: number,
): MoveResult {
    if (dx === 0 && dy === 0) {
        return { x, y, blocked: false };
    }

    const targetX = x + dx;
    const targetY = y + dy;
    if (!tankBlocked(map, targetX, targetY, heading, halfWidth, halfHeight)) {
        return { x: targetX, y: targetY, blocked: false };
    }

    // 沿 x 滑
    if (dx !== 0 && !tankBlocked(map, targetX, y, heading, halfWidth, halfHeight)) {
        return { x: targetX, y, blocked: true };
    }
    // 沿 y 滑
    if (dy !== 0 && !tankBlocked(map, x, targetY, heading, halfWidth, halfHeight)) {
        return { x, y: targetY, blocked: true };
    }
    return { x, y, blocked: true };
}

/**
 * @function segmentHitsWalls
 * @description 线段（子弹轨迹）是否撞墙，撞到返回最近的命中点
 *              子弹用点处理，命中判定 = 线段到墙线段的距离 <= 墙半厚
 */
export function segmentHitsWalls(
    map: WallMap,
    x1: number, y1: number,
    x2: number, y2: number,
): { x: number; y: number } | null {
    let bestT = 2;
    let hitX = 0;
    let hitY = 0;

    for (const seg of getSegments(map)) {
        const t = segmentSegmentHit(x1, y1, x2, y2, seg);
        if (t !== null && t < bestT) {
            bestT = t;
            hitX = x1 + (x2 - x1) * t;
            hitY = y1 + (y2 - y1) * t;
        }
    }
    return bestT <= 1 ? { x: hitX, y: hitY } : null;
}

/**
 * @function segmentSegmentHit
 * @description 两线段相交参数 t（0~1），不相交返回 null
 *              用叉积判断，纯整数/浮点运算，无分支随机性
 */
function segmentSegmentHit(
    x1: number, y1: number, x2: number, y2: number,
    seg: WallSegment,
): number | null {
    const d1x = x2 - x1;
    const d1y = y2 - y1;
    const d2x = seg.x2 - seg.x1;
    const d2y = seg.y2 - seg.y1;
    const denom = d1x * d2y - d1y * d2x;
    if (Math.abs(denom) < 1e-9) {
        return null;
    }
    const t = ((seg.x1 - x1) * d2y - (seg.y1 - y1) * d2x) / denom;
    const u = ((seg.x1 - x1) * d1y - (seg.y1 - y1) * d1x) / denom;
    if (t < 0 || t > 1 || u < 0 || u > 1) {
        return null;
    }
    // 粗细：把交点沿子弹方向回退半个墙厚，避免子弹视觉上插进墙里
    const len = Math.sqrt(d1x * d1x + d1y * d1y);
    if (len > 0) {
        const back = seg.half / len;
        return Math.max(0, t - back);
    }
    return t;
}
