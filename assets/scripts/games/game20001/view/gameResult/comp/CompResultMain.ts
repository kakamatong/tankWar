/**
 * @file CompResultMain.ts
 * @description 结算主组件：渲染胜负标题、对局时间与胜利/败北两组座位战绩
 * @category 游戏 20001 / 结算
 */

import FGUICompResultMain from "@fgui/game20001Result/FGUICompResultMain";
import FGUICompInfo from "@fgui/game20001Result/FGUICompInfo";
import FGUICompInfoItem from "@fgui/game20001Result/FGUICompInfoItem";
import FGUICompHead from "@fgui/common/FGUICompHead";
import * as fgui from "fairygui-cc";
import { ChangeScene, ViewClass } from "@frameworks/Framework";
import { DataCenter } from "@datacenter/Datacenter";
import { DEFAULT_HEADURL } from "@datacenter/InterfaceConfig";
import { Logger, TruncateString } from "@frameworks/utils/Utils";
import { GamePrivateRoom } from "@modules/GamePrivateRoom";
import { GameSocketManager } from "@frameworks/GameSocketManager";
import { BattleresultRequest, TeamResult, SeatResult } from "../../../../../../types/protocol/game20001/s2c";
import { ResultView } from "../ResultView";

/**
 * @class CompResultMain
 * @description 结算主组件：UI_COMP_WIN 放胜方座位，UI_COMP_LOSE 放败方座位
 * @category 游戏 20001 / 结算
 */
@ViewClass()
export class CompResultMain extends FGUICompResultMain {
    /**
     * @method show
     * @description 应用结算数据并渲染界面
     * @param data 服务端 battleResult 数据
     */
    show(data?: any): void {
        const result = (data || {}) as BattleresultRequest;
        const teams = Array.isArray(result.teams) ? result.teams : [];

        const myTeam = this.findMyTeam(teams);
        const isWin = myTeam != null && myTeam === result.winTeam;
        this.ctrl_result.selectedIndex = isWin ? 0 : 1;
        // 房间模式：0=匹配（返回大厅/再来一局），1=好友房（仅下一局）
        this.ctrl_roommode.selectedIndex = this.isPrivateRoom() ? 1 : 0;
        this.UI_TXT_GAME_TIME.text = `对局时间：${this.formatTime(result.gameTime || 0)}`;

        // 胜方全部座位放 UI_COMP_WIN（红色胜利 sign），败方全部座位放 UI_COMP_LOSE（蓝色败北 sign）
        const winSeats: SeatResult[] = [];
        const loseSeats: SeatResult[] = [];
        for (const team of teams) {
            const isWinTeam = team.team === result.winTeam;
            for (const seat of team.seats || []) {
                (isWinTeam ? winSeats : loseSeats).push(seat);
            }
        }
        winSeats.sort((a, b) => (a.seat || 0) - (b.seat || 0));
        loseSeats.sort((a, b) => (a.rank || 0) - (b.rank || 0) || (a.seat || 0) - (b.seat || 0));

        this.renderList(this.UI_COMP_WIN, winSeats, 0);
        this.renderList(this.UI_COMP_LOSE, loseSeats, 1);
        this.UI_COMP_WIN.visible = true;
        this.UI_COMP_LOSE.visible = loseSeats.length > 0;
    }

    /**
     * @method findMyTeam
     * @description 查找本地玩家所在队伍 flag
     * @param teams 队伍结算列表
     * @private
     */
    private findMyTeam(teams: TeamResult[]): number | null {
        const myUserid = DataCenter.instance.userid;
        for (const team of teams) {
            for (const seat of team.seats || []) {
                if (seat.userid === myUserid) {
                    return team.team;
                }
            }
        }
        return null;
    }

    /**
     * @method formatTime
     * @description 秒数格式化为 mm:ss
     * @param seconds 对局时长（秒）
     * @private
     */
    private formatTime(seconds: number): string {
        const sec = Math.max(0, Math.floor(Number(seconds) || 0));
        const mm = String(Math.floor(sec / 60)).padStart(2, "0");
        const ss = String(sec % 60).padStart(2, "0");
        return `${mm}:${ss}`;
    }

