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
import { CompPlayer } from "./CompPlayer";
import { CompTankDeadMark } from "./CompTankDeadMark";
import { moveWithCollision, obbOverlap, tankBlocked, tryRotate } from "@game20001/map/WallCollision";
import { BulletParams, BulletState, BulletSystem, BULLET_MAX_BOUNCES, CombatTank, FrameInput } from "@game20001/battle/BulletSystem";
import type { PlayerInfo } from "../../../../../../types/protocol/game20001/s2c";

/** FGUI 资源所在 bundle */
const FGUI_BUNDLE = "fgui";
/** 最大前进速度（像素/秒） */
const MAX_SPEED = 160;
/** 转向角速度（弧度/秒），约 172°/s */
const TURN_SPEED = 3.0;
/** 推杆比例阈值：低于它只转向不前进 */
const MOVE_THRESHOLD = 0.5;
/** buttons bit1：后退挡 */
const BTN_REVERSE = 0x02;
/** 名牌中心相对坦克中心的垂直偏移（车体高 80、名牌高 30，固定在车体下方且不随转向） */
const NAME_PLATE_OFFSET_Y = 53;
/** 坦克默认尺寸（CompTank 当前 44×80，取不到实例时用这个兜底） */
const TANK_HALF_W = 22;
const TANK_HALF_H = 40;
/** 客户端最多支持的坦克数（座位数由服务端 SPAWN 下发决定） */
const MAX_TANKS = 8;
/** 出生朝向：朝上（-90°，坦克贴图本身朝上，此时 rotation 为 0） */
const SPAWN_HEADING = -Math.PI / 2;

