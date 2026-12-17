/**
 * @file MailView.ts
 * @description 邮件视图：显示系统邮件列表与邮件正文
 * @category 邮件视图
 */

import FGUIMailView from "@fgui/mail/FGUIMailView";
import * as fgui from "fairygui-cc";
import { Mail } from "@modules/Mail";
import { LoadingView } from "../common/LoadingView";
import { ViewClass } from "@frameworks/Framework";
import { Logger } from "@frameworks/utils/Utils";

/**
 * @class MailView
 * @description 邮件视图，显示系统邮件列表及选中邮件正文
 * @category 邮件视图
 */
@ViewClass()
export class MailView extends FGUIMailView {
    /** 邮件列表数据 */
    private _list: any[] = [];

    /**
     * @method onConstruct
     * @description 组件构造时绑定关闭按钮
     */
    protected onConstruct(): void {
        super.onConstruct();
        this.UI_COMP_MAIN.UI_BTN_CLOSE.onClick(this.onBtnClose, this);
    }

    /**
     * @method show
     * @description 显示邮件视图
     * @param data 邮件列表数据
     */
    show(data?: any): void {
        if (data && data.length > 0) {
            this._list = data;
            this.UI_COMP_MAIN.UI_LV_LIST.itemRenderer = this.itemRenderer.bind(this);
            this.UI_COMP_MAIN.UI_LV_LIST.numItems = data.length;
            this.UI_COMP_MAIN.ctrl_have.selectedIndex = 1;
            this.ctrl_have.selectedIndex = 1;
        } else {
            this._list = [];
            this.UI_COMP_MAIN.ctrl_have.selectedIndex = 0;
            this.ctrl_have.selectedIndex = 0;
        }
    }

    /**
     * @method itemRenderer
     * @description 列表项渲染函数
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
                this.UI_COMP_MAIN.UI_TXT_CONTENT.text = data.content;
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
fgui.UIObjectFactory.setExtension(MailView.URL, MailView);
