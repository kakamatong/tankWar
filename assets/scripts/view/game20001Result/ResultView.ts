/**
 * @file ResultView.ts
 * @description 坦克大战结算视图：展示胜利/失败、对局时间与按队伍分组的结算数据
 * @category 游戏 20001 / 结算
 */

import FGUIResultView from "@fgui/game20001Result/FGUIResultView";
import * as fgui from "fairygui-cc";
import { PackageLoad, ViewClass } from "@frameworks/Framework";
import { FGUI_PACKAGE } from "@datacenter/PackageConfig";

/**
 * @class ResultView
 * @description 坦克大战结算视图
 * @category 游戏 20001 / 结算
 */
@ViewClass()
@PackageLoad([FGUI_PACKAGE.COMMON, FGUI_PACKAGE.GAME_20001_RESULT])
export class ResultView extends FGUIResultView {
    /**
     * @method show
     * @description 显示结算视图
     * @param data 服务端 battleResult 数据
     */
    show(data?: any): void {
        this.UI_COMP_MAIN.show(data);
    }
}
fgui.UIObjectFactory.setExtension(ResultView.URL, ResultView);
