/**
 * @file PrivacyView.ts
 * @description 隐私协议视图：处理用户隐私协议授权
 * @category 隐私视图
 */

import FGUIPrivacyView from "@fgui/privacy/FGUIPrivacyView";
import * as fgui from "fairygui-cc";
import { ViewClass } from "@frameworks/Framework";

/**
 * @class PrivacyView
 * @description 隐私协议视图，处理用户隐私协议授权
 * @category 隐私视图
 */
@ViewClass()
export class PrivacyView extends FGUIPrivacyView {
    /**
     * @method show
     * @description 显示隐私协议视图
     * @param data 视图数据，包含 resolvefunc
     */
    show(data?: any): void {
        this.UI_COMP_MAIN.show(data);
    }
}
fgui.UIObjectFactory.setExtension(PrivacyView.URL, PrivacyView);
