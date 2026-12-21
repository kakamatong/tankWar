/** This is an automatically generated class by FairyGUI. Please do not modify it. **/

import { assetManager, AssetManager } from "cc";
import * as fgui from "fairygui-cc";

import { PackageManager } from "@frameworks/PackageManager";
import { Logger } from "@frameworks/utils/Utils";

export default class FGUICompWaittingPlayer2 extends fgui.GComponent {

	public UI_LIST_PLAYER:fgui.GList;
	public UI_TXT_TEAM_NAME:fgui.GTextField;
	public UI_COMP_TANK:fgui.GComponent;
	public static URL:string = "ui://umj8nnq4sz0ws";

	public static packageName:string = "game20001";

	public static instance:any | null = null;

	public enableAnimation: boolean = false;

	public static showView(params?: any, callBack?: (b: boolean) => void): void {
		if (FGUICompWaittingPlayer2.instance) {
			console.log("allready show");
			callBack && callBack(false);
			return;
		}
		const createView = () => {
			const view = fgui.UIPackage.createObject("game20001", "CompWaittingPlayer2") as FGUICompWaittingPlayer2;

			view.makeFullScreen();
			FGUICompWaittingPlayer2.instance = view;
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
		FGUICompWaittingPlayer2.instance = null;
	}
	public static hideView():void {
		FGUICompWaittingPlayer2.instance && FGUICompWaittingPlayer2.instance.dispose();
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

	public static createInstance():FGUICompWaittingPlayer2 {
		return <FGUICompWaittingPlayer2>(fgui.UIPackage.createObject("game20001", "CompWaittingPlayer2"));
	}

	protected onConstruct():void {
		this.UI_LIST_PLAYER = <fgui.GList>(this.getChildAt(1));
		this.UI_TXT_TEAM_NAME = <fgui.GTextField>(this.getChildAt(3));
		this.UI_COMP_TANK = <fgui.GComponent>(this.getChildAt(4));
		if (this.enableAnimation) this.enterAnimation();
	}
	scheduleOnce(callback: () => void, delay: number):void{};
	unscheduleAllCallbacks():void{};
	unschedule(callback: () => void):void{};
	schedule(callback: () => void, interval: number):void{};
}
fgui.UIObjectFactory.setExtension(FGUICompWaittingPlayer2.URL, FGUICompWaittingPlayer2);