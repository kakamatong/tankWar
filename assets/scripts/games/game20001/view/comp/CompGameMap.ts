/**
 * @file CompGameMap.ts
 * @description 坦克大战战场组件：按输入推进坦克状态（本地预测 + 远端重放）
 * @category 游戏 20001 / 组件
 *
 * FGUI 结构（comp/CompGameMap.xml）：
 *   UI_COMP_MAP    CompCubeMap，12×6 的迷宫格子
 *   坦克不放在 FGUI 里，运行时用 CompTank 动态创建（本地一辆 + 远端一辆）
 *
 * 帧同步只传输入（aim + buttons），位置/朝向由各端用同一套逻辑算出来：
 *   - 本地：每 33ms 用当前摇杆输入预测一步
 *   - 远端：收到服务器帧后用对方的输入重放一步
 */

import * as fgui from "fairygui-cc";
import FGUICompGameMap from "@fgui/game20001/FGUICompGameMap";
import { ViewClass } from "@frameworks/Framework";
import { Logger } from "@frameworks/utils/Utils";
import { PackageManager } from "@frameworks/PackageManager";
import { FGUI_PACKAGE } from "@datacenter/PackageConfig";
import "./CompCubeMap";
import { CELL_SIZE, CompCubeMap } from "./CompCubeMap";
import { WallMap, crc16 } from "@game20001/map/WallMap";
import { FrameEntry, GameParams, GameSnapshot } from "@game20001/net/FrameProtocol";
import { CompTank } from "./CompTank";
import { moveWithCollision, obbOverlap, tankBlocked, tryRotate } from "@game20001/map/WallCollision";
import { BulletParams, BulletState, BulletSystem, BULLET_MAX_BOUNCES, CombatTank, FrameInput } from "@game20001/battle/BulletSystem";

/** FGUI 资源所在 bundle */
const FGUI_BUNDLE = "fgui";
/** 最大前进速度（像素/秒） */
const MAX_SPEED = 200;
/** 转向角速度（弧度/秒），约 172°/s */
const TURN_SPEED = 3.0;
/** 推杆比例阈值：低于它只转向不前进 */
const MOVE_THRESHOLD = 0.5;
/** buttons bit1：后退挡 */
const BTN_REVERSE = 0x02;
/** 坦克默认尺寸（CompTank 当前 44×80，取不到实例时用这个兜底） */
const TANK_HALF_W = 22;
const TANK_HALF_H = 40;
/** 远端坦克相对本地的初始横向偏移（调试时便于区分） */
const REMOTE_SPAWN_OFFSET = 120;
/** 出生朝向：朝上（-90°，坦克贴图本身朝上，此时 rotation 为 0） */
const SPAWN_HEADING = -Math.PI / 2;

/** 单车状态 */
interface TankState {
    x: number;
    y: number;
    heading: number;
    moving: boolean;
    /** 当前血量 */
    hp: number;
    /** 是否存活 */
    alive: boolean;
}

/**
 * @class CompGameMap
 * @description 战场组件：本地一辆坦克 + 远端一辆，同一套推进逻辑
 */
@ViewClass()
export class CompGameMap extends FGUICompGameMap {
    /** 本地坦克状态（初始朝上） */
    private _self: TankState = { x: 0, y: 0, heading: SPAWN_HEADING, moving: false, hp: 1, alive: true };
    /** 远端坦克状态（初始朝上） */
    private _other: TankState = { x: 0, y: 0, heading: SPAWN_HEADING, moving: false, hp: 1, alive: true };
    /** 本地坦克显示对象 */
    private _selfView: CompTank | null = null;
    /** 远端坦克显示对象 */
    private _otherView: CompTank | null = null;
    /** 子弹世界（纯逻辑，两端同输入同结果） */
    private _bullets = new BulletSystem();
    /** 子弹显示对象：bulletId -> FGUI 节点 */
    private _bulletViews = new Map<number, fgui.GObject>();
    /** 本地座位号 */
    private _selfSeat = 1;
    /** 远端座位号（当前 1v1 只建两辆车） */
    private _otherSeat = 2;

