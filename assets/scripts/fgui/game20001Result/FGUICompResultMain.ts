/** This is an automatically generated class by FairyGUI. Please do not modify it. **/

import { assetManager, AssetManager } from "cc";
import * as fgui from "fairygui-cc";
import FGUICompInfo from "./FGUICompInfo";

import { PackageManager } from "@frameworks/PackageManager";
import { Logger } from "@frameworks/utils/Utils";

export default class FGUICompResultMain extends fgui.GComponent {

	public ctrl_result:fgui.Controller;
	public ctrl_roommode:fgui.Controller;
	public UI_COMP_WIN:FGUICompInfo;
	public UI_COMP_LOSE:FGUICompInfo;
	public UI_BTN_BACK:fgui.GButton;
	public UI_BTN_AGAIN:fgui.GButton;
	public UI_TXT_GAME_TIME:fgui.GTextField;
	public static URL:string = "ui://wdzhu6rnicr10";

	public static packageName:string = "game20001Result";

	public static instance:any | null = null;

	public enableAnimation: boolean = false;

	public static showView(params?: any, callBack?: (b: boolean) => void): void {
		if (FGUICompResultMain.instance) {
			console.log("allready show");
			callBack && callBack(false);
			return;
		}
		const createView = () => {
			const view = fgui.UIPackage.createObject("game20001Result", "CompResultMain") as FGUICompResultMain;

			view.makeFullScreen();
			FGUICompResultMain.instance = view;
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
		FGUICompResultMain.instance = null;
	}
	public static hideView():void {
		FGUICompResultMain.instance && FGUICompResultMain.instance.dispose();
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

	public static createInstance():FGUICompResultMain {
		return <FGUICompResultMain>(fgui.UIPackage.createObject("game20001Result", "CompResultMain"));
	}

	protected onConstruct():void {
		this.ctrl_result = this.getControllerAt(0);
		this.ctrl_roommode = this.getControllerAt(1);
		this.UI_COMP_WIN = <FGUICompInfo>(this.getChildAt(2));
		this.UI_COMP_LOSE = <FGUICompInfo>(this.getChildAt(3));
		this.UI_BTN_BACK = <fgui.GButton>(this.getChildAt(5));
		this.UI_BTN_BACK.onClick(this.onBtnBack, this);
		this.UI_BTN_AGAIN = <fgui.GButton>(this.getChildAt(6));
		this.UI_BTN_AGAIN.onClick(this.onBtnAgain, this);
		this.UI_TXT_GAME_TIME = <fgui.GTextField>(this.getChildAt(8));
		if (this.enableAnimation) this.enterAnimation();
	}
	scheduleOnce(callback: () => void, delay: number):void{};
	unscheduleAllCallbacks():void{};
	unschedule(callback: () => void):void{};
	schedule(callback: () => void, interval: number):void{};
	onBtnBack():void{};
	onBtnAgain():void{};
}
fgui.UIObjectFactory.setExtension(FGUICompResultMain.URL, FGUICompResultMain);