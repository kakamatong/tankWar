/**
 * @file CompPrivacyMain.ts
 * @description 隐私协议主组件：处理授权同意、拒绝及查看隐私政策
 * @category 隐私视图
 */

import FGUICompPrivacyMain from "@fgui/privacy/FGUICompPrivacyMain";
import * as fgui from "fairygui-cc";
import { MiniGameUtils } from "@frameworks/utils/sdk/MiniGameUtils";
import { ViewClass } from "@frameworks/Framework";
import { PrivacyView } from "../PrivacyView";

/**
 * @class CompPrivacyMain
 * @description 隐私协议主组件，负责隐私授权交互
 * @category 隐私视图
 */
@ViewClass()
export class CompPrivacyMain extends FGUICompPrivacyMain {
    /** 解析函数 */
    private _resolve: Function | null = null;

    /**
     * @method show
     * @description 显示隐私协议组件并通知曝光授权
     * @param data 视图数据，包含 resolvefunc
     */
    show(data?: any): void {
        this._resolve = data?.resolvefunc ?? null;
        this._resolve && this._resolve({ event: "exposureAuthorization" });
    }

    /**
     * @method onBtnAgree
     * @description 同意协议按钮点击事件
     */
    onBtnAgree(): void {
        this._resolve && this._resolve({ event: "agree" });
        PrivacyView.hideView();
    }

    /**
     * @method onBtnRefuse
     * @description 拒绝协议按钮点击事件
     */
    onBtnRefuse(): void {
        this._resolve && this._resolve({ event: "disagree" });
        PrivacyView.hideView();
    }

    /**
     * @method onBtnPrivacy
     * @description 查看隐私协议按钮点击事件
     */
    onBtnPrivacy(): void {
        // 跳转隐私协议
        MiniGameUtils.instance.openPrivacyContract();
    }
}
fgui.UIObjectFactory.setExtension(CompPrivacyMain.URL, CompPrivacyMain);
