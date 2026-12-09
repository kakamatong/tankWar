/**
 * @file WallCollision.ts
 * @description 坦克大战：墙线碰撞检测（只依赖 WallMap，纯数学，可复现）
 * @category 游戏 20001 / 地图
 *
 * ── 坐标系 ─────────────────────────────────────────────────────────
 *   与 CompCubeMap 一致：格子 120px，原点在地图左上角，
 *   V(c, r) 是 x = c*120 的竖线段，H(c, r) 是 y = r*120 的横线段。
 *
 * ── 坦克形状：旋转矩形（OBB）───────────────────────────────────────
 *   早期用「三个圆」近似车体，拐角处会漏掉矩形的四个角，
 *   斜着贴墙时车角会明显插进墙里。现在改成精确的矩形判定：
 *     1. 把墙线段转到坦克本地坐标（车头 = +u，车身左侧 = +v）
 *     2. 线段 vs 矩形求交（Liang-Barsky）
 *     3. 不相交时取「矩形四角到线段」和「线段端点到矩形」的最小距离
 *   判定距离 <= 墙半厚即碰撞。162 条边 × 6 次距离计算，30Hz 完全够用。
 *
 * ── 墙体厚度 ───────────────────────────────────────────────────────
 *   粗线 16px、细线 8px，按「线段 + 半厚」处理，
 *   贴墙时视觉上不会陷进线里。
 */

import { WallMap, WallStyle } from "./WallMap";

/** 格子边长（与 CompCubeMap 保持一致） */
export const CELL_SIZE = 120;
/** 粗线视觉宽度 16px → 半厚 8 */
const THICK_HALF = 8;
/** 细线视觉宽度 8px → 半厚 4 */
const THIN_HALF = 4;
/** 碰撞皮厚：允许压进墙面 2px，避免贴着墙时转不动/卡死 */
const SKIN = 2;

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
 * @function pointRectDistance
 * @description 本地坐标下点到轴对齐矩形的距离（内部返回 0）
 */
function pointRectDistance(px: number, py: number, halfU: number, halfV: number): number {
    const du = Math.max(Math.abs(px) - halfU, 0);
    const dv = Math.max(Math.abs(py) - halfV, 0);
    return Math.sqrt(du * du + dv * dv);
}

/**
 * @function segmentIntersectsRect
 * @description 本地坐标下线段与矩形是否相交（Liang-Barsky 裁剪）
 */
function segmentIntersectsRect(
    u1: number, v1: number, u2: number, v2: number,
    halfU: number, halfV: number,
): boolean {
    let t0 = 0;
    let t1 = 1;
    const du = u2 - u1;
    const dv = v2 - v1;

    const clip = (p: number, q: number): boolean => {
        if (p === 0) {
            return q >= 0;
        }
        const r = q / p;
        if (p < 0) {
            if (r > t1) {
                return false;
            }
            if (r > t0) {
                t0 = r;
            }
        } else {
            if (r < t0) {
                return false;
            }
            if (r < t1) {
                t1 = r;
            }
        }
        return true;
    };

    if (!clip(-du, u1 + halfU)) return false;
    if (!clip(du, halfU - u1)) return false;
    if (!clip(-dv, v1 + halfV)) return false;
    if (!clip(dv, halfV - v1)) return false;
    return true;
}

/**
 * @function rectSegmentsHit
 * @description 旋转矩形（坦克）与一条墙线段的碰撞判定
 * @param x,y 矩形中心
 * @param heading 车头朝向（弧度）
 * @param halfWidth 车宽的一半（本地 v 方向）
 * @param halfHeight 车长的一半（本地 u 方向）
 */