    /** 玩法参数：默认值与服务端 config.GAME_PARAMS 一致，收到下发后覆盖 */
    private _moveSpeed = MAX_SPEED;
    private _turnSpeed = TURN_SPEED;
    private _bulletSpeed = 400;
    private _bulletCount = 5;
    private _bulletCooldownMs = 400;
    private _bulletLifeMs = 3000;
    /** 坦克最大血量（服务端 GAME_CONFIG 下发，默认 1） */
    private _tankHp = 1;
    /** 每个座位的队伍，下标 = seat-1，队伍 0~15 */
    private _teamFlags: number[] = [];
    /** 是否开启友方伤害（默认开启） */
    private _friendlyFire = true;
    /** 是否已经应用过出生点（防止 GAME_CONFIG 晚到把已扣的血量重置） */
    private _spawned = false;


    /** 地图墙壁组件（FGUI 里的 UI_COMP_MAP，类型是 CompCubeMap） */
    public get cubeMap(): CompCubeMap | null {
        return this.UI_COMP_MAP instanceof CompCubeMap ? this.UI_COMP_MAP : null;
    }

    /**
     * @method applyMapBytes
     * @description 应用服务端下发的墙线数据
     * @returns {boolean} 解码失败返回 false
     */
    public applyMapBytes(bytes: Uint8Array): boolean {
        const map = this.cubeMap;
        if (!map) {
            Logger.error("CompGameMap: 地图组件未注册");
            return false;
        }
        const ok = map.applyMapBytes(bytes);
        if (ok) {
            this.resetCombat();
        }
        return ok;
    }

    /**
     * @method onConstruct
     * @description 确定出生点，加载 tank 包后创建两辆坦克
     */
    protected onConstruct(): void {
        super.onConstruct();

        this._self.x = Math.round(this.width / 2);
        this._self.y = Math.round(this.height / 2);
        this._other.x = this._self.x + REMOTE_SPAWN_OFFSET;
        this._other.y = this._self.y;

        this.loadTankPackage();
    }

    /**
     * @method loadTankPackage
     * @description 确保 tank 包已加载，再创建坦克显示对象
     * @private
     */
    private loadTankPackage(): void {
        if (PackageManager.instance.hasPackage(FGUI_BUNDLE, FGUI_PACKAGE.TANK)) {
            this.createTankViews();
            return;
        }
        PackageManager.instance
            .loadPackage(FGUI_BUNDLE, FGUI_PACKAGE.TANK)
            .then(() => this.createTankViews())
            .catch((error) => Logger.error("CompGameMap: 加载 tank 包失败", error));
    }

    /**
     * @method createTankViews
     * @description 创建本地/远端坦克并挂到战场上
     * @private
     */
    private createTankViews(): void {
        if (this._selfView && this._otherView) {
            return;
        }

        this._selfView = new CompTank();
        this._otherView = new CompTank();
        this.addChild(this._selfView);
        this.addChild(this._otherView);

        this._selfView.setPose(this._self.x, this._self.y, this._self.heading);
        this._otherView.setPose(this._other.x, this._other.y, this._other.heading);
        this.syncTankSkins();

        // 出生点在墙里会直接被卡死，先提示（地图数据换掉后可能发生）
        const wallMap = this.cubeMap ? this.cubeMap.map : null;
        if (wallMap && tankBlocked(wallMap, this._self.x, this._self.y, this._self.heading,
            this._selfView.halfWidth, this._selfView.halfHeight)) {
            Logger.warn("CompGameMap: 本地坦克出生点与墙重叠", this._self.x, this._self.y);
        }

        Logger.log("CompGameMap: 坦克创建完成", this._self.x, this._self.y, "heading=", this._self.heading);
    }

