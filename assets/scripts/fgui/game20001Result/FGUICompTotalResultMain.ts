/** This is an automatically generated class by FairyGUI. Please do not modify it. **/

import { assetManager, AssetManager } from "cc";
import * as fgui from "fairygui-cc";
import FGUICompWinTeam from "./FGUICompWinTeam";

import { PackageManager } from "@frameworks/PackageManager";
import { Logger } from "@frameworks/utils/Utils";

export default class FGUICompTotalResultMain extends fgui.GComponent {

	public UI_COMP_WIN_TEAM:FGUICompWinTeam;
	public UI_LIST_TEAMS:fgui.GList;
	public UI_LIST_PLAYERS:fgui.GList;
	public UI_BTN_BACK:fgui.GButton;
	public static URL:string = "ui://wdzhu6rnmuevi";

	public static packageName:string = "game20001Result";

	public static instance:any | null = null;

	public enableAnimation: boolean = false;

	public static showView(params?: any, callBack?: (b: boolean) => void): void {
		if (FGUICompTotalResultMain.instance) {
			console.log("allready show");
			callBack && callBack(false);
			return;
		}
		const createView = () => {
			const view = fgui.UIPackage.createObject("game20001Result", "CompTotalResultMain") as FGUICompTotalResultMain;

			view.makeFullScreen();
			FGUICompTotalResultMain.instance = view;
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
		FGUICompTotalResultMain.instance = null;
	}
	public static hideView():void {
		FGUICompTotalResultMain.instance && FGUICompTotalResultMain.instance.dispose();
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

	public static createInstance():FGUICompTotalResultMain {
		return <FGUICompTotalResultMain>(fgui.UIPackage.createObject("game20001Result", "CompTotalResultMain"));
	}

	protected onConstruct():void {
		this.UI_COMP_WIN_TEAM = <FGUICompWinTeam>(this.getChildAt(2));
		this.UI_LIST_TEAMS = <fgui.GList>(this.getChildAt(3));
		this.UI_LIST_PLAYERS = <fgui.GList>(this.getChildAt(11));
		this.UI_BTN_BACK = <fgui.GButton>(this.getChildAt(12));
		this.UI_BTN_BACK.onClick(this.onBtnBack, this);
		if (this.enableAnimation) this.enterAnimation();
	}
	scheduleOnce(callback: () => void, delay: number):void{};
	unscheduleAllCallbacks():void{};
	unschedule(callback: () => void):void{};
	schedule(callback: () => void, interval: number):void{};
	onBtnBack():void{};
}
fgui.UIObjectFactory.setExtension(FGUICompTotalResultMain.URL, FGUICompTotalResultMain);