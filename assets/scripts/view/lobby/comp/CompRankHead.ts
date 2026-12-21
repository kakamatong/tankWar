/**
 * @file CompRankHead.ts
 * @description 排行榜玩家头像项：头像/昵称 + 本人标记
 * @category 大厅组件 / 排行榜
 */

import FGUICompRankHead from "@fgui/lobby/FGUICompRankHead";
import FGUICompHead from "@fgui/common/FGUICompHead";
import * as fgui from "fairygui-cc";
import { ViewClass } from "@frameworks/Framework";
import { TruncateString } from "@frameworks/utils/Utils";
import { DataCenter } from "@datacenter/Datacenter";
import { DEFAULT_HEADURL } from "@datacenter/InterfaceConfig";

/** 排行榜玩家展示数据 */
export interface RankHeadData {
    userid: number;
    nickname: string;
    headurl?: string;
}

/**
 * @class CompRankHead
 * @description 排行榜玩家头像/昵称组件
 * @category 大厅组件 / 排行榜
 */
@ViewClass()
export class CompRankHead extends FGUICompRankHead {
    /** 渲染玩家头像与昵称 */
    public setData(data: RankHeadData): void {
        const nickname = data.nickname || `玩家${data.userid || ""}`;
        this.UI_TXT_NICKNAME.text = TruncateString(nickname, 8);

        const head = this.UI_COMP_HEAD as unknown as FGUICompHead;
        if (head) {
            if (head.ctrl_self) {
                head.ctrl_self.selectedIndex = Number(data.userid) === DataCenter.instance.userid ? 1 : 0;
            }
            if (head.UI_COMP_HEAD_MASK) {
                const headurl = (data.headurl || "").trim();
                head.UI_COMP_HEAD_MASK.icon = headurl || DEFAULT_HEADURL;
            }
        }
    }
}
fgui.UIObjectFactory.setExtension(CompRankHead.URL, CompRankHead);