    /**
     * @method stepSelfFromAim
     * @description 本地坦克按服务器帧里的输入推进（不再本地预测）
     *              两个客户端都对同一帧、同一输入做同一套 simulate，
     *              墙角这种非线性场景才能保证两端一致。
     */
    public stepSelfFromAim(aim: number, buttons: number, dt: number): void {
        if (!this._self.alive) {
            this._self.moving = false;
            return;
        }
        const angle8 = (aim >> 8) & 0xff;
        const ratio8 = aim & 0xff;
        if (ratio8 === 0) {
            this._self.moving = false;
            return;
        }
        const angle = angle8 / 255 * Math.PI * 2 - Math.PI;
        const throttle = ratio8 / 255;
        const gear = (buttons & BTN_REVERSE) !== 0 ? -1 : 1;
        this.simulate(this._self, angle, throttle, gear, dt);
        this.syncTank(this._selfView, this._self);
    }

    /**
     * @method applySpawns
     * @description 按服务端下发的格子出生点摆坦克（1-based 行列，格子中心）
     *              两个客户端拿到同一份数据，出生位置必然一致
     */
    public applySpawns(spawns: Array<{ seat: number; row: number; col: number }>, selfSeat: number): void {
        this._selfSeat = selfSeat;
        for (const s of spawns) {
            const x = (s.col - 0.5) * CELL_SIZE;
            const y = (s.row - 0.5) * CELL_SIZE;
            if (s.seat === selfSeat) {
                this._self.x = x;
                this._self.y = y;
                this._self.heading = SPAWN_HEADING;
            } else {
                this._otherSeat = s.seat;
                this._other.x = x;
                this._other.y = y;
                this._other.heading = SPAWN_HEADING;
            }
        }
        this._spawned = true;
        this.resetTanksHealth();
        this.resetCombat();
        if (this._selfView) {
            this._selfView.setPose(this._self.x, this._self.y, this._self.heading);
        }
        if (this._otherView) {
            this._otherView.setPose(this._other.x, this._other.y, this._other.heading);
        }
        this.syncTankSkins();
        Logger.log("CompGameMap: 出生点",
            spawns.map((s) => `seat${s.seat}=(${s.row},${s.col})`).join(" "));
    }

    // ------------------------------------------------------------ 战斗

    /**
     * @method resetTanksHealth
     * @description 按当前 TANK_HP 重置两辆坦克的血量与存活状态（新一局/出生点）
     * @private
     */
    private resetTanksHealth(): void {
        this._self.hp = this._tankHp;
        this._self.alive = true;
        this._self.moving = false;
        this._other.hp = this._tankHp;
        this._other.alive = true;
        this._other.moving = false;
        // 新一局/重新出生时把上一局隐藏的坦克显示回来
        if (this._selfView) {
            this._selfView.visible = true;
        }
        if (this._otherView) {
            this._otherView.visible = true;
        }
        Logger.log("CompGameMap: 血量重置 hp=", this._tankHp);
    }

    /**
     * @method applySnapshot
     * @description 用服务端权威快照覆盖坦克、血量、子弹与冷却；用于重连和 10Hz 校正
     * @param {GameSnapshot} snapshot - 服务端快照
     */
    public applySnapshot(snapshot: GameSnapshot): void {
        const cooldowns = new Map<number, number>();
        for (const tank of snapshot.tanks) {
            cooldowns.set(tank.seat, tank.fireCooldown);
            this._teamFlags[tank.seat - 1] = tank.team;

            let state: TankState | null = null;
            let view: CompTank | null = null;
            if (tank.seat === this._selfSeat) {
                state = this._self;
                view = this._selfView;
            } else if (tank.seat === this._otherSeat) {
                state = this._other;
                view = this._otherView;
            }
            if (!state) {
                continue;
            }
            state.x = tank.x;
            state.y = tank.y;
            state.heading = tank.heading;
            state.hp = tank.hp;
            state.alive = tank.alive;
            state.moving = false;
            this.syncTank(view, state);
            if (view) {
                view.visible = state.alive;
                view.setTeam(tank.team);
            }
        }

        const bullets: BulletState[] = snapshot.bullets.map((bullet) => ({
            id: bullet.id,
            ownerSeat: bullet.ownerSeat,
            ownerTeam: bullet.ownerTeam,
            x: bullet.x,
            y: bullet.y,
            dx: bullet.dx,
            dy: bullet.dy,
            bounces: bullet.bounces,
            lifeMs: bullet.lifeMs,
        }));
        this._bullets.replaceState(bullets, cooldowns);
        this.syncBulletViews();
    }

