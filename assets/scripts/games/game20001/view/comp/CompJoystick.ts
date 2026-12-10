/**
 * @file CompJoystick.ts
 * @description 虚拟摇杆组件：大圆盘 + 内圆盘 360° 拖拽，输出方向与强度
 * @category 游戏 20001 / 组件
 *
 * FGUI 结构（comp/CompJoystick.xml）：
 *   UI_IMG_JOY_BASE  大圆盘
 *   UI_IMG_JOY_STICK 中间小圆盘
 *   UI_IMG_JOY_AREA  透明触摸区（比底盘大一圈）
 */

import * as fgui from "fairygui-cc";
import FGUICompJoystick from "@fgui/game20001/FGUICompJoystick";
import { ViewClass } from "@frameworks/Framework";
import { Logger } from "@frameworks/utils/Utils";

/** 死区：低于这个比例不输出移动，防手抖 */
const DEAD_ZONE = 0.12;
/** 响应曲线指数：越大低速越细腻 */
const RESPONSE_POW = 1.4;

/**
 * @class CompJoystick
 * @description 摇杆组件，只负责把触摸换算成 (angle, magnitude)
 */
@ViewClass()
export class CompJoystick extends FGUICompJoystick {
    /** 底盘圆心（组件局部坐标） */
    private _centerX = 0;
    private _centerY = 0;
    /** 内盘可移动的最大半径 */
    private _maxRadius = 0;

    /** 当前方向（弧度，屏幕坐标 y 向下） */
    private _angle = 0;
    /** 当前强度 0~1（带死区与曲线） */
    private _magnitude = 0;
    /** 原始推杆比例 0~1（未做死区/曲线），用于速度分段 */
    private _ratio = 0;
    private _active = false;
    /** 当前控制摇杆的手指 id（多点触控：只跟随第一根按下的手指） */
    private _touchId: number | null = null;

    /**
     * @method onConstruct
     * @description 绑定触摸并初始化圆心
     */
    protected onConstruct(): void {
        super.onConstruct();
        this.initJoystick();
    }

    /**
     * @method initJoystick
     * @description 计算圆心/半径，绑定 UI_IMG_JOY_AREA 的触摸
     * @private
     */
    private initJoystick(): void {
        const base = this.UI_IMG_JOY_BASE;
        const stick = this.UI_IMG_JOY_STICK;
        if (!base || !stick || !this.UI_IMG_JOY_AREA) {
            Logger.error("CompJoystick: 控件未绑定完整");
            return;
        }

        this._centerX = base.x + base.width / 2;
        this._centerY = base.y + base.height / 2;
        this._maxRadius = Math.max(0, base.width / 2 - stick.width / 2);
        if (this._maxRadius <= 0) {
            Logger.error("CompJoystick: 底盘/内盘尺寸异常，maxRadius=", this._maxRadius);
            return;
        }

        this.resetStick();

        this.UI_IMG_JOY_AREA.on(fgui.Event.TOUCH_BEGIN, this.onTouchBegin, this);
        this.UI_IMG_JOY_AREA.on(fgui.Event.TOUCH_MOVE, this.onTouchMove, this);
        this.UI_IMG_JOY_AREA.on(fgui.Event.TOUCH_END, this.onTouchEnd, this);

        Logger.log("CompJoystick init, center=", this._centerX, this._centerY, "r=", this._maxRadius);
    }

    /**
     * @method onTouchBegin
     * @description 按下即吸附到触点方向
     */
    private onTouchBegin(evt: any): void {
        const id = this.touchIdOf(evt);
        Logger.warn("[dbg] joy begin id=", id, "active=", this._active, "own=", this._touchId);
        // 已经有一根手指在控制摇杆时，忽略其它手指（开火键会同时按下另一根手指）
        if (this._active && id !== null && id !== this._touchId) {
            return;
        }
        this._touchId = id;
        this._active = true;
        evt && evt.captureTouch && evt.captureTouch();
        this.updateByTouch(evt);
    }

