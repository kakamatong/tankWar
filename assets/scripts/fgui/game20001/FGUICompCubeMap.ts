/** This is an automatically generated class by FairyGUI. Please do not modify it. **/

import { assetManager, AssetManager } from "cc";
import * as fgui from "fairygui-cc";
import FGUICompCube from "./FGUICompCube";

import { PackageManager } from "@frameworks/PackageManager";
import { Logger } from "@frameworks/utils/Utils";

export default class FGUICompCubeMap extends fgui.GComponent {

	public UI_COMP_CUBE_1_1:FGUICompCube;
	public UI_COMP_CUBE_1_2:FGUICompCube;
	public UI_COMP_CUBE_1_3:FGUICompCube;
	public UI_COMP_CUBE_1_4:FGUICompCube;
	public UI_COMP_CUBE_1_5:FGUICompCube;
	public UI_COMP_CUBE_1_6:FGUICompCube;
	public UI_COMP_CUBE_1_7:FGUICompCube;
	public UI_COMP_CUBE_1_8:FGUICompCube;
	public UI_COMP_CUBE_1_9:FGUICompCube;
	public UI_COMP_CUBE_1_10:FGUICompCube;
	public UI_COMP_CUBE_1_11:FGUICompCube;
	public UI_COMP_CUBE_1_12:FGUICompCube;
	public UI_COMP_CUBE_2_1:FGUICompCube;
	public UI_COMP_CUBE_2_2:FGUICompCube;
	public UI_COMP_CUBE_2_3:FGUICompCube;
	public UI_COMP_CUBE_2_4:FGUICompCube;
	public UI_COMP_CUBE_2_5:FGUICompCube;
	public UI_COMP_CUBE_2_6:FGUICompCube;
	public UI_COMP_CUBE_2_7:FGUICompCube;
	public UI_COMP_CUBE_2_8:FGUICompCube;
	public UI_COMP_CUBE_2_9:FGUICompCube;
	public UI_COMP_CUBE_2_10:FGUICompCube;
	public UI_COMP_CUBE_2_11:FGUICompCube;
	public UI_COMP_CUBE_2_12:FGUICompCube;
	public UI_COMP_CUBE_3_1:FGUICompCube;
	public UI_COMP_CUBE_3_2:FGUICompCube;
	public UI_COMP_CUBE_3_3:FGUICompCube;
	public UI_COMP_CUBE_3_4:FGUICompCube;
	public UI_COMP_CUBE_3_5:FGUICompCube;
	public UI_COMP_CUBE_3_6:FGUICompCube;
	public UI_COMP_CUBE_3_7:FGUICompCube;
	public UI_COMP_CUBE_3_8:FGUICompCube;
	public UI_COMP_CUBE_3_9:FGUICompCube;
	public UI_COMP_CUBE_3_10:FGUICompCube;
	public UI_COMP_CUBE_3_11:FGUICompCube;
	public UI_COMP_CUBE_3_12:FGUICompCube;
	public UI_COMP_CUBE_4_1:FGUICompCube;
	public UI_COMP_CUBE_4_2:FGUICompCube;
	public UI_COMP_CUBE_4_3:FGUICompCube;
	public UI_COMP_CUBE_4_4:FGUICompCube;
	public UI_COMP_CUBE_4_5:FGUICompCube;
	public UI_COMP_CUBE_4_6:FGUICompCube;
	public UI_COMP_CUBE_4_7:FGUICompCube;
	public UI_COMP_CUBE_4_8:FGUICompCube;
	public UI_COMP_CUBE_4_9:FGUICompCube;
	public UI_COMP_CUBE_4_10:FGUICompCube;
	public UI_COMP_CUBE_4_11:FGUICompCube;
	public UI_COMP_CUBE_4_12:FGUICompCube;
	public UI_COMP_CUBE_5_1:FGUICompCube;
	public UI_COMP_CUBE_5_2:FGUICompCube;
	public UI_COMP_CUBE_5_3:FGUICompCube;
	public UI_COMP_CUBE_5_4:FGUICompCube;
	public UI_COMP_CUBE_5_5:FGUICompCube;
	public UI_COMP_CUBE_5_6:FGUICompCube;
	public UI_COMP_CUBE_5_7:FGUICompCube;
	public UI_COMP_CUBE_5_8:FGUICompCube;
	public UI_COMP_CUBE_5_9:FGUICompCube;
	public UI_COMP_CUBE_5_10:FGUICompCube;
	public UI_COMP_CUBE_5_11:FGUICompCube;
	public UI_COMP_CUBE_5_12:FGUICompCube;
	public UI_COMP_CUBE_6_1:FGUICompCube;
	public UI_COMP_CUBE_6_2:FGUICompCube;
	public UI_COMP_CUBE_6_3:FGUICompCube;
	public UI_COMP_CUBE_6_4:FGUICompCube;
	public UI_COMP_CUBE_6_5:FGUICompCube;
	public UI_COMP_CUBE_6_6:FGUICompCube;
	public UI_COMP_CUBE_6_7:FGUICompCube;
	public UI_COMP_CUBE_6_8:FGUICompCube;
	public UI_COMP_CUBE_6_9:FGUICompCube;
	public UI_COMP_CUBE_6_10:FGUICompCube;
	public UI_COMP_CUBE_6_11:FGUICompCube;
	public UI_COMP_CUBE_6_12:FGUICompCube;
	public static URL:string = "ui://umj8nnq4qpmgg";