    /**
     * @method diffSnapshot
     * @description 对比本地当前状态与服务端快照的偏差（只读，不改任何状态）。
     *              用于评估快照下发频率：偏差小说明本地模拟和服务端一致，可以降频。
     * @param {GameSnapshot} snapshot - 服务端快照
     * @returns {string} 偏差摘要（位置用 px，朝向用 rad）
     */
    public diffSnapshot(snapshot: GameSnapshot): string {
        let maxPos = 0;
        let maxHeading = 0;
        let flags = "";
        for (const tank of snapshot.tanks) {
            const local = tank.seat === this._selfSeat ? this._self
                : tank.seat === this._otherSeat ? this._other : null;
            if (!local) {
                continue;
            }
            maxPos = Math.max(maxPos, Math.abs(local.x - tank.x), Math.abs(local.y - tank.y));
            maxHeading = Math.max(maxHeading, Math.abs(local.heading - tank.heading));
            if (local.hp !== tank.hp || local.alive !== tank.alive) {
                flags += ` s${tank.seat}[hp ${local.hp}→${tank.hp} ${local.alive ? "活" : "死"}→${tank.alive ? "活" : "死"}]`;
            }
        }

        const localById = new Map<number, BulletState>();
        for (const bullet of this._bullets.bullets) {
            localById.set(bullet.id, bullet);
        }
        let maxBullet = 0;
        let missing = 0;
        for (const bullet of snapshot.bullets) {
            const local = localById.get(bullet.id);
            if (!local) {
                missing++;
                continue;
            }
            localById.delete(bullet.id);
            maxBullet = Math.max(maxBullet, Math.abs(local.x - bullet.x), Math.abs(local.y - bullet.y));
        }

        return `pos=${maxPos.toFixed(2)}px heading=${maxHeading.toFixed(4)}rad`
            + ` bullet=${maxBullet.toFixed(2)}px`
            + ` count(local=${this._bullets.bullets.length},snap=${snapshot.bullets.length},missing=${missing},extra=${localById.size})`
            + flags;
    }

    /**
     * @method stepCombat
     * @description 按服务器确认帧推进子弹：开火、移动、撞墙反射、命中坦克。
     *              必须在两辆坦克都按本帧输入推进之后调用。
     * @param {FrameEntry[]} entries - 本帧各座位输入
     * @param {number} dt - 帧间隔（秒）
     */
    public stepCombat(entries: FrameEntry[], dt: number): void {
        const halfW = this._selfView ? this._selfView.halfWidth : TANK_HALF_W;
        const halfH = this._selfView ? this._selfView.halfHeight : TANK_HALF_H;
        const tanks: CombatTank[] = [];
        if (this._self.alive) {
            tanks.push({
                seat: this._selfSeat,
                team: this.getTeam(this._selfSeat),
                x: this._self.x,
                y: this._self.y,
                heading: this._self.heading,
                halfWidth: halfW,
                halfHeight: halfH,
            });
        }
        if (this._other.alive) {
            tanks.push({
                seat: this._otherSeat,
                team: this.getTeam(this._otherSeat),
                x: this._other.x,
                y: this._other.y,
                heading: this._other.heading,
                halfWidth: halfW,
                halfHeight: halfH,
            });
        }
        const inputs: FrameInput[] = entries.map((entry) => ({
            seat: entry.seat,
            buttons: entry.buttons,
            aim: entry.aim,
        }));
        const params: BulletParams = {
            speed: this._bulletSpeed,
            maxActive: this._bulletCount,
            cooldownMs: this._bulletCooldownMs,
            lifeMs: this._bulletLifeMs,
            maxBounces: BULLET_MAX_BOUNCES,
            friendlyFire: this._friendlyFire,
        };
        const hits = this._bullets.step(this.cubeMap ? this.cubeMap.map : null, tanks, inputs, params, dt);
        for (const hit of hits) {
            this.applyDamage(hit.targetSeat, 1);
        }
        this.syncBulletViews();
    }

