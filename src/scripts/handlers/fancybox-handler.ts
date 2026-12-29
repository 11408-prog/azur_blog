/**
 * Fancybox 处理器
 * 管理图片灯箱的初始化和清理
 */

import {
	FANCYBOX_SELECTORS,
	type FancyboxConfig,
	getDefaultFancyboxConfig,
} from "../core/swup-config";

// Fancybox 模块类型
type FancyboxType = any;

/**
 * Fancybox 处理器类
 * 负责图片灯箱的按需加载和管理
 */
export class FancyboxHandler {
	private Fancybox: FancyboxType | null = null;
	private boundSelectors: string[] = [];
	private initialized = false;

	/**
	 * 初始化 Fancybox
	 * 按需加载 Fancybox 模块和样式
	 */
	async init(): Promise<void> {
		const hasImages = this.checkForImages();

		if (!hasImages) {
			return;
		}

		// 按需加载 Fancybox 模块
		if (!this.Fancybox) {
			await this.loadFancybox();
		}

		// 避免重复初始化
		if (this.boundSelectors.length > 0) {
			return;
		}

		this.bindImageSelectors();
		this.initialized = true;
	}

	/**
	 * 检查页面是否有需要 Fancybox 的图片
	 */
	private checkForImages(): boolean {
		return (
			document.querySelector(FANCYBOX_SELECTORS.albumImages) !== null ||
			document.querySelector(FANCYBOX_SELECTORS.imageGrids) !== null ||
			document.querySelector(FANCYBOX_SELECTORS.photoDetail) !== null ||
			document.querySelector(FANCYBOX_SELECTORS.albumLinks) !== null ||
			document.querySelector(FANCYBOX_SELECTORS.comicImages) !== null ||
			document.querySelector(FANCYBOX_SELECTORS.singleFancybox) !== null
		);
	}

	/**
	 * 加载 Fancybox 模块和样式
	 */
	private async loadFancybox(): Promise<void> {
		const mod = await import("@fancyapps/ui");
		this.Fancybox = mod.Fancybox;
		await import("@fancyapps/ui/dist/fancybox/fancybox.css");
	}

	/**
	 * 绑定图片选择器
	 */
	private bindImageSelectors(): void {
		if (!this.Fancybox) {
			return;
		}

		const commonConfig = getDefaultFancyboxConfig();

		// 绑定相册/文章图片
		this.Fancybox.bind(
			FANCYBOX_SELECTORS.albumImages,
			this.createAlbumImagesConfig(commonConfig),
		);
		this.boundSelectors.push(FANCYBOX_SELECTORS.albumImages);

		// 图片网格会使用各自的 data-fancybox 值分组，不能与整篇文章图片混合。
		this.Fancybox.bind(FANCYBOX_SELECTORS.imageGrids, commonConfig);
		this.boundSelectors.push(FANCYBOX_SELECTORS.imageGrids);

		// 绑定相册链接
		this.Fancybox.bind(FANCYBOX_SELECTORS.albumLinks, {
			...commonConfig,
			source: (el: any) => {
				return el.getAttribute("data-src") || el.getAttribute("href");
			},
		});
		this.boundSelectors.push(FANCYBOX_SELECTORS.albumLinks);

		// 照片详情页的灯箱：禁用内部缩放（缩放后拖拽/点击关闭会失效），点画面任意处或关闭按钮退出
		this.Fancybox.bind(
			FANCYBOX_SELECTORS.photoDetail,
			this.createPhotoDetailConfig(commonConfig),
		);
		this.boundSelectors.push(FANCYBOX_SELECTORS.photoDetail);

		// 漫画阅读页的灯箱：极简 UI，只留页码和关闭，不显示缩略图和一堆旋转/缩放按钮
		this.Fancybox.bind(
			FANCYBOX_SELECTORS.comicImages,
			this.createComicConfig(commonConfig),
		);
		this.boundSelectors.push(FANCYBOX_SELECTORS.comicImages);

		// 绑定单独的 fancybox 图片
		this.Fancybox.bind(FANCYBOX_SELECTORS.singleFancybox, commonConfig);
		this.boundSelectors.push(FANCYBOX_SELECTORS.singleFancybox);
	}

