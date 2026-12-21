/**
 * @file PrivateRoomView.ts
 * @description 私密房间视图：私密房间的创建和加入
 * @category 私密房间视图
 */

import FGUIPrivateRoomView from "@fgui/privateRoom/FGUIPrivateRoomView";
import * as fgui from "fairygui-cc";
import { ViewClass } from "@frameworks/Framework";
import "./comp/CompPrivateCreate";
import "./comp/CompPrivateJoin";
import "./comp/CompPrivateRoomMain";

/**
 * @class PrivateRoomView
 * @description 私密房间视图，容器为 CompPrivateRoomMain（含创建/加入子组件）
 * @category 私密房间视图
 */
@ViewClass()
export class PrivateRoomView extends FGUIPrivateRoomView {}
fgui.UIObjectFactory.setExtension(PrivateRoomView.URL, PrivateRoomView);