    /**
     * @method applyDamage
     * @description 给指定座位扣血；血量归零后停止移动/开火（显示对象暂不销毁）
     * @param {number} seat - 被命中座位
     * @param {number} damage - 伤害值
     * @private
     */
    private applyDamage(seat: number, damage: number): void {
        let state: TankState | null = null;
        let view: CompTank | null = null;
        if (seat === this._selfSeat) {
            state = this._self;
            view = this._selfView;
        } else if (seat === this._otherSeat) {
            state = this._other;
            view = this._otherView;
        }
        if (!state || !state.alive) {
            return;
        }

        state.hp = Math.max(0, state.hp - damage);
        Logger.log("CompGameMap: seat", seat, "hp", state.hp);
        if (state.hp <= 0) {
            state.alive = false;
            state.moving = false;
            // 死亡后直接消失；房间状态保持不变，不做结算
            if (view) {
                view.visible = false;
            }
            Logger.log("CompGameMap: seat", seat, "被击毁");
        }
        this.syncTank(view, state);
    }

    /**
     * @method createBulletView
     * @description 创建 CompBullet 显示对象
     * @returns {fgui.GObject | null} 显示对象；包内不存在时返回 null
     * @private
     */
    private createBulletView(): fgui.GObject | null {
        const view = fgui.UIPackage.createObject("game20001", "CompBullet");
        if (!view) {
            Logger.error("CompGameMap: CompBullet 不在 game20001 包内，请重新发布 FGUI");
        }
        return view;
    }

    /**
     * @method resetCombat
     * @description 清空子弹与显示对象（开局/换图/换出生点时调用）
     */
    public resetCombat(): void {
        this._bullets.reset();
        for (const view of this._bulletViews.values()) {
            view.removeFromParent();
            view.dispose();
        }
        this._bulletViews.clear();
    }

    /**
     * @method syncBulletViews
     * @description 把子弹状态同步到 FGUI 显示对象，新增/移除按 id 对齐
     * @private
     */
    private syncBulletViews(): void {
        const alive = new Set<number>();
        for (const bullet of this._bullets.bullets) {
            alive.add(bullet.id);
            let view = this._bulletViews.get(bullet.id);
            if (!view) {
                view = this.createBulletView();
                if (!view) {
                    continue;
                }
                view.setPivot(0.5, 0.5, true);
                this.addChild(view);
                this._bulletViews.set(bullet.id, view);
            }
            view.setPosition(Math.round(bullet.x), Math.round(bullet.y));
            view.rotation = Math.atan2(bullet.dy, bullet.dx) * 180 / Math.PI;
        }

        for (const [id, view] of this._bulletViews) {
            if (!alive.has(id)) {
                view.removeFromParent();
                view.dispose();
                this._bulletViews.delete(id);
            }
        }
    }

    /**
     * @method getSelfSnapshot
     * @description 取本地坦克当前状态（回滚用）
     */
    public getSelfSnapshot(): { x: number; y: number; heading: number; moving: boolean } {
        return { x: this._self.x, y: this._self.y, heading: this._self.heading, moving: this._self.moving };
    }

    /**
     * @method setSelfSnapshot
     * @description 把本地坦克重置到某个权威状态（回滚重放用）
     */
    public setSelfSnapshot(s: { x: number; y: number; heading: number; moving: boolean }): void {
        this._self.x = s.x;
        this._self.y = s.y;
        this._self.heading = s.heading;
        this._self.moving = s.moving;
        this.syncTank(this._selfView, this._self);
    }