/** 快照偏差数值（px / rad） */
interface SnapshotDrift {
    pos: number;
    heading: number;
    bullet: number;
    missing: number;
    extra: number;
    flags: string;
}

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
    /** 其它座位的坦克：seat -> 状态与显示对象，数量完全由服务端 SPAWN 决定（最多 MAX_TANKS） */
    private _others = new Map<number, { state: TankState; view: CompTank | null }>();
    /** 本地坦克显示对象 */
    private _selfView: CompTank | null = null;
    /** 子弹世界（纯逻辑，两端同输入同结果） */
    private _bullets = new BulletSystem();
    /** 子弹显示对象：bulletId -> FGUI 节点 */
    private _bulletViews = new Map<number, fgui.GObject>();
    /** 本地座位号 */
    private _selfSeat = 1;
    /** 本房玩家信息：seat -> PlayerInfo（wss 下发，用来给坦克挂昵称/头像） */
    private _playerInfos = new Map<number, PlayerInfo>();
    /** 名牌显示对象：seat -> CompPlayer（与坦克平级，不随坦克旋转） */
    private _playerViews = new Map<number, CompPlayer>();
    /** 阵亡标记显示对象：seat -> CompTankDeadMark（与坦克平级，不随坦克旋转） */
    private _deadMarkViews = new Map<number, CompTankDeadMark>();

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
        // 包没加载完就先不建，loadTankPackage 回来后会再调一次
        if (!PackageManager.instance.hasPackage(FGUI_BUNDLE, FGUI_PACKAGE.TANK)) {
            return;
        }

        let created = 0;
        if (!this._selfView) {
            this._selfView = new CompTank();
            this.addChild(this._selfView);
            created++;
        }
        this._selfView.setPose(this._self.x, this._self.y, this._self.heading);

        // 其它座位：座位数由服务端 SPAWN 决定，这里按需求补/复用显示对象
        for (const [seat, entry] of this._others) {
            if (!entry.view) {
                entry.view = new CompTank();
                this.addChild(entry.view);
                created++;
            }
            entry.view.setPose(entry.state.x, entry.state.y, entry.state.heading);
            entry.view.setTeam(this.getTeam(seat));
            entry.view.visible = entry.state.alive;
            this.syncDeadMark(seat, entry.state);
        }
        this.syncTankSkins();
        this.syncPlayerInfos();

        if (created === 0) {
            return;
        }

        // 出生点在墙里会直接被卡死，先提示（地图数据换掉后可能发生）
        const wallMap = this.cubeMap ? this.cubeMap.map : null;
        if (
            wallMap &&
            tankBlocked(wallMap, this._self.x, this._self.y, this._self.heading, this._selfView.halfWidth, this._selfView.halfHeight)
        ) {
            Logger.warn("CompGameMap: 本地坦克出生点与墙重叠", this._self.x, this._self.y);
        }

        Logger.log(
            "CompGameMap: 坦克创建完成 count=",
            1 + this._others.size,
            "self=",
            this._self.x,
            this._self.y,
            "heading=",
            this._self.heading
        );
    }

    /**
     * @method applyPlayerInfos
     * @description 应用服务端下发的玩家信息，按 seat 刷到对应坦克的昵称/头像
     */
    public applyPlayerInfos(infos: PlayerInfo[]): void {
        this._playerInfos.clear();
        for (const info of infos || []) {
            if (info && typeof info.seat === "number") {
                this._playerInfos.set(info.seat, info);
            }
        }
        this.syncPlayerInfos();
    }

    /** 按 seat 创建/更新名牌显示对象；坦克转向只转车体，名牌始终水平 */
    private syncPlayerInfos(): void {
        if (!PackageManager.instance.hasPackage(FGUI_BUNDLE, FGUI_PACKAGE.TANK)) {
            return;
        }
        // 玩家信息里已经不存在的座位，名牌一并移除
        for (const [seat, view] of Array.from(this._playerViews)) {
            if (!this._playerInfos.has(seat)) {
                view.removeFromParent();
                this._playerViews.delete(seat);
            }
        }
        this._playerInfos.forEach((info, seat) => {
            let view = this._playerViews.get(seat);
            if (!view) {
                view = new CompPlayer();
                this._playerViews.set(seat, view);
                this.addChild(view);
            }
            view.setPlayer(info);
        });
        // 名牌统一压到最上层，避免被后创建的坦克盖住
        this.bringPlayerViewsToFront();
        this.syncPlayerPositions();
    }

    /** 所有名牌跟到各自坦克的中心位置（不跟旋转） */
    private syncPlayerPositions(): void {
        this._playerViews.forEach((view, seat) => {
            const state = this.getSeatState(seat);
            if (!state) {
                view.visible = false;
                return;
            }
            this.applyPlayerPose(view, seat, state);
        });
    }

    private syncPlayerPosition(seat: number, state: TankState): void {
        const view = this._playerViews.get(seat);
        if (view) {
            this.applyPlayerPose(view, seat, state);
        }
    }

    private applyPlayerPose(view: CompPlayer, seat: number, state: TankState): void {
        view.setPosition(state.x, state.y + NAME_PLATE_OFFSET_Y);
        // 坦克被摧毁后保留昵称显示，只隐藏坦克本体并显示阵亡标记
        view.visible = seat !== this._selfSeat || this._spawned;
    }

    /** 把名牌重新压到最上层，避免被后创建的坦克/阵亡标记盖住 */
    private bringPlayerViewsToFront(): void {
        for (const view of this._playerViews.values()) {
            view.removeFromParent();
            this.addChild(view);
        }
    }

    /**
     * 同步指定座位的阵亡标记：死亡时在坦克最后位置显示，重生/存活时隐藏
     * @param seat 座位号
     * @param state 坦克状态
     */
    private syncDeadMark(seat: number, state: TankState): void {
        let mark = this._deadMarkViews.get(seat) || null;
        if (state.alive) {
            if (mark) {
                mark.visible = false;
            }
            return;
        }
        if (!mark) {
            mark = new CompTankDeadMark();
            this._deadMarkViews.set(seat, mark);
            this.addChild(mark);
            this.bringPlayerViewsToFront();
        }
        mark.setPose(state.x, state.y);
        mark.visible = true;
    }

    private getSeatState(seat: number): TankState | null {
        if (seat === this._selfSeat) {
            return this._self;
        }
        const entry = this._others.get(seat);
        return entry ? entry.state : null;
    }

    private seatOfView(view: CompTank): number | null {
        if (view === this._selfView) {
            return this._selfSeat;
        }
        for (const [seat, entry] of this._others) {
            if (entry.view === view) {
                return seat;
            }
        }
        return null;
    }

    /**
     * @method tankState
     * @description 按座位取坦克状态（本地或远端）
     */
    private tankState(seat: number): TankState | null {
        if (seat === this._selfSeat) {
            return this._self;
        }
        const entry = this._others.get(seat);
        return entry ? entry.state : null;
    }

    /**
     * @method tankView
     * @description 按座位取坦克显示对象
     */
    private tankView(seat: number): CompTank | null {
        if (seat === this._selfSeat) {
            return this._selfView;
        }
        const entry = this._others.get(seat);
        return entry ? entry.view : null;
    }

    /**
     * @method allSeats
     * @description 全部座位（升序），与服务端 Logic.seats（活跃座位升序）一致
     */
    private allSeats(): number[] {
        // 注意：不要写成 [self, ...map.keys()]。
        // 小程序构建目标可能会把迭代器展开降级成 [].concat(iterator)，
        // 结果数组里塞进一个 Iterator 对象，seat 2 直接被丢掉（表现为对端坦克不参与战斗）。
        const seats: number[] = [this._selfSeat];
        this._others.forEach((_entry, seat) => {
            seats.push(seat);
        });
        return seats.sort((a, b) => a - b);
    }

    /**
     * @method firstOther
     * @description 与服务端 Logic:firstOther 一致：按座位升序取第一个存活的其它坦克
     */
    private firstOther(seat: number): TankState | null {
        for (const other of this.allSeats()) {
            if (other === seat) {
                continue;
            }
            const state = this.tankState(other);
            if (state && state.alive) {
                return state;
            }
        }
        return null;
    }

    /**
     * @method ensureTank
     * @description 确保某座位存在状态与显示对象；超过 MAX_TANKS 时忽略并告警
     */
    private ensureTank(seat: number): { state: TankState; view: CompTank | null } | null {
        if (seat === this._selfSeat) {
            return { state: this._self, view: this._selfView };
        }
        const exist = this._others.get(seat);
        if (exist) {
            return exist;
        }
        if (this._others.size + 1 > MAX_TANKS) {
            Logger.warn("CompGameMap: 超过最大坦克数", MAX_TANKS, "忽略 seat", seat);
            return null;
        }
        const entry = {
            state: { x: 0, y: 0, heading: SPAWN_HEADING, moving: false, hp: this._tankHp, alive: true } as TankState,
            view: null as CompTank | null,
        };
        this._others.set(seat, entry);
        this.createTankViews();
        return entry;
    }

    /**
     * @method stepSelfFromAim
     * @description 本地坦克按服务器帧里的输入推进（不再本地预测）
     *              两个客户端都对同一帧、同一输入做同一套 simulate，
     *              墙角这种非线性场景才能保证两端一致。
     */
    public stepSelfFromAim(aim: number, buttons: number, dt: number): void {
        this.stepSeat(this._selfSeat, aim, buttons, dt);
    }

    /**
     * @method stepSeat
     * @description 任意座位按服务器帧里的输入推进一步（本地与远端共用同一套逻辑）
     * @param {number} seat - 座位号
     * @param {number} aim - 摇杆（高 8 位角度，低 8 位力度）
     * @param {number} buttons - 按键位
     * @param {number} dt - 帧间隔（秒）
     */
    public stepSeat(seat: number, aim: number, buttons: number, dt: number): void {
        const state = this.tankState(seat);
        if (!state) {
            return;
        }
        if (!state.alive) {
            state.moving = false;
            return;
        }
        const angle8 = (aim >> 8) & 0xff;
        const ratio8 = aim & 0xff;
        if (ratio8 === 0) {
            state.moving = false;
            return;
        }
        const angle = (angle8 / 255) * Math.PI * 2 - Math.PI;
        const throttle = ratio8 / 255;
        const gear = (buttons & BTN_REVERSE) !== 0 ? -1 : 1;
        this.simulate(state, seat, angle, throttle, gear, dt);
        this.syncTank(this.tankView(seat), state);
    }

    /**
     * @method applySpawns
     * @description 按服务端下发的格子出生点摆坦克（1-based 行列，格子中心）
     *              两个客户端拿到同一份数据，出生位置必然一致
     */
    public applySpawns(spawns: Array<{ seat: number; row: number; col: number }>, selfSeat: number): void {
        this._selfSeat = selfSeat;
        // 座位数完全按服务端下发：旧的远端记录先清掉，再按新的出生点重建
        for (const [seat, entry] of Array.from(this._others)) {
            if (seat === selfSeat) {
                if (entry.view) {
                    entry.view.removeFromParent();
                }
                this._others.delete(seat);
            }
        }
        const keep = new Set<number>();
        for (const s of spawns) {
            keep.add(s.seat);
            const x = (s.col - 0.5) * CELL_SIZE;
            const y = (s.row - 0.5) * CELL_SIZE;
            if (s.seat === selfSeat) {
                this._self.x = x;
                this._self.y = y;
                this._self.heading = SPAWN_HEADING;
                continue;
            }
            const entry = this.ensureTank(s.seat);
            if (!entry) {
                continue;
            }
            entry.state.x = x;
            entry.state.y = y;
            entry.state.heading = SPAWN_HEADING;
        }
        for (const [seat, entry] of Array.from(this._others)) {
            if (!keep.has(seat)) {
                if (entry.view) {
                    entry.view.removeFromParent();
                }
                this._others.delete(seat);
            }
        }
        for (const [seat, mark] of Array.from(this._deadMarkViews)) {
            if (!keep.has(seat)) {
                mark.removeFromParent();
                this._deadMarkViews.delete(seat);
            }
        }
        this._spawned = true;
        this.resetTanksHealth();
        this.resetCombat();
        this.createTankViews();
        this.syncTankSkins();
        Logger.log(
            "CompGameMap: 出生点 count=",
            spawns.length,
            "selfSeat=",
            selfSeat,
            spawns.map((s) => `seat${s.seat}=(${s.row},${s.col})`).join(" ")
        );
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
        if (this._selfView) {
            this._selfView.visible = true;
        }
        this.syncDeadMark(this._selfSeat, this._self);
        for (const [seat, entry] of this._others) {
            entry.state.hp = this._tankHp;
            entry.state.alive = true;
            entry.state.moving = false;
            if (entry.view) {
                entry.view.visible = true;
            }
            this.syncDeadMark(seat, entry.state);
        }
        this.syncPlayerPositions();
        Logger.log("CompGameMap: 血量重置 hp=", this._tankHp, "tanks=", 1 + this._others.size);
    }

    /**
     * @method allHpEquals
     * @description 所有坦克血量是否都等于给定值（判断 GAME_CONFIG 晚到时能否直接覆盖）
     */
    private allHpEquals(hp: number): boolean {
        if (this._self.hp !== hp) {
            return false;
        }
        for (const entry of this._others.values()) {
            if (entry.state.hp !== hp) {
                return false;
            }
        }
        return true;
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

            const entry = this.ensureTank(tank.seat);
            if (!entry) {
                continue;
            }
            const state = entry.state;
            const view = entry.view;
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
            this.syncDeadMark(tank.seat, state);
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
        return CompGameMap.formatDrift(this.snapshotDrift(snapshot), this._bullets.bullets.length, snapshot.bullets.length);
    }

    /** 把偏差数据格式化成一行日志 */
    private static formatDrift(d: SnapshotDrift, localBullets: number, snapBullets: number): string {
        return (
            `pos=${d.pos.toFixed(2)}px heading=${d.heading.toFixed(4)}rad` +
            ` bullet=${d.bullet.toFixed(2)}px` +
            ` count(local=${localBullets},snap=${snapBullets},missing=${d.missing},extra=${d.extra})` +
            d.flags
        );
    }

    /**
     * @method snapshotDrift
     * @description 只统计偏差数值（不拼字符串），供“偏差超阈值才打日志”用
     */
    public snapshotDrift(snapshot: GameSnapshot): SnapshotDrift {
        let maxPos = 0;
        let maxHeading = 0;
        let flags = "";
        for (const tank of snapshot.tanks) {
            const local = this.tankState(tank.seat);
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

        return {
            pos: maxPos,
            heading: maxHeading,
            bullet: maxBullet,
            missing,
            extra: localById.size,
            flags,
        };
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
        // 座位升序，与服务端 ipairs(self.tanks) 的遍历顺序一致
        const tanks: CombatTank[] = [];
        for (const seat of this.allSeats()) {
            const state = this.tankState(seat);
            if (!state || !state.alive) {
                continue;
            }
            tanks.push({
                seat,
                team: this.getTeam(seat),
                x: state.x,
                y: state.y,
                heading: state.heading,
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
        const state = this.tankState(seat);
        const view = this.tankView(seat);
        if (!state || !state.alive) {
            return;
        }

        state.hp = Math.max(0, state.hp - damage);
        Logger.log("CompGameMap: seat", seat, "hp", state.hp);
        if (state.hp <= 0) {
            state.alive = false;
            state.moving = false;
            // 坦克本体消失，显示阵亡标记；昵称保留，不参与碰撞
            if (view) {
                view.visible = false;
            }
            this.syncDeadMark(seat, state);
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
            view.rotation = (Math.atan2(bullet.dy, bullet.dx) * 180) / Math.PI;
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

    /** 蹭位方向：八方向单位向量 */
    private static readonly NUDGE_DIRS: Array<[number, number]> = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
        [0.7071, 0.7071],
        [0.7071, -0.7071],
        [-0.7071, 0.7071],
        [-0.7071, -0.7071],
    ];

    /**
     * @method findPoseClearOfTank
     * @description 找一个「不碰墙、也不碰另一辆车」的相近位置（最多挪 12px）
     * @private
     */
    private findPoseClearOfTank(
        wallMap: WallMap | null,
        cx: number,
        cy: number,
        heading: number,
        otherCx: number,
        otherCy: number,
        otherHeading: number,
        halfW: number,
        halfH: number
    ): { x: number; y: number } | null {
        for (let dist = 2; dist <= 12; dist += 2) {
            for (const [dx, dy] of CompGameMap.NUDGE_DIRS) {
                const nx = cx + dx * dist;
                const ny = cy + dy * dist;
                if (wallMap && tankBlocked(wallMap, nx, ny, heading, halfW, halfH)) {
                    continue;
                }
                if (!obbOverlap(nx, ny, heading, halfW, halfH, otherCx, otherCy, otherHeading, halfW, halfH)) {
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
        const seat = this.seatOfView(view);
        if (seat !== null) {
            this.syncPlayerPosition(seat, state);
        }
    }

    /**
     * @method simulate
     * @description 同一套确定性推进逻辑（本地与远端共用）
     * @private
     */
    private simulate(state: TankState, seat: number, steerAngle: number, throttle: number, gear: number, dt: number): void {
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
        const otherForRotate = this.firstOther(seat);
        const otherRotCx = otherForRotate ? otherForRotate.x + Math.cos(otherForRotate.heading) * pivotOffset : 0;
        const otherRotCy = otherForRotate ? otherForRotate.y + Math.sin(otherForRotate.heading) * pivotOffset : 0;
        if (
            otherForRotate &&
            obbOverlap(cx, cy, state.heading, halfW, halfH, otherRotCx, otherRotCy, otherForRotate.heading, halfW, halfH)
        ) {
            const free = this.findPoseClearOfTank(
                wallMap,
                cx,
                cy,
                state.heading,
                otherRotCx,
                otherRotCy,
                otherForRotate.heading,
                halfW,
                halfH
            );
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

        const speed =
            throttle > MOVE_THRESHOLD ? ((this._moveSpeed * (throttle - MOVE_THRESHOLD)) / (1 - MOVE_THRESHOLD)) * (gear >= 0 ? 1 : -1) : 0;
        state.moving = speed !== 0;

        if (state.moving) {
            const step = speed * dt;
            const dx = Math.cos(state.heading) * step;
            const dy = Math.sin(state.heading) * step;

            // 墙线碰撞：先试整步，撞了就沿墙滑；没有地图时退化成纯边界
            let nx = cx + dx;
            let ny = cy + dy;

            // 坦克之间不能穿透：候选位置要同时满足「不碰墙」和「不碰另一辆」
            const other = this.firstOther(seat);
            const otherCx = other ? other.x + Math.cos(other.heading) * pivotOffset : 0;
            const otherCy = other ? other.y + Math.sin(other.heading) * pivotOffset : 0;
            const hitsTank = (px: number, py: number): boolean =>
                !!other && obbOverlap(px, py, state.heading, halfW, halfH, otherCx, otherCy, other.heading, halfW, halfH);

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
        if (!this._spawned || this.allHpEquals(prevMaxHp)) {
            this._self.hp = this._tankHp;
            for (const entry of this._others.values()) {
                entry.state.hp = this._tankHp;
            }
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
     * @description 按当前座位队伍刷新所有坦克的皮肤
     * @private
     */
    private syncTankSkins(): void {
        if (this._selfView) {
            this._selfView.setTeam(this.getTeam(this._selfSeat));
        }
        for (const [seat, entry] of this._others) {
            if (entry.view) {
                entry.view.setTeam(this.getTeam(seat));
            }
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
        // 座位升序，与服务端 Logic:hashText 的 ipairs(self.tanks) 顺序一致
        for (const seat of this.allSeats()) {
            const t = this.tankState(seat);
            if (!t) {
                continue;
            }
            parts.push([seat, q(t.x, 100), q(t.y, 100), q(t.heading, 1000), t.hp, t.alive ? 1 : 0, this.getTeam(seat)].join(",") + ";");
        }
        for (const b of this._bullets.bullets) {
            parts.push(
                [b.id, b.ownerSeat, b.ownerTeam, q(b.x, 100), q(b.y, 100), q(b.dx, 10000), q(b.dy, 10000), b.bounces, q(b.lifeMs, 1)].join(
                    ","
                ) + ";"
            );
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
