/** This is an automatically generated class by FairyGUI. Please do not modify it. **/

import { assetManager, AssetManager } from "cc";
import * as fgui from "fairygui-cc";

import { PackageManager } from "@frameworks/PackageManager";
import { Logger } from "@frameworks/utils/Utils";

export default class FGUICompJoystick extends fgui.GComponent {

	public UI_IMG_JOY_BASE:fgui.GImage;
	public UI_IMG_JOY_STICK:fgui.GImage;
	public UI_IMG_JOY_AREA:fgui.GGraph;
	public static URL:string = "ui://umj8nnq4qpmg7";

	public static packageName:string = "game20001";

	public static instance:any | null = null;

	public enableAnimation: boolean = false;

	public static showView(params?: any, callBack?: (b: boolean) => void): void {
		if (FGUICompJoystick.instance) {
			console.log("allready show");
			callBack && callBack(false);
			return;
		}
		const createView = () => {
			const view = fgui.UIPackage.createObject("game20001", "CompJoystick") as FGUICompJoystick;

			view.makeFullScreen();
			FGUICompJoystick.instance = view;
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
		FGUICompJoystick.instance = null;
	}
	public static hideView():void {
		FGUICompJoystick.instance && FGUICompJoystick.instance.dispose();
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

	public static createInstance():FGUICompJoystick {
		return <FGUICompJoystick>(fgui.UIPackage.createObject("game20001", "CompJoystick"));
	}

	protected onConstruct():void {
		this.UI_IMG_JOY_BASE = <fgui.GImage>(this.getChildAt(0));
		this.UI_IMG_JOY_STICK = <fgui.GImage>(this.getChildAt(5));
		this.UI_IMG_JOY_AREA = <fgui.GGraph>(this.getChildAt(6));
		if (this.enableAnimation) this.enterAnimation();
	}
	scheduleOnce(callback: () => void, delay: number):void{};
	unscheduleAllCallbacks():void{};
	unschedule(callback: () => void):void{};
	schedule(callback: () => void, interval: number):void{};
}
fgui.UIObjectFactory.setExtension(FGUICompJoystick.URL, FGUICompJoystick);