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
        this.syncGear();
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

    /** 打包给服务端的 aim：高 8 位角度，低 8 位比例 */
    public get aimValue(): number {
        const joy = this.joystick;
        return joy ? joy.aimValue : 0;
    }
}

// 覆盖 FGUI 生成类的注册
fgui.UIObjectFactory.setExtension(CompCtrl.URL, CompCtrl);
