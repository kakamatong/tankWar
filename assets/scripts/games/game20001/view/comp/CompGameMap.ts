/**
 * @file CompGameMap.ts
 * @description 坦克大战战场组件：按输入推进坦克状态（本地预测 + 远端重放）
 * @category 游戏 20001 / 组件
 *
 * 帧同步只传输入（aim + buttons），位置/朝向由各端用同一套逻辑算出来：
 *   - 本地：每 33ms 用当前摇杆输入预测一步
 *   - 远端：收到服务器帧后用对方的输入重放一步
 */

import * as fgui from "fairygui-cc";
import FGUICompGameMap from "@fgui/game20001/FGUICompGameMap";
import "./CompCubeMap";
import { CompCubeMap } from "./CompCubeMap";
import { ViewClass } from "@frameworks/Framework";
import { Logger } from "@frameworks/utils/Utils";

/** 最大前进速度（像素/秒） */
const MAX_SPEED = 300;
/** 转向角速度（弧度/秒），约 172°/s */
const TURN_SPEED = 3.0;
/** 推杆比例阈值：低于它只转向不前进 */
const MOVE_THRESHOLD = 0.5;
/** buttons bit1：后退挡 */
const BTN_REVERSE = 0x02;

/** 单车状态 */
interface TankState {
    x: number;
    y: number;
    heading: number;
    moving: boolean;
}

/**
 * @class CompGameMap
 * @description 战场组件：自己一辆 + 远端一辆（同一套推进逻辑）
 */
@ViewClass()
export class CompGameMap extends FGUICompGameMap {
    /** 本地坦克 */
    private _self: TankState = { x: 0, y: 0, heading: 0, moving: false };
    /** 远端坦克 */
    private _other: TankState = { x: 0, y: 0, heading: 0, moving: false };
    /** 远端坦克的显示节点（本地按钮的副本） */
    private _remoteView: fgui.GObject | null = null;

    /** 地图墙壁组件（节点已从 n3 改名为 UI_COMP_MAP，这里两种名字都兼容） */
    public get cubeMap(): CompCubeMap | null {
        for (const name of ["UI_COMP_MAP", "n3"]) {
            const child = this.getChild(name);
            if (child instanceof CompCubeMap) {
                return child;
            }
        }
        return null;
    }

    /**
     * @method onConstruct
     * @description 记录初始位置
     */
    protected onConstruct(): void {
        super.onConstruct();
        if (!this.UI_BTN_TEST) {
            Logger.error("CompGameMap: UI_BTN_TEST 未绑定");
            return;
        }
        this._self.x = Math.round(this.UI_BTN_TEST.x);
        this._self.y = Math.round(this.UI_BTN_TEST.y);
        this._other.x = this._self.x;
        this._other.y = this._self.y;
        this.createRemoteView();
        this.updateText();
        Logger.log("CompGameMap init, tank=", this._self.x, this._self.y);
    }

    /**
     * @method stepSelf
     * @description 本地坦克按摇杆输入推进一步
     */
    public stepSelf(steerAngle: number, throttle: number, gear: number, dt: number): void {
        this.simulate(this._self, steerAngle, throttle, gear, dt);
        this.syncSelfView();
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

        if (this._remoteView) {
            this._remoteView.setPosition(this._other.x, this._other.y);
            this._remoteView.rotation = this._other.heading * 180 / Math.PI;
        }
        this.updateText();
    }

    /**
     * @method createRemoteView
     * @description 复制一个按钮作为远端坦克的显示节点
     * @private
     */
    private createRemoteView(): void {
        try {
            const remote = fgui.UIPackage.createObject("game20001", "CompBtnTest") as fgui.GObject;
            if (!remote) {
                return;
            }
            this.addChild(remote);
            remote.setPosition(this._other.x, this._other.y);
            this._remoteView = remote;
        } catch (error) {
            Logger.warn("CompGameMap: 创建远端坦克失败", error);
        }
    }

    /**
     * @method simulate
     * @description 同一套确定性推进逻辑（本地与远端共用）
     * @private
     */
    private simulate(state: TankState, steerAngle: number, throttle: number, gear: number, dt: number): void {
        if (throttle <= 0) {
            state.moving = false;
            return;
        }

        // 前进：车头朝摇杆方向；后退：车尾朝摇杆方向
        const targetHeading = gear >= 0 ? steerAngle : steerAngle + Math.PI;
        let diff = targetHeading - state.heading;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const maxTurn = TURN_SPEED * dt;
        state.heading += Math.max(-maxTurn, Math.min(maxTurn, diff));

        const speed = throttle > MOVE_THRESHOLD
            ? MAX_SPEED * (throttle - MOVE_THRESHOLD) / (1 - MOVE_THRESHOLD) * (gear >= 0 ? 1 : -1)
            : 0;
        state.moving = speed !== 0;

        if (state.moving) {
            const step = speed * dt;
            const btn = this.UI_BTN_TEST;
            const maxX = Math.max(0, this.width - (btn ? btn.width : 0));
            const maxY = Math.max(0, this.height - (btn ? btn.height : 0));
            state.x = Math.round(Math.min(maxX, Math.max(0, state.x + Math.cos(state.heading) * step)));
            state.y = Math.round(Math.min(maxY, Math.max(0, state.y + Math.sin(state.heading) * step)));
        }
    }

    /**
     * @method syncSelfView
     * @description 把本地状态刷到按钮上
     * @private
     */
    private syncSelfView(): void {
        if (!this.UI_BTN_TEST) {
            return;
        }
        this.UI_BTN_TEST.setPosition(this._self.x, this._self.y);
        this.UI_BTN_TEST.rotation = this._self.heading * 180 / Math.PI;
        this.updateText();
    }

    /**
     * @method updateText
     * @description 显示本地与远端坐标/朝向
     * @private
     */
    private updateText(): void {
        if (!this.UI_BTN_TEST || !this.UI_BTN_TEST.UI_TXT_POS) {
            return;
        }
        const deg = Math.round(this._self.heading * 180 / Math.PI);
        const rdeg = Math.round(this._other.heading * 180 / Math.PI);
        this.UI_BTN_TEST.UI_TXT_POS.text =
            `L(${this._self.x},${this._self.y})H${deg} R(${this._other.x},${this._other.y})H${rdeg}`;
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
