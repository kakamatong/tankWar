/**
 * @file WallCollision.ts
 * @description 坦克大战：墙线碰撞检测（只依赖 WallMap，纯数学，可复现）
 * @category 游戏 20001 / 地图
 *
 * ── 设计要点 ───────────────────────────────────────────────────────
 *   1. 坦克 = 旋转矩形（OBB），斜着贴墙时车角不会插进墙线
 *   2. 判定不返回「撞/没撞」，而是返回**穿透深度**，
 *      这样转向/移动都可以选“穿透最小”的方案，而不是一碰就锁死
 *   3. 转向不再硬性禁止：新角度穿透更深才拒绝，否则允许并轻微蹭开
 *   4. 位置保留小数，引擎里不取整，避免取整把坦克挤进墙里
 *
 * ── 坐标系 ─────────────────────────────────────────────────────────
 *   格子 120px，原点在地图左上角；V(c,r) 是 x=c*120 的竖线段，
 *   H(c,r) 是 y=r*120 的横线段。
 *
 * ── 墙体厚度 ───────────────────────────────────────────────────────
 *   粗线 16px、细线 8px，按「线段 + 半厚」处理。
 */

import { WallMap, WallStyle } from "./WallMap";

/** 格子边长（与 CompCubeMap 保持一致） */
export const CELL_SIZE = 120;
/** 粗线视觉宽度 16px → 半厚 8 */
const THICK_HALF = 8;
/** 细线视觉宽度 8px → 半厚 4 */
const THIN_HALF = 4;
/** 碰撞皮厚：允许压进墙面 2px，手感更顺 */
const SKIN = 2;

/** 一条墙线段 */
export interface WallSegment {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    half: number;
    /** 调试用：V(列,行) / H(列,行) */
    label: string;
}

/** 缓存每个 WallMap 展开后的线段 */
const segmentCache = new WeakMap<WallMap, WallSegment[]>();

/**
 * @function getSegments
 * @description 把墙线数据展开成线段数组（按 WallMap 实例缓存）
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
                label: `V(${c},${r})`,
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
                label: `H(${c},${r})`,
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

/** 本地坐标下点到轴对齐矩形的距离（内部返回 0） */
function pointRectDistance(px: number, py: number, halfU: number, halfV: number): number {
    const du = Math.max(Math.abs(px) - halfU, 0);
    const dv = Math.max(Math.abs(py) - halfV, 0);
    return Math.sqrt(du * du + dv * dv);
}

/** 本地坐标下线段与矩形是否相交（Liang-Barsky） */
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
 * @function rectSegmentDepth
 * @description 矩形与单条墙线的穿透深度（0 表示没碰上）
 *              相交时给一个保守值，用于比较“哪个位置更好”
 */
function rectSegmentDepth(
    x: number, y: number, heading: number,
    halfWidth: number, halfHeight: number,
    seg: WallSegment,
): number {
    const cos = Math.cos(heading);
    const sin = Math.sin(heading);

    const toLocal = (px: number, py: number): { u: number; v: number } => {
        const dx = px - x;
        const dy = py - y;
        return { u: dx * cos + dy * sin, v: -dx * sin + dy * cos };
    };

    const a = toLocal(seg.x1, seg.y1);
    const b = toLocal(seg.x2, seg.y2);

    // 已相交：给一个比正常穿透更“差”的分数，保证会被优先推开
    if (segmentIntersectsRect(a.u, a.v, b.u, b.v, halfHeight + seg.half, halfWidth + seg.half)) {
        return seg.half + 6;
    }

    const dist = Math.min(
        pointSegmentDistance(halfHeight, halfWidth, a.u, a.v, b.u, b.v),
        pointSegmentDistance(halfHeight, -halfWidth, a.u, a.v, b.u, b.v),
        pointSegmentDistance(-halfHeight, halfWidth, a.u, a.v, b.u, b.v),
        pointSegmentDistance(-halfHeight, -halfWidth, a.u, a.v, b.u, b.v),
        pointRectDistance(a.u, a.v, halfHeight, halfWidth),
        pointRectDistance(b.u, b.v, halfHeight, halfWidth),
    );
    return dist < seg.half ? seg.half - dist : 0;
}

