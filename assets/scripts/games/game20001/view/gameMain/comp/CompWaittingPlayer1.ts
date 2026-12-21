/**
 * @file CompWaittingPlayer1.ts
 * @description 1v1/匹配模式等待玩家列表：头像列表展示
 * @category 游戏 20001 / 等待界面
 */

import FGUICompWaittingPlayer1 from "@fgui/game20001/FGUICompWaittingPlayer1";
import * as fgui from "fairygui-cc";
import { ViewClass } from "@frameworks/Framework";
import { CompWaittingHead, WaittingHeadClick, WaittingHeadData } from "./CompWaittingHead";

/**
 * @class CompWaittingPlayer1
 * @description 1v1/匹配模式等待列表组件
 * @category 游戏 20001 / 等待界面
 */
@ViewClass()
export class CompWaittingPlayer1 extends FGUICompWaittingPlayer1 {
    /**
     * @description 刷新玩家头像列表
     * @param slots 头像数据列表
     * @param clickHandler 头像点击回调
     */
    public setSlots(slots: WaittingHeadData[], clickHandler?: WaittingHeadClick): void {
        const list = this.UI_LIST_PLAYER;
        list.itemRenderer = (index: number, item: fgui.GObject) => {
            const head = item as unknown as CompWaittingHead;
            head.show(slots[index], clickHandler);
        };
        list.numItems = 0;
        list.numItems = slots.length;
    }
}
fgui.UIObjectFactory.setExtension(CompWaittingPlayer1.URL, CompWaittingPlayer1);
