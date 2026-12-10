/**
 * @file BulletSystem.ts
 * @description 坦克大战 20001 子弹系统：开火节流、扫掠碰撞、墙面反射与生命周期。
 *              纯逻辑，不依赖 Cocos/FGUI，两个客户端用同一份输入跑出同样结果。
 * @category 游戏 20001 / 战斗
 *
 * ── 规则 ───────────────────────────────────────────────────────────
 *   1. 每辆坦克同时在场最多 maxActive 枚（当前 5），按住开火键按冷却连发。
 *   2. 子弹撞墙按镜面反射（墙只有 V/H，等价于翻转 vx 或 vy）。
 *   3. 回弹超过 maxBounces 次销毁；2 秒生命到销毁；命中坦克销毁。
 *   4. 名额按“当前存活子弹数”实时计算，销毁一枚就立刻腾出一个名额。
 */

import { WallMap } from "../map/WallMap";
import { pointInWall, raycastWalls, segmentHitsTank } from "../map/WallCollision";
import { Logger } from "@frameworks/utils/Utils";

/** INPUT.buttons bit0：开火 */
export const BTN_FIRE = 0x01;
/** 子弹半径（CompBullet 图片 11×11） */
export const BULLET_RADIUS = 5;
/** 默认最多回弹次数；后续可改为服务端下发 */
export const BULLET_MAX_BOUNCES = 3;
/** 一帧内最多处理多少次反弹，防止贴墙 epsilon 异常导致死循环 */
const MAX_STEP_REFLECTIONS = 8;
/** 反射后沿法线推出的距离，避免下一帧又命中同一面墙 */
const WALL_EPSILON = 0.05;

/** 参与战斗计算的坦克 */
export interface CombatTank {
    /** 座位号 */
    seat: number;
    /** 队伍 0~15 */
    team: number;
    /** 车体中心 x */
    x: number;
    /** 车体中心 y */
    y: number;
    /** 车头朝向（弧度，0 = 朝右） */
    heading: number;
    /** 半宽 */
    halfWidth: number;
    /** 半高 */
    halfHeight: number;
}

/** 一帧里某个座位的输入 */
export interface FrameInput {
    seat: number;
    buttons: number;
    aim: number;
}

/** 子弹玩法参数（来自 GAME_CONFIG） */
export interface BulletParams {
    /** 子弹速度（像素/秒） */
    speed: number;
    /** 每辆坦克同时在场上限 */
    maxActive: number;
    /** 开火冷却（毫秒） */
    cooldownMs: number;
    /** 子弹存活时间（毫秒） */
    lifeMs: number;
    /** 最多回弹次数 */
    maxBounces: number;
    /** 是否开启友方伤害；false 时子弹穿过自己和同队坦克 */
    friendlyFire: boolean;
}

/** 单颗子弹状态 */
export interface BulletState {
    /** 本地自增 ID（只用于显示对象对应） */
    id: number;
    /** 发射者座位 */
    ownerSeat: number;
    /** 发射者队伍（决定友方穿透） */
    ownerTeam: number;
    /** 当前位置 */
    x: number;
    y: number;
    /** 单位方向 */
    dx: number;
    dy: number;
    /** 已回弹次数 */
    bounces: number;
    /** 剩余生命（毫秒） */
    lifeMs: number;
}

/** 子弹命中坦克事件 */
export interface BulletHit {
    /** 发射者座位 */
    ownerSeat: number;
    /** 被命中座位 */
    targetSeat: number;
    /** 命中点 */
    x: number;
    y: number;
}

/**
 * @class BulletSystem
 * @description 子弹世界：每帧处理开火、移动、撞墙反射、命中与销毁
 * @category 游戏 20001 / 战斗
 */
export class BulletSystem {
    /** 当前存活子弹 */
    private _bullets: BulletState[] = [];
    /** 每个座位的剩余开火冷却（毫秒） */
    private _cooldowns = new Map<number, number>();
    /** 本地子弹 ID 自增 */
    private _nextId = 1;

    /** 当前存活子弹（只读） */
    public get bullets(): ReadonlyArray<BulletState> {
        return this._bullets;
    }

    /**
     * @method reset
     * @description 清空子弹与冷却，开局/换图时调用
     */
    public reset(): void {
        this._bullets.length = 0;
        this._cooldowns.clear();
        this._nextId = 1;
    }

    /**
     * @method replaceState
     * @description 用服务端快照覆盖本地子弹与冷却（重连/权威校正）
     * @param {BulletState[]} bullets - 快照子弹
     * @param {Map<number, number>} [cooldowns] - 座位冷却（毫秒）
     */
    public replaceState(bullets: BulletState[], cooldowns?: Map<number, number>): void {
        this._bullets = bullets.map((bullet) => ({ ...bullet }));
        this._cooldowns.clear();
        if (cooldowns) {
            for (const [seat, cd] of cooldowns) {
                this._cooldowns.set(seat, cd);
            }
        }
        this._nextId = 1;
        for (const bullet of this._bullets) {
            if (bullet.id >= this._nextId) {
                this._nextId = bullet.id + 1;
            }
        }
    }

