// Keyboard and swipe navigation for the album photo detail page.
// Loaded only by src/pages/albums/[id]/[photo].astro.
//
// Listeners sit on document, so they keep working after Swup swaps the page
// content. The window flag stops duplicate handlers when Swup re-runs the script
// on a later visit. All lookups are done per event, so no per-page setup is
// needed.
(function () {
	if (window.__photoNavBound) return;
	window.__photoNavBound = true;

	var KEY_DIRECTIONS = { ArrowLeft: "prev", ArrowRight: "next" };
	var PANEL_IDS = ["display-setting", "advanced-setting", "nav-menu-panel"];
	var SWIPE_MIN_PX = 56;
	var SWIPE_MAX_MS = 900;
	var EDGE_GUARD_PX = 24;
	var swupHooksBound = false;

	function isPhotoPage() {
		return !!document.querySelector(
			"a[data-photo-nav], a[data-photo-back]",
		);
	}

	function lightboxOpen() {
		// Fancybox adds this class on <html> while a dialog is open; it has its
		// own arrow/Escape handling, so hands off during that.
		return document.documentElement.classList.contains("with-fancybox");
	}

	function panelOpen() {
		for (var i = 0; i < PANEL_IDS.length; i++) {
			var el = document.getElementById(PANEL_IDS[i]);
			if (el && !el.classList.contains("float-panel-closed")) return true;
		}
		return false;
	}

	function isTyping(target) {
		if (!target || !(target instanceof Element)) return false;
		return !!target.closest(
			'input, textarea, select, [contenteditable="true"], [contenteditable=""]',
		);
	}

	function canNavigate() {
		return isPhotoPage() && !lightboxOpen() && !panelOpen();
	}

	function follow(link) {
		if (!link || !link.href) return;
		// Use Swup when present so the transition / preload cache still applies.
		if (window.swup && typeof window.swup.navigate === "function") {
			window.swup.navigate(link.href);
		} else {
			window.location.href = link.href;
		}
	}

	function go(direction) {
		follow(
			document.querySelector(
				'a[data-photo-nav="' + direction + '"][href]',
			),
		);
	}

	function backToAlbum() {
		follow(document.querySelector("a[data-photo-back][href]"));
	}

	function isPhotoDetailUrl(value) {
		if (!value || typeof value !== "string") return false;
		try {
			var pathname = new URL(value, window.location.origin).pathname;
			return /\/albums\/[^/]+\/\d+\/?$/.test(pathname);
		} catch (error) {
			return false;
		}
	}

	function bindSwupHooks() {
		if (swupHooksBound) return;
		var hooks = window.swup && window.swup.hooks;
		if (!hooks || typeof hooks.on !== "function") return;
		swupHooksBound = true;

		hooks.on("visit:start", function (visit) {
			if (!visit || !visit.scroll) return;
			// 同一相册里前后翻图时保持当前滚动位置；否则 Swup 每次都会把页面
			// 弹回顶部。离开详情页（回相册/去别的页面）仍按默认滚到顶部。
			if (
				isPhotoDetailUrl(visit.from && visit.from.url) &&
				isPhotoDetailUrl(visit.to && visit.to.url)
			) {
				visit.scroll.reset = false;
				visit.scroll.target = false;
			}
		});
	}

	document.addEventListener("keydown", function (event) {
		if (
			event.defaultPrevented ||
			event.altKey ||
			event.ctrlKey ||
			event.metaKey
		) {
			return;
		}
		if (!canNavigate() || isTyping(event.target)) return;

		var direction = KEY_DIRECTIONS[event.key];
		if (direction) {
			event.preventDefault();
			go(direction);
			return;
		}
		if (event.key === "Escape") {
			event.preventDefault();
			backToAlbum();
		}
	});

	var touchStart = null;

	document.addEventListener(
		"touchstart",
		function (event) {
			if (event.touches.length !== 1 || !canNavigate()) {
				touchStart = null;
				return;
			}
			var touch = event.touches[0];
			touchStart = {
				x: touch.clientX,
				y: touch.clientY,
				at: Date.now(),
			};
		},
		{ passive: true },
	);

	document.addEventListener(
		"touchend",
		function (event) {
			var start = touchStart;
			touchStart = null;
			if (!start || !canNavigate()) return;

			var touch = event.changedTouches && event.changedTouches[0];
			if (!touch) return;

			var dx = touch.clientX - start.x;
			var dy = touch.clientY - start.y;
			var elapsed = Date.now() - start.at;
			if (elapsed > SWIPE_MAX_MS) return;
			if (Math.abs(dx) < SWIPE_MIN_PX) return;
			if (Math.abs(dx) < Math.abs(dy) * 1.5) return;

			// Stay away from screen edges so the browser's own back gesture can
			// still work.
			if (
				start.x <= EDGE_GUARD_PX ||
				start.x >= window.innerWidth - EDGE_GUARD_PX
			) {
				return;
			}

			go(dx < 0 ? "next" : "prev");
		},
		{ passive: true },
	);

	// Bind as early as possible; on a fresh page load window.swup may only
	// appear once Swup enables.
	document.addEventListener("swup:enable", bindSwupHooks);
	document.addEventListener("astro:page-load", bindSwupHooks);
	bindSwupHooks();
})();
