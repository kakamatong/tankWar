/**
 * @file LoginView.ts
 * @description 登录视图：处理用户登录和隐私协议
 * @category 登录视图
 */

import { sys } from "cc";
import { LOCAL_KEY } from "@datacenter/InterfaceConfig";
import FGUILoginView from "@fgui/login/FGUILoginView";
import * as fgui from "fairygui-cc";
import { LobbyView } from "../lobby/LobbyView";
import { MiniGameUtils } from "@frameworks/utils/sdk/MiniGameUtils";
import { PackageLoad, ViewClass } from "@frameworks/Framework";
import { FGUI_PACKAGE } from "@datacenter/PackageConfig";

/**
 * @class LoginView
 * @description 登录视图，处理用户登录流程和隐私协议
 * @category 登录视图
 */
@ViewClass()
@PackageLoad([FGUI_PACKAGE.COMMON, FGUI_PACKAGE.LOBBY_BG])
export class LoginView extends FGUILoginView {
    /**
     * @description 显示登录视图
     * @param data 视图数据
     */
    show(data?: any): void {
        // 首次进入先停留在登录页，等待玩家点击「登入」后再触发隐私授权与自动登录
    }

    /**
     * @description 开始游戏按钮点击事件
     */
    onBtnStart(): void {
        const agree = sys.localStorage.getItem(LOCAL_KEY.AGREE_PRIVACY) ?? 0;
        if (agree) {
            this.showLobby();
        } else {
            this.showPrivacy();
        }
    }

    /**
     * @description 显示隐私协议
     */
    showPrivacy(): void {
        if (!MiniGameUtils.instance.isThirdPlatform()) {
            sys.localStorage.setItem(LOCAL_KEY.AGREE_PRIVACY, 1);
            this.showLobby();
            return;
        }
        //隐私弹窗由全局常驻监听统一处理（启动时注册，见 LobbyScreen），这里只等授权结果
        void MiniGameUtils.instance.ensurePrivacyAuthorize().then((b: boolean) => {
            if (b) {
                sys.localStorage.setItem(LOCAL_KEY.AGREE_PRIVACY, 1);
                this.showLobby();
            }
        });
    }

    /**
     * @description 显示大厅
     */
    showLobby(): void {
        LobbyView.showView();
        LoginView.hideView();
    }
}
fgui.UIObjectFactory.setExtension(LoginView.URL, LoginView);
