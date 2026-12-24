<script lang="ts">
import I18nKey from "@i18n/i18nKey";
import { i18n } from "@i18n/translation";
import Icon from "@iconify/svelte";
import {
	getDefaultKaomojiEnabled,
	getDefaultSakuraEnabled,
	getDefaultUltrawidePostLayout,
	getStoredKaomojiEnabled,
	getStoredPioDraggable,
	getStoredPioEnabled,
	getStoredSakuraEnabled,
	getStoredUltrawidePostLayout,
	setKaomojiEnabled,
	setPioDraggable,
	setPioEnabled,
	setSakuraEnabled,
	setUltrawidePostLayout,
} from "@utils/setting-utils";
import { onMount } from "svelte";
import { kaomojiConfig, pioConfig, sakuraConfig, siteConfig } from "@/config";

let { className = "" }: { className?: string } = $props();

type LayoutMode = "list" | "grid";

const isSakuraSwitchable =
	sakuraConfig.enable && (sakuraConfig.switchable ?? false);
const isKaomojiSwitchable =
	kaomojiConfig.enable && (kaomojiConfig.switchable ?? false);
const allowLayoutSwitch =
	(siteConfig.postListLayout.enable ?? false) &&
	siteConfig.postListLayout.allowSwitch;
const isUltrawidePostLayoutSwitchable =
	siteConfig.ultrawidePostLayout?.allowSwitch ?? true;
const isPioSwitchable = pioConfig.enable ?? false;
const defaultLayout = siteConfig.postListLayout.defaultMode as LayoutMode;

const hasAnyContent = $derived(
	isSakuraSwitchable ||
		isKaomojiSwitchable ||
		isPioSwitchable ||
		allowLayoutSwitch ||
		isUltrawidePostLayoutSwitchable,
);

let sakuraEnabled = $state(getDefaultSakuraEnabled());
let kaomojiEnabled = $state(getDefaultKaomojiEnabled());
let ultrawidePostLayout = $state(getDefaultUltrawidePostLayout());
let pioEnabled = $state(getStoredPioEnabled());
let pioDraggable = $state(getStoredPioDraggable());
let currentLayout = $state(defaultLayout);

function toggleSakuraEnabled() {
	sakuraEnabled = !sakuraEnabled;
	setSakuraEnabled(sakuraEnabled);
}

function toggleKaomojiEnabled() {
	kaomojiEnabled = !kaomojiEnabled;
	setKaomojiEnabled(kaomojiEnabled);
}

function toggleUltrawidePostLayout() {
	ultrawidePostLayout = !ultrawidePostLayout;
	setUltrawidePostLayout(ultrawidePostLayout);
}

function togglePioEnabled() {
	pioEnabled = !pioEnabled;
	setPioEnabled(pioEnabled);
	if (pioEnabled) {
		pioDraggable = getStoredPioDraggable();
	}
}

function togglePioDraggable() {
	pioDraggable = !pioDraggable;
	setPioDraggable(pioDraggable);
}

function resetLayout() {
	currentLayout = defaultLayout;
	localStorage.removeItem("postListLayout");
	sessionStorage.removeItem("postListLayout");
	const event = new CustomEvent("layoutChange", {
		detail: { layout: defaultLayout },
	});
	window.dispatchEvent(event);
}

function switchLayout() {
	currentLayout = currentLayout === "list" ? "grid" : "list";
	localStorage.setItem("postListLayout", currentLayout);
	sessionStorage.setItem("postListLayout", currentLayout);
	const event = new CustomEvent("layoutChange", {
		detail: { layout: currentLayout },
	});
	window.dispatchEvent(event);
}

onMount(() => {
	sakuraEnabled = getStoredSakuraEnabled();
	kaomojiEnabled = getStoredKaomojiEnabled();
	ultrawidePostLayout = getStoredUltrawidePostLayout();
	pioEnabled = getStoredPioEnabled();
	pioDraggable = getStoredPioDraggable();

	const savedLayout = siteConfig.postListLayout?.enable
		? sessionStorage.getItem("postListLayout") ||
			localStorage.getItem("postListLayout")
		: null;
	if (savedLayout === "list" || savedLayout === "grid") {
		currentLayout = savedLayout;
	}
});
</script>