function rectHitsSegment(
    x: number, y: number, heading: number,
    halfWidth: number, halfHeight: number,
    seg: WallSegment,
): boolean {
    const cos = Math.cos(heading);
    const sin = Math.sin(heading);

    // 世界 → 本地：u = 前方向，v = 侧方向
    const toLocal = (px: number, py: number): { u: number; v: number } => {
        const dx = px - x;
        const dy = py - y;
        return { u: dx * cos + dy * sin, v: -dx * sin + dy * cos };
    };

    const a = toLocal(seg.x1, seg.y1);
    const b = toLocal(seg.x2, seg.y2);

    // 相交（考虑墙厚：把矩形外扩 half 后求交，等价于线段与胶囊相交的保守判定）
    if (segmentIntersectsRect(a.u, a.v, b.u, b.v, halfHeight + seg.half, halfWidth + seg.half)) {
        return true;
    }

    // 不相交：取四角到线段的距离，以及线段端点到矩形的距离
    let best = Math.min(
        pointSegmentDistance(halfHeight, halfWidth, a.u, a.v, b.u, b.v),
        pointSegmentDistance(halfHeight, -halfWidth, a.u, a.v, b.u, b.v),
        pointSegmentDistance(-halfHeight, halfWidth, a.u, a.v, b.u, b.v),
        pointSegmentDistance(-halfHeight, -halfWidth, a.u, a.v, b.u, b.v),
        pointRectDistance(a.u, a.v, halfHeight, halfWidth),
        pointRectDistance(b.u, b.v, halfHeight, halfWidth),
    );
    return best <= seg.half;
}

/**
 * @function tankBlocked
 * @description 坦克（旋转矩形）在 (x,y,heading) 是否与墙重叠
 */
export function tankBlocked(
    map: WallMap,
    x: number, y: number, heading: number,
    halfWidth: number, halfHeight: number,
): boolean {
    const effW = Math.max(1, halfWidth - SKIN);
    const effH = Math.max(1, halfHeight - SKIN);
    const radius = Math.sqrt(halfWidth * halfWidth + halfHeight * halfHeight);
    for (const seg of getSegments(map)) {
        // 粗剔除：线段包围盒与坦克外接圆不相交
        if (x + radius < Math.min(seg.x1, seg.x2) - seg.half ||
            x - radius > Math.max(seg.x1, seg.x2) + seg.half ||
            y + radius < Math.min(seg.y1, seg.y2) - seg.half ||
            y - radius > Math.max(seg.y1, seg.y2) + seg.half) {
            continue;
        }
        if (rectHitsSegment(x, y, heading, effW, effH, seg)) {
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

/** 转向结果 */
export interface RotateResult {
    heading: number;
    x: number;
    y: number;
}

/** 转向被卡时尝试的平移量（像素） */
const NUDGE_STEP = 2;
const NUDGE_MAX = 8;
/** 八方向单位向量 */
const NUDGE_DIRS: Array<[number, number]> = [
    [1, 0], [-1, 0], [0, 1], [0, -1],
    [0.7071, 0.7071], [0.7071, -0.7071], [-0.7071, 0.7071], [-0.7071, -0.7071],
];

/**
 * @function tryRotate
 * @description 原地转向：新角度会撞墙时，先尝试往周围挪 2~8px 再转，
 *              实在转不了才保持原朝向。
 *              —— 直接禁止转向会让贴墙的坦克"卡死转不动"，手感很差。
 */
export function tryRotate(
    map: WallMap,
    x: number, y: number,
    fromHeading: number, toHeading: number,
    halfWidth: number, halfHeight: number,
): RotateResult {
    if (!tankBlocked(map, x, y, toHeading, halfWidth, halfHeight)) {
        return { heading: toHeading, x, y };
    }

    for (let dist = NUDGE_STEP; dist <= NUDGE_MAX; dist += NUDGE_STEP) {
        for (const [dx, dy] of NUDGE_DIRS) {
            const nx = x + dx * dist;
            const ny = y + dy * dist;
            if (!tankBlocked(map, nx, ny, toHeading, halfWidth, halfHeight)) {
                return { heading: toHeading, x: nx, y: ny };
            }
        }
    }
    return { heading: fromHeading, x, y };
}

/**
 * @function segmentHitsWalls
 * @description 线段（子弹轨迹）是否撞墙，撞到返回最近的命中点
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