/**
 * @function wallDepth
 * @description 坦克在某个位姿下与所有墙的穿透深度之和
 */
export function wallDepth(
    map: WallMap,
    x: number, y: number, heading: number,
    halfWidth: number, halfHeight: number,
): number {
    const effW = Math.max(1, halfWidth - SKIN);
    const effH = Math.max(1, halfHeight - SKIN);
    const radius = Math.sqrt(halfWidth * halfWidth + halfHeight * halfHeight);

    let depth = 0;
    for (const seg of getSegments(map)) {
        if (x + radius < Math.min(seg.x1, seg.x2) - seg.half ||
            x - radius > Math.max(seg.x1, seg.x2) + seg.half ||
            y + radius < Math.min(seg.y1, seg.y2) - seg.half ||
            y - radius > Math.max(seg.y1, seg.y2) + seg.half) {
            continue;
        }
        depth += rectSegmentDepth(x, y, heading, effW, effH, seg);
    }
    return depth;
}

/**
 * @function tankBlocked
 * @description 坦克是否与墙重叠（穿透深度 > 0）
 */
export function tankBlocked(
    map: WallMap,
    x: number, y: number, heading: number,
    halfWidth: number, halfHeight: number,
): boolean {
    return wallDepth(map, x, y, heading, halfWidth, halfHeight) > 0.01;
}

/**
 * @function depenetrate
 * @description 已经卡在墙里时，找一个最近的、不碰墙的位置
 *              （只在真卡住时调用，平时不走这条路径）
 */
export function depenetrate(
    map: WallMap,
    x: number, y: number, heading: number,
    halfWidth: number, halfHeight: number,
): { x: number; y: number } {
    if (!tankBlocked(map, x, y, heading, halfWidth, halfHeight)) {
        return { x, y };
    }
    for (let dist = 2; dist <= 48; dist += 2) {
        for (const [dx, dy] of NUDGE_DIRS) {
            const nx = x + dx * dist;
            const ny = y + dy * dist;
            if (!tankBlocked(map, nx, ny, heading, halfWidth, halfHeight)) {
                return { x: nx, y: ny };
            }
        }
    }
    return { x, y };
}

/**
 * @function findBlockingWalls
 * @description 找出当前位姿下正在挡路的墙（调试用）
 */
export function findBlockingSegments(
    map: WallMap,
    x: number, y: number, heading: number,
    halfWidth: number, halfHeight: number,
    limit: number = 3,
): WallSegment[] {
    const effW = Math.max(1, halfWidth - SKIN);
    const effH = Math.max(1, halfHeight - SKIN);
    const radius = Math.sqrt(halfWidth * halfWidth + halfHeight * halfHeight);
    const hits: WallSegment[] = [];
    for (const seg of getSegments(map)) {
        if (x + radius < Math.min(seg.x1, seg.x2) - seg.half ||
            x - radius > Math.max(seg.x1, seg.x2) + seg.half ||
            y + radius < Math.min(seg.y1, seg.y2) - seg.half ||
            y - radius > Math.max(seg.y1, seg.y2) + seg.half) {
            continue;
        }
        if (rectSegmentDepth(x, y, heading, effW, effH, seg) > 0) {
            hits.push(seg);
            if (hits.length >= limit) {
                break;
            }
        }
    }
    return hits;
}

/**
 * @function findBlockingWalls
 * @description 同上，只返回墙的标签（日志用）
 */
export function findBlockingWalls(
    map: WallMap,
    x: number, y: number, heading: number,
    halfWidth: number, halfHeight: number,
    limit: number = 3,
): string[] {
    return findBlockingSegments(map, x, y, heading, halfWidth, halfHeight, limit).map((s) => s.label);
}

/**
 * @function obbOverlap
 * @description 两个旋转矩形（坦克）是否重叠（分离轴定理）
 *              两辆车尺寸相同，但参数保留以便以后有不同车型
 */