{#if hasAnyContent}
<div
	id="advanced-setting"
	class="float-panel float-panel-closed absolute transition-all w-80 right-4 px-4 py-2"
	class:list={[className]}
>
	<div class="mt-2 mb-2">
		<div
			class="flex gap-2 font-bold text-lg text-neutral-900 dark:text-neutral-100 transition relative ml-3 mb-2
			before:w-1 before:h-4 before:rounded-md before:bg-(--primary)
			before:absolute before:-left-3 before:top-1/2 before:-translate-y-1/2"
		>
			{i18n(I18nKey.settingsPanel)}
		</div>
	</div>

	{#if isSakuraSwitchable || isKaomojiSwitchable}
		<div class="mt-2 mb-2">
			<div
				class="flex gap-2 font-bold text-lg text-neutral-900 dark:text-neutral-100 transition relative ml-3 mb-2
				before:w-1 before:h-4 before:rounded-md before:bg-(--primary)
				before:absolute before:-left-3 before:top-1/2 before:-translate-y-1/2"
			>
				{i18n(I18nKey.effectsSettings)}
			</div>
			<div class="space-y-1">
				{#if isSakuraSwitchable}
					<button
						class="w-full btn-regular rounded-md py-2 px-3 flex items-center gap-3 text-left active:scale-95 transition-all relative overflow-hidden"
						class:bg-(--btn-regular-bg-hover)={sakuraEnabled}
						onclick={toggleSakuraEnabled}
					>
						<Icon icon="material-symbols:spa-outline-rounded" class="text-[1.25rem] shrink-0" />
						<span class="text-sm flex-1">{i18n(I18nKey.sakuraEffect)}</span>
						<div class="w-10 h-5 rounded-full transition-all duration-200 relative"
							class:bg-(--primary)={sakuraEnabled}
							class:bg-(--btn-regular-bg-active)={!sakuraEnabled}>
							<div class="absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-all duration-200"
								class:left-0.5={!sakuraEnabled}
								class:left-5={sakuraEnabled}></div>
						</div>
					</button>
				{/if}
				{#if isKaomojiSwitchable}
					<button
						class="w-full btn-regular rounded-md py-2 px-3 flex items-center gap-3 text-left active:scale-95 transition-all relative overflow-hidden"
						class:bg-(--btn-regular-bg-hover)={kaomojiEnabled}
						onclick={toggleKaomojiEnabled}
					>
						<Icon icon="material-symbols:sentiment-satisfied-outline-rounded" class="text-[1.25rem] shrink-0" />
						<span class="text-sm flex-1">{i18n(I18nKey.kaomojiEffect)}</span>
						<div class="w-10 h-5 rounded-full transition-all duration-200 relative"
							class:bg-(--primary)={kaomojiEnabled}
							class:bg-(--btn-regular-bg-active)={!kaomojiEnabled}>
							<div class="absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-all duration-200"
								class:left-0.5={!kaomojiEnabled}
								class:left-5={kaomojiEnabled}></div>
						</div>
					</button>
				{/if}
			</div>
		</div>
	{/if}

	{#if isPioSwitchable}
		<div class="mt-2 mb-2">
			<div
				class="flex gap-2 font-bold text-lg text-neutral-900 dark:text-neutral-100 transition relative ml-3 mb-2
				before:w-1 before:h-4 before:rounded-md before:bg-(--primary)
				before:absolute before:-left-3 before:top-1/2 before:-translate-y-1/2"
			>
				{i18n(I18nKey.pioSettings)}
			</div>
			<div class="space-y-1">
				<button
					class="w-full btn-regular rounded-md py-2 px-3 flex items-center gap-3 text-left active:scale-95 transition-all relative overflow-hidden"
					class:bg-(--btn-regular-bg-hover)={pioEnabled}
					onclick={togglePioEnabled}
				>
					<Icon icon="material-symbols:smart-toy-outline-rounded" class="text-[1.25rem] shrink-0" />
					<span class="flex-1">
						<span class="block text-sm">{i18n(I18nKey.pioEnabled)}</span>
						<span class="block text-xs opacity-60">{i18n(I18nKey.pioEnabledHint)}</span>
					</span>
					<div class="w-10 h-5 rounded-full transition-all duration-200 relative shrink-0"
						class:bg-(--primary)={pioEnabled}
						class:bg-(--btn-regular-bg-active)={!pioEnabled}>
						<div class="absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-all duration-200"
							class:left-0.5={!pioEnabled}
							class:left-5={pioEnabled}></div>
					</div>
				</button>
				{#if pioEnabled}
					<button
						class="w-full btn-regular rounded-md py-2 px-3 flex items-center gap-3 text-left active:scale-95 transition-all relative overflow-hidden"
						class:bg-(--btn-regular-bg-hover)={pioDraggable}
						onclick={togglePioDraggable}
					>
						<Icon icon="material-symbols:pan-tool-outline-rounded" class="text-[1.25rem] shrink-0" />
						<span class="flex-1">
							<span class="block text-sm">{i18n(I18nKey.pioDraggable)}</span>
							<span class="block text-xs opacity-60">{i18n(I18nKey.pioDraggableHint)}</span>
						</span>
						<div class="w-10 h-5 rounded-full transition-all duration-200 relative shrink-0"
							class:bg-(--primary)={pioDraggable}
							class:bg-(--btn-regular-bg-active)={!pioDraggable}>
							<div class="absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-all duration-200"
								class:left-0.5={!pioDraggable}
								class:left-5={pioDraggable}></div>
						</div>
					</button>
				{/if}
			</div>
		</div>
	{/if}

	{#if allowLayoutSwitch}
		<div class="mt-2 mb-2">
			<div
				class="flex gap-2 font-bold text-lg text-neutral-900 dark:text-neutral-100 transition relative ml-3 mb-2
				before:w-1 before:h-4 before:rounded-md before:bg-(--primary)
				before:absolute before:-left-3 before:top-1/2 before:-translate-y-1/2"
			>
				{i18n(I18nKey.settingsLayout)}
				<button
					aria-label="Reset to Default"
					class="btn-regular w-7 h-7 rounded-md active:scale-90"
					class:opacity-0={currentLayout === defaultLayout}
					class:pointer-events-none={currentLayout === defaultLayout}
					onclick={resetLayout}
				>
					<div class="text-(--btn-content)">
						<Icon icon="material-symbols:refresh" class="text-[0.875rem]" />
					</div>
				</button>
			</div>
			<div class="flex gap-2">
				<button
					aria-label={i18n(I18nKey.postListLayoutList)}
					class="flex-1 btn-regular rounded-md py-2 px-3 flex items-center justify-center gap-2 active:scale-95 transition-all relative overflow-hidden"
					class:opacity-60={currentLayout !== "list"}
					class:bg-(--btn-regular-bg-hover)={currentLayout === "list"}
					onclick={switchLayout}
				>
					<svg class="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
						<path d="M4 6h16v2H4zm0 5h16v2H4zm0 5h16v2H4z" />
					</svg>
					<span class="text-xs font-medium">{i18n(I18nKey.postListLayoutList)}</span>
					{#if currentLayout === "list"}
						<Icon icon="material-symbols:check-circle" class="text-[1rem] shrink-0 text-(--primary)" />
					{/if}
				</button>
				<button
					aria-label={i18n(I18nKey.postListLayoutGrid)}
					class="flex-1 btn-regular rounded-md py-2 px-3 flex items-center justify-center gap-2 active:scale-95 transition-all relative overflow-hidden"
					class:opacity-60={currentLayout !== "grid"}
					class:bg-(--btn-regular-bg-hover)={currentLayout === "grid"}
					onclick={switchLayout}
				>
					<svg class="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
						<path d="M3 3h7v7H3V3zm0 11h7v7H3v-7zm11-11h7v7h-7V3zm0 11h7v7h-7v-7z" />
					</svg>
					<span class="text-xs font-medium">{i18n(I18nKey.postListLayoutGrid)}</span>
					{#if currentLayout === "grid"}
						<Icon icon="material-symbols:check-circle" class="text-[1rem] shrink-0 text-(--primary)" />
					{/if}
				</button>
			</div>
		</div>
	{/if}

	{#if isUltrawidePostLayoutSwitchable}
		<div class="mt-2 mb-2">
			<div
				class="flex gap-2 font-bold text-lg text-neutral-900 dark:text-neutral-100 transition relative ml-3 mb-2
				before:w-1 before:h-4 before:rounded-md before:bg-(--primary)
				before:absolute before:-left-3 before:top-1/2 before:-translate-y-1/2"
			>
				{i18n(I18nKey.settingsFeatures)}
			</div>
			<div class="space-y-1">
				<button
					class="w-full btn-regular rounded-md py-2 px-3 flex items-center gap-3 text-left active:scale-95 transition-all relative overflow-hidden"
					class:bg-(--btn-regular-bg-hover)={ultrawidePostLayout}
					onclick={toggleUltrawidePostLayout}
				>
					<Icon icon="material-symbols:width-wide-outline" class="text-[1.25rem] shrink-0" />
					<span class="flex-1">
						<span class="block text-sm">{i18n(I18nKey.ultrawidePostLayout)}</span>
						<span class="block text-xs opacity-60">{i18n(I18nKey.ultrawidePostLayoutHint)}</span>
					</span>
					<div class="w-10 h-5 rounded-full transition-all duration-200 relative"
						class:bg-(--primary)={ultrawidePostLayout}
						class:bg-(--btn-regular-bg-active)={!ultrawidePostLayout}>
						<div class="absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-all duration-200"
							class:left-0.5={!ultrawidePostLayout}
							class:left-5={ultrawidePostLayout}></div>
					</div>
				</button>
			</div>
		</div>
	{/if}
</div>
{/if}
