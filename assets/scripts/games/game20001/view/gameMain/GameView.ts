/**
 * @file GameView.ts
 * @description 坦克大战 20001 游戏视图入口：加载主界面业务扩展后创建界面
 * @category 游戏 20001 / 视图
 *
 * 与 24 点一致：
 *   GameView      —— 只做包加载与视图注册
 *   CompGameMain  —— 全部界面业务逻辑
 */

import "@game20001/view/gameMain/comp/CompGameMain";
import FGUIGameView from "@fgui/game20001/FGUIGameView";
import { PackageLoad, ViewClass } from "@frameworks/Framework";
import * as fgui from "fairygui-cc";
import { FGUI_PACKAGE } from "@datacenter/PackageConfig";

/**
 * 游戏视图 - 只负责背景与包加载
 */
@ViewClass()
@PackageLoad([FGUI_PACKAGE.GAME_20001, FGUI_PACKAGE.COMMON, FGUI_PACKAGE.TANK])
export class GameView extends FGUIGameView {}

fgui.UIObjectFactory.setExtension(GameView.URL, GameView);
