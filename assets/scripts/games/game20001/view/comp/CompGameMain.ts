/**
 * @file CompGameMain.ts
 * @description 坦克大战 20001 主界面组件：绑定 UI_BTN_TEST 拖拽、坐标显示
 * @category 游戏 20001 / 组件
 *
 * 对应 FGUI：GameView -> n0(CompGameMain) -> UI_BTN_TEST(CompBtnTest) -> UI_TXT_POS
 *
 * 与大厅一致的分层：
 *   GameView      —— 负责加载包、创建/销毁根视图
 *   CompGameMain  —— 负责界面内的控件绑定与业务交互
 */

import * as fgui from "fairygui-cc";
import { Logger } from "@frameworks/utils/Utils";

/** CompGameMain 在 FGUI 包里的 URL：package id(umj8nnq4) + 组件 id(qpmg1) */
export const COMP_GAME_MAIN_URL = "ui://umj8nnq4qpmg1";

/**
 * @class CompGameMain
 * @description 游戏主界面组件
 */
export class CompGameMain extends fgui.GComponent {
    /** 关闭按钮（暂未接逻辑） */
    public UI_BTN_CLOSE: fgui.GButton;
    /** 可拖拽按钮 */
    public UI_BTN_TEST: fgui.GComponent;
    /** 坐标文本 */
    public UI_TXT_POS: fgui.GTextField;

    /** 本地坐标（FGUI 坐标系：左上原点、y 向下） */
    private _localX = 0;
    private _localY = 0;

    private _dragging = false;
    private _startTouchX = 0;
    private _startTouchY = 0;
    private _startObjX = 0;
    private _startObjY = 0;

    /**
     * @method bind
     * @description 绑定子控件与事件（FGUI 未生成代码，这里手动取子控件）
     */
    public bind(): void {
        this.UI_BTN_CLOSE = this.getChild("UI_BTN_CLOSE") as fgui.GButton;
        this.UI_BTN_TEST = this.getChild("UI_BTN_TEST") as fgui.GComponent;
        if (!this.UI_BTN_TEST) {
            Logger.error("CompGameMain: 找不到 UI_BTN_TEST");
            return;
        }
        this.UI_TXT_POS = this.UI_BTN_TEST.getChild("UI_TXT_POS") as fgui.GTextField;

        this.UI_BTN_TEST.on(fgui.Event.TOUCH_BEGIN, this.onTouchBegin, this);
        this.UI_BTN_TEST.on(fgui.Event.TOUCH_MOVE, this.onTouchMove, this);
        this.UI_BTN_TEST.on(fgui.Event.TOUCH_END, this.onTouchEnd, this);

        this._localX = Math.round(this.UI_BTN_TEST.x);
        this._localY = Math.round(this.UI_BTN_TEST.y);
        this.updateText();
        Logger.log("CompGameMain bind, btn pos=", this._localX, this._localY);
    }

    /**
     * @method getTouchUIPos
     * @description 从 FGUI 事件里取触摸点（UI 坐标）
     * @private
     */
    private getTouchUIPos(evt: any): { x: number; y: number } | null {
        const input = evt && (evt.inputEvent || evt.touch);
        if (input && input.getUILocation) {
            const p = input.getUILocation();
            return { x: p.x, y: p.y };
        }
        return null;
    }

    /**
     * @method onTouchBegin
     * @description 开始拖拽
     */
    private onTouchBegin(evt: any): void {
        const p = this.getTouchUIPos(evt);
        if (!p) {
            return;
        }
        this._dragging = true;
        this._startTouchX = p.x;
        this._startTouchY = p.y;
        this._startObjX = this.UI_BTN_TEST.x;
        this._startObjY = this.UI_BTN_TEST.y;
    }

    /**
     * @method onTouchMove
     * @description 跟随手指移动；UI 的 y 向上，FGUI 的 y 向下，所以 y 取反
     */
    private onTouchMove(evt: any): void {
        if (!this._dragging) {
            return;
        }
        const p = this.getTouchUIPos(evt);
        if (!p) {
            return;
        }
        const scale = this.getRootScale();
        const dx = (p.x - this._startTouchX) / scale;
        const dy = (p.y - this._startTouchY) / scale;

        const x = this._startObjX + dx;
        const y = this._startObjY - dy;
        this.UI_BTN_TEST.setXY(Math.round(x), Math.round(y));

        this._localX = Math.round(x);
        this._localY = Math.round(y);
        this.updateText();
    }

    /**
     * @method getRootScale
     * @description GRoot 缩放，用于把 UI 像素换算成 FGUI 单位
     * @private
     */
    private getRootScale(): number {
        const root: any = fgui.GRoot.inst;
        const sx = root && root.scaleX ? root.scaleX : 1;
        return sx || 1;
    }

    /** 结束拖拽 */
    private onTouchEnd(): void {
        this._dragging = false;
        Logger.log("CompGameMain drag end", this._localX, this._localY);
    }

    /**
     * @method updateText
     * @description 刷新坐标文本
     * @private
     */
    private updateText(): void {
        if (this.UI_TXT_POS) {
            this.UI_TXT_POS.text = `L(${this._localX},${this._localY})`;
        }
    }

    /**
     * @method appendRemote
     * @description 显示远端玩家坐标
     * @param {number} seat 座位
     * @param {number} x 远端 x
     * @param {number} y 远端 y
     */
    public appendRemote(seat: number, x: number, y: number): void {
        if (this.UI_TXT_POS) {
            this.UI_TXT_POS.text = `L(${this._localX},${this._localY}) R${seat}(${x},${y})`;
        }
    }

    /** 当前本地坐标（用于帧同步上报） */
    public get localPos(): { x: number; y: number } {
        return { x: Math.max(0, this._localX), y: Math.max(0, this._localY) };
    }
}

// 注册到 FGUI，createObject 时才会实例化成 CompGameMain
fgui.UIObjectFactory.setExtension(COMP_GAME_MAIN_URL, CompGameMain);
