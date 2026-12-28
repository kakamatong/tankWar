/** This is an automatically generated class by FairyGUI. Please do not modify it. **/

import { assetManager, AssetManager } from "cc";
import * as fgui from "fairygui-cc";

import { PackageManager } from "@frameworks/PackageManager";
import { Logger } from "@frameworks/utils/Utils";

export default class FGUICompPlayerItem extends fgui.GComponent {

	public ctrl_self:fgui.Controller;
	public UI_TXT_ENEMYKILLS:fgui.GTextField;
	public UI_TXT_FRIENDLYHITS:fgui.GTextField;
	public UI_TXT_SCORE:fgui.GTextField;
	public UI_TXT_RANK:fgui.GTextField;
	public UI_COMP_HEAD:fgui.GComponent;
	public UI_TXT_NICKNAME:fgui.GTextField;
	public UI_COMP_TEAM:fgui.GComponent;
	public static URL:string = "ui://wdzhu6rnmuevs";

	public static packageName:string = "game20001Result";

	public static instance:any | null = null;

	public enableAnimation: boolean = false;

	public static showView(params?: any, callBack?: (b: boolean) => void): void {
		if (FGUICompPlayerItem.instance) {
			console.log("allready show");
			callBack && callBack(false);
			return;
		}
		const createView = () => {
			const view = fgui.UIPackage.createObject("game20001Result", "CompPlayerItem") as FGUICompPlayerItem;

			view.makeFullScreen();
			FGUICompPlayerItem.instance = view;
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
		FGUICompPlayerItem.instance = null;
	}
	public static hideView():void {
		FGUICompPlayerItem.instance && FGUICompPlayerItem.instance.dispose();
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

	public static createInstance():FGUICompPlayerItem {
		return <FGUICompPlayerItem>(fgui.UIPackage.createObject("game20001Result", "CompPlayerItem"));
	}

	protected onConstruct():void {
		this.ctrl_self = this.getControllerAt(0);
		this.UI_TXT_ENEMYKILLS = <fgui.GTextField>(this.getChildAt(2));
		this.UI_TXT_FRIENDLYHITS = <fgui.GTextField>(this.getChildAt(3));
		this.UI_TXT_SCORE = <fgui.GTextField>(this.getChildAt(4));
		this.UI_TXT_RANK = <fgui.GTextField>(this.getChildAt(5));
		this.UI_COMP_HEAD = <fgui.GComponent>(this.getChildAt(6));
		this.UI_TXT_NICKNAME = <fgui.GTextField>(this.getChildAt(7));
		this.UI_COMP_TEAM = <fgui.GComponent>(this.getChildAt(8));
		if (this.enableAnimation) this.enterAnimation();
	}
	scheduleOnce(callback: () => void, delay: number):void{};
	unscheduleAllCallbacks():void{};
	unschedule(callback: () => void):void{};
	schedule(callback: () => void, interval: number):void{};
}
fgui.UIObjectFactory.setExtension(FGUICompPlayerItem.URL, FGUICompPlayerItem);