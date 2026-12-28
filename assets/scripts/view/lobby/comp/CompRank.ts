/**
 * @file CompRank.ts
 * @description 大厅排行榜组件：拉取本周匹配积分周榜并渲染
 * @category 大厅组件 / 排行榜
 */

import FGUICompRank from "@fgui/lobby/FGUICompRank";
import * as fgui from "fairygui-cc";
import { ViewClass } from "@frameworks/Framework";
import { Rank } from "@modules/Rank";
import { Logger } from "@frameworks/utils/Utils";
import { CompRankItem } from "./CompRankItem";

/**
 * @class CompRank
 * @description 大厅内嵌排行榜组件（周榜，gameid=20001）
 * @category 大厅组件 / 排行榜
 */
@ViewClass()
export class CompRank extends FGUICompRank {
    private _listData: any[] = [];

    protected onConstruct(): void {
        super.onConstruct();
        this.UI_LIST_RANK.itemRenderer = this.itemRenderer.bind(this);
        // 数据由大厅登录成功（CompLobbyMain.onLoginSuccess）或已登录时（allreadyLogin）触发刷新
    }

    /** 拉取并刷新周排行榜 */
    public async refresh(): Promise<void> {
        try {
            const res = await Rank.instance.reqStarRank(0);
            this._listData = this.parseRankList(res && res.rankList);
            this.UI_LIST_RANK.numItems = 0;
            this.UI_LIST_RANK.numItems = this._listData.length;
            Logger.log("CompRank: 周榜刷新 count=", this._listData.length);
        } catch (error: any) {
            Logger.warn("CompRank: 周榜拉取失败", error && error.message ? error.message : error);
            this._listData = [];
            this.UI_LIST_RANK.numItems = 0;
        }
    }

    /** 解析服务端 rankList（JSON 字符串或数组） */
    private parseRankList(raw: any): any[] {
        if (!raw) {
            return [];
        }
        if (Array.isArray(raw)) {
            return raw;
        }
        try {
            const parsed = JSON.parse(raw);
            return Array.isArray(parsed) ? parsed : [];
        } catch (error) {
            return [];
        }
    }

    /** 列表项渲染 */
    private itemRenderer(index: number, item: fgui.GObject): void {
        const row = item as unknown as CompRankItem;
        const data = this._listData[index] || {};
        row.setData({
            userid: Number(data.userid) || 0,
            nickname: data.nickname || "",
            headurl: data.headurl || "",
            score: Number(data.score) || 0,
            rank: index + 1,
        });
    }
}
fgui.UIObjectFactory.setExtension(CompRank.URL, CompRank);
