/** This is an automatically generated class by FairyGUI. Please do not modify it. **/

import { assetManager, AssetManager } from "cc";
import * as fgui from "fairygui-cc";
import FGUICompGameMap from "./FGUICompGameMap";
import FGUICompCtrl from "./FGUICompCtrl";
import FGUICompRtt from "./FGUICompRtt";
import FGUICompStepWaitting from "./FGUICompStepWaitting";
import FGUICompWxInvite from "./FGUICompWxInvite";

import { PackageManager } from "@frameworks/PackageManager";
import { Logger } from "@frameworks/utils/Utils";

export default class FGUICompGameMain extends fgui.GComponent {

	public ctrl_roommode:fgui.Controller;
	public ctrl_gamestep:fgui.Controller;
	public UI_COMP_GAME_MAP:FGUICompGameMap;
	public UI_BTN_CLOSE:fgui.GButton;
	public UI_COMP_CTRL:FGUICompCtrl;
	public UI_COMP_RTT:FGUICompRtt;
	public UI_COMP_WAITTING:FGUICompStepWaitting;
	public UI_BTN_READY:fgui.GButton;
	public UI_BTN_START:fgui.GButton;
	public UI_TXT_KEY:fgui.GTextField;
	public UI_TXT_VALUE:fgui.GTextField;
	public UI_BTN_INVITE:fgui.GButton;
	public UI_COMP_WX_INVITE:FGUICompWxInvite;
	public static URL:string = "ui://umj8nnq4qpmg1";

	public static packageName:string = "game20001";

	public static instance:any | null = null;

	public enableAnimation: boolean = false;

	public static showView(params?: any, callBack?: (b: boolean) => void): void {
		if (FGUICompGameMain.instance) {
			console.log("allready show");
			callBack && callBack(false);
			return;
		}
		const createView = () => {
			const view = fgui.UIPackage.createObject("game20001", "CompGameMain") as FGUICompGameMain;

			view.makeFullScreen();
			FGUICompGameMain.instance = view;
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
		FGUICompGameMain.instance = null;
	}
	public static hideView():void {
		FGUICompGameMain.instance && FGUICompGameMain.instance.dispose();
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

	public static createInstance():FGUICompGameMain {
		return <FGUICompGameMain>(fgui.UIPackage.createObject("game20001", "CompGameMain"));
	}

	protected onConstruct():void {
		this.ctrl_roommode = this.getControllerAt(0);
		this.ctrl_gamestep = this.getControllerAt(1);
		this.UI_COMP_GAME_MAP = <FGUICompGameMap>(this.getChildAt(0));
		this.UI_BTN_CLOSE = <fgui.GButton>(this.getChildAt(1));
		this.UI_BTN_CLOSE.onClick(this.onBtnClose, this);
		this.UI_COMP_CTRL = <FGUICompCtrl>(this.getChildAt(2));
		this.UI_COMP_RTT = <FGUICompRtt>(this.getChildAt(3));
		this.UI_COMP_WAITTING = <FGUICompStepWaitting>(this.getChildAt(4));
		this.UI_BTN_READY = <fgui.GButton>(this.getChildAt(5));
		this.UI_BTN_READY.onClick(this.onBtnReady, this);
		this.UI_BTN_START = <fgui.GButton>(this.getChildAt(6));
		this.UI_BTN_START.onClick(this.onBtnStart, this);
		this.UI_TXT_KEY = <fgui.GTextField>(this.getChildAt(10));
		this.UI_TXT_VALUE = <fgui.GTextField>(this.getChildAt(11));
		this.UI_BTN_INVITE = <fgui.GButton>(this.getChildAt(13));
		this.UI_BTN_INVITE.onClick(this.onBtnInvite, this);
		this.UI_COMP_WX_INVITE = <FGUICompWxInvite>(this.getChildAt(14));
		if (this.enableAnimation) this.enterAnimation();
	}
	scheduleOnce(callback: () => void, delay: number):void{};
	unscheduleAllCallbacks():void{};
	unschedule(callback: () => void):void{};
	schedule(callback: () => void, interval: number):void{};
	onBtnClose():void{};
	onBtnReady():void{};
	onBtnStart():void{};
	onBtnInvite():void{};
}
fgui.UIObjectFactory.setExtension(FGUICompGameMain.URL, FGUICompGameMain);