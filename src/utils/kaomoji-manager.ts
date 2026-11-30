import type { KaomojiConfig } from "../types/config";

const DEFAULT_ITEMS = [
	"(╯°□°）╯",
	"¯\\_(ツ)_/¯",
	"(つ﹏⊂)",
	"(๑>ᴗ<๑)",
	"(*/ω＼*)",
	"╰(*°▽°*)╯",
	"(ง •_•)ง",
	"(｀・ω・´)",
];

const LAYER_ID = "kaomoji-effect-layer";

let config: KaomojiConfig | null = null;
let layer: HTMLDivElement | null = null;
let onPointerDown: ((event: PointerEvent) => void) | null = null;
let onPageHide: (() => void) | null = null;
let lastSpawnAt = 0;

// 连点或按住拖动时，指针事件会非常密集。不限制的话一秒能叠出十几个，
// 在页面边缘看起来就像一条糊满整行颜文字的色带。
// 130ms 大约等于"一秒最多 7~8 个"，正常连续点击不会觉得卡。
const SPAWN_INTERVAL_MS = 130;

function clamp(value: number, min: number, max: number): number {
	return Math.min(Math.max(value, min), max);
}

function randomItem(items: string[]): string {
	return items[Math.floor(Math.random() * items.length)] ?? items[0] ?? "";
}

function reduceMotion(): boolean {
	return (
		typeof window.matchMedia === "function" &&
		window.matchMedia("(prefers-reduced-motion: reduce)").matches
	);
}

/**
 * 生成一个颜文字。
 *
 * 这里刻意不用"运行时注入 <style> + CSS 变量 + animationend"那套：
 * 只要样式表没被浏览器采纳（被覆盖、被层叠规则吃掉、CSP、注入时机不对），
 * span 就会退化成一个普通行内文本，left/top 全部失效，连点之后在页面顶部
 * 堆成一条彩色的字带；而 animationend 也不会触发，元素永远不消失。
 *
 * 现在的做法是：布局和外观全部写成内联样式，动画用 Web Animations API，
 * 结束用 finish/cancel 事件 + 超时兜底三重保证回收。
 */
function spawn(x: number, y: number): void {
	if (!layer || !config) return;

	const now = performance.now();
	if (now - lastSpawnAt < SPAWN_INTERVAL_MS) return;
	lastSpawnAt = now;

	const fontSize = config.fontSize;

	// 元素以点击点为中心绘制，点在窗口最上沿或最左边时会被图层裁掉，
	// 所以先把落点夹回可视区。
	const padX = Math.round(fontSize * 2.5);
	const padY = Math.round(fontSize * 1.2);
	const spawnX = clamp(
		x + Math.round(Math.random() * 10 - 5),
		padX,
		window.innerWidth - padX,
	);
	const spawnY = clamp(
		y + Math.round(Math.random() * 10 - 5),
		padY,
		window.innerHeight - padY,
	);

	const rotation = Math.round(Math.random() * 60 - 30);
	const drift = Math.round(Math.random() * 40 - 20);
	const driftExpr = drift >= 0 ? `+ ${drift}px` : `- ${Math.abs(drift)}px`;
	const items = config.items?.length ? config.items : DEFAULT_ITEMS;

	const el = document.createElement("span");
	el.textContent = randomItem(items);
	el.style.cssText = [
		"position:absolute",
		`left:${Math.round(spawnX)}px`,
		`top:${Math.round(spawnY)}px`,
		`font-size:${fontSize}px`,
		"line-height:1",
		"white-space:nowrap",
		"pointer-events:none",
		"user-select:none",
		"will-change:transform,opacity",
		"text-shadow:0 1px 3px rgba(0,0,0,0.35)",
		`color:hsl(${Math.floor(Math.random() * 360)} 90% 65%)`,
	].join(";");

	const maxCount = Math.max(1, config.maxCount);
	while (layer.childElementCount >= maxCount) {
		layer.firstElementChild?.remove();
	}
	layer.append(el);

	let removed = false;
	const remove = () => {
		if (removed) return;
		removed = true;
		el.remove();
	};

	const frames: Keyframe[] = [
		{
			opacity: 0,
			transform: `translate(-50%, -50%) scale(0.6) rotate(${rotation}deg)`,
		},
		{
			opacity: 1,
			offset: 0.18,
			transform: `translate(-50%, -70%) scale(1.08) rotate(${rotation}deg)`,
		},
		{
			opacity: 0,
			transform: `translate(calc(-50% ${driftExpr}), -160%) scale(1) rotate(${rotation}deg)`,
		},
	];

	if (typeof el.animate === "function") {
		const animation = el.animate(frames, {
			duration: Math.max(200, config.duration),
			easing: "ease-out",
			fill: "both",
		});
		animation.addEventListener("finish", remove);
		animation.addEventListener("cancel", remove);
	}

	// 兜底：动画被系统降级、切到后台暂停时也要回收
	window.setTimeout(remove, Math.max(200, config.duration) + 400);
}

export function initKaomoji(nextConfig: KaomojiConfig): void {
	stopKaomoji();
	config = nextConfig;

	layer = document.createElement("div");
	layer.id = LAYER_ID;
	Object.assign(layer.style, {
		position: "fixed",
		inset: "0",
		zIndex: String(nextConfig.zIndex),
		pointerEvents: "none",
		overflow: "hidden",
	});
	document.body.append(layer);

	onPointerDown = (event: PointerEvent) => {
		if (reduceMotion()) return;
		spawn(event.clientX, event.clientY);
	};
	onPageHide = () => stopKaomoji();

	window.addEventListener("pointerdown", onPointerDown, { passive: true });
	window.addEventListener("pagehide", onPageHide);
}

export function stopKaomoji(): void {
	if (onPointerDown) {
		window.removeEventListener("pointerdown", onPointerDown);
		onPointerDown = null;
	}
	if (onPageHide) {
		window.removeEventListener("pagehide", onPageHide);
		onPageHide = null;
	}

	document.getElementById(LAYER_ID)?.remove();
	layer = null;
	config = null;
	lastSpawnAt = 0;
}
