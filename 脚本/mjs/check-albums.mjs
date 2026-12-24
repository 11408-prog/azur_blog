/**
 * 检查一批素材图片里，哪些已经进了相册，哪些还没有
 *
 * 匹配方式（只读，不改任何相册文件）：
 *   1. 作品 ID + 页码：文件名里的 `123456_p0`（Pixiv 常见命名），
 *      和相册里同名/改名/转成 webp 后的文件都能对上；
 *   2. 图像相似度：文件名没有作品 ID 的图（比如推特随机名 `HaN9...jpg`），
 *      会把图片缩成 32x32 灰度图做归一化对比，能识别“压缩/改格式/改名”后的同一张图。
 *
 * 用法（在项目根目录执行）：
 *   node 脚本/mjs/check-albums.mjs <素材文件夹或文件...>
 *   node 脚本/mjs/check-albums.mjs ../../ArcticFox_AzurLane_Tag
 *   node 脚本/mjs/check-albums.mjs <文件夹> --json
 *   node 脚本/mjs/check-albums.mjs <文件夹> --threshold 0.25
 *
 * 注意：
 *   - 只扫描 public/images/albums 下的正式相册（跳过 Example 和 cover.*）；
 *   - 图像相似度阈值默认 0.25（平均灰度差异，越小越像；同一张图转换后约 0.05~0.1）；
 *   - 相似度是“近似判断”，极端相似的不同图片可能误判，结果会打印相似度供你核对；
 *   - 相册图片的签名缓存在 .workbuddy/cache/album-signatures.json，首次会慢一点。
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(SCRIPT_DIR, "..", "..");
const ALBUMS_DIR = path.join(ROOT, "public", "images", "albums");
const CACHE_FILE = path.join(
	path.resolve(ROOT, ".."),
	".workbuddy",
	"cache",
	"album-signatures.json",
);

const IMAGE_EXTENSIONS = new Set([
	".jpg",
	".jpeg",
	".png",
	".gif",
	".webp",
	".svg",
	".avif",
	".bmp",
	".tiff",
	".tif",
]);

function fail(message) {
	console.error(`\n[错误] ${message}\n`);
	process.exit(1);
}

function parseArgs(argv) {
	const options = { threshold: 0.25, json: false, inputs: [] };
	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i];
		if (arg === "--json") {
			options.json = true;
			continue;
		}
		if (arg === "--help" || arg === "-h") {
			options.help = true;
			continue;
		}
		if (arg === "--threshold") {
			const value = Number(argv[i + 1]);
			if (!Number.isFinite(value) || value <= 0) {
				fail("--threshold 需要一个正数，例如 --threshold 0.25");
			}
			options.threshold = value;
			i++;
			continue;
		}
		if (arg.startsWith("--")) fail(`未知参数：${arg}`);
		options.inputs.push(arg);
	}
	return options;
}

function workKey(fileName) {
	const match = path.basename(fileName).match(/^(\d+)_p(\d+)/i);
	return match ? `${match[1]}_p${Number(match[2])}` : null;
}

function listImagesRecursive(target) {
	if (!fs.existsSync(target)) fail(`找不到路径：${target}`);
	const stat = fs.statSync(target);
	if (stat.isFile()) {
		if (!IMAGE_EXTENSIONS.has(path.extname(target).toLowerCase())) {
			fail(`不是支持的图片格式：${target}`);
		}
		return [target];
	}
	const result = [];
	const visit = (dir) => {
		const entries = fs
			.readdirSync(dir, { withFileTypes: true })
			.filter((entry) => !entry.name.startsWith("."))
			.sort((a, b) => a.name.localeCompare(b.name, "zh-CN"));
		for (const entry of entries) {
			const full = path.join(dir, entry.name);
			if (entry.isDirectory()) visit(full);
			else if (IMAGE_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
				result.push(full);
			}
		}
	};
	visit(target);
	return result;
}

async function computeSignature(file) {
	const buffer = await sharp(file)
		.rotate()
		.resize(32, 32, { fit: "fill" })
		.grayscale()
		.raw()
		.toBuffer();
	let mean = 0;
	for (const value of buffer) mean += value;
	mean /= buffer.length || 1;
	let variance = 0;
	for (const value of buffer) variance += (value - mean) ** 2;
	const std = Math.sqrt(variance / (buffer.length || 1)) || 1;
	const signature = new Array(buffer.length);
	for (let i = 0; i < buffer.length; i++) {
		const z = Math.max(-127, Math.min(127, Math.round(((buffer[i] - mean) / std) * 32)));
		signature[i] = z;
	}
	return signature;
}

function signatureDistance(a, b) {
	if (!a || !b || a.length !== b.length) return Infinity;
	let total = 0;
	for (let i = 0; i < a.length; i++) total += Math.abs(a[i] - b[i]);
	return total / a.length / 32;
}

function loadCache() {
	try {
		if (!fs.existsSync(CACHE_FILE)) return {};
		return JSON.parse(fs.readFileSync(CACHE_FILE, "utf8"));
	} catch {
		return {};
	}
}

function saveCache(cache) {
	fs.mkdirSync(path.dirname(CACHE_FILE), { recursive: true });
	fs.writeFileSync(CACHE_FILE, JSON.stringify(cache), "utf8");
}

async function main() {
	const options = parseArgs(process.argv.slice(2));
	if (options.help || options.inputs.length === 0) {
		console.log(`用法：node 脚本/mjs/check-albums.mjs <素材文件夹或文件...> [--json] [--threshold 0.25]

检查素材图片里哪些已经进过相册，哪些还没进。
匹配方式：优先按作品 ID（文件名里的 123456_p0），没 ID 的按图像相似度。
只读，不改相册文件。`);
		return;
	}

	if (!fs.existsSync(ALBUMS_DIR)) fail(`找不到相册目录：${ALBUMS_DIR}`);

	// ---- 建立相册索引 ----
	const albums = fs
		.readdirSync(ALBUMS_DIR, { withFileTypes: true })
		.filter((entry) => entry.isDirectory() && !/Example/i.test(entry.name))
		.map((entry) => entry.name)
		.sort((a, b) => a.localeCompare(b, "zh-CN"));

	const albumFiles = [];
	const keyIndex = new Map(); // workKey -> [{ album, file }]
	for (const album of albums) {
		const dir = path.join(ALBUMS_DIR, album);
		for (const file of fs.readdirSync(dir)) {
			if (!IMAGE_EXTENSIONS.has(path.extname(file).toLowerCase())) continue;
			if (/^cover\./i.test(file)) continue;
			const entry = { album, file, full: path.join(dir, file), key: workKey(file) };
			albumFiles.push(entry);
			if (entry.key) {
				if (!keyIndex.has(entry.key)) keyIndex.set(entry.key, []);
				keyIndex.get(entry.key).push(entry);
			}
		}
	}

	// 只给“没有作品 ID 的相册图片”算图像签名，带 ID 的用 key 就够
	const cache = loadCache();
	const needSignature = albumFiles.filter((entry) => {
		if (entry.key) return false;
		const stat = fs.statSync(entry.full);
		const cached = cache[entry.full];
		return (
			!cached ||
			cached.mtimeMs !== stat.mtimeMs ||
			cached.size !== stat.size ||
			!Array.isArray(cached.sig)
		);
	});
	const noKeyAlbumEntries = albumFiles.filter((entry) => !entry.key);
	const signatures = new Map();
	let cacheChanged = false;
	for (const entry of noKeyAlbumEntries) {
		const stat = fs.statSync(entry.full);
		const cached = cache[entry.full];
		if (
			cached &&
			cached.mtimeMs === stat.mtimeMs &&
			cached.size === stat.size &&
			Array.isArray(cached.sig)
		) {
			signatures.set(entry.full, cached.sig);
		} else {
			try {
				const sig = await computeSignature(entry.full);
				signatures.set(entry.full, sig);
				cache[entry.full] = { mtimeMs: stat.mtimeMs, size: stat.size, sig };
				cacheChanged = true;
			} catch {
				// 单张图解析失败不影响整体检查
				signatures.set(entry.full, null);
			}
		}
	}
	if (cacheChanged) {
		try {
			saveCache(cache);
		} catch {
			// 缓存写不了就下次重算，不影响结果
		}
	}

	// ---- 扫描素材 ----
	const sourceFiles = [];
	for (const input of options.inputs) {
		const abs = path.isAbsolute(input) ? input : path.resolve(process.cwd(), input);
		sourceFiles.push(...listImagesRecursive(abs));
	}
	const uniqueSource = [...new Set(sourceFiles)];
	if (uniqueSource.length === 0) fail("素材里没有找到图片文件");

	const matched = [];
	const unmatched = [];
	for (const file of uniqueSource) {
		const key = workKey(file);
		const display = path.relative(process.cwd(), file).replace(/\\/g, "/");

		if (key && keyIndex.has(key)) {
			const hit = keyIndex.get(key)[0];
			matched.push({ file: display, by: "id", key, album: hit.album, albumFile: hit.file });
			continue;
		}

		// 没有 ID（或 ID 没命中）→ 图像相似度兜底
		let best = null;
		try {
			const sig = await computeSignature(file);
			for (const entry of noKeyAlbumEntries) {
				const other = signatures.get(entry.full);
				if (!other) continue;
				const distance = signatureDistance(sig, other);
				if (!best || distance < best.distance) {
					best = { distance, entry };
				}
			}
		} catch {
			// 图片损坏读不了，就当作未匹配并标注
		}

		if (best && best.distance <= options.threshold) {
			matched.push({
				file: display,
				by: "image",
				distance: Number(best.distance.toFixed(3)),
				album: best.entry.album,
				albumFile: best.entry.file,
			});
		} else {
			unmatched.push({
				file: display,
				key,
				closest: best
					? {
							album: best.entry.album,
							albumFile: best.entry.file,
							distance: Number(best.distance.toFixed(3)),
						}
					: null,
			});
		}
	}

	const result = {
		albumCount: albums.length,
		albumImageCount: albumFiles.length,
		sourceCount: uniqueSource.length,
		matchedCount: matched.length,
		unmatchedCount: unmatched.length,
		unmatched,
		matched,
	};

	if (options.json) {
		console.log(JSON.stringify(result, null, 2));
		return;
	}

	console.log(`\n相册：${albums.length} 个 / ${albumFiles.length} 张图`);
	console.log(`素材：${uniqueSource.length} 张`);
	console.log(
		`已收录：${matched.length} 张（作品ID匹配 ${matched.filter((m) => m.by === "id").length}，图像相似匹配 ${matched.filter((m) => m.by === "image").length}）`,
	);
	console.log(`未收录：${unmatched.length} 张\n`);

	if (unmatched.length > 0) {
		console.log("未收录清单：");
		for (const item of unmatched) {
			const hint =
				item.closest && item.closest.distance < 0.6
					? `  （最接近 ${item.closest.album}/${item.closest.albumFile}，差异 ${item.closest.distance}，未达阈值 ${options.threshold}）`
					: "";
			console.log(`  - ${item.file}${hint}`);
		}
		console.log("");
	} else {
		console.log("全部素材都已经在相册里了。\n");
	}
}

main().catch((error) => {
	fail(error instanceof Error ? error.message : String(error));
});
