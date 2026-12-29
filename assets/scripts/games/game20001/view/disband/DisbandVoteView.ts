/**
 * @file DisbandVoteView.ts
 * @description 好友房解散投票视图：独立 View，承载 CompDisband 主组件
 * @category 游戏 20001 / 投票解散
 */

import "./comp/CompDisband";
import FGUIDisbandVoteView from "@fgui/game20001/FGUIDisbandVoteView";
import * as fgui from "fairygui-cc";
import { PackageLoad, ViewClass } from "@frameworks/Framework";
import { FGUI_PACKAGE } from "@datacenter/PackageConfig";
import { CompDisband } from "./comp/CompDisband";

/**
 * @class DisbandVoteView
 * @description 私人房解散投票弹窗视图
 * @category 游戏 20001 / 投票解散
 */
@ViewClass()
@PackageLoad([FGUI_PACKAGE.COMMON, FGUI_PACKAGE.GAME_20001])
export class DisbandVoteView extends FGUIDisbandVoteView {
    /**
     * @method show
     * @description 显示投票解散界面
     * @param data 服务端 voteDisbandStart 数据
     */
    show(data?: any): void {
        const main = this.UI_COMP_MAIN as unknown as CompDisband;
        main?.show(data);
    }

    /**
     * @method updateVote
     * @description 更新投票状态
     * @param data 服务端 voteDisbandUpdate 数据
     */
    public static updateVote(data: any): void {
        const view = FGUIDisbandVoteView.instance as unknown as DisbandVoteView | null;
        const main = view?.UI_COMP_MAIN as unknown as CompDisband | undefined;
        main?.updateVote(data);
    }

    /**
     * @method showVoteResult
     * @description 处理投票解散结果
     * @param data 服务端 voteDisbandResult 数据
     */
    public static showVoteResult(data: any): void {
        const view = FGUIDisbandVoteView.instance as unknown as DisbandVoteView | null;
        const main = view?.UI_COMP_MAIN as unknown as CompDisband | undefined;
        main?.showResult(data);
    }
}
fgui.UIObjectFactory.setExtension(DisbandVoteView.URL, DisbandVoteView);
