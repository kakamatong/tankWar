/**
 * @file MailView.ts
 * @description 邮件视图：显示系统邮件列表与邮件正文
 * @category 邮件视图
 */

import FGUIMailView from "@fgui/mail/FGUIMailView";
import * as fgui from "fairygui-cc";
import { ViewClass } from "@frameworks/Framework";

/**
 * @class MailView
 * @description 邮件视图，显示系统邮件列表及选中邮件正文
 * @category 邮件视图
 */
@ViewClass()
export class MailView extends FGUIMailView {
    /**
     * @method show
     * @description 显示邮件视图
     * @param data 邮件列表数据
     */
    show(data?: any): void {
        this.UI_COMP_MAIN.show(data);
    }
}
fgui.UIObjectFactory.setExtension(MailView.URL, MailView);
