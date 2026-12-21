/**
 * @file CompWaittingPlayer2.ts
 * @description 队伍模式等待面板：队名 + 队伍坦克皮肤 + 玩家/空位头像列表
 * @category 游戏 20001 / 等待界面
 */

import FGUICompWaittingPlayer2 from "@fgui/game20001/FGUICompWaittingPlayer2";
import * as fgui from "fairygui-cc";
import { ViewClass } from "@frameworks/Framework";
import { CompWaittingHead, WaittingHeadClick, WaittingHeadData } from "./CompWaittingHead";
import { CompTank } from "./CompTank";

/** 队伍编号 -> 队名（与服务端 TEAM 枚举一致） */
export const WAITTING_TEAM_NAMES = ["绿队", "蓝队", "黄队", "红队", "灰队", "紫队"];

/**
 * @class CompWaittingPlayer2
 * @description 队伍模式等待面板组件
 * @category 游戏 20001 / 等待界面
 */
@ViewClass()
export class CompWaittingPlayer2 extends FGUICompWaittingPlayer2 {
    /**
     * @description 刷新队伍面板
     * @param team 队伍编号（0 起）
     * @param slots 该队伍头像/空位列表
     * @param clickHandler 头像点击回调（空位触发换队）
     */
    public setTeam(team: number, slots: WaittingHeadData[], clickHandler?: WaittingHeadClick): void {
        this.UI_TXT_TEAM_NAME.text = WAITTING_TEAM_NAMES[team] || `${team + 1}队`;

        const tank = this.UI_COMP_TANK as unknown as CompTank;
        if (tank && typeof tank.setTeam === "function") {
            tank.setTeam(team);
        }

        const list = this.UI_LIST_PLAYER;
        list.itemRenderer = (index: number, item: fgui.GObject) => {
            const head = item as unknown as CompWaittingHead;
            head.show(slots[index], clickHandler);
        };
        list.numItems = 0;
        list.numItems = slots.length;
    }
}
fgui.UIObjectFactory.setExtension(CompWaittingPlayer2.URL, CompWaittingPlayer2);
