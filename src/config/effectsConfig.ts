import type { KaomojiConfig, SakuraConfig } from "../types/config";

export const sakuraConfig: SakuraConfig = {
	enable: true,
	defaultEnabled: false, // 默认关闭；访客可在设置面板里打开
	switchable: true,
	sakuraNum: 21,
	limitTimes: -1,
	size: {
		min: 0.5, // 樱花最小尺寸倍数
		max: 1.1, // 樱花最大尺寸倍数
	},
	opacity: {
		min: 0.3, // 樱花最小不透明度
		max: 0.9, // 樱花最大不透明度
	},
	speed: {
		horizontal: {
			min: -1.7, // 水平移动速度最小值
			max: -1.2, // 水平移动速度最大值
		},
		vertical: {
			min: 1.5, // 垂直移动速度最小值
			max: 2.2, // 垂直移动速度最大值
		},
		rotation: 0.03, // 旋转速度
		fadeSpeed: 0.03, // 消失速度，不应大于最小不透明度
	},
	zIndex: 100, // 层级，确保樱花在合适的层级显示
};

export const kaomojiConfig: KaomojiConfig = {
	enable: true,
	defaultEnabled: true, // 默认开启；访客可在设置面板里关闭
	switchable: true,
	// 随机范围就在这个数组里；增删/替换字符串即可，留空则用内置列表
	items: [
		"QwQ",
		"^v^",
		"=ᗜωᗜ=",
		"₍ᐢ.ˬ.ᐢ₎",
		"( ˶ᵔ ᵕ ᵔ˶ )",
		"(⁄ ⁄•⁄ω⁄•⁄ ⁄)",
		"(=^◡^=)",
		"(*ˊᗜˋ*)",
		"(≧◡≦)",
		"(≧∇≦)/",
	],
	maxCount: 12, // 连点时最多同时保留这么多，避免 DOM 堆积成一片
	fontSize: 14, // 字号（px），觉得大就调小、觉得小就调大
	duration: 1100,
	zIndex: 9999,
};
