/**
 * Kaomoji 特效模块
 * 管理点击弹出随机颜色颜文字的初始化与开关
 */

import { initKaomoji, stopKaomoji } from "../../utils/kaomoji-manager";
import { getStoredKaomojiEnabled } from "../../utils/setting-utils";
import type { KaomojiConfig } from "../../types/config";

/**
 * Kaomoji 特效处理器类
 * 与 Sakura 特效互相独立，分别有自己的开关
 */
export class KaomojiEffectHandler {
	private initialized = false;
	private config: KaomojiConfig | null = null;

	init(widgetConfigs: any): void {
		const kaomojiConfig = widgetConfigs?.kaomoji;
		if (!kaomojiConfig || !kaomojiConfig.enable) return;
		if (!getStoredKaomojiEnabled()) return;

		if ((window as any).kaomojiInitialized) return;

		this.config = kaomojiConfig;
		initKaomoji(kaomojiConfig);
		this.initialized = true;
		(window as any).kaomojiInitialized = true;
	}

	setEnabled(enabled: boolean, fallbackConfig?: KaomojiConfig): void {
		if (enabled) {
			const current = this.config || fallbackConfig;
			if (!current || !current.enable) return;
			initKaomoji({ ...current, enable: true });
			this.initialized = true;
			(window as any).kaomojiInitialized = true;
		} else {
			stopKaomoji();
			this.initialized = false;
			(window as any).kaomojiInitialized = false;
		}
	}

	isInitialized(): boolean {
		return this.initialized;
	}

	getConfig(): KaomojiConfig | null {
		return this.config;
	}
}

let globalKaomojiEffectHandler: KaomojiEffectHandler | null = null;

export function getKaomojiEffectHandler(): KaomojiEffectHandler {
	if (!globalKaomojiEffectHandler) {
		globalKaomojiEffectHandler = new KaomojiEffectHandler();
	}
	return globalKaomojiEffectHandler;
}

export function setupKaomoji(widgetConfigs: any): void {
	getKaomojiEffectHandler().init(widgetConfigs);
}

export function setupKaomojiOnDOMReady(widgetConfigs: any): void {
	const handler = getKaomojiEffectHandler();

	const init = () => handler.init(widgetConfigs);

	if (document.readyState === "loading") {
		document.addEventListener("DOMContentLoaded", init);
	} else {
		init();
	}

	if (!(window as any).__kaomojiToggleListenerAdded) {
		(window as any).__kaomojiToggleListenerAdded = true;
		window.addEventListener("kaomoji-toggle", (e: Event) => {
			const detail = (e as CustomEvent).detail;
			handler.setEnabled(detail.enabled, widgetConfigs?.kaomoji);
		});
	}
}