    /**
     * @method onTouchMove
     * @description 拖动更新方向与强度
     */
    private onTouchMove(evt: any): void {
        if (!this._active) {
            return;
        }
        // 只跟自己的手指，忽略其它触点
        const id = this.touchIdOf(evt);
        if (this._touchId !== null && id !== null && id !== this._touchId) {
            return;
        }
        this.updateByTouch(evt);
    }

    /**
     * @method onTouchEnd
     * @description 松手归中
     */
    private onTouchEnd(evt: any): void {
        // 别的手指抬起不能把摇杆归中
        const id = this.touchIdOf(evt);
        Logger.warn("[dbg] joy end id=", id, "own=", this._touchId);
        if (this._touchId !== null && id !== null && id !== this._touchId) {
            return;
        }
        this._active = false;
        this._touchId = null;
        this.resetStick();
    }

    /**
     * @method touchIdOf
     * @description 取 FGUI 事件里的触点 id；拿不到时返回 null（按单点处理）
     */
    private touchIdOf(evt: any): number | null {
        return evt && typeof evt.touchId === "number" ? evt.touchId : null;
    }

    /**
     * @method updateByTouch
     * @description 根据触摸位置更新内盘与输出
     * @private
     */
    private updateByTouch(evt: any): void {
        const pos = evt && evt.pos;
        if (!pos) {
            return;
        }
        // 触摸点是全局坐标，换算到组件局部
        const local = this.globalToLocal(pos.x, pos.y);
        let dx = local.x - this._centerX;
        let dy = local.y - this._centerY;

        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > 0.001 && this._maxRadius > 0) {
            const limit = Math.min(dist, this._maxRadius);
            const nx = (dx / dist) * limit;
            const ny = (dy / dist) * limit;

            this.UI_IMG_JOY_STICK.setPosition(
                Math.round(this._centerX + nx - this.UI_IMG_JOY_STICK.width / 2),
                Math.round(this._centerY + ny - this.UI_IMG_JOY_STICK.height / 2),
            );

            this._angle = Math.atan2(dy, dx);
            const raw = limit / this._maxRadius;
            this._ratio = raw;
            if (raw <= DEAD_ZONE) {
                this._magnitude = 0;
            } else {
                const normalized = (raw - DEAD_ZONE) / (1 - DEAD_ZONE);
                this._magnitude = Math.pow(normalized, RESPONSE_POW);
            }
        } else {
            this._magnitude = 0;
            this._ratio = 0;
        }
    }

    /**
     * @method resetStick
     * @description 内盘归中、输出清零
     * @private
     */
    private resetStick(): void {
        const stick = this.UI_IMG_JOY_STICK;
        if (stick) {
            stick.setPosition(
                Math.round(this._centerX - stick.width / 2),
                Math.round(this._centerY - stick.height / 2),
            );
        }
        this._angle = 0;
        this._magnitude = 0;
        this._ratio = 0;
    }

    /**
     * @method register
     * @description 注册到 FGUI（createObject 前调用）
     */
    public static register(): void {
        fgui.UIObjectFactory.setExtension(CompJoystick.URL, CompJoystick);
    }

    /** 方向（弧度） */
    public get angle(): number {
        return this._angle;
    }

    /** 强度 0~1（死区+曲线） */
    public get magnitude(): number {
        return this._magnitude;
    }

    /** 原始推杆比例 0~1：0.5 以下只转向，0.5~1 才给速度 */
    public get ratio(): number {
        return this._ratio;
    }

    /** 是否正在操作 */
    public get isActive(): boolean {
        return this._active;
    }

    /**
     * @method aimValue
     * @description 打包成 16 位：高 8 位角度，低 8 位强度
     */
    public get aimValue(): number {
        // 上报原始比例，服务端才能按 0.5 阈值区分“只转向”和“转向+前进”
        const angle8 = this._ratio > 0
            ? Math.round((this._angle + Math.PI) / (Math.PI * 2) * 255) & 0xff
            : 0;
        const ratio8 = Math.round(this._ratio * 255) & 0xff;
        return (angle8 << 8) | ratio8;
    }
}

// 覆盖 FGUI 生成类的注册
fgui.UIObjectFactory.setExtension(CompJoystick.URL, CompJoystick);
