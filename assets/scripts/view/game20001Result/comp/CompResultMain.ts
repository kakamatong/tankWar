/**
 * @file CompResultMain.ts
 * @description 结算主组件：渲染胜负标题、对局时长与按队伍分组的座位战绩/积分/名次
 * @category 游戏 20001 / 结算
 */

import FGUICompResultMain from "@fgui/game20001Result/FGUICompResultMain";
import FGUICompInfo from "@fgui/game20001Result/FGUICompInfo";
import FGUICompInfoItem from "@fgui/game20001Result/FGUICompInfoItem";
import FGUICompHead from "@fgui/common/FGUICompHead";
import * as fgui from "fairygui-cc";
import { ChangeScene, ViewClass } from "@frameworks/Framework";
import { DataCenter } from "@datacenter/Datacenter";
import { Logger, TruncateString } from "@frameworks/utils/Utils";
import { BattleresultRequest, TeamResult, SeatResult } from "../../../../types/protocol/game20001/s2c";
import { ResultView } from "../ResultView";

/**
 * @class CompResultMain
 * @description 结算主组件：按 battleResult 数据渲染胜利/失败面板
 * @category 游戏 20001 / 结算
 */
@ViewClass()
export class CompResultMain extends FGUICompResultMain {
    /** 动态创建的额外队伍面板 */
    private _extraPanels: FGUICompInfo[] = [];
    /** 当前结算数据 */
    private _result: BattleresultRequest | null = null;

    /**
     * @method show
     * @description 应用结算数据并渲染界面
     * @param data 服务端 battleResult 数据
     */
    show(data?: any): void {
        const result = (data || {}) as BattleresultRequest;
        this._result = result;
        const teams = Array.isArray(result.teams) ? result.teams.slice() : [];
        // 胜利队伍排第一位，其余按队伍 flag 升序
        teams.sort((a, b) => {
            if (a.team === result.winTeam) return -1;
            if (b.team === result.winTeam) return 1;
            return (a.team || 0) - (b.team || 0);
        });

        const myTeam = this.findMyTeam(teams);
        const isWin = myTeam != null && myTeam === result.winTeam;
        this.ctrl_result.selectedIndex = isWin ? 0 : 1;
        this.UI_TXT_GAME_TIME.text = `对局时间：${this.formatTime(result.gameTime || 0)}`;

        this.renderTeams(teams, result.winTeam);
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
     * @method renderTeams
     * @description 按队伍数量复用/动态创建 CompInfo 面板并布局
     * @param teams 队伍列表
     * @param winTeam 胜利队伍 flag
     * @private
     */
    private renderTeams(teams: TeamResult[], winTeam: number): void {
        // 清理上次动态创建的面板
        for (const panel of this._extraPanels) {
            panel.removeFromParent();
            panel.dispose();
        }
        this._extraPanels = [];

        const builtin = [this.UI_COMP_WIN, this.UI_COMP_LOSE];
        const panels: FGUICompInfo[] = [];
        for (let i = 0; i < teams.length; i++) {
            let panel: FGUICompInfo;
            if (i < builtin.length) {
                panel = builtin[i];
            } else {
                panel = fgui.UIPackage.createObject("game20001Result", "CompInfo") as FGUICompInfo;
                this.addChild(panel);
                this._extraPanels.push(panel);
            }
            panels.push(panel);
        }
        // 隐藏未使用的内置面板
        for (let i = teams.length; i < builtin.length; i++) {
            builtin[i].visible = false;
        }

        this.layoutPanels(panels);
        for (let i = 0; i < panels.length; i++) {
            const team = teams[i];
            const panel = panels[i];
            panel.visible = true;
            // 红色 sign = 胜利，蓝色 sign = 败北
            panel.ctrl_result.selectedIndex = team.team === winTeam ? 0 : 1;
            const seats = (team.seats || []).slice().sort((a, b) => (a.seat || 0) - (b.seat || 0));
            panel.UI_LIST_INFO.numItems = 0;
            panel.UI_LIST_INFO.itemRenderer = (index: number, item: fgui.GObject) => {
                this.renderSeatItem(item, seats[index]);
            };
            panel.UI_LIST_INFO.numItems = seats.length;
        }
    }

    /**
     * @method layoutPanels
     * @description 根据队伍数量计算面板缩放与网格位置，避免 >2 队时重叠
     * @param panels 队伍面板
     * @private
     */
    private layoutPanels(panels: FGUICompInfo[]): void {
        const count = panels.length;
        if (count === 0) {
            return;
        }
        let cols = count;
        let rows = 1;
        if (count > 4) {
            cols = Math.ceil(count / 2);
            rows = 2;
        }
        const gap = 16;
        const baseW = 520;
        const baseH = 300;
        const availW = 1120;
        const availH = 315;
        const scale = Math.min(1, (availW - gap * (cols - 1)) / (baseW * cols), (availH - gap * (rows - 1)) / (baseH * rows));
        const totalW = cols * baseW * scale + (cols - 1) * gap;
        const totalH = rows * baseH * scale + (rows - 1) * gap;
        const startX = (1200 - totalW) / 2;
        const startY = 175 + (320 - totalH) / 2;
        for (let i = 0; i < count; i++) {
            const col = i % cols;
            const row = Math.floor(i / cols);
            const panel = panels[i];
            panel.setScale(scale, scale);
            panel.setPosition(startX + col * (baseW * scale + gap), startY + row * (baseH * scale + gap));
        }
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
        row.UI_TXT_SCORE.text = `${seatData.score ?? 0}`;
        row.UI_TXT_RANK.text = `${seatData.rank ?? 0}`;

        const headUrl = info?.headurl || (isSelf ? DataCenter.instance.headurl : "");
        if (headUrl) {
            (row.UI_COMP_HEAD as unknown as FGUICompHead).UI_COMP_HEAD_MASK.icon = headUrl;
        }
    }

    /**
     * @method onBtnBack
     * @description 返回大厅
     */
    onBtnBack(): void {
        ResultView.hideView();
        ChangeScene("LobbyScene");
    }

    /**
     * @method onBtnAgain
     * @description 再来一局（暂未接入重新匹配，先返回大厅）
     */
    onBtnAgain(): void {
        Logger.log("CompResultMain: 再来一局暂未接入，返回大厅");
        ResultView.hideView();
        ChangeScene("LobbyScene");
    }

    /**
     * @method onDestroy
     * @description 清理动态创建的面板
     */
    protected onDestroy(): void {
        super.onDestroy();
        for (const panel of this._extraPanels) {
            panel.dispose();
        }
        this._extraPanels = [];
    }
}
fgui.UIObjectFactory.setExtension(CompResultMain.URL, CompResultMain);
