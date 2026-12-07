/**
 * @file GameView.ts
 * @description 坦克大战 20001 游戏视图：继承 FGUI 生成的 FGUIGameView
 * @category 游戏 20001 / 视图
 *
 * 创建/销毁/单例都由基类负责，这里只补游戏需要的接口。
 */

import * as fgui from "fairygui-cc";
import FGUIGameView from "@fgui/game20001/FGUIGameView";
import { ViewClass } from "@frameworks/Framework";
import { CompGameMain } from "./comp/CompGameMain";

/**
 * @class GameView
 * @description 游戏根视图（UI_COMP_MAIN = CompGameMain）
 */
@ViewClass()
export class GameView extends FGUIGameView {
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
}

// 子类覆盖生成类的注册；同时确保 CompGameMain 先完成注册
CompGameMain.register();
fgui.UIObjectFactory.setExtension(GameView.URL, GameView);