	/**
	 * 照片详情页灯箱配置：
	 * - 注意 Fancybox 6 的图像 slide 仍依赖 Zoomable 插件渲染，不能设成 false（否则图片只显示 alt 文本）
	 * - 把单击/滚轮缩放关掉（避免误触后进入缩放态导致拖拽关闭失效），工具栏只保留关闭按钮
	 * - 配合 CSS 里 pointer-events: none，点图片本身也会落到 backdropClick 关闭
	 */
	private createPhotoDetailConfig(commonConfig: FancyboxConfig): FancyboxConfig {
		const carouselConfig = commonConfig.Carousel ?? {};

		return {
			...commonConfig,
			mainClass: "photo-detail-lightbox-container",
			backdropClick: "close",
			dragToClose: true,
			Carousel: {
				...carouselConfig,
				infinite: false,
				Thumbs: false,
				Zoomable: {
					Panzoom: {
						maxScale: 3,
						minScale: 1,
						clickAction: false,
						wheelAction: false,
					},
				},
				Toolbar: {
					display: {
						left: [],
						middle: [],
						right: ["close"],
					},
				},
			},
		};
	}

	/**
	 * 漫画阅读页灯箱配置：
	 * 手机上默认那一排缩放/旋转/翻转按钮会换成两行浮层盖住图片，缩略图条也占掉底部，
	 * 所以只保留左下角页码和右上角关闭（移动端 дополнительные стрелки 由 CSS 隐藏，靠滑动翻页）。
	 */
	private createComicConfig(commonConfig: FancyboxConfig): FancyboxConfig {
		const carouselConfig = commonConfig.Carousel ?? {};

		return {
			...commonConfig,
			mainClass: "comic-lightbox-container",
			Carousel: {
				...carouselConfig,
				infinite: false,
				Thumbs: false,
				Toolbar: {
					display: {
						left: ["counter"],
						middle: [],
						right: ["close"],
					},
				},
				Zoomable: {
					Panzoom: { maxScale: 4, minScale: 1 },
				},
			},
		};
	}

	/**
	 * 创建相册/文章图片配置
	 * 保留默认 Carousel 插件配置，避免覆盖旋转工具栏
	 */
	private createAlbumImagesConfig(commonConfig: FancyboxConfig): FancyboxConfig {
		const carouselConfig = commonConfig.Carousel ?? {};
		const lazyloadConfig = carouselConfig.Lazyload;

		return {
			...commonConfig,
			groupAll: true,
			Carousel: {
				...carouselConfig,
				transition: "slide",
				Lazyload: {
					...(typeof lazyloadConfig === "object" ? lazyloadConfig : {}),
					preload: 2,
				},
			},
		};
	}

	/**
	 * 清理 Fancybox 绑定
	 * 在页面切换前调用
	 */
	cleanup(): void {
		if (!this.Fancybox) {
			return;
		}

		this.boundSelectors.forEach((selector) => {
			this.Fancybox.unbind(selector);
		});
		this.boundSelectors = [];
	}

	/**
	 * 完全销毁 Fancybox
	 */
	destroy(): void {
		this.cleanup();
		this.Fancybox = null;
		this.initialized = false;
	}

	/**
	 * 获取初始化状态
	 */
	isInitialized(): boolean {
		return this.initialized;
	}

	/**
	 * 获取已绑定的选择器列表
	 */
	getBoundSelectors(): string[] {
		return [...this.boundSelectors];
	}
}

// 创建全局实例
let globalFancyboxHandler: FancyboxHandler | null = null;

/**
 * 获取全局 Fancybox 处理器实例
 */
export function getFancyboxHandler(): FancyboxHandler {
	if (!globalFancyboxHandler) {
		globalFancyboxHandler = new FancyboxHandler();
	}
	return globalFancyboxHandler;
}

/**
 * 初始化 Fancybox（便捷函数）
 */
export async function initFancybox(): Promise<void> {
	const handler = getFancyboxHandler();
	await handler.init();
}

/**
 * 清理 Fancybox（便捷函数）
 */
export function cleanupFancybox(): void {
	if (globalFancyboxHandler) {
		globalFancyboxHandler.cleanup();
	}
}
