/** This is an automatically generated class by FairyGUI. Please do not modify it. **/

import { assetManager, AssetManager } from "cc";
import * as fgui from "fairygui-cc";

import { PackageManager } from "@frameworks/PackageManager";
import { Logger } from "@frameworks/utils/Utils";

export default class FGUICompMatchMain extends fgui.GComponent {

	public ctrl_btn_join:fgui.Controller;
	public ctrl_enter:fgui.Controller;
	public UI_BTN_JOIN:fgui.GButton;
	public UI_BTN_CANCEL:fgui.GButton;
	public UI_BTN_AUTO_CHECK:fgui.GButton;
	public UI_GROUP_AUTO:fgui.GGroup;
	public UI_BTN_CLOSE:fgui.GButton;
	public static URL:string = "ui://y9gp37x6icr12";

	public static packageName:string = "match";

	public static instance:any | null = null;

	public enableAnimation: boolean = false;

	public static showView(params?: any, callBack?: (b: boolean) => void): void {
		if (FGUICompMatchMain.instance) {
			console.log("allready show");
			callBack && callBack(false);
			return;
		}
		const createView = () => {
			const view = fgui.UIPackage.createObject("match", "CompMatchMain") as FGUICompMatchMain;

			view.makeFullScreen();
			FGUICompMatchMain.instance = view;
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
		FGUICompMatchMain.instance = null;
	}
	public static hideView():void {
		FGUICompMatchMain.instance && FGUICompMatchMain.instance.dispose();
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

	public static createInstance():FGUICompMatchMain {
		return <FGUICompMatchMain>(fgui.UIPackage.createObject("match", "CompMatchMain"));
	}

	protected onConstruct():void {
		this.ctrl_btn_join = this.getControllerAt(0);
		this.ctrl_enter = this.getControllerAt(1);
		this.UI_BTN_JOIN = <fgui.GButton>(this.getChildAt(2));
		this.UI_BTN_JOIN.onClick(this.onBtnJoin, this);
		this.UI_BTN_CANCEL = <fgui.GButton>(this.getChildAt(3));
		this.UI_BTN_CANCEL.onClick(this.onBtnCancel, this);
		this.UI_BTN_AUTO_CHECK = <fgui.GButton>(this.getChildAt(4));
		this.UI_BTN_AUTO_CHECK.onClick(this.onBtnAutoCheck, this);
		this.UI_GROUP_AUTO = <fgui.GGroup>(this.getChildAt(6));
		this.UI_BTN_CLOSE = <fgui.GButton>(this.getChildAt(7));
		this.UI_BTN_CLOSE.onClick(this.onBtnClose, this);
		if (this.enableAnimation) this.enterAnimation();
	}
	scheduleOnce(callback: () => void, delay: number):void{};
	unscheduleAllCallbacks():void{};
	unschedule(callback: () => void):void{};
	schedule(callback: () => void, interval: number):void{};
	onBtnJoin():void{};
	onBtnCancel():void{};
	onBtnAutoCheck():void{};
	onBtnClose():void{};
}
fgui.UIObjectFactory.setExtension(FGUICompMatchMain.URL, FGUICompMatchMain);