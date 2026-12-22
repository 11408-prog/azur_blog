// Grouped filter for the albums page only.
// Tags are namespaced as "dimension:value". Each dimension has its own row of
// tabs; selecting is single-choice within a row and AND across rows.
// This is intentionally separate from the shared filter-tabs-handler.js used
// by diary/ai-tools/other pages - changing that would affect them too.

(function () {
	var CONTAINER_ID = "album-filters";
	var GRID_ID = "albums-grid";
	var NO_RESULTS_ID = "no-results";

	function initAlbumFilters() {
		var container = document.getElementById(CONTAINER_ID);
		var grid = document.getElementById(GRID_ID);
		if (!container || !grid) return;

		var groups = container.querySelectorAll(".filter-tabs");
		if (groups.length === 0) return;

		var cards = Array.prototype.slice.call(
			grid.querySelectorAll(".album-card"),
		);
		var noResults = document.getElementById(NO_RESULTS_ID);
		var selection = {};

		function apply() {
			var visible = 0;

			cards.forEach(function (card) {
				var show = true;

				Object.keys(selection).forEach(function (dimension) {
					var wanted = selection[dimension];
					if (!wanted || wanted === "all") return;

					var attr = "dim" + dimension.charAt(0).toUpperCase() + dimension.slice(1);
					var raw = card.getAttribute("data-dim-" + dimension) || "";
					var values = raw.split(",").filter(Boolean);
					if (values.indexOf(wanted) === -1) show = false;
				});

				card.classList.toggle("filtered-out", !show);
				if (show) visible++;
			});

			if (noResults) noResults.classList.toggle("hidden", visible > 0);
		}

		groups.forEach(function (group) {
			var tabs = group.querySelectorAll(".filter-tabs-item");
			var first = tabs[0];
			var attr = first ? first.dataset.filterAttr : null;
			if (!attr) return;

			var dimension = attr.replace(/^dim-/, "");

			tabs.forEach(function (tab) {
				tab.addEventListener("click", function () {
					tabs.forEach(function (t) {
						t.classList.remove("active");
					});
					tab.classList.add("active");
					selection[dimension] = tab.dataset.filterValue || "all";
					apply();
				});
			});

			var active = group.querySelector(".filter-tabs-item.active");
			selection[dimension] = active
				? active.dataset.filterValue || "all"
				: "all";
		});

		apply();
	}

	function onInit() {
		initAlbumFilters();
	}

	if (document.readyState === "loading") {
		document.addEventListener("DOMContentLoaded", onInit);
	} else {
		onInit();
	}

	document.addEventListener("astro:page-load", onInit);
})();
