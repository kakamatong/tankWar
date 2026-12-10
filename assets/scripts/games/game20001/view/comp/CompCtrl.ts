/**
 * @file CompCtrl.ts
 * @description 坦克大战操作组件：摇杆 + 前进/后退挡位
 * @category 游戏 20001 / 组件
 *
 * FGUI 结构（comp/CompCtrl.xml）：
 *   UI_COMP_JOYSTICK  摇杆
 *   UI_BTN_GEAR       挡位按钮（未选中=前进，选中=后退）
 */

import * as fgui from "fairygui-cc";
import FGUICompCtrl from "@fgui/game20001/FGUICompCtrl";
import { ViewClass } from "@frameworks/Framework";
import { Logger } from "@frameworks/utils/Utils";
import "./CompJoystick";
import { CompJoystick } from "./CompJoystick";

/**
 * @class CompCtrl
 * @description 操作组件：把摇杆与挡位整理成控制输入
 */
@ViewClass()
export class CompCtrl extends FGUICompCtrl {
    /** 是否后退挡（默认前进） */
    private _reverse = false;
    /** 开火键是否按住（按住连发） */
    private _fireHeld = false;
    /** 按住开火键的手指 id（配合多点触控：摇杆用另一根手指） */
    private _fireTouchId: number | null = null;

    /** 摇杆（运行时是 CompJoystick 子类） */
    private get joystick(): CompJoystick | null {
        return (this.UI_COMP_JOYSTICK as unknown as CompJoystick) || null;
    }

    /**
     * @method onConstruct
     * @description 初始化挡位按钮
     */
    protected onConstruct(): void {
        super.onConstruct();
        this._reverse = false;
        this._fireHeld = false;
        this._fireTouchId = null;
        this.syncGear();

        // 开火是“按住连发”，不能只监听 click
        this.UI_BTN_FIRE.on(fgui.Event.TOUCH_BEGIN, this.onFireTouchBegin, this);
        this.UI_BTN_FIRE.on(fgui.Event.TOUCH_END, this.onFireTouchEnd, this);

        Logger.log("CompCtrl init");
    }

    /**
     * @method onBtnGear
     * @description 挡位按钮点击：切换前进/后退
     */
    onBtnGear(): void {
        // 自己维护挡位，保证随时可来回切换（不依赖 CheckBox 的选中行为）
        this._reverse = !this._reverse;
        this.syncGear();
    }

    /**
     * @method syncGearTitle
     * @description 按 selected 状态同步按钮标题
     * @private
     */
    private syncGear(): void {
        if (!this.UI_BTN_GEAR) {
            return;
        }
        this.UI_BTN_GEAR.selected = this._reverse;
        this.UI_BTN_GEAR.title = this._reverse ? "后退" : "前进";
    }

    /** 摇杆方向（弧度），无输入时为 0 */
    public get steerAngle(): number {
        return this.joystick ? this.joystick.angle : 0;
    }

    /** 推杆比例 0~1 */
    public get throttle(): number {
        return this.joystick ? this.joystick.ratio : 0;
    }

    /** 挡位：1 前进，-1 后退 */
    public get gear(): number {
        return this._reverse ? -1 : 1;
    }

    /** 开火键是否按住 */
    public get fireHeld(): boolean {
        return this._fireHeld;
    }

    /**
     * @method onFireTouchBegin
     * @description 开火键按下：置为按住状态
     * @param {any} evt - FGUI 触摸事件
     * @private
     */
    private onFireTouchBegin(evt: any): void {
        Logger.warn("[dbg] fire begin id=", evt && evt.touchId, "held=", this._fireHeld);
        // 已经有一根手指按住开火，忽略其它触点
        if (this._fireHeld) {
            return;
        }
        this._fireHeld = true;
        this._fireTouchId = evt && typeof evt.touchId === "number" ? evt.touchId : null;
        evt && evt.captureTouch && evt.captureTouch();
    }

    /**
     * @method onFireTouchEnd
     * @description 开火键松开/移出：停止开火
     * @private
     */
    private onFireTouchEnd(evt: any): void {
        Logger.warn("[dbg] fire end id=", evt && evt.touchId, "held=", this._fireHeld);
        // 只有按住开火的那根手指抬起才停火，摇杆手指抬起不影响
        const id = evt && typeof evt.touchId === "number" ? evt.touchId : null;
        if (this._fireTouchId !== null && id !== null && id !== this._fireTouchId) {
            return;
        }
        this._fireHeld = false;
        this._fireTouchId = null;
    }

    /** 打包给服务端的 aim：高 8 位角度，低 8 位比例 */
    public get aimValue(): number {
        const joy = this.joystick;
        return joy ? joy.aimValue : 0;
    }
}

// 覆盖 FGUI 生成类的注册
fgui.UIObjectFactory.setExtension(CompCtrl.URL, CompCtrl);