    /**
     * @method renderList
     * @description 渲染一个 CompInfo 面板的座位列表
     * @param panel 目标面板
     * @param seats 座位结算数据
     * @param signPage 面板 sign 页：0=胜利红，1=败北蓝
     * @private
     */
    private renderList(panel: FGUICompInfo, seats: SeatResult[], signPage: number): void {
        panel.ctrl_result.selectedIndex = signPage;
        panel.UI_LIST_INFO.numItems = 0;
        panel.UI_LIST_INFO.itemRenderer = (index: number, item: fgui.GObject) => {
            this.renderSeatItem(item, seats[index]);
        };
        panel.UI_LIST_INFO.numItems = seats.length;
    }

    /**
     * @method renderSeatItem
     * @description 渲染单个座位结算项
     * @param item 列表项对象
     * @param seatData 座位结算数据
     * @private
     */
    private renderSeatItem(item: fgui.GObject, seatData: SeatResult): void {
        if (!seatData) {
            return;
        }
        const row = item.asCom as unknown as FGUICompInfoItem;
        const isSelf = seatData.userid === DataCenter.instance.userid;
        row.ctrl_self.selectedIndex = isSelf ? 1 : 0;

        const info = DataCenter.instance.gamePlayerInfos.get(seatData.seat);
        const nickname = info?.nickname || (isSelf ? DataCenter.instance.userData?.nickname : "") || `座位${seatData.seat}`;
        row.UI_TXT_NICKNAME.text = TruncateString(nickname, 8);
        row.UI_TXT_ENEMYKILLS.text = `${seatData.enemyKills ?? 0}`;
        row.UI_TXT_FRIENDLYHITS.text = `${seatData.friendlyHits ?? 0}`;
        // 结算面板只展示本局加减分（正数带 + 号）
        const scoreDelta = Number(seatData.scoreDelta ?? 0);
        row.UI_TXT_SCORE.text = scoreDelta > 0 ? `+${scoreDelta}` : `${scoreDelta}`;
        row.UI_TXT_RANK.text = `${seatData.rank ?? 0}`;

        const headUrl = info?.headurl || (isSelf ? DataCenter.instance.headurl : "") || DEFAULT_HEADURL;
        (row.UI_COMP_HEAD as unknown as FGUICompHead).UI_COMP_HEAD_MASK.icon = headUrl;
    }

    /** 当前是否好友房 */
    private isPrivateRoom(): boolean {
        const dc = DataCenter.instance;
        return !!dc.gameRoomInfo || (dc.shortRoomid || 0) > 0;
    }

    /**
     * @method hasMoreRounds
     * @description 当前是否好友房且还有未开始的下一局
     */
    private hasMoreRounds(): boolean {
        const privateInfo = DataCenter.instance.gamePrivateInfo;
        return this.isPrivateRoom() && !!privateInfo && (privateInfo.nowCnt || 0) < (privateInfo.maxCnt || 0);
    }

    /**
     * @method onBtnBack
     * @description 返回大厅：好友房局间先离开/解散房间，再回大厅
     */
    onBtnBack(): void {
        if (this.hasMoreRounds() && GameSocketManager.instance.isOpen()) {
            void GamePrivateRoom.instance
                .leaveRoom()
                .catch((err) => Logger.warn("CompResultMain: leaveRoom 请求失败", err))
                .finally(() => {
                    ResultView.hideView();
                    ChangeScene("LobbyScene");
                });
            return;
        }
        ResultView.hideView();
        ChangeScene("LobbyScene");
    }

    /**
     * @method onBtnAgain
     * @description 下一局/再来一局：好友房直接关闭结算面板；匹配房暂回大厅
     */
    onBtnAgain(): void {
        if (this.isPrivateRoom()) {
            Logger.log("CompResultMain: 好友房点击下一局，关闭结算面板");
            ResultView.hideView();
            return;
        }
        Logger.log("CompResultMain: 再来一局暂未接入，返回大厅");
        ResultView.hideView();
        ChangeScene("LobbyScene");
    }
}
fgui.UIObjectFactory.setExtension(CompResultMain.URL, CompResultMain);
