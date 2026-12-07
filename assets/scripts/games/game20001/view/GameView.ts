/**
 * @file GameView.ts
 * @description 坦克大战 20001 游戏视图：加载 FGUI GameView 包、创建根视图
 * @category 游戏 20001 / 视图
 *
 * 分层与大厅保持一致：
 *   GameView      —— 包加载 / 视图创建 / 销毁（本文件）
 *   CompGameMain  —— 界面控件绑定与交互（view/comp/CompGameMain.ts）
 */

import * as fgui from "fairygui-cc";
import { PackageManager } from "@frameworks/PackageManager";
import { Logger } from "@frameworks/utils/Utils";
import { CompGameMain } from "./comp/CompGameMain";

/** FGUI 包名 */
const PACKAGE_NAME = "game20001";
/** 视图组件名 */
const VIEW_NAME = "GameView";

/**
 * @class GameView
 * @description 游戏根视图，负责 FGUI 对象的创建与销毁
 */
export class GameView {
    private static _instance: GameView | null = null;

    /** 根组件 */
    public view: fgui.GComponent;
    /** 主界面组件 */
    public compGameMain: CompGameMain | null = null;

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
        instance.initComp();
        GameView._instance = instance;
        return instance;
    }

    /** 单例 */
    public static get instance(): GameView | null {
        return GameView._instance;
    }

    /**
     * @method initComp
     * @description 取主界面组件并绑定控件
     * @private
     */
    private initComp(): void {
        const child = this.view.getChild("n0");
        if (!(child instanceof CompGameMain)) {
            // 没有实例化成 CompGameMain，通常是 ui:// URL 和 FGUI 包不一致
            Logger.error("GameView: n0 不是 CompGameMain，检查 setExtension 的 ui:// 地址");
            return;
        }
        this.compGameMain = child;
        child.bind();
    }

    /** 当前本地坐标（用于帧同步上报） */
    public get localPos(): { x: number; y: number } {
        return this.compGameMain ? this.compGameMain.localPos : { x: 0, y: 0 };
    }

    /**
     * @method appendRemote
     * @description 显示远端玩家坐标
     */
    public appendRemote(seat: number, x: number, y: number): void {
        this.compGameMain && this.compGameMain.appendRemote(seat, x, y);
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
