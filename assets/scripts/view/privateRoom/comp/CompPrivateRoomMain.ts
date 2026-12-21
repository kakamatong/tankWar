/**
 * @file CompPrivateRoomMain.ts
 * @description 私密房间主容器：承载创建/加入子组件与关闭按钮
 * @category 私密房间视图
 */

import FGUICompPrivateRoomMain from "@fgui/privateRoom/FGUICompPrivateRoomMain";
import * as fgui from "fairygui-cc";
import { ViewClass } from "@frameworks/Framework";
import { PrivateRoomView } from "../PrivateRoomView";

/**
 * @class CompPrivateRoomMain
 * @description 私密房间主容器视图
 * @category 私密房间视图
 */
@ViewClass()
export class CompPrivateRoomMain extends FGUICompPrivateRoomMain {
    /** 把视图数据转给创建/加入子组件，触发子组件 show 初始化 */
    show(data?: any): void {
        this.UI_COMP_CREATE && this.UI_COMP_CREATE.show(data);
        this.UI_COMP_JOIN && this.UI_COMP_JOIN.show(data);
    }

    /** 关闭整个私密房间视图 */
    onBtnClose(): void {
        PrivateRoomView.hideView();
    }
}
fgui.UIObjectFactory.setExtension(CompPrivateRoomMain.URL, CompPrivateRoomMain);
