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
const STYLE_ID = "kaomoji-effect-styles";

let config: KaomojiConfig | null = null;
let layer: HTMLDivElement | null = null;
let onPointerDown: ((event: PointerEvent) => void) | null = null;
let onPageHide: (() => void) | null = null;

function randomItem(items: string[]): string {
	return items[Math.floor(Math.random() * items.length)] ?? items[0] ?? "";
}

function reduceMotion(): boolean {
	return (
		typeof window.matchMedia === "function" &&
		window.matchMedia("(prefers-reduced-motion: reduce)").matches
	);
}

function ensureStyles(): void {
	if (document.getElementById(STYLE_ID)) return;

	const style = document.createElement("style");
	style.id = STYLE_ID;
	style.textContent = `
#${LAYER_ID} .kaomoji-pop {
  position: absolute;
  font-size: var(--kaomoji-font-size, 22px);
  line-height: 1;
  white-space: nowrap;
  user-select: none;
  pointer-events: none;
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.35);
  will-change: transform, opacity;
  animation: kaomoji-pop-float var(--kaomoji-duration, 1100ms) ease-out forwards;
}

@keyframes kaomoji-pop-float {
  0% {
    opacity: 0;
    transform: translate(-50%, -50%) scale(0.6) rotate(var(--kaomoji-rot, 0deg));
  }
  18% {
    opacity: 1;
    transform: translate(-50%, -70%) scale(1.08) rotate(var(--kaomoji-rot, 0deg));
  }
  100% {
    opacity: 0;
    transform: translate(calc(-50% + var(--kaomoji-drift, 0px)), -160%)
      scale(1) rotate(var(--kaomoji-rot, 0deg));
  }
}
`;
	document.head.append(style);
}

function spawn(x: number, y: number): void {
	if (!layer || !config) return;

	const items = config.items?.length ? config.items : DEFAULT_ITEMS;
	const el = document.createElement("span");
	el.className = "kaomoji-pop";
	el.textContent = randomItem(items);
	el.style.left = `${x + Math.round(Math.random() * 10 - 5)}px`;
	el.style.top = `${y + Math.round(Math.random() * 10 - 5)}px`;
	el.style.color = `hsl(${Math.floor(Math.random() * 360)} 90% 65%)`;
	el.style.setProperty("--kaomoji-rot", `${Math.round(Math.random() * 60 - 30)}deg`);
	el.style.setProperty("--kaomoji-drift", `${Math.round(Math.random() * 40 - 20)}px`);

	el.addEventListener("animationend", () => el.remove(), { once: true });

	const maxCount = Math.max(1, config.maxCount);
	while (layer.childElementCount >= maxCount) {
		layer.firstElementChild?.remove();
	}
	layer.append(el);
}

export function initKaomoji(nextConfig: KaomojiConfig): void {
	stopKaomoji();
	config = nextConfig;
	ensureStyles();

	layer = document.createElement("div");
	layer.id = LAYER_ID;
	Object.assign(layer.style, {
		position: "fixed",
		inset: "0",
		zIndex: String(nextConfig.zIndex),
		pointerEvents: "none",
		overflow: "hidden",
	});
	layer.style.setProperty("--kaomoji-duration", `${nextConfig.duration}ms`);
	layer.style.setProperty("--kaomoji-font-size", `${nextConfig.fontSize}px`);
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
	document.getElementById(STYLE_ID)?.remove();
	layer = null;
	config = null;
}
