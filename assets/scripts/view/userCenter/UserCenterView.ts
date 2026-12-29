/**
 * @file UserCenterView.ts
 * @description 用户中心视图
 * @category 用户中心视图
 */

import "@view/userCenter/comp/CompUserCenterMain";
import FGUIUserCenterView from "@fgui/userCenter/FGUIUserCenterView";
import * as fgui from "fairygui-cc";
import { ViewClass } from "@frameworks/Framework";

/**
 * @class UserCenterView
 * @description 用户中心界面视图类
 * @extends FGUIUserCenterView
 */
@ViewClass()
export class UserCenterView extends FGUIUserCenterView {
    /**
     * @method show
     * @description 显示用户中心界面
     * @param {any} data - 传递给界面的数据
     */
    show(data?: any): void {
        this.UI_COMP_MAIN.show(data);
    }
}
fgui.UIObjectFactory.setExtension(UserCenterView.URL, UserCenterView);