    /**
     * @method step
     * @description 推进一帧：先按座位顺序处理开火，再推进所有子弹
     * @param {WallMap | null} map - 墙地图；为空时只做坦克命中
     * @param {CombatTank[]} tanks - 参与计算的坦克
     * @param {FrameInput[]} inputs - 本帧各座位输入
     * @param {BulletParams} params - 子弹参数
     * @param {number} dt - 帧间隔（秒）
     * @returns {BulletHit[]} 本帧命中坦克的事件
     */
    public step(
        map: WallMap | null,
        tanks: CombatTank[],
        inputs: FrameInput[],
        params: BulletParams,
        dt: number,
    ): BulletHit[] {
        const hits: BulletHit[] = [];
        const dtMs = dt * 1000;

        // [dbg] 临时：有开火输入时打印 step 实际收到的坦克与输入
        if (inputs.some((i) => (i.buttons & BTN_FIRE) !== 0)) {
            Logger.warn("[dbg] step tanks=", tanks.map((t) => t.seat).join(","),
                "inputs=", inputs.map((i) => `${i.seat}:${i.buttons}`).join(","),
                "map=", map ? "y" : "n", "max=", params.maxActive);
        }

        // 冷却按固定帧递减，保证两端节奏一致
        for (const [seat, cd] of this._cooldowns) {
            const next = cd - dtMs;
            // 浮点误差可能留下 1e-13 的余量，吸附到 0，保证 400ms 恰好 12 帧
            this._cooldowns.set(seat, next <= 1e-6 ? 0 : next);
        }

        const inputBySeat = new Map<number, FrameInput>();
        for (const input of inputs) {
            inputBySeat.set(input.seat, input);
        }

        // 开火：按座位升序处理，保证两端生成顺序一致
        const firingTanks = tanks.slice().sort((a, b) => a.seat - b.seat);
        for (const tank of firingTanks) {
            const input = inputBySeat.get(tank.seat);
            if (!input || (input.buttons & BTN_FIRE) === 0) {
                continue;
            }
            if ((this._cooldowns.get(tank.seat) || 0) > 0) {
                Logger.warn("[dbg] fire blocked cooldown seat=", tank.seat, "cd=", Math.round(this._cooldowns.get(tank.seat) || 0));
                continue;
            }
            if (this.countByOwner(tank.seat) >= params.maxActive) {
                Logger.warn("[dbg] fire blocked maxActive seat=", tank.seat,
                    "count=", this.countByOwner(tank.seat), "max=", params.maxActive);
                continue;
            }
            if (this.trySpawn(tank, map, params.lifeMs)) {
                this._cooldowns.set(tank.seat, params.cooldownMs);
            }
        }

        const stepDistance = params.speed * dt;
        for (let i = this._bullets.length - 1; i >= 0; i--) {
            const bullet = this._bullets[i];
            bullet.lifeMs -= dtMs;
            if (bullet.lifeMs <= 1e-6) {
                this._bullets.splice(i, 1);
                continue;
            }

            if (!this.advanceBullet(bullet, map, tanks, stepDistance, params.maxBounces, params.friendlyFire, hits)) {
                this._bullets.splice(i, 1);
            }
        }
        return hits;
    }

    /**
     * @method getCooldown
     * @description 取某座位剩余开火冷却（毫秒），用于状态哈希
     * @param {number} seat - 座位号
     * @returns {number} 冷却毫秒
     */
    public getCooldown(seat: number): number {
        return this._cooldowns.get(seat) || 0;
    }

    /**
     * @method countByOwner
     * @description 当前某座位在场上存活的子弹数
     * @param {number} seat - 座位号
     * @returns {number} 存活数量
     */
    public countByOwner(seat: number): number {
        let count = 0;
        for (const bullet of this._bullets) {
            if (bullet.ownerSeat === seat) {
                count++;
            }
        }
        return count;
    }

