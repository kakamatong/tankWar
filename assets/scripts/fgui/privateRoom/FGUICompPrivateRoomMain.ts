/** This is an automatically generated class by FairyGUI. Please do not modify it. **/

import { assetManager, AssetManager } from "cc";
import * as fgui from "fairygui-cc";
import FGUICompPrivateCreate from "./FGUICompPrivateCreate";
import FGUICompPrivateJoin from "./FGUICompPrivateJoin";

import { PackageManager } from "@frameworks/PackageManager";
import { Logger } from "@frameworks/utils/Utils";

export default class FGUICompPrivateRoomMain extends fgui.GComponent {

	public ctrl_private:fgui.Controller;
	public UI_COMP_CREATE:FGUICompPrivateCreate;
	public UI_COMP_JOIN:FGUICompPrivateJoin;
	public UI_BTN_CLOSE:fgui.GButton;
	public static URL:string = "ui://s0qy2rl1sz0w5";

	public static packageName:string = "privateRoom";

	public static instance:any | null = null;

	public enableAnimation: boolean = false;

	public static showView(params?: any, callBack?: (b: boolean) => void): void {
		if (FGUICompPrivateRoomMain.instance) {
			console.log("allready show");
			callBack && callBack(false);
			return;
		}
		const createView = () => {
			const view = fgui.UIPackage.createObject("privateRoom", "CompPrivateRoomMain") as FGUICompPrivateRoomMain;

			view.makeFullScreen();
			FGUICompPrivateRoomMain.instance = view;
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
		FGUICompPrivateRoomMain.instance = null;
	}
	public static hideView():void {
		FGUICompPrivateRoomMain.instance && FGUICompPrivateRoomMain.instance.dispose();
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

	public static createInstance():FGUICompPrivateRoomMain {
		return <FGUICompPrivateRoomMain>(fgui.UIPackage.createObject("privateRoom", "CompPrivateRoomMain"));
	}

	protected onConstruct():void {
		this.ctrl_private = this.getControllerAt(0);
		this.UI_COMP_CREATE = <FGUICompPrivateCreate>(this.getChildAt(1));
		this.UI_COMP_JOIN = <FGUICompPrivateJoin>(this.getChildAt(2));
		this.UI_BTN_CLOSE = <fgui.GButton>(this.getChildAt(3));
		this.UI_BTN_CLOSE.onClick(this.onBtnClose, this);
		if (this.enableAnimation) this.enterAnimation();
	}
	scheduleOnce(callback: () => void, delay: number):void{};
	unscheduleAllCallbacks():void{};
	unschedule(callback: () => void):void{};
	schedule(callback: () => void, interval: number):void{};
	onBtnClose():void{};
}
fgui.UIObjectFactory.setExtension(FGUICompPrivateRoomMain.URL, FGUICompPrivateRoomMain);