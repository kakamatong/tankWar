/**
 * @file CompPlayerItem.ts
 * @description 大结算玩家行组件：队伍徽章、头像昵称、总积分、总击毁、总误伤、排名
 * @category 游戏 20001 / 大结算
 */

import FGUICompPlayerItem from "@fgui/game20001Result/FGUICompPlayerItem";
import FGUICompHead from "@fgui/common/FGUICompHead";
import FGUICompTeamLogo from "@fgui/common/FGUICompTeamLogo";
import * as fgui from "fairygui-cc";
import { ViewClass } from "@frameworks/Framework";
import { DataCenter } from "@datacenter/Datacenter";
import { DEFAULT_HEADURL } from "@datacenter/InterfaceConfig";
import { TruncateString } from "@frameworks/utils/Utils";
import { TotalResultPlayer } from "../../../../../../types/protocol/game20001/s2c";

/**
 * @class CompPlayerItem
 * @description 大结算统一玩家列表行
 * @category 游戏 20001 / 大结算
 */
@ViewClass()
export class CompPlayerItem extends FGUICompPlayerItem {
    /**
     * @method setData
     * @description 渲染单个玩家的大结算数据
     * @param data 玩家大结算数据
     */
    public setData(data: TotalResultPlayer): void {
        if (!data) {
            return;
        }
        const isSelf = data.userid === DataCenter.instance.userid;
        this.ctrl_self.selectedIndex = isSelf ? 1 : 0;

        const nickname = data.nickname || (isSelf ? DataCenter.instance.userData?.nickname : "") || `座位${data.seat}`;
        this.UI_TXT_NICKNAME.text = TruncateString(nickname, 8);
        this.UI_TXT_ENEMYKILLS.text = `${data.enemyKills ?? 0}`;
        this.UI_TXT_FRIENDLYHITS.text = `${data.friendlyHits ?? 0}`;
        this.UI_TXT_SCORE.text = `${data.score ?? 0}`;
        this.UI_TXT_RANK.text = `${data.rank ?? 0}`;

        const headUrl = data.headurl || (isSelf ? DataCenter.instance.headurl : "") || DEFAULT_HEADURL;
        (this.UI_COMP_HEAD as unknown as FGUICompHead).UI_COMP_HEAD_MASK.icon = headUrl;
        const team = Math.max(0, Math.min(5, Number(data.team) || 0));
        (this.UI_COMP_TEAM as unknown as FGUICompTeamLogo).ctrl_flag.selectedIndex = team;
    }
}
fgui.UIObjectFactory.setExtension(CompPlayerItem.URL, CompPlayerItem);
