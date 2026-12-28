/**
 * @file CompTeamInfo.ts
 * @description 大结算队伍卡片组件：队伍徽章/名称、总胜场、获胜标记
 * @category 游戏 20001 / 大结算
 */

import FGUICompTeamInfo from "@fgui/game20001Result/FGUICompTeamInfo";
import * as fgui from "fairygui-cc";
import { ViewClass } from "@frameworks/Framework";
import { TotalResultTeam } from "../../../../../../types/protocol/game20001/s2c";

/**
 * @class CompTeamInfo
 * @description 大结算里每支队伍的总胜场卡片
 * @category 游戏 20001 / 大结算
 */
@ViewClass()
export class CompTeamInfo extends FGUICompTeamInfo {
    /**
     * @method setData
     * @description 渲染队伍总胜场与是否为最终获胜队伍
     * @param data 队伍大结算数据
     * @param isWin 是否最终获胜队伍
     */
    public setData(data: TotalResultTeam, isWin: boolean): void {
        if (!data) {
            return;
        }
        const team = Math.max(0, Math.min(5, Number(data.team) || 0));
        this.ctrl_flag.selectedIndex = team;
        this.ctrl_win.selectedIndex = isWin ? 1 : 0;
        this.UI_TXT_WIN_CNT.text = String(data.winCnt ?? 0).padStart(2, "0");
    }
}
fgui.UIObjectFactory.setExtension(CompTeamInfo.URL, CompTeamInfo);
