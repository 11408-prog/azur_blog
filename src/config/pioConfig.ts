import type { PioConfig } from "../types/config";

// Pio 看板娘配置
export const pioConfig: PioConfig = {
	enable: true, // 启用看板娘
	type: "psd", // 用分层 PSD 自动绑定（Anime2.5DRig 运行时，本地离线）
	psdFile: "/pio/models/example.psd", // PSD 模型文件（放宽 768x768 分层 PSD 即可）
	psdWidth: 200, // PSD 看板娘显示宽度（比 width 小一点，体型和原 NOIR 看板娘接近；想大可直接调大）
	models: ["/pio/models/NOIR/noir.model3.json"], // 默认 Live2D 模型路径（type 改为 "live2d" 时生效）
	position: "left", // 模型位置
	width: 280, // 默认宽度
	height: 250, // 默认高度
	mode: "draggable", // 默认为可拖拽模式
	hiddenOnMobile: false, // 移动端也显示（<=768px 时 iframe 自动缩到 120px，且不启用拖拽层以免挡住点击/滚动）
	hideAboutMenu: false, // 隐藏内置 About 菜单按钮
	dialog: {
		welcome: "Welcome to Mizuki Website!", // 欢迎词
		touch: [
			"What are you doing?",
			"Stop touching me!",
			"HENTAI!",
			"Don't bully me like that!",
		], // 触摸提示
		home: "Click here to go back to homepage!", // 首页提示
		skin: ["Want to see my new outfit?", "The new outfit looks great~"], // 换装提示
		close: "QWQ See you next time~", // 关闭提示
		link: "https://github.com/LyraVoid/Mizuki", // 关于链接
	},
};
