/**
 * @file CompWaittingHead.ts
 * @description 等待界面玩家头像项：头像/昵称、本人标记、连接状态、准备标记、点击换座
 * @category 游戏 20001 / 等待界面
 */

import FGUICompWaittingHead from "@fgui/game20001/FGUICompWaittingHead";
import FGUICompHead from "@fgui/common/FGUICompHead";
import * as fgui from "fairygui-cc";
import { ViewClass } from "@frameworks/Framework";
import { TruncateString } from "@frameworks/utils/Utils";
import { DEFAULT_HEADURL } from "@datacenter/InterfaceConfig";

/** 等待界面头像项展示数据 */
export interface WaittingHeadData {
    seat: number;
    userid: number;
    nickname: string;
    headurl: string;
    team: number;
    /** 0=连接成功 1=连接中 2=点击换座 */
    status: number;
    ready: boolean;
    self: boolean;
    /** 队伍模式下的空位占位 */
    empty?: boolean;
}

/** 头像项点击回调 */
export type WaittingHeadClick = (data: WaittingHeadData) => void;

/**
 * @class CompWaittingHead
 * @description 等待界面单个玩家头像项
 * @category 游戏 20001 / 等待界面
 */
@ViewClass()
export class CompWaittingHead extends FGUICompWaittingHead {
    private _data: WaittingHeadData | null = null;
    private _clickHandler: WaittingHeadClick | null = null;

    protected onConstruct(): void {
        super.onConstruct();
        this.touchable = true;
        this.on(fgui.Event.TOUCH_END, () => {
            if (this._data && this._clickHandler) {
                this._clickHandler(this._data);
            }
        }, this);
    }

    /**
     * @description 渲染头像项
     * @param data 头像数据
     * @param clickHandler 点击回调
     */
    public show(data: WaittingHeadData, clickHandler?: WaittingHeadClick): void {
        this._data = data;
        this._clickHandler = clickHandler || null;

        const head = this.UI_COMP_HEAD as unknown as FGUICompHead;
        if (head) {
            if (head.ctrl_self) {
                head.ctrl_self.selectedIndex = data.self ? 1 : 0;
            }
            if (head.UI_COMP_HEAD_MASK) {
                const headurl = (data.headurl || "").trim();
                head.UI_COMP_HEAD_MASK.icon = data.empty ? "" : (headurl || DEFAULT_HEADURL);
            }
        }
        this.UI_TXT_NICKNAME.text = data.empty ? "" : TruncateString(data.nickname || `座位${data.seat}`, 6);
        this.ctrl_status.selectedIndex = data.empty ? 2 : data.status;
        this.ctrl_isReady.selectedIndex = data.ready ? 1 : 0;
    }
}
fgui.UIObjectFactory.setExtension(CompWaittingHead.URL, CompWaittingHead);
