/**
 * @file CompVoteInfo.ts
 * @description 投票解散玩家项：头像昵称与投票状态
 * @category 游戏 20001 / 投票解散
 */

import FGUICompVoteInfo from "@fgui/game20001/FGUICompVoteInfo";
import FGUICompHead from "@fgui/common/FGUICompHead";
import * as fgui from "fairygui-cc";
import { ViewClass } from "@frameworks/Framework";
import { DataCenter } from "@datacenter/Datacenter";
import { DEFAULT_HEADURL } from "@datacenter/InterfaceConfig";
import { TruncateString } from "@frameworks/utils/Utils";
import { PlayerInfo, VoteInfo } from "../../../../../../types/protocol/game20001/s2c";

/**
 * @class CompVoteInfo
 * @description 解散投票里的单个玩家投票状态
 * @category 游戏 20001 / 投票解散
 */
@ViewClass()
export class CompVoteInfo extends FGUICompVoteInfo {
    /**
     * @method setData
     * @description 渲染玩家头像昵称与投票状态
     * @param vote 投票数据
     * @param initiator 发起人 userid
     */
    public setData(vote: VoteInfo, initiator: number): void {
        const info = this.findPlayerInfo(vote.userid);
        const nickname = info?.nickname || `玩家${vote.userid}`;
        this.UI_TXT_NICKNAME.text = TruncateString(nickname, 8);
        const headUrl = info?.headurl || DEFAULT_HEADURL;
        (this.UI_COMP_HEAD as unknown as FGUICompHead).UI_COMP_HEAD_MASK.icon = headUrl;

        if (vote.userid === initiator) {
            this.ctrl_result.selectedIndex = 3;
        } else if (vote.vote === 1) {
            this.ctrl_result.selectedIndex = 1;
        } else if (vote.vote === 0) {
            this.ctrl_result.selectedIndex = 2;
        } else {
            this.ctrl_result.selectedIndex = 0;
        }
    }

    /**
     * @method findPlayerInfo
     * @description 按 userid 查找房间玩家信息
     */
    private findPlayerInfo(userid: number): PlayerInfo | null {
        for (const info of DataCenter.instance.gamePlayerInfos.values()) {
            if (info && info.userid === userid) {
                return info;
            }
        }
        return null;
    }
}
fgui.UIObjectFactory.setExtension(CompVoteInfo.URL, CompVoteInfo);
