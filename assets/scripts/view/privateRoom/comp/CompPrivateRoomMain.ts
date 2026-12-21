/**
 * @file CompPrivateRoomMain.ts
 * @description 私密房间主容器：承载创建/加入子组件与关闭按钮
 * @category 私密房间视图
 */

import FGUICompPrivateRoomMain from "@fgui/privateRoom/FGUICompPrivateRoomMain";
import FGUIPrivateRoomView from "@fgui/privateRoom/FGUIPrivateRoomView";
import * as fgui from "fairygui-cc";
import { ViewClass } from "@frameworks/Framework";

/**
 * @class CompPrivateRoomMain
 * @description 私密房间主容器视图
 * @category 私密房间视图
 */
@ViewClass()
export class CompPrivateRoomMain extends FGUICompPrivateRoomMain {
    /** 关闭整个私密房间视图 */
    onBtnClose(): void {
        FGUIPrivateRoomView.hideView();
    }
}
fgui.UIObjectFactory.setExtension(CompPrivateRoomMain.URL, CompPrivateRoomMain);
