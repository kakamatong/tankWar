/** This is an automatically generated class by FairyGUI. Please do not modify it. **/

import { assetManager, AssetManager } from "cc";
import * as fgui from "fairygui-cc";

import { PackageManager } from "@frameworks/PackageManager";
import { Logger } from "@frameworks/utils/Utils";

export default class FGUICompWxInvitePanel extends fgui.GComponent {

	public UI_IMG_BG:fgui.GImage;
	public UI_TXT_TITLE:fgui.GTextField;
	public UI_TXT_ROOM:fgui.GTextField;
	public UI_BTN_CLOSE:fgui.GButton;
	public UI_TXT_PLACEHOLDER:fgui.GTextField;
	public UI_LOADER_WX:fgui.GLoader;
	public UI_BTN_AUTH:fgui.GButton;
	public UI_TXT_TIP:fgui.GTextField;
	public static URL:string = "ui://umj8nnq4wxinp";

	public static packageName:string = "game20001";

	public static instance:any | null = null;

	public enableAnimation: boolean = false;

	public static showView(params?: any, callBack?: (b: boolean) => void): void {
		if (FGUICompWxInvitePanel.instance) {
			console.log("allready show");
			callBack && callBack(false);
			return;
		}
		const createView = () => {
			const view = fgui.UIPackage.createObject("game20001", "CompWxInvitePanel") as FGUICompWxInvitePanel;

			view.makeFullScreen();
			FGUICompWxInvitePanel.instance = view;
			fgui.GRoot.inst.addChild(view);
			view.show && view.show(params);
			callBack && callBack(true);
		};

		if (PackageManager.instance.hasPackage("fgui", this.packageName)) {
			createView();
			return;
		}

		PackageManager.instance
			.loadPackage("fgui", this.packageName)
			.then(() => {
				createView();
			})
			.catch((error) => {
				Logger.error("showView error", error);
				callBack && callBack(false);
				return;
			});
	}

	protected onDestroy():void {
		super.onDestroy();
		FGUICompWxInvitePanel.instance = null;
	}
	public static hideView():void {
		FGUICompWxInvitePanel.instance && FGUICompWxInvitePanel.instance.dispose();
	}

	show(data?:any):void{};

	enterAnimation(): void {
		fgui.GTween.to2(0, 0, 1, 1, 0.3)
		    .setTarget(this)
		    .setEase(fgui.EaseType.BackOut)
		    .onUpdate((tween) => {
		        this.setScale(tween.value.x, tween.value.y);
		    });
	}

	hideAnimation(onComplete?: () => void): void {
		fgui.GTween.to2(1, 1, 0, 0, 0.3)
		    .setTarget(this)
		    .setEase(fgui.EaseType.BackIn)
		    .onUpdate((tween) => {
		        this.setScale(tween.value.x, tween.value.y);
		    })
		    .onComplete(() => {
		        onComplete && onComplete();
		    });
	}

	public static createInstance():FGUICompWxInvitePanel {
		return <FGUICompWxInvitePanel>(fgui.UIPackage.createObject("game20001", "CompWxInvitePanel"));
	}

	protected onConstruct():void {
		this.UI_IMG_BG = <fgui.GImage>(this.getChildAt(0));
		this.UI_TXT_TITLE = <fgui.GTextField>(this.getChildAt(1));
		this.UI_TXT_ROOM = <fgui.GTextField>(this.getChildAt(2));
		this.UI_BTN_CLOSE = <fgui.GButton>(this.getChildAt(3));
		this.UI_BTN_CLOSE.onClick(this.onBtnClose, this);
		this.UI_TXT_PLACEHOLDER = <fgui.GTextField>(this.getChildAt(4));
		this.UI_LOADER_WX = <fgui.GLoader>(this.getChildAt(5));
		this.UI_BTN_AUTH = <fgui.GButton>(this.getChildAt(6));
		this.UI_BTN_AUTH.onClick(this.onBtnAuth, this);
		this.UI_TXT_TIP = <fgui.GTextField>(this.getChildAt(7));
		if (this.enableAnimation) this.enterAnimation();
	}
	scheduleOnce(callback: () => void, delay: number):void{};
	unscheduleAllCallbacks():void{};
	unschedule(callback: () => void):void{};
	schedule(callback: () => void, interval: number):void{};
	onBtnClose():void{};
	onBtnAuth():void{};
}
fgui.UIObjectFactory.setExtension(FGUICompWxInvitePanel.URL, FGUICompWxInvitePanel);