/**
 * @file MatchView.ts
 * @description 匹配视图：处理游戏匹配流程
 * @category 匹配视图
 */

import FGUIMatchView from "@fgui/match/FGUIMatchView";
import * as fgui from "fairygui-cc";
import { ViewClass } from "@frameworks/Framework";

/**
 * @class MatchView
 * @description 匹配视图，处理游戏匹配流程
 * @category 匹配视图
 */
@ViewClass()
export class MatchView extends FGUIMatchView {
    /**
     * @method show
     * @description 显示匹配视图
     * @param data 视图数据
     */
    show(data?: any): void {
        this.UI_COMP_MAIN.show(data);
    }
}
fgui.UIObjectFactory.setExtension(MatchView.URL, MatchView);