export function obbOverlap(
    ax: number, ay: number, ah: number, aHalfW: number, aHalfH: number,
    bx: number, by: number, bh: number, bHalfW: number, bHalfH: number,
): boolean {
    const axes: Array<[number, number]> = [
        [Math.cos(ah), Math.sin(ah)],
        [-Math.sin(ah), Math.cos(ah)],
        [Math.cos(bh), Math.sin(bh)],
        [-Math.sin(bh), Math.cos(bh)],
    ];
    const dx = bx - ax;
    const dy = by - ay;

    for (const [nx, ny] of axes) {
        // 两个盒子在该轴上的投影半径
        const ra = Math.abs(Math.cos(ah) * nx + Math.sin(ah) * ny) * aHalfH +
            Math.abs(-Math.sin(ah) * nx + Math.cos(ah) * ny) * aHalfW;
        const rb = Math.abs(Math.cos(bh) * nx + Math.sin(bh) * ny) * bHalfH +
            Math.abs(-Math.sin(bh) * nx + Math.cos(bh) * ny) * bHalfW;
        if (Math.abs(dx * nx + dy * ny) > ra + rb) {
            return false;
        }
    }
    return true;
}

/** 移动结果 */
export interface MoveResult {
    x: number;
    y: number;
    blocked: boolean;
}

/**
 * @function moveWithCollision
 * @description 带滑墙的位移：整体 → 只 x → 只 y，选穿透最小的那个。
 *              当前已经卡在墙里时，只要能往“更浅”的方向挪就允许，
 *              避免一次取整/一次挤压造成永久卡死。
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

    // 先脱困：万一已经被挤进墙里，先挪到最近的空位再正常走
    const free = depenetrate(map, x, y, heading, halfWidth, halfHeight);
    x = free.x;
    y = free.y;

    const currentDepth = wallDepth(map, x, y, heading, halfWidth, halfHeight);
    const candidates: Array<{ x: number; y: number }> = [{ x: x + dx, y: y + dy }];
    if (dx !== 0) {
        candidates.push({ x: x + dx, y });
    }
    if (dy !== 0) {
        candidates.push({ x, y: y + dy });
    }

    let best = { x, y, depth: currentDepth };
    let improved = false;
    for (const c of candidates) {
        const depth = wallDepth(map, c.x, c.y, heading, halfWidth, halfHeight);
        // 完全不碰墙：直接走
        if (depth <= 0.01) {
            return { x: c.x, y: c.y, blocked: false };
        }
        // 卡在墙里时，允许往穿透更浅的方向挪
        if (depth < best.depth - 1e-6) {
            best = { x: c.x, y: c.y, depth };
            improved = true;
        }
    }

    if (improved) {
        return { x: best.x, y: best.y, blocked: true };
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
 * @description 原地转向：新角度只要不比现在更糟就允许；
 *              更糟时往八个方向蹭 2~8px 找一个更好的位置。
 *              —— 直接禁止转向会让贴墙的坦克“转不动”，手感很差。
 */
export function tryRotate(
    map: WallMap,
    x: number, y: number,
    fromHeading: number, toHeading: number,
    halfWidth: number, halfHeight: number,
): RotateResult {
    // 先脱困，再判断能不能转
    const free = depenetrate(map, x, y, fromHeading, halfWidth, halfHeight);
    x = free.x;
    y = free.y;

    const currentDepth = wallDepth(map, x, y, fromHeading, halfWidth, halfHeight);
    const directDepth = wallDepth(map, x, y, toHeading, halfWidth, halfHeight);

    // 完全不碰，或只多压进去一点点（<=0.5px）：直接转。
    // 注意这里必须给容差：车头正顶墙时 currentDepth 是 0，
    // 若要求“严格不变差”，任何转动都会被拒绝，坦克就永远转不了头。
    // 绝对上限 0.6px：防止每帧“允许稍微变差”累积成陷进墙里
    if (directDepth <= 0.01 || directDepth <= Math.min(currentDepth + 0.05, 0.6)) {
        return { heading: toHeading, x, y };
    }

    let best: RotateResult | null = null;
    let bestDepth = directDepth;
    for (let dist = NUDGE_STEP; dist <= NUDGE_MAX; dist += NUDGE_STEP) {
        for (const [dx, dy] of NUDGE_DIRS) {
            const nx = x + dx * dist;
            const ny = y + dy * dist;
            const depth = wallDepth(map, nx, ny, toHeading, halfWidth, halfHeight);
            if (depth <= 0.01) {
                return { heading: toHeading, x: nx, y: ny };
            }
            if (depth < bestDepth - 1e-6) {
                bestDepth = depth;
                best = { heading: toHeading, x: nx, y: ny };
            }
        }
    }
    // 蹭不到完全空位，就用“比原地硬转更浅”的那个位置
    return best || { heading: fromHeading, x, y };
}

