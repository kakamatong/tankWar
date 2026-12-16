/** This is an automatically generated class by FairyGUI. Please do not modify it. **/

import { assetManager, AssetManager } from "cc";
import * as fgui from "fairygui-cc";
import FGUICompLobbyRight from "./FGUICompLobbyRight";

import { PackageManager } from "@frameworks/PackageManager";
import { Logger } from "@frameworks/utils/Utils";

export default class FGUICompLobbyMain extends fgui.GComponent {

	public UI_BTN_MAILS:fgui.GButton;
	public UI_BTN_SHARE:fgui.GButton;
	public UI_COMP_LOBBY_RIGHT:FGUICompLobbyRight;
	public UI_COMP_LOBBY_LEFT:fgui.GComponent;
	public UI_TXT_ENV:fgui.GTextField;
	public static URL:string = "ui://gv22rev3ln74i";

	public static packageName:string = "lobby";

	public static instance:any | null = null;

	public enableAnimation: boolean = false;

	public static showView(params?: any, callBack?: (b: boolean) => void): void {
		if (FGUICompLobbyMain.instance) {
			console.log("allready show");
			callBack && callBack(false);
			return;
		}
		const createView = () => {
			const view = fgui.UIPackage.createObject("lobby", "CompLobbyMain") as FGUICompLobbyMain;

			view.makeFullScreen();
			FGUICompLobbyMain.instance = view;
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
		FGUICompLobbyMain.instance = null;
	}
	public static hideView():void {
		FGUICompLobbyMain.instance && FGUICompLobbyMain.instance.dispose();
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

	public static createInstance():FGUICompLobbyMain {
		return <FGUICompLobbyMain>(fgui.UIPackage.createObject("lobby", "CompLobbyMain"));
	}

	protected onConstruct():void {
		this.UI_BTN_MAILS = <fgui.GButton>(this.getChildAt(0));
		this.UI_BTN_MAILS.onClick(this.onBtnMails, this);
		this.UI_BTN_SHARE = <fgui.GButton>(this.getChildAt(1));
		this.UI_BTN_SHARE.onClick(this.onBtnShare, this);
		this.UI_COMP_LOBBY_RIGHT = <FGUICompLobbyRight>(this.getChildAt(2));
		this.UI_COMP_LOBBY_LEFT = <fgui.GComponent>(this.getChildAt(3));
		this.UI_TXT_ENV = <fgui.GTextField>(this.getChildAt(4));
		if (this.enableAnimation) this.enterAnimation();
	}
	scheduleOnce(callback: () => void, delay: number):void{};
	unscheduleAllCallbacks():void{};
	unschedule(callback: () => void):void{};
	schedule(callback: () => void, interval: number):void{};
	onBtnMails():void{};
	onBtnShare():void{};
}
fgui.UIObjectFactory.setExtension(FGUICompLobbyMain.URL, FGUICompLobbyMain);