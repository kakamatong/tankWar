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
import { Color } from "cc";
import FGUICompGameMap from "@fgui/game20001/FGUICompGameMap";
import { ViewClass } from "@frameworks/Framework";
import { Logger } from "@frameworks/utils/Utils";
import { PackageManager } from "@frameworks/PackageManager";
import { FGUI_PACKAGE } from "@datacenter/PackageConfig";
import "./CompCubeMap";
import { CompCubeMap } from "./CompCubeMap";
import { CompTank } from "./CompTank";
import { findBlockingSegments, moveWithCollision, tankBlocked, tryRotate } from "@game20001/map/WallCollision";

/** FGUI 资源所在 bundle */
const FGUI_BUNDLE = "fgui";
/** 最大前进速度（像素/秒） */
const MAX_SPEED = 300;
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
}

/**
 * @class CompGameMap
 * @description 战场组件：本地一辆坦克 + 远端一辆，同一套推进逻辑
 */
@ViewClass()
export class CompGameMap extends FGUICompGameMap {
    /** 本地坦克状态（初始朝上） */
    private _self: TankState = { x: 0, y: 0, heading: SPAWN_HEADING, moving: false };
    /** 远端坦克状态（初始朝上） */
    private _other: TankState = { x: 0, y: 0, heading: SPAWN_HEADING, moving: false };
    /** 本地坦克显示对象 */
    private _selfView: CompTank | null = null;
    /** 远端坦克显示对象 */
    private _otherView: CompTank | null = null;
    /** 卡墙调试日志节流（帧） */
    private _blockedLogCooldown = 0;
    /** 调试：红色方块标出碰撞认为挡路的墙（定位完删掉） */
    private _debugMarks: fgui.GGraph[] = [];
    /** 调试：状态日志节流（帧） */
    private _statusLogCooldown = 0;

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
        return map.applyMapBytes(bytes);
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

        // 出生点在墙里会直接被卡死，先提示（地图数据换掉后可能发生）
        const wallMap = this.cubeMap ? this.cubeMap.map : null;
        if (wallMap && tankBlocked(wallMap, this._self.x, this._self.y, this._self.heading,
            this._selfView.halfWidth, this._selfView.halfHeight)) {
            Logger.warn("CompGameMap: 本地坦克出生点与墙重叠", this._self.x, this._self.y);
        }

        Logger.log("CompGameMap: 坦克创建完成", this._self.x, this._self.y, "heading=", this._self.heading);
    }

    /**
     * @method stepSelf
     * @description 本地坦克按摇杆输入推进一步
     */
    public stepSelf(steerAngle: number, throttle: number, gear: number, dt: number): void {
        // 调试：每 0.5 秒打一次输入与位置，定位“推杆没反应”
        if (this._statusLogCooldown <= 0) {
            this._statusLogCooldown = 15;
            Logger.log("[20001][tank]",
                "pos=" + this._self.x.toFixed(1) + "," + this._self.y.toFixed(1),
                "h=" + Math.round(this._self.heading * 180 / Math.PI),
                "steer=" + Math.round(steerAngle * 180 / Math.PI),
                "throttle=" + throttle.toFixed(2),
                "gear=" + gear,
                "moving=" + this._self.moving,
                "wallMap=" + (this.cubeMap ? "yes" : "no"));
        } else {
            this._statusLogCooldown--;
        }
        this.simulate(this._self, steerAngle, throttle, gear, dt);
        this.syncTank(this._selfView, this._self);
    }

    /**
     * @method stepOther
     * @description 远端坦克按服务器帧里的输入重放一步
     */
    public stepOther(aim: number, buttons: number, dt: number): void {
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
        if (this._blockedLogCooldown > 0) {
            this._blockedLogCooldown--;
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
        const maxTurn = TURN_SPEED * dt;
        let nextHeading = state.heading + Math.max(-maxTurn, Math.min(maxTurn, diff));

        // 转向也要过碰撞：转不动时允许先蹭开几像素，别让贴墙的坦克卡死
        if (wallMap) {
            const rot = tryRotate(wallMap, cx, cy, state.heading, nextHeading, halfW, halfH);
            state.heading = rot.heading;
            cx = rot.x;
            cy = rot.y;
        } else {
            state.heading = nextHeading;
        }

        // 转向可能把车蹭开几像素，先回写一次（只转向不前进时也要生效）
        state.x = cx - Math.cos(state.heading) * pivotOffset;
        state.y = cy - Math.sin(state.heading) * pivotOffset;

        const speed = throttle > MOVE_THRESHOLD
            ? MAX_SPEED * (throttle - MOVE_THRESHOLD) / (1 - MOVE_THRESHOLD) * (gear >= 0 ? 1 : -1)
            : 0;
        state.moving = speed !== 0;

        if (state.moving) {
            const step = speed * dt;
            const dx = Math.cos(state.heading) * step;
            const dy = Math.sin(state.heading) * step;

            // 墙线碰撞：先试整步，撞了就沿墙滑；没有地图时退化成纯边界
            let nx = cx + dx;
            let ny = cy + dy;
            if (wallMap) {
                const moved = moveWithCollision(wallMap, cx, cy, state.heading, dx, dy, halfW, halfH);
                nx = moved.x;
                ny = moved.y;
                if (moved.blocked && this._blockedLogCooldown <= 0) {
                    this._blockedLogCooldown = 30;
                    const segs = findBlockingSegments(wallMap, cx, cy, state.heading, halfW, halfH);
                    Logger.log("[20001][blocked]",
                        "pos=" + Math.round(state.x) + "," + Math.round(state.y),
                        "center=" + Math.round(cx) + "," + Math.round(cy),
                        "h=" + Math.round(state.heading * 180 / Math.PI),
                        "half=" + Math.round(halfW) + "x" + Math.round(halfH),
                        "walls=" + segs.map((s) => s.label).join("|"));
                    this.showBlockMarks(segs);
                }
            }
            cx = nx;
            cy = ny;
            // 中心 → 显示位置（pivot 点）；保留小数，避免取整把坦克挤进墙里
            state.x = cx - Math.cos(state.heading) * pivotOffset;
            state.y = cy - Math.sin(state.heading) * pivotOffset;
        }

        if (!state.moving) {
            this._blockedLogCooldown = 0;
            this.showBlockMarks([]);
        }

        // 没有墙数据时（兜底外框图之外）仍然限制在地图范围内
        if (!wallMap) {
            state.x = Math.min(this.width - halfW, Math.max(halfW, state.x));
            state.y = Math.min(this.height - halfH, Math.max(halfH, state.y));
        }
    }

    /**
     * @method showBlockMarks
     * @description 调试：用红色方块标出碰撞认为挡路的墙（定位完删掉）
     * @private
     */
    private showBlockMarks(segs: Array<{ x1: number; y1: number; x2: number; y2: number }>): void {
        while (this._debugMarks.length < segs.length) {
            const mark = new fgui.GGraph();
            mark.setSize(10, 10);
            mark.drawRect(0, new Color(255, 0, 0, 255), new Color(255, 0, 0, 255));
            mark.touchable = false;
            mark.visible = false;
            this.addChild(mark);
            this._debugMarks.push(mark);
        }
        for (let i = 0; i < this._debugMarks.length; i++) {
            const mark = this._debugMarks[i];
            const seg = segs[i];
            if (!seg) {
                mark.visible = false;
                continue;
            }
            mark.setPosition(Math.round((seg.x1 + seg.x2) / 2) - 5, Math.round((seg.y1 + seg.y2) / 2) - 5);
            mark.visible = true;
        }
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