    /**
     * @method stepOther
     * @description 远端坦克按服务器帧里的输入重放一步
     */
    public stepOther(aim: number, buttons: number, dt: number): void {
        if (!this._other.alive) {
            this._other.moving = false;
            return;
        }
        const angle8 = (aim >> 8) & 0xff;
        const ratio8 = aim & 0xff;
        if (ratio8 === 0) {
            this._other.moving = false;
            return;
        }
        const angle = angle8 / 255 * Math.PI * 2 - Math.PI;
        const throttle = ratio8 / 255;
        const gear = (buttons & BTN_REVERSE) !== 0 ? -1 : 1;
        this.simulate(this._other, angle, throttle, gear, dt);
        this.syncTank(this._otherView, this._other);
    }

    /** 蹭位方向：八方向单位向量 */
    private static readonly NUDGE_DIRS: Array<[number, number]> = [
        [1, 0], [-1, 0], [0, 1], [0, -1],
        [0.7071, 0.7071], [0.7071, -0.7071], [-0.7071, 0.7071], [-0.7071, -0.7071],
    ];

    /**
     * @method findPoseClearOfTank
     * @description 找一个「不碰墙、也不碰另一辆车」的相近位置（最多挪 12px）
     * @private
     */
    private findPoseClearOfTank(
        wallMap: WallMap | null,
        cx: number, cy: number, heading: number,
        otherCx: number, otherCy: number, otherHeading: number,
        halfW: number, halfH: number,
    ): { x: number; y: number } | null {
        for (let dist = 2; dist <= 12; dist += 2) {
            for (const [dx, dy] of CompGameMap.NUDGE_DIRS) {
                const nx = cx + dx * dist;
                const ny = cy + dy * dist;
                if (wallMap && tankBlocked(wallMap, nx, ny, heading, halfW, halfH)) {
                    continue;
                }
                if (!obbOverlap(nx, ny, heading, halfW, halfH,
                    otherCx, otherCy, otherHeading, halfW, halfH)) {
                    return { x: nx, y: ny };
                }
            }
        }
        return null;
    }

    /**
     * @method syncTank
     * @description 把状态刷到显示对象上
     * @private
     */
    private syncTank(view: CompTank | null, state: TankState): void {
        if (!view) {
            return;
        }
        view.setPose(state.x, state.y, state.heading);
    }

