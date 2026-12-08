/**
 * @file CompGameMap.ts
 * @description 坦克大战战场组件：坦克位置、朝向、移动与坐标显示
 * @category 游戏 20001 / 组件
 *
 * FGUI 结构（comp/CompGameMap.xml）：
 *   UI_BTN_TEST  坦克（pivot 0.5,0.5，内部有 UI_TXT_POS）
 */

import * as fgui from "fairygui-cc";
import FGUICompGameMap from "@fgui/game20001/FGUICompGameMap";
import { ViewClass } from "@frameworks/Framework";
import { Logger } from "@frameworks/utils/Utils";

/** 最大前进速度（像素/秒） */
const MAX_SPEED = 300;
/** 转向角速度（弧度/秒），约 172°/s */
const TURN_SPEED = 3.0;
/** 推杆比例阈值：低于它只转向不前进 */
const MOVE_THRESHOLD = 0.5;

/**
 * @class CompGameMap
 * @description 战场组件，负责坦克的移动状态
 */
@ViewClass()
export class CompGameMap extends FGUICompGameMap {
    /** 坦克左上角坐标（FGUI 坐标） */
    private _x = 0;
    private _y = 0;
    /** 车头朝向（弧度） */
    private _heading = 0;
    /** 本帧是否在移动 */
    private _moving = false;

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
        this._x = Math.round(this.UI_BTN_TEST.x);
        this._y = Math.round(this.UI_BTN_TEST.y);
        this.updateText();
        Logger.log("CompGameMap init, tank=", this._x, this._y);
    }

    /**
     * @method step
     * @description 按控制输入推进一帧
     * @param {number} steerAngle 摇杆方向（弧度）
     * @param {number} throttle 推杆比例 0~1
     * @param {number} gear 挡位：1 前进，-1 后退
     * @param {number} dt 帧间隔（秒）
     */
    public step(steerAngle: number, throttle: number, gear: number, dt: number): void {
        if (!this.UI_BTN_TEST) {
            return;
        }

        if (throttle <= 0) {
            this._moving = false;
            return;
        }

        // 前进：车头朝摇杆方向；后退：车尾朝摇杆方向（车头朝反方向）
        const targetHeading = gear >= 0 ? steerAngle : steerAngle + Math.PI;

        // 车头朝目标方向转，受最大角速度限制
        let diff = targetHeading - this._heading;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const maxTurn = TURN_SPEED * dt;
        this._heading += Math.max(-maxTurn, Math.min(maxTurn, diff));

        // 超过阈值才给速度；挡位决定前进/后退
        const speed = throttle > MOVE_THRESHOLD
            ? MAX_SPEED * (throttle - MOVE_THRESHOLD) / (1 - MOVE_THRESHOLD) * (gear >= 0 ? 1 : -1)
            : 0;
        this._moving = speed !== 0;

        if (this._moving) {
            const step = speed * dt;
            const maxX = Math.max(0, this.width - this.UI_BTN_TEST.width);
            const maxY = Math.max(0, this.height - this.UI_BTN_TEST.height);
            this._x = Math.round(Math.min(maxX, Math.max(0, this._x + Math.cos(this._heading) * step)));
            this._y = Math.round(Math.min(maxY, Math.max(0, this._y + Math.sin(this._heading) * step)));
            this.UI_BTN_TEST.setPosition(this._x, this._y);
        }

        this.UI_BTN_TEST.rotation = this._heading * 180 / Math.PI;
        this.updateText();
    }

    /**
     * @method applyRemote
     * @description 应用远端玩家的位置与朝向
     */
    public applyRemote(x: number, y: number, heading8: number, moving: boolean): void {
        if (!this.UI_BTN_TEST) {
            return;
        }
        if (moving) {
            this._x = x;
            this._y = y;
            this.UI_BTN_TEST.setPosition(x, y);
        }
        this.UI_BTN_TEST.rotation = heading8 / 255 * 360 - 180;
    }

    /**
     * @method updateText
     * @description 刷新坐标/朝向文本
     * @private
     */
    private updateText(): void {
        if (this.UI_BTN_TEST && this.UI_BTN_TEST.UI_TXT_POS) {
            const deg = Math.round(this._heading * 180 / Math.PI);
            this.UI_BTN_TEST.UI_TXT_POS.text = `L(${this._x},${this._y}) H${deg}`;
        }
    }

    /** 坦克坐标 */
    public get tankX(): number {
        return this._x;
    }

    /** 坦克坐标 */
    public get tankY(): number {
        return this._y;
    }

    /** 车头朝向（弧度） */
    public get heading(): number {
        return this._heading;
    }

    /** 是否在移动 */
    public get moving(): boolean {
        return this._moving;
    }
}

// 覆盖 FGUI 生成类的注册
fgui.UIObjectFactory.setExtension(CompGameMap.URL, CompGameMap);
