/**
 * @file GameScene.ts
 * @description 坦克大战 20001 游戏场景：只负责场景初始化与显示视图
 * @category 场景
 */

import { _decorator, Component } from "cc";
import * as fgui from "fairygui-cc";
import { GameView } from "@game20001/view/gameMain/GameView";

const { ccclass } = _decorator;

/**
 * @class GameScene
 * @description 游戏场景入口
 */
@ccclass("GameScene")
export class GameScene extends Component {
    start() {
        this.initView();
    }

    /**
     * @method initView
     * @description 初始化 FGUI 根节点并显示游戏视图
     * @private
     */
    private initView(): void {
        fgui.GRoot.create();
        GameView.showView();
    }
}
