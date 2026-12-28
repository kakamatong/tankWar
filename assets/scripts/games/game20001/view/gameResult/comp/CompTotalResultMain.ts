/**
 * @file CompTotalResultMain.ts
 * @description 大结算主组件：获胜队伍、每队总胜场列表、统一玩家列表
 * @category 游戏 20001 / 大结算
 */

import FGUICompTotalResultMain from "@fgui/game20001Result/FGUICompTotalResultMain";
import * as fgui from "fairygui-cc";
import { ChangeScene, ViewClass } from "@frameworks/Framework";
import { Logger } from "@frameworks/utils/Utils";
import { TotalresultRequest, TotalResultPlayer, TotalResultTeam } from "../../../../../../types/protocol/game20001/s2c";
import { ResultView } from "../ResultView";
import { TotalResultView } from "../TotalResultView";
import { CompPlayerItem } from "./CompPlayerItem";
import { CompTeamInfo } from "./CompTeamInfo";
import { CompWinTeam } from "./CompWinTeam";

/**
 * @class CompTotalResultMain
 * @description 好友房整轮大结算主面板
 * @category 游戏 20001 / 大结算
 */
@ViewClass()
export class CompTotalResultMain extends FGUICompTotalResultMain {
    private _teamResults: TotalResultTeam[] = [];
    private _players: TotalResultPlayer[] = [];
    private _winTeam = -1;

    protected onConstruct(): void {
        super.onConstruct();
        this.UI_LIST_TEAMS.itemRenderer = this.renderTeam.bind(this);
        this.UI_LIST_PLAYERS.itemRenderer = this.renderPlayer.bind(this);
    }

    /**
     * @method show
     * @description 应用服务端大结算数据并刷新面板
     * @param data 大结算数据
     */
    show(data?: any): void {
        const result = (data || {}) as TotalresultRequest;
        this._winTeam = Number(result.winTeam ?? -1);
        this._teamResults = (Array.isArray(result.teamResults) ? result.teamResults : [])
            .slice()
            .sort((a, b) => (a.team || 0) - (b.team || 0));
        this._players = (Array.isArray(result.players) ? result.players : [])
            .slice()
            .sort((a, b) => (a.rank || 0) - (b.rank || 0) || (a.seat || 0) - (b.seat || 0));

        const hasWinner = Number.isFinite(this._winTeam) && this._winTeam >= 0;
        this.UI_COMP_WIN_TEAM.visible = hasWinner;
        if (hasWinner) {
            (this.UI_COMP_WIN_TEAM as unknown as CompWinTeam).setData(this._winTeam);
        }

        this.UI_LIST_TEAMS.numItems = 0;
        this.UI_LIST_TEAMS.numItems = this._teamResults.length;
        this.UI_LIST_PLAYERS.numItems = 0;
        this.UI_LIST_PLAYERS.numItems = this._players.length;
        Logger.log(
            "CompTotalResultMain: 大结算",
            "winTeam=",
            this._winTeam,
            "teams=",
            this._teamResults.length,
            "players=",
            this._players.length
        );
    }

    /**
     * @method renderTeam
     * @description 渲染队伍总胜场卡片
     * @param index 列表下标
     * @param item 列表项
     */
    private renderTeam(index: number, item: fgui.GObject): void {
        const data = this._teamResults[index];
        const row = item as unknown as CompTeamInfo;
        row?.setData(data, !!data && data.team === this._winTeam);
    }

    /**
     * @method renderPlayer
     * @description 渲染统一玩家列表行
     * @param index 列表下标
     * @param item 列表项
     */
    private renderPlayer(index: number, item: fgui.GObject): void {
        const data = this._players[index];
        const row = item as unknown as CompPlayerItem;
        if (data) {
            row?.setData(data);
        }
    }

    /**
     * @method onBtnBack
     * @description 返回大厅
     */
    onBtnBack(): void {
        ResultView.hideView();
        TotalResultView.hideView();
        ChangeScene("LobbyScene");
    }
}
fgui.UIObjectFactory.setExtension(CompTotalResultMain.URL, CompTotalResultMain);
