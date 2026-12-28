/**
 * @file CompWinTeam.ts
 * @description 大结算最终获胜队伍组件：队伍徽章 + 队伍名称
 * @category 游戏 20001 / 大结算
 */

import FGUICompWinTeam from "@fgui/game20001Result/FGUICompWinTeam";
import FGUICompTeamLogo from "@fgui/common/FGUICompTeamLogo";
import FGUICompTeamName from "@fgui/common/FGUICompTeamName";
import * as fgui from "fairygui-cc";
import { ViewClass } from "@frameworks/Framework";

/**
 * @class CompWinTeam
 * @description 大结算顶部最终获胜队伍展示
 * @category 游戏 20001 / 大结算
 */
@ViewClass()
export class CompWinTeam extends FGUICompWinTeam {
    /**
     * @method setData
     * @description 设置最终获胜队伍的颜色与队名
     * @param team 队伍编号 0~5
     */
    public setData(team: number): void {
        const index = Math.max(0, Math.min(5, Number(team) || 0));
        (this.UI_COMP_NAME as unknown as FGUICompTeamName).ctrl_flag.selectedIndex = index;
        (this.UI_COMP_LOGO as unknown as FGUICompTeamLogo).ctrl_flag.selectedIndex = index;
    }
}
fgui.UIObjectFactory.setExtension(CompWinTeam.URL, CompWinTeam);
