/**
 * @file GameView.ts
 * @description 坦克大战 20001 游戏视图：加载 FGUI GameView，处理 UI_BTN_TEST 拖拽
 * @category 游戏 20001 / 视图
 *
 * 结构（FGUIProject/assets/game20001）：
 *   GameView -> n0(CompGameMain) -> UI_BTN_TEST(CompBtnTest) -> UI_TXT_POS
 *
 * 坐标说明：
 *   拖拽使用 FGUI 自身坐标（左上原点、y 向下），UI_TXT_POS 打印的就是这个值，
 *   INPUT/FRAME 上报同样是 FGUI 坐标，方便和服务端 entries 对照。
 */

import * as fgui from "fairygui-cc";
import { PackageManager } from "@frameworks/PackageManager";
import { Logger } from "@frameworks/utils/Utils";

/** FGUI 包名 */
const PACKAGE_NAME = "game20001";
/** 视图组件名 */
const VIEW_NAME = "GameView";

/**
 * @class GameView
 * @description 游戏主视图，负责创建 FGUI 对象、绑定拖拽与坐标显示
 */
export class GameView {
    private static _instance: GameView | null = null;

    /** 根组件 */
    public view: fgui.GComponent;
    /** 可拖拽按钮 */
    public btnTest: fgui.GObject;
    /** 坐标文本 */
    public txtPos: fgui.GTextField;

    /** 本地坐标（FGUI 坐标系） */
    private _localX = 0;
    private _localY = 0;

    /** 拖拽起点 */
    private _dragging = false;
    /** 按下时的 UI 坐标 */
    private _startTouchX = 0;
    private _startTouchY = 0;
    /** 按下时的 FGUI 坐标 */
    private _startObjX = 0;
    private _startObjY = 0;

    private constructor(view: fgui.GComponent) {
        this.view = view;
    }

    /**
     * @method show
     * @description 加载包并创建游戏视图
     * @returns {Promise<GameView | null>}
     */
    public static async show(): Promise<GameView | null> {
        if (GameView._instance) {
            return GameView._instance;
        }
        if (!PackageManager.instance.hasPackage("fgui", PACKAGE_NAME)) {
            try {
                await PackageManager.instance.loadPackage("fgui", PACKAGE_NAME);
            } catch (error) {
                Logger.error("GameView loadPackage error", error);
                return null;
            }
        }

        const view = fgui.UIPackage.createObject(PACKAGE_NAME, VIEW_NAME) as fgui.GComponent;
        if (!view) {
            Logger.error("GameView createObject failed");
            return null;
        }
        view.makeFullScreen();
        fgui.GRoot.inst.addChild(view);

        const instance = new GameView(view);
        instance.initUI();
        GameView._instance = instance;
        return instance;
    }

    /** 单例 */
    public static get instance(): GameView | null {
        return GameView._instance;
    }

    /**
     * @method initUI
     * @description 取按钮与文本，绑定拖拽事件
     * @private
     */
    private initUI(): void {
        const main = this.view.getChild("n0") as fgui.GComponent;
        if (!main) {
            Logger.error("GameView: 找不到 n0(CompGameMain)");
            return;
        }
        this.btnTest = main.getChild("UI_BTN_TEST");
        if (!this.btnTest) {
            Logger.error("GameView: 找不到 UI_BTN_TEST");
            return;
        }
        this.txtPos = this.btnTest.getChild("UI_TXT_POS") as fgui.GTextField;

        // FGUI 的触摸事件：TOUCH_BEGIN / TOUCH_MOVE / TOUCH_END
        this.btnTest.on(fgui.Event.TOUCH_BEGIN, this.onTouchBegin, this);
        this.btnTest.on(fgui.Event.TOUCH_MOVE, this.onTouchMove, this);
        this.btnTest.on(fgui.Event.TOUCH_END, this.onTouchEnd, this);

        this._localX = Math.round(this.btnTest.x);
        this._localY = Math.round(this.btnTest.y);
        this.updateText();
        Logger.log("GameView init, btn pos=", this._localX, this._localY);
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
     * @description 开始拖拽，记录起点
     */
    private onTouchBegin(evt: any): void {
        const p = this.getTouchUIPos(evt);
        if (!p) {
            return;
        }
        this._dragging = true;
        this._startTouchX = p.x;
        this._startTouchY = p.y;
        this._startObjX = this.btnTest.x;
        this._startObjY = this.btnTest.y;
    }

    /**
     * @method onTouchMove
     * @description 跟随手指移动；UI 的 y 向上、FGUI 的 y 向下，所以 y 取反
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
        this.btnTest.setXY(Math.round(x), Math.round(y));

        this._localX = Math.round(x);
        this._localY = Math.round(y);
        this.updateText();
    }

    /**
     * @method getRootScale
     * @description 取 GRoot 的缩放，用于把屏幕像素换算成 FGUI 单位
     * @private
     */
    private getRootScale(): number {
        const root: any = fgui.GRoot.inst;
        const sx = root && root.scaleX ? root.scaleX : 1;
        return sx || 1;
    }

    /**
     * @method onTouchEnd
     * @description 结束拖拽
     */
    private onTouchEnd(): void {
        this._dragging = false;
        Logger.log("GameView drag end", this._localX, this._localY);
    }

    /**
     * @method updateText
     * @description 刷新坐标文本
     */
    private updateText(): void {
        if (this.txtPos) {
            this.txtPos.text = `L(${this._localX},${this._localY})`;
        }
    }

    /**
     * @method appendRemote
     * @description 显示远端玩家坐标，便于对照
     */
    public appendRemote(seat: number, x: number, y: number): void {
        if (this.txtPos) {
            this.txtPos.text = `L(${this._localX},${this._localY}) R${seat}(${x},${y})`;
        }
    }

    /** 当前本地坐标（FGUI 坐标，用于帧同步上报） */
    public get localPos(): { x: number; y: number } {
        return { x: Math.max(0, this._localX), y: Math.max(0, this._localY) };
    }

    /** 销毁视图 */
    public static close(): void {
        if (!GameView._instance) {
            return;
        }
        GameView._instance.view.dispose();
        GameView._instance = null;
    }
}
