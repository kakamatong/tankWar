/**
 * @file CompLobbyLeft.ts
 * @description 大厅左侧组件：预留给用户信息展示等逻辑（当前界面仅有背景占位，具体逻辑待实现）
 * @category 大厅组件
 */

import * as fgui from "fairygui-cc";

/**
 * @class CompLobbyLeft
 * @description 大厅左侧组件（UI_COMP_LOBBY_LEFT）
 * @category 大厅组件
 */
export class CompLobbyLeft extends fgui.GComponent {
    public static URL: string = "ui://gv22rev3o1ti14";

    protected onConstruct(): void {
        // 左侧具体逻辑尚未实现，待界面补充元素后在此接入
    }
}

fgui.UIObjectFactory.setExtension(CompLobbyLeft.URL, CompLobbyLeft);