    /**
     * @method simulate
     * @description 同一套确定性推进逻辑（本地与远端共用）
     * @private
     */
    private simulate(state: TankState, steerAngle: number, throttle: number, gear: number, dt: number): void {
        if (!state.alive) {
            state.moving = false;
            return;
        }
        if (throttle <= 0) {
            state.moving = false;
            return;
        }

        const halfW = this._selfView ? this._selfView.halfWidth : TANK_HALF_W;
        const halfH = this._selfView ? this._selfView.halfHeight : TANK_HALF_H;
        // 显示对象的 pivot 不在几何中心（0.56），碰撞要按中心算，这里补上偏差
        const pivotOffset = this._selfView ? (this._selfView.pivotY - 0.5) * this._selfView.height : 0;
        const wallMap = this.cubeMap ? this.cubeMap.map : null;

        // 当前车体中心（世界坐标）
        let cx = state.x + Math.cos(state.heading) * pivotOffset;
        let cy = state.y + Math.sin(state.heading) * pivotOffset;

        // 前进：车头朝摇杆方向；后退：车尾朝摇杆方向
        const targetHeading = gear >= 0 ? steerAngle : steerAngle + Math.PI;
        let diff = targetHeading - state.heading;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const maxTurn = this._turnSpeed * dt;
        let nextHeading = state.heading + Math.max(-maxTurn, Math.min(maxTurn, diff));

        // 转向也要过碰撞：转不动时允许先蹭开几像素，别让贴墙的坦克卡死
        const prevHeading = state.heading;
        const prevCx = cx;
        const prevCy = cy;
        if (wallMap) {
            const rot = tryRotate(wallMap, cx, cy, state.heading, nextHeading, halfW, halfH);
            state.heading = rot.heading;
            cx = rot.x;
            cy = rot.y;
        } else {
            state.heading = nextHeading;
        }

        // 车身也不能转到别人身上：
        // 先试着往八方向蹭开一点再转，实在不行才退回原朝向。
        // （直接禁止转向会导致两车顶住时彻底转不动）
        const otherForRotate = state === this._self ? this._other : this._self;
        const otherRotCx = otherForRotate.x + Math.cos(otherForRotate.heading) * pivotOffset;
        const otherRotCy = otherForRotate.y + Math.sin(otherForRotate.heading) * pivotOffset;
        if (otherForRotate.alive && obbOverlap(cx, cy, state.heading, halfW, halfH,
            otherRotCx, otherRotCy, otherForRotate.heading, halfW, halfH)) {
            const free = this.findPoseClearOfTank(wallMap, cx, cy, state.heading,
                otherRotCx, otherRotCy, otherForRotate.heading, halfW, halfH);
            if (free) {
                cx = free.x;
                cy = free.y;
            } else {
                state.heading = prevHeading;
                cx = prevCx;
                cy = prevCy;
            }
        }

        // 转向可能把车蹭开几像素，先回写一次（只转向不前进时也要生效）
        state.x = cx - Math.cos(state.heading) * pivotOffset;
        state.y = cy - Math.sin(state.heading) * pivotOffset;

        const speed = throttle > MOVE_THRESHOLD
            ? this._moveSpeed * (throttle - MOVE_THRESHOLD) / (1 - MOVE_THRESHOLD) * (gear >= 0 ? 1 : -1)
            : 0;
        state.moving = speed !== 0;

        if (state.moving) {
            const step = speed * dt;
            const dx = Math.cos(state.heading) * step;
            const dy = Math.sin(state.heading) * step;

            // 墙线碰撞：先试整步，撞了就沿墙滑；没有地图时退化成纯边界
            let nx = cx + dx;
            let ny = cy + dy;

            // 坦克之间不能穿透：候选位置要同时满足「不碰墙」和「不碰另一辆」
            const other = state === this._self ? this._other : this._self;
            const otherCx = other.x + Math.cos(other.heading) * pivotOffset;
            const otherCy = other.y + Math.sin(other.heading) * pivotOffset;
            const hitsTank = (px: number, py: number): boolean =>
                other.alive && obbOverlap(px, py, state.heading, halfW, halfH,
                    otherCx, otherCy, other.heading, halfW, halfH);

            if (wallMap) {
                const moved = moveWithCollision(wallMap, cx, cy, state.heading, dx, dy, halfW, halfH);
                nx = moved.x;
                ny = moved.y;
                if (hitsTank(nx, ny)) {
                    // 被另一辆车挡住：先试只走一个轴，还不行就停住
                    const slideX = moveWithCollision(wallMap, cx, cy, state.heading, dx, 0, halfW, halfH);
                    const slideY = moveWithCollision(wallMap, cx, cy, state.heading, 0, dy, halfW, halfH);
                    if (!hitsTank(slideX.x, slideX.y)) {
                        nx = slideX.x;
                        ny = slideX.y;
                    } else if (!hitsTank(slideY.x, slideY.y)) {
                        nx = slideY.x;
                        ny = slideY.y;
                    } else {
                        nx = cx;
                        ny = cy;
                        state.moving = false;
                    }
                }
            }
            cx = nx;
            cy = ny;
            // 中心 → 显示位置（pivot 点）；保留小数，避免取整把坦克挤进墙里
            state.x = cx - Math.cos(state.heading) * pivotOffset;
            state.y = cy - Math.sin(state.heading) * pivotOffset;
        }

        // 没有墙数据时（兜底外框图之外）仍然限制在地图范围内
        if (!wallMap) {
            state.x = Math.min(this.width - halfW, Math.max(halfW, state.x));
            state.y = Math.min(this.height - halfH, Math.max(halfH, state.y));
        }
    }

