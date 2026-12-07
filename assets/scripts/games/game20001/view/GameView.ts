/**
 * @file GameView.ts
 * @description 坦克大战 20001 游戏视图：继承 FGUI 生成的 FGUIGameView
 * @category 游戏 20001 / 视图
 *
 * 分层与大厅一致：
 *   FGUIGameView  —— FGUI 生成基类（UI_COMP_MAIN = CompGameMain）
 *   GameView      —— 视图子类，负责创建/销毁与对外接口
 *   CompGameMain  —— 主界面组件，负责控件交互
 */

import * as fgui from "fairygui-cc";
import FGUIGameView from "@fgui/game20001/FGUIGameView";
import { ViewClass } from "@frameworks/Framework";
import { PackageManager } from "@frameworks/PackageManager";
import { Logger } from "@frameworks/utils/Utils";
import { CompGameMain } from "./comp/CompGameMain";

/** FGUI 包名 */
const PACKAGE_NAME = "game20001";
/** 视图组件名 */
const VIEW_NAME = "GameView";

/**
 * @class GameView
 * @description 游戏根视图
 */
@ViewClass()
export class GameView extends FGUIGameView {
    private static _created: GameView | null = null;

    /**
     * @method show
     * @description 加载包并创建游戏视图
     * @returns {Promise<GameView | null>}
     */
    public static async show(): Promise<GameView | null> {
        if (GameView._created) {
            return GameView._created;
        }
        if (!PackageManager.instance.hasPackage("fgui", PACKAGE_NAME)) {
            try {
                await PackageManager.instance.loadPackage("fgui", PACKAGE_NAME);
            } catch (error) {
                Logger.error("GameView loadPackage error", error);
                return null;
            }
        }

        // 先注册子类，保证创建 GameView 时 UI_COMP_MAIN 实例化成 CompGameMain
        CompGameMain.register();

        const view = fgui.UIPackage.createObject(PACKAGE_NAME, VIEW_NAME) as GameView;
        if (!view) {
            Logger.error("GameView createObject failed");
            return null;
        }
        view.makeFullScreen();
        fgui.GRoot.inst.addChild(view);

        GameView._created = view;
        return view;
    }

    /** 当前视图实例 */
    public static get created(): GameView | null {
        return GameView._created;
    }

    /** 主界面组件 */
    public get compGameMain(): CompGameMain {
        return this.UI_COMP_MAIN as unknown as CompGameMain;
    }

    /** 当前本地坐标（用于帧同步上报） */
    public get localPos(): { x: number; y: number } {
        const comp = this.compGameMain;
        return comp ? comp.localPos : { x: 0, y: 0 };
    }

    /**
     * @method appendRemote
     * @description 显示远端玩家坐标
     */
    public appendRemote(seat: number, x: number, y: number): void {
        const comp = this.compGameMain;
        comp && comp.appendRemote(seat, x, y);
    }

    /** 销毁视图 */
    public static close(): void {
        if (!GameView._created) {
            return;
        }
        GameView._created.dispose();
        GameView._created = null;
    }
}

// 与大厅一致：用子类覆盖生成类的注册
fgui.UIObjectFactory.setExtension(GameView.URL, GameView);