/**
 * @function segmentHitsWalls
 * @description 线段（子弹轨迹）是否撞墙，撞到返回最近命中点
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
    const len = Math.sqrt(d1x * d1x + d1y * d1y);
    if (len > 0) {
        const back = seg.half / len;
        return Math.max(0, t - back);
    }
    return t;
}

/** 射线撞墙结果 */
export interface WallRayHit {
    /** 沿射线方向的距离（像素） */
    t: number;
    /** 命中点 */
    x: number;
    y: number;
    /** 命中面的法线（轴对齐，只会是 ±x / ±y） */
    nx: number;
    ny: number;
}

/** 射线与 AABB 求交（返回进入距离与进入面法线） */
function rayAabb(
    ox: number, oy: number,
    dx: number, dy: number,
    minX: number, minY: number,
    maxX: number, maxY: number,
    maxDist: number,
): { t: number; nx: number; ny: number } | null {
    let tmin = 0;
    let tmax = maxDist;
    let nx = 0;
    let ny = 0;

    if (Math.abs(dx) < 1e-9) {
        if (ox < minX || ox > maxX) {
            return null;
        }
    } else {
        let t1 = (minX - ox) / dx;
        let t2 = (maxX - ox) / dx;
        if (t1 > t2) {
            const tmp = t1;
            t1 = t2;
            t2 = tmp;
        }
        if (t1 > tmin) {
            tmin = t1;
            nx = dx > 0 ? -1 : 1;
            ny = 0;
        }
        if (t2 < tmax) {
            tmax = t2;
        }
        if (tmin > tmax) {
            return null;
        }
    }

    if (Math.abs(dy) < 1e-9) {
        if (oy < minY || oy > maxY) {
            return null;
        }
    } else {
        let t1 = (minY - oy) / dy;
        let t2 = (maxY - oy) / dy;
        if (t1 > t2) {
            const tmp = t1;
            t1 = t2;
            t2 = tmp;
        }
        if (t1 > tmin) {
            tmin = t1;
            nx = 0;
            ny = dy > 0 ? -1 : 1;
        }
        if (t2 < tmax) {
            tmax = t2;
        }
        if (tmin > tmax) {
            return null;
        }
    }

    // 起点已经在墙内（tmin=0 且没有法线）时不作为命中，交给出生点检测处理
    if (tmin <= 1e-4 || (nx === 0 && ny === 0)) {
        return null;
    }
    return { t: tmin, nx, ny };
}

/**
 * @function raycastWalls
 * @description 子弹射线与所有墙线求交，返回最近命中点、距离与法线。
 *              墙体按「线段 + 半厚 + 子弹半径」膨胀成轴对齐矩形，斜角处取最近面。
 * @param {WallMap} map - 墙地图
 * @param {number} x - 起点 x
 * @param {number} y - 起点 y
 * @param {number} dx - 方向 x（单位向量）
 * @param {number} dy - 方向 y（单位向量）
 * @param {number} maxDist - 最大检测距离
 * @param {number} radius - 子弹半径
 * @returns {WallRayHit | null} 最近命中；没有命中返回 null
 */
