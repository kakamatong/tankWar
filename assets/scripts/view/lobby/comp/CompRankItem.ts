/**
 * @file CompRankItem.ts
 * @description 排行榜列表项：玩家 / 积分 / 等级 / 排名
 * @category 大厅组件 / 排行榜
 */

import FGUICompRankItem from "@fgui/lobby/FGUICompRankItem";
import * as fgui from "fairygui-cc";
import { ViewClass } from "@frameworks/Framework";
import { GetGameRankByScore } from "@datacenter/InterfaceConfig";
import { CompRankHead, RankHeadData } from "./CompRankHead";

/** 排行榜列表项数据 */
export interface RankItemData extends RankHeadData {
    score: number;
    rank: number;
}

/**
 * @class CompRankItem
 * @description 排行榜列表项组件
 * @category 大厅组件 / 排行榜
 */
@ViewClass()
export class CompRankItem extends FGUICompRankItem {
    /** 渲染一行排行榜数据 */
    public setData(data: RankItemData): void {
        const head = this.UI_COMP_RANK as unknown as CompRankHead;
        head && head.setData(data);
        const score = Number(data.score) || 0;
        this.UI_TXT_SCORE.text = `${score}`;
        this.UI_TXT_LEVEL.text = GetGameRankByScore(score).name;
        this.UI_TXT_RANK.text = `${data.rank ?? 0}`;
    }
}
fgui.UIObjectFactory.setExtension(CompRankItem.URL, CompRankItem);
