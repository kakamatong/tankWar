/**
 * @file TotalResultView.ts
 * @description 坦克大战好友房大结算视图：展示统一玩家列表、每队总胜场与最终获胜队伍
 * @category 游戏 20001 / 大结算
 */

import "./comp/CompTotalResultMain";
import FGUITotalResultView from "@fgui/game20001Result/FGUITotalResultView";
import * as fgui from "fairygui-cc";
import { PackageLoad, ViewClass } from "@frameworks/Framework";
import { FGUI_PACKAGE } from "@datacenter/PackageConfig";
import { CompTotalResultMain } from "./comp/CompTotalResultMain";

/**
 * @class TotalResultView
 * @description 好友房大结算视图
 * @category 游戏 20001 / 大结算
 */
@ViewClass()
@PackageLoad([FGUI_PACKAGE.COMMON, FGUI_PACKAGE.GAME_20001_RESULT])
export class TotalResultView extends FGUITotalResultView {
    /**
     * @method show
     * @description 显示大结算视图
     * @param data 服务端 totalResult 大结算数据
     */
    show(data?: any): void {
        const main = this.UI_COMP_MAIN as unknown as CompTotalResultMain;
        main?.show(data);
    }
}
fgui.UIObjectFactory.setExtension(TotalResultView.URL, TotalResultView);