    /**
     * @method trySpawn
     * @description 在炮口生成一颗子弹；炮口被墙挡住时依次往车体内收缩，仍不行则不开火
     * @param {CombatTank} tank - 发射者
     * @param {WallMap | null} map - 墙地图
     * @param {number} lifeMs - 子弹寿命（毫秒）
     * @returns {boolean} 是否生成成功
     * @private
     */
    private trySpawn(tank: CombatTank, map: WallMap | null, lifeMs: number): boolean {
        const cos = Math.cos(tank.heading);
        const sin = Math.sin(tank.heading);
        // 炮口优先在车头外，贴墙时逐级回退，避免子弹出生在墙里
        const offsets = [tank.halfHeight + BULLET_RADIUS + 1, tank.halfHeight + 2, tank.halfHeight, 0];

        for (const offset of offsets) {
            const x = tank.x + cos * offset;
            const y = tank.y + sin * offset;
            if (map && pointInWall(map, x, y, BULLET_RADIUS)) {
                continue;
            }
            Logger.warn("[dbg] spawn ok seat=", tank.seat, "offset=", offset,
                "x=", x.toFixed(1), "y=", y.toFixed(1), "id=", this._nextId);
            this._bullets.push({
                id: this._nextId++,
                ownerSeat: tank.seat,
                ownerTeam: tank.team,
                x,
                y,
                dx: cos,
                dy: sin,
                bounces: 0,
                lifeMs,
            });
            return true;
        }
        Logger.warn("[dbg] spawn blocked by wall seat=", tank.seat,
            "x=", tank.x.toFixed(1), "y=", tank.y.toFixed(1), "h=", tank.heading.toFixed(3),
            "map=", map ? "yes" : "no");
        return false;
    }

    /**
     * @method advanceBullet
     * @description 一段位移内循环处理「撞墙反射 / 命中坦克 / 飞出距离」
     * @param {BulletState} bullet - 子弹
     * @param {WallMap | null} map - 墙地图
     * @param {CombatTank[]} tanks - 坦克列表
     * @param {number} distance - 本帧剩余位移
     * @param {number} maxBounces - 最大回弹次数
     * @param {boolean} friendlyFire - 是否开启友方伤害
     * @param {BulletHit[]} hits - 命中事件收集
     * @returns {boolean} false 表示子弹应销毁
     * @private
     */
    private advanceBullet(
        bullet: BulletState,
        map: WallMap | null,
        tanks: CombatTank[],
        distance: number,
        maxBounces: number,
        friendlyFire: boolean,
        hits: BulletHit[],
    ): boolean {
        let remaining = distance;
        let reflections = 0;

        while (remaining > 1e-6) {
            if (reflections++ >= MAX_STEP_REFLECTIONS) {
                return false;
            }

            const wallHit = map
                ? raycastWalls(map, bullet.x, bullet.y, bullet.dx, bullet.dy, remaining, BULLET_RADIUS)
                : null;

            let tankDist: number | null = null;
            let hitTank: CombatTank | null = null;
            for (const tank of tanks) {
                if (!friendlyFire) {
                    // 关闭友伤：自己的子弹和同队子弹都穿过自己和友方
                    if (tank.seat === bullet.ownerSeat || tank.team === bullet.ownerTeam) {
                        continue;
                    }
                }
                const hit = segmentHitsTank(
                    bullet.x, bullet.y, bullet.dx, bullet.dy, remaining,
                    tank.x, tank.y, tank.heading, tank.halfWidth, tank.halfHeight, BULLET_RADIUS,
                );
                if (hit !== null && (tankDist === null || hit < tankDist)) {
                    tankDist = hit;
                    hitTank = tank;
                }
            }

            // 命中坦克优先于同一距离的墙
            if (tankDist !== null && hitTank && (!wallHit || tankDist <= wallHit.t)) {
                hits.push({
                    ownerSeat: bullet.ownerSeat,
                    targetSeat: hitTank.seat,
                    x: bullet.x + bullet.dx * tankDist,
                    y: bullet.y + bullet.dy * tankDist,
                });
                return false;
            }

            if (!wallHit) {
                bullet.x += bullet.dx * remaining;
                bullet.y += bullet.dy * remaining;
                return true;
            }

            bullet.x = wallHit.x;
            bullet.y = wallHit.y;
            remaining -= wallHit.t;
            bullet.bounces++;

            // 超过上限：本次撞墙直接销毁（最多完成 maxBounces 次反射）
            if (bullet.bounces > maxBounces) {
                return false;
            }

            // 镜面反射：v' = v - 2(v·n)n
            const dot = bullet.dx * wallHit.nx + bullet.dy * wallHit.ny;
            if (dot < 0) {
                bullet.dx -= 2 * dot * wallHit.nx;
                bullet.dy -= 2 * dot * wallHit.ny;
            }
            const len = Math.sqrt(bullet.dx * bullet.dx + bullet.dy * bullet.dy);
            if (len > 1e-9) {
                bullet.dx /= len;
                bullet.dy /= len;
            }

            // 沿法线推出一点，避免下一帧 t=0 又命中同一面墙
            bullet.x += wallHit.nx * WALL_EPSILON;
            bullet.y += wallHit.ny * WALL_EPSILON;
            remaining -= WALL_EPSILON;

            if (remaining <= 1e-6) {
                return true;
            }
        }

        return true;
    }
}
