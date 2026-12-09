/** This is an automatically generated class by FairyGUI. Please do not modify it. **/

import { assetManager, AssetManager } from "cc";
import * as fgui from "fairygui-cc";
import FGUICompJoystick from "./FGUICompJoystick";

import { PackageManager } from "@frameworks/PackageManager";
import { Logger } from "@frameworks/utils/Utils";

export default class FGUICompCtrl extends fgui.GComponent {

	public UI_COMP_JOYSTICK:FGUICompJoystick;
	public UI_BTN_GEAR:fgui.GButton;
	public UI_BTN_FIRE:fgui.GButton;
	public static URL:string = "ui://umj8nnq4qpmg8";

	public static packageName:string = "game20001";

	public static instance:any | null = null;

	public enableAnimation: boolean = false;

	public static showView(params?: any, callBack?: (b: boolean) => void): void {
		if (FGUICompCtrl.instance) {
			console.log("allready show");
			callBack && callBack(false);
			return;
		}
		const createView = () => {
			const view = fgui.UIPackage.createObject("game20001", "CompCtrl") as FGUICompCtrl;

			view.makeFullScreen();
			FGUICompCtrl.instance = view;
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
		FGUICompCtrl.instance = null;
	}
	public static hideView():void {
		FGUICompCtrl.instance && FGUICompCtrl.instance.dispose();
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

	public static createInstance():FGUICompCtrl {
		return <FGUICompCtrl>(fgui.UIPackage.createObject("game20001", "CompCtrl"));
	}

	protected onConstruct():void {
		this.UI_COMP_JOYSTICK = <FGUICompJoystick>(this.getChildAt(0));
		this.UI_BTN_GEAR = <fgui.GButton>(this.getChildAt(1));
		this.UI_BTN_GEAR.onClick(this.onBtnGear, this);
		this.UI_BTN_FIRE = <fgui.GButton>(this.getChildAt(2));
		this.UI_BTN_FIRE.onClick(this.onBtnFire, this);
		if (this.enableAnimation) this.enterAnimation();
	}
	scheduleOnce(callback: () => void, delay: number):void{};
	unscheduleAllCallbacks():void{};
	unschedule(callback: () => void):void{};
	schedule(callback: () => void, interval: number):void{};
	onBtnGear():void{};
	onBtnFire():void{};
}
fgui.UIObjectFactory.setExtension(FGUICompCtrl.URL, FGUICompCtrl);