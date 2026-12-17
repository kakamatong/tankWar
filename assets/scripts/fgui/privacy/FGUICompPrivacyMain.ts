/** This is an automatically generated class by FairyGUI. Please do not modify it. **/

import { assetManager, AssetManager } from "cc";
import * as fgui from "fairygui-cc";

import { PackageManager } from "@frameworks/PackageManager";
import { Logger } from "@frameworks/utils/Utils";

export default class FGUICompPrivacyMain extends fgui.GComponent {

	public UI_BTN_REFUSE:fgui.GButton;
	public UI_BTN_AGREE:fgui.GButton;
	public UI_BTN_PRIVACY:fgui.GButton;
	public UI_TXT_TITLE:fgui.GTextField;
	public static URL:string = "ui://0b8bc4vticr11";

	public static packageName:string = "privacy";

	public static instance:any | null = null;

	public enableAnimation: boolean = false;

	public static showView(params?: any, callBack?: (b: boolean) => void): void {
		if (FGUICompPrivacyMain.instance) {
			console.log("allready show");
			callBack && callBack(false);
			return;
		}
		const createView = () => {
			const view = fgui.UIPackage.createObject("privacy", "CompPrivacyMain") as FGUICompPrivacyMain;

			view.makeFullScreen();
			FGUICompPrivacyMain.instance = view;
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
		FGUICompPrivacyMain.instance = null;
	}
	public static hideView():void {
		FGUICompPrivacyMain.instance && FGUICompPrivacyMain.instance.dispose();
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

	public static createInstance():FGUICompPrivacyMain {
		return <FGUICompPrivacyMain>(fgui.UIPackage.createObject("privacy", "CompPrivacyMain"));
	}

	protected onConstruct():void {
		this.UI_BTN_REFUSE = <fgui.GButton>(this.getChildAt(1));
		this.UI_BTN_REFUSE.onClick(this.onBtnRefuse, this);
		this.UI_BTN_AGREE = <fgui.GButton>(this.getChildAt(2));
		this.UI_BTN_AGREE.onClick(this.onBtnAgree, this);
		this.UI_BTN_PRIVACY = <fgui.GButton>(this.getChildAt(5));
		this.UI_BTN_PRIVACY.onClick(this.onBtnPrivacy, this);
		this.UI_TXT_TITLE = <fgui.GTextField>(this.getChildAt(6));
		if (this.enableAnimation) this.enterAnimation();
	}
	scheduleOnce(callback: () => void, delay: number):void{};
	unscheduleAllCallbacks():void{};
	unschedule(callback: () => void):void{};
	schedule(callback: () => void, interval: number):void{};
	onBtnRefuse():void{};
	onBtnAgree():void{};
	onBtnPrivacy():void{};
}
fgui.UIObjectFactory.setExtension(FGUICompPrivacyMain.URL, FGUICompPrivacyMain);