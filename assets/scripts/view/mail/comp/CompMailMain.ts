/**
 * @file CompMailMain.ts
 * @description 邮件主组件：负责邮件列表渲染、正文展示与关闭交互
 * @category 邮件视图
 */

import FGUICompMailMain from "@fgui/mail/FGUICompMailMain";
import * as fgui from "fairygui-cc";
import { ViewClass } from "@frameworks/Framework";
import { Mail } from "@modules/Mail";
import { LoadingView } from "../../common/LoadingView";
import { Logger } from "@frameworks/utils/Utils";
import { MailView } from "../MailView";

/**
 * @class CompMailMain
 * @description 邮件主组件，负责邮件列表及正文展示
 * @category 邮件视图
 */
@ViewClass()
export class CompMailMain extends FGUICompMailMain {
    /** 邮件列表数据 */
    private _list: any[] = [];

    /**
     * @method onConstruct
     * @description 组件构造回调
     */
    protected onConstruct(): void {
        super.onConstruct();
    }

    /**
     * @method show
     * @description 显示邮件数据
     * @param data 邮件列表数据
     */
    show(data?: any): void {
        if (data && data.length > 0) {
            this._list = data;
            this.UI_LV_LIST.itemRenderer = this.itemRenderer.bind(this);
            this.UI_LV_LIST.numItems = data.length;
            this.ctrl_have.selectedIndex = 1;
        } else {
            this._list = [];
            this.UI_LV_LIST.numItems = 0;
            this.UI_TXT_CONTENT.text = "";
            this.ctrl_have.selectedIndex = 0;
        }
    }

    /**
     * @method itemRenderer
     * @description 邮件列表项渲染
     * @param index 列表索引
     * @param item 列表项对象
     */
    itemRenderer(index: number, item: fgui.GObject) {
        const itemData = this._list[index];
        item.asCom.getChild("UI_TXT_TITLE").text = itemData.title;
        item.asCom.getChild("UI_TXT_TIME").text = `过期：${itemData.endTime}`;
        item.asCom.onClick(() => {
            this.onBtnTitle(item, index);
        });
        const tmp = itemData.status > 0 ? 1 : 0;
        item.asCom.getController("ctrl_read").selectedIndex = tmp;
    }

    /**
     * @method onBtnTitle
     * @description 邮件标题点击事件：拉取详情并展示正文
     * @param item 邮件项对象
     * @param index 邮件索引
     */
    onBtnTitle(item: fgui.GObject, index: number): void {
        const itemData = this._list[index];
        LoadingView.showView({ content: "拉取数据中...", time: 12 });
        Mail.instance.detail(itemData.id, (success, data) => {
            LoadingView.hideView();
            if (success) {
                Logger.log("detail success", data);
                this.UI_TXT_CONTENT.text = data.content;
            }
        });

        Mail.instance.read(itemData.id, (success, data) => {
            if (success) {
                Logger.log("read success", data);
                if (!itemData.status) {
                    itemData.status = 1;
                    item.asCom.getController("ctrl_read").selectedIndex = itemData.status;
                }
            }
        });
    }

    /**
     * @method onBtnClose
     * @description 关闭按钮点击事件
     */
    onBtnClose(): void {
        MailView.hideView();
    }
}
fgui.UIObjectFactory.setExtension(CompMailMain.URL, CompMailMain);