    /**
     * @method setParams
     * @description 应用服务端下发的基础玩法参数
     */
    public setParams(params: GameParams): void {
        this._moveSpeed = params.moveSpeed;
        this._turnSpeed = params.turnSpeed;
        this._bulletSpeed = params.bulletSpeed;
        this._bulletCount = params.bulletCount;
        this._bulletCooldownMs = params.bulletCooldownMs;
        this._bulletLifeMs = params.bulletLifeMs;
        this._teamFlags = (params.teamFlags || []).slice();
        this._friendlyFire = params.friendlyFire !== false;
        this.syncTankSkins();
        const prevMaxHp = this._tankHp;
        this._tankHp = Math.max(1, params.tankHp || 1);
        // 配置可能晚于出生点：开局还没掉血时补成新上限，已经受伤则只更新上限
        if (!this._spawned || (this._self.hp === prevMaxHp && this._other.hp === prevMaxHp)) {
            this._self.hp = this._tankHp;
            this._other.hp = this._tankHp;
        }
        Logger.log("CompGameMap: 应用玩法参数", JSON.stringify(params));
    }

    /** 子弹速度（像素/秒） */
    public get bulletSpeed(): number {
        return this._bulletSpeed;
    }

    /** 每辆坦克同时在场上限 */
    public get bulletCount(): number {
        return this._bulletCount;
    }

    /** 射击冷却（毫秒） */
    public get bulletCooldownMs(): number {
        return this._bulletCooldownMs;
    }

    /** 子弹存活时间（毫秒） */
    public get bulletLifeMs(): number {
        return this._bulletLifeMs;
    }

    /**
     * @method syncTankSkins
     * @description 按当前座位队伍刷新两辆坦克的皮肤
     * @private
     */
    private syncTankSkins(): void {
        if (this._selfView) {
            this._selfView.setTeam(this.getTeam(this._selfSeat));
        }
        if (this._otherView) {
            this._otherView.setTeam(this.getTeam(this._otherSeat));
        }
    }

    /**
     * @method getStateHash
     * @description 按服务端 Logic:hash 的整数格式计算本地状态哈希
     * @param {number} frame - 逻辑帧号
     * @returns {number} CRC16
     */
    public getStateHashText(frame: number): string {
        const q = (value: number, scale: number): number => Math.round(value * scale);
        const parts: string[] = ["v1", String(frame)];
        const tanks = [
            { seat: this._selfSeat, state: this._self },
            { seat: this._otherSeat, state: this._other },
        ].sort((a, b) => a.seat - b.seat);
        for (const item of tanks) {
            const t = item.state;
            parts.push([
                item.seat, q(t.x, 100), q(t.y, 100), q(t.heading, 1000),
                t.hp, t.alive ? 1 : 0, this.getTeam(item.seat),
            ].join(",") + ";");
        }
        for (const b of this._bullets.bullets) {
            parts.push([
                b.id, b.ownerSeat, b.ownerTeam, q(b.x, 100), q(b.y, 100),
                q(b.dx, 10000), q(b.dy, 10000), b.bounces, q(b.lifeMs, 1),
            ].join(",") + ";");
        }
        return parts.join("");
    }

    public getStateHash(frame: number): number {
        const text = this.getStateHashText(frame);
        const bytes = new Uint8Array(text.length);
        for (let i = 0; i < text.length; i++) {
            bytes[i] = text.charCodeAt(i) & 0xff;
        }
        return crc16(bytes, 0, bytes.length);
    }

    /**
     * @method getTeam
     * @description 取某个座位的队伍；服务端没下发时按座位独立成队（seat-1）兜底
     * @param {number} seat - 座位号（1-based）
     * @returns {number} 队伍 0~15
     */
    public getTeam(seat: number): number {
        const team = this._teamFlags[seat - 1];
        const value = typeof team === "number" ? team : seat - 1;
        return Math.max(0, Math.min(15, value));
    }

    /** 本地坦克坐标 */
    public get tankX(): number {
        return this._self.x;
    }

    /** 本地坦克坐标 */
    public get tankY(): number {
        return this._self.y;
    }

    /** 本地车头朝向 */
    public get heading(): number {
        return this._self.heading;
    }

    /** 本地是否移动 */
    public get moving(): boolean {
        return this._self.moving;
    }
}

// 覆盖 FGUI 生成类的注册
fgui.UIObjectFactory.setExtension(CompGameMap.URL, CompGameMap);
