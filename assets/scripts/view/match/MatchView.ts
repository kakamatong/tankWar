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
export class MatchView extends FGUIMatchView {}
fgui.UIObjectFactory.setExtension(MatchView.URL, MatchView);
