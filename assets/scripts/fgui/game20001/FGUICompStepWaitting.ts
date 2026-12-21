/** This is an automatically generated class by FairyGUI. Please do not modify it. **/

import { assetManager, AssetManager } from "cc";
import * as fgui from "fairygui-cc";
import FGUICompWaittingPlayer1 from "./FGUICompWaittingPlayer1";
import FGUICompWaittingPlayer2 from "./FGUICompWaittingPlayer2";

import { PackageManager } from "@frameworks/PackageManager";
import { Logger } from "@frameworks/utils/Utils";

export default class FGUICompStepWaitting extends fgui.GComponent {

	public ctrl_roommode:fgui.Controller;
	public ctrl_gamemode:fgui.Controller;
	public UI_COMP_ALL:FGUICompWaittingPlayer1;
	public UI_COMP_TEAM_0:FGUICompWaittingPlayer2;
	public UI_COMP_TEAM_1:FGUICompWaittingPlayer2;
	public UI_COMP_TEAM_2:FGUICompWaittingPlayer2;
	public static URL:string = "ui://umj8nnq4sz0wp";

	public static packageName:string = "game20001";

	public static instance:any | null = null;

	public enableAnimation: boolean = false;

	public static showView(params?: any, callBack?: (b: boolean) => void): void {
		if (FGUICompStepWaitting.instance) {
			console.log("allready show");
			callBack && callBack(false);
			return;
		}
		const createView = () => {
			const view = fgui.UIPackage.createObject("game20001", "CompStepWaitting") as FGUICompStepWaitting;

			view.makeFullScreen();
			FGUICompStepWaitting.instance = view;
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
		FGUICompStepWaitting.instance = null;
	}
	public static hideView():void {
		FGUICompStepWaitting.instance && FGUICompStepWaitting.instance.dispose();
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

	public static createInstance():FGUICompStepWaitting {
		return <FGUICompStepWaitting>(fgui.UIPackage.createObject("game20001", "CompStepWaitting"));
	}

	protected onConstruct():void {
		this.ctrl_roommode = this.getControllerAt(0);
		this.ctrl_gamemode = this.getControllerAt(1);
		this.UI_COMP_ALL = <FGUICompWaittingPlayer1>(this.getChildAt(0));
		this.UI_COMP_TEAM_0 = <FGUICompWaittingPlayer2>(this.getChildAt(1));
		this.UI_COMP_TEAM_1 = <FGUICompWaittingPlayer2>(this.getChildAt(2));
		this.UI_COMP_TEAM_2 = <FGUICompWaittingPlayer2>(this.getChildAt(3));
		if (this.enableAnimation) this.enterAnimation();
	}
	scheduleOnce(callback: () => void, delay: number):void{};
	unscheduleAllCallbacks():void{};
	unschedule(callback: () => void):void{};
	schedule(callback: () => void, interval: number):void{};
}
fgui.UIObjectFactory.setExtension(FGUICompStepWaitting.URL, FGUICompStepWaitting);