	public static packageName:string = "game20001";

	public static instance:any | null = null;

	public enableAnimation: boolean = false;

	public static showView(params?: any, callBack?: (b: boolean) => void): void {
		if (FGUICompCubeMap.instance) {
			console.log("allready show");
			callBack && callBack(false);
			return;
		}
		const createView = () => {
			const view = fgui.UIPackage.createObject("game20001", "CompCubeMap") as FGUICompCubeMap;

			view.makeFullScreen();
			FGUICompCubeMap.instance = view;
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
		FGUICompCubeMap.instance = null;
	}
	public static hideView():void {
		FGUICompCubeMap.instance && FGUICompCubeMap.instance.dispose();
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

	public static createInstance():FGUICompCubeMap {
		return <FGUICompCubeMap>(fgui.UIPackage.createObject("game20001", "CompCubeMap"));
	}

	protected onConstruct():void {
		this.UI_COMP_CUBE_1_1 = <FGUICompCube>(this.getChildAt(0));
		this.UI_COMP_CUBE_1_2 = <FGUICompCube>(this.getChildAt(1));
		this.UI_COMP_CUBE_1_3 = <FGUICompCube>(this.getChildAt(2));
		this.UI_COMP_CUBE_1_4 = <FGUICompCube>(this.getChildAt(3));
		this.UI_COMP_CUBE_1_5 = <FGUICompCube>(this.getChildAt(4));
		this.UI_COMP_CUBE_1_6 = <FGUICompCube>(this.getChildAt(5));
		this.UI_COMP_CUBE_1_7 = <FGUICompCube>(this.getChildAt(6));
		this.UI_COMP_CUBE_1_8 = <FGUICompCube>(this.getChildAt(7));
		this.UI_COMP_CUBE_1_9 = <FGUICompCube>(this.getChildAt(8));
		this.UI_COMP_CUBE_1_10 = <FGUICompCube>(this.getChildAt(9));
		this.UI_COMP_CUBE_1_11 = <FGUICompCube>(this.getChildAt(10));
		this.UI_COMP_CUBE_1_12 = <FGUICompCube>(this.getChildAt(11));
		this.UI_COMP_CUBE_2_1 = <FGUICompCube>(this.getChildAt(12));
		this.UI_COMP_CUBE_2_2 = <FGUICompCube>(this.getChildAt(13));
		this.UI_COMP_CUBE_2_3 = <FGUICompCube>(this.getChildAt(14));
		this.UI_COMP_CUBE_2_4 = <FGUICompCube>(this.getChildAt(15));
		this.UI_COMP_CUBE_2_5 = <FGUICompCube>(this.getChildAt(16));
		this.UI_COMP_CUBE_2_6 = <FGUICompCube>(this.getChildAt(17));
		this.UI_COMP_CUBE_2_7 = <FGUICompCube>(this.getChildAt(18));
		this.UI_COMP_CUBE_2_8 = <FGUICompCube>(this.getChildAt(19));
		this.UI_COMP_CUBE_2_9 = <FGUICompCube>(this.getChildAt(20));
		this.UI_COMP_CUBE_2_10 = <FGUICompCube>(this.getChildAt(21));
		this.UI_COMP_CUBE_2_11 = <FGUICompCube>(this.getChildAt(22));
		this.UI_COMP_CUBE_2_12 = <FGUICompCube>(this.getChildAt(23));
		this.UI_COMP_CUBE_3_1 = <FGUICompCube>(this.getChildAt(24));
		this.UI_COMP_CUBE_3_2 = <FGUICompCube>(this.getChildAt(25));
		this.UI_COMP_CUBE_3_3 = <FGUICompCube>(this.getChildAt(26));
		this.UI_COMP_CUBE_3_4 = <FGUICompCube>(this.getChildAt(27));
		this.UI_COMP_CUBE_3_5 = <FGUICompCube>(this.getChildAt(28));
		this.UI_COMP_CUBE_3_6 = <FGUICompCube>(this.getChildAt(29));
		this.UI_COMP_CUBE_3_7 = <FGUICompCube>(this.getChildAt(30));
		this.UI_COMP_CUBE_3_8 = <FGUICompCube>(this.getChildAt(31));
		this.UI_COMP_CUBE_3_9 = <FGUICompCube>(this.getChildAt(32));
		this.UI_COMP_CUBE_3_10 = <FGUICompCube>(this.getChildAt(33));
		this.UI_COMP_CUBE_3_11 = <FGUICompCube>(this.getChildAt(34));
		this.UI_COMP_CUBE_3_12 = <FGUICompCube>(this.getChildAt(35));
		this.UI_COMP_CUBE_4_1 = <FGUICompCube>(this.getChildAt(36));
		this.UI_COMP_CUBE_4_2 = <FGUICompCube>(this.getChildAt(37));
		this.UI_COMP_CUBE_4_3 = <FGUICompCube>(this.getChildAt(38));
		this.UI_COMP_CUBE_4_4 = <FGUICompCube>(this.getChildAt(39));
		this.UI_COMP_CUBE_4_5 = <FGUICompCube>(this.getChildAt(40));
		this.UI_COMP_CUBE_4_6 = <FGUICompCube>(this.getChildAt(41));
		this.UI_COMP_CUBE_4_7 = <FGUICompCube>(this.getChildAt(42));
		this.UI_COMP_CUBE_4_8 = <FGUICompCube>(this.getChildAt(43));
		this.UI_COMP_CUBE_4_9 = <FGUICompCube>(this.getChildAt(44));
		this.UI_COMP_CUBE_4_10 = <FGUICompCube>(this.getChildAt(45));
		this.UI_COMP_CUBE_4_11 = <FGUICompCube>(this.getChildAt(46));
		this.UI_COMP_CUBE_4_12 = <FGUICompCube>(this.getChildAt(47));
		this.UI_COMP_CUBE_5_1 = <FGUICompCube>(this.getChildAt(48));
		this.UI_COMP_CUBE_5_2 = <FGUICompCube>(this.getChildAt(49));
		this.UI_COMP_CUBE_5_3 = <FGUICompCube>(this.getChildAt(50));
		this.UI_COMP_CUBE_5_4 = <FGUICompCube>(this.getChildAt(51));
		this.UI_COMP_CUBE_5_5 = <FGUICompCube>(this.getChildAt(52));
		this.UI_COMP_CUBE_5_6 = <FGUICompCube>(this.getChildAt(53));
		this.UI_COMP_CUBE_5_7 = <FGUICompCube>(this.getChildAt(54));
		this.UI_COMP_CUBE_5_8 = <FGUICompCube>(this.getChildAt(55));
		this.UI_COMP_CUBE_5_9 = <FGUICompCube>(this.getChildAt(56));
		this.UI_COMP_CUBE_5_10 = <FGUICompCube>(this.getChildAt(57));
		this.UI_COMP_CUBE_5_11 = <FGUICompCube>(this.getChildAt(58));
		this.UI_COMP_CUBE_5_12 = <FGUICompCube>(this.getChildAt(59));
		this.UI_COMP_CUBE_6_1 = <FGUICompCube>(this.getChildAt(60));
		this.UI_COMP_CUBE_6_2 = <FGUICompCube>(this.getChildAt(61));
		this.UI_COMP_CUBE_6_3 = <FGUICompCube>(this.getChildAt(62));
		this.UI_COMP_CUBE_6_4 = <FGUICompCube>(this.getChildAt(63));
		this.UI_COMP_CUBE_6_5 = <FGUICompCube>(this.getChildAt(64));
		this.UI_COMP_CUBE_6_6 = <FGUICompCube>(this.getChildAt(65));
		this.UI_COMP_CUBE_6_7 = <FGUICompCube>(this.getChildAt(66));
		this.UI_COMP_CUBE_6_8 = <FGUICompCube>(this.getChildAt(67));
		this.UI_COMP_CUBE_6_9 = <FGUICompCube>(this.getChildAt(68));
		this.UI_COMP_CUBE_6_10 = <FGUICompCube>(this.getChildAt(69));
		this.UI_COMP_CUBE_6_11 = <FGUICompCube>(this.getChildAt(70));
		this.UI_COMP_CUBE_6_12 = <FGUICompCube>(this.getChildAt(71));
		if (this.enableAnimation) this.enterAnimation();
	}
	scheduleOnce(callback: () => void, delay: number):void{};
	unscheduleAllCallbacks():void{};
	unschedule(callback: () => void):void{};
	schedule(callback: () => void, interval: number):void{};
}
fgui.UIObjectFactory.setExtension(FGUICompCubeMap.URL, FGUICompCubeMap);