export function raycastWalls(
    map: WallMap,
    x: number, y: number,
    dx: number, dy: number,
    maxDist: number,
    radius: number,
): WallRayHit | null {
    let best: WallRayHit | null = null;

    for (const seg of getSegments(map)) {
        const half = seg.half + radius;
        const minX = Math.min(seg.x1, seg.x2) - half;
        const maxX = Math.max(seg.x1, seg.x2) + half;
        const minY = Math.min(seg.y1, seg.y2) - half;
        const maxY = Math.max(seg.y1, seg.y2) + half;

        const hit = rayAabb(x, y, dx, dy, minX, minY, maxX, maxY, maxDist);
        if (!hit) {
            continue;
        }
        // 同一距离（墙角两面墙）只保留先遍历到的，避免一帧内重复反射
        if (!best || hit.t < best.t - 1e-6) {
            best = {
                t: hit.t,
                x: x + dx * hit.t,
                y: y + dy * hit.t,
                nx: hit.nx,
                ny: hit.ny,
            };
        }
    }

    return best;
}

/**
 * @function pointInWall
 * @description 点（按半径膨胀）是否落在任意墙体内，用于子弹出生点检测
 * @param {WallMap} map - 墙地图
 * @param {number} x - 点 x
 * @param {number} y - 点 y
 * @param {number} radius - 半径
 * @returns {boolean} 在墙内/贴墙为 true
 */
export function pointInWall(map: WallMap, x: number, y: number, radius: number): boolean {
    for (const seg of getSegments(map)) {
        if (pointSegmentDistance(x, y, seg.x1, seg.y1, seg.x2, seg.y2) <= seg.half + radius) {
            return true;
        }
    }
    return false;
}

/**
 * @function segmentHitsTank
 * @description 子弹扫掠线段与坦克 OBB 求交（坦克按子弹半径膨胀），
 *              避免一帧 30px 直接穿过 44×80 的坦克。
 * @param {number} px - 起点 x
 * @param {number} py - 起点 y
 * @param {number} dx - 方向 x（单位向量）
 * @param {number} dy - 方向 y（单位向量）
 * @param {number} maxDist - 本段最大距离
 * @param {number} tx - 坦克中心 x
 * @param {number} ty - 坦克中心 y
 * @param {number} heading - 坦克朝向（弧度）
 * @param {number} halfWidth - 坦克半宽
 * @param {number} halfHeight - 坦克半高
 * @param {number} radius - 子弹半径
 * @returns {number | null} 命中距离；没命中返回 null
 */
export function segmentHitsTank(
    px: number, py: number,
    dx: number, dy: number,
    maxDist: number,
    tx: number, ty: number,
    heading: number,
    halfWidth: number, halfHeight: number,
    radius: number,
): number | null {
    const cos = Math.cos(heading);
    const sin = Math.sin(heading);

    // 转到坦克局部坐标：u 沿车头，v 垂直车头
    const ox = (px - tx) * cos + (py - ty) * sin;
    const oy = -(px - tx) * sin + (py - ty) * cos;
    const ddx = dx * cos + dy * sin;
    const ddy = -dx * sin + dy * cos;
    const halfU = halfHeight + radius;
    const halfV = halfWidth + radius;

    let tmin = 0;
    let tmax = maxDist;

    if (Math.abs(ddx) < 1e-9) {
        if (ox < -halfU || ox > halfU) {
            return null;
        }
    } else {
        let t1 = (-halfU - ox) / ddx;
        let t2 = (halfU - ox) / ddx;
        if (t1 > t2) {
            const tmp = t1;
            t1 = t2;
            t2 = tmp;
        }
        if (t1 > tmin) tmin = t1;
        if (t2 < tmax) tmax = t2;
        if (tmin > tmax) return null;
    }

    if (Math.abs(ddy) < 1e-9) {
        if (oy < -halfV || oy > halfV) {
            return null;
        }
    } else {
        let t1 = (-halfV - oy) / ddy;
        let t2 = (halfV - oy) / ddy;
        if (t1 > t2) {
            const tmp = t1;
            t1 = t2;
            t2 = tmp;
        }
        if (t1 > tmin) tmin = t1;
        if (t2 < tmax) tmax = t2;
        if (tmin > tmax) return null;
    }

    if (tmin < 0 || tmin > maxDist) {
        return null;
    }
    return tmin;
}
