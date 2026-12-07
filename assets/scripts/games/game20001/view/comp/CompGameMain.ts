/**
 * @file CompGameMain.ts
 * @description 坦克大战 20001 主界面组件：UI_BTN_TEST 拖拽 + 坐标显示
 * @category 游戏 20001 / 组件
 *
 * 分层与大厅一致：
 *   GameView      —— 包加载 / 视图创建销毁
 *   CompGameMain  —— 继承 FGUI 生成的 FGUICompGameMain，负责控件交互
 */

import * as fgui from "fairygui-cc";
import FGUICompGameMain from "@fgui/game20001/FGUICompGameMain";
import { ViewClass } from "@frameworks/Framework";
import { Logger } from "@frameworks/utils/Utils";

/**
 * @class CompGameMain
 * @description 游戏主界面组件
 */
@ViewClass()
export class CompGameMain extends FGUICompGameMain {
    /**
     * @method register
     * @description 把 FGUI 的 CompGameMain 注册成这个子类，createObject 前调用
     */
    public static register(): void {
        fgui.UIObjectFactory.setExtension(CompGameMain.URL, CompGameMain);
    }

    /** 本地坐标（FGUI 坐标系：左上原点、y 向下） */
    private _localX = 0;
    private _localY = 0;

    private _dragging = false;
    private _startTouchX = 0;
    private _startTouchY = 0;
    private _startObjX = 0;
    private _startObjY = 0;

    /**
     * @method onConstruct
     * @description 构造完成：注册拖拽事件并初始化坐标文本
     */
    protected onConstruct(): void {
        super.onConstruct();
        this.initDrag();
    }

    /**
     * @method initDrag
     * @description 绑定 UI_BTN_TEST 的触摸事件
     * @private
     */
    private initDrag(): void {
        if (!this.UI_BTN_TEST) {
            Logger.error("CompGameMain: UI_BTN_TEST 未绑定");
            return;
        }
        this.UI_BTN_TEST.on(fgui.Event.TOUCH_BEGIN, this.onTouchBegin, this);
        this.UI_BTN_TEST.on(fgui.Event.TOUCH_MOVE, this.onTouchMove, this);
        this.UI_BTN_TEST.on(fgui.Event.TOUCH_END, this.onTouchEnd, this);

        this._localX = Math.round(this.UI_BTN_TEST.x);
        this._localY = Math.round(this.UI_BTN_TEST.y);
        this.updateText();
        Logger.log("CompGameMain init, btn pos=", this._localX, this._localY);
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
        if (this.UI_BTN_TEST && this.UI_BTN_TEST.UI_TXT_POS) {
            this.UI_BTN_TEST.UI_TXT_POS.text = `L(${this._localX},${this._localY})`;
        }
    }

    /**
     * @method appendRemote
     * @description 显示远端玩家坐标
     */
    public appendRemote(seat: number, x: number, y: number): void {
        if (this.UI_BTN_TEST && this.UI_BTN_TEST.UI_TXT_POS) {
            this.UI_BTN_TEST.UI_TXT_POS.text = `L(${this._localX},${this._localY}) R${seat}(${x},${y})`;
        }
    }

    /** 当前本地坐标（用于帧同步上报） */
    public get localPos(): { x: number; y: number } {
        return { x: Math.max(0, this._localX), y: Math.max(0, this._localY) };
    }

    /** 关闭按钮 */
    onBtnClose(): void {
        Logger.log("CompGameMain onBtnClose");
    }

    /** 测试按钮点击（拖拽后仍可能触发，先留空） */
    onBtnTest(): void {
        Logger.log("CompGameMain onBtnTest");
    }
}

// 与大厅一致：模块加载时就把子类注册到 FGUI
fgui.UIObjectFactory.setExtension(CompGameMain.URL, CompGameMain);

