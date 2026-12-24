/**
 * 生成相册照片的感知签名（dHash + 4×4 色调网格），用于详情页的「同相册其他照片」相似推荐。
 *
 * 用法：node 脚本/mjs/build-album-similarity.mjs
 * 输出：src/data/album-similarity.json（按文件 mtime 增量，已有且未改的图片直接复用）
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(SCRIPT_DIR, "..", "..");
const ALBUMS_DIR = path.join(ROOT, "public/images/albums");
const OUT_FILE = path.join(ROOT, "src/data/album-similarity.json");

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

const hex2 = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");

async function computeSignature(filePath) {
	const base = sharp(filePath, { failOn: "none", animated: false }).rotate();

	const [hashBuffer, colorBuffer] = await Promise.all([
		base
			.clone()
			.resize(9, 8, { fit: "fill" })
			.grayscale()
			.raw()
			.toBuffer(),
		base
			.clone()
			.resize(4, 4, { fit: "fill" })
			.removeAlpha()
			.raw()
			.toBuffer(),
	]);

	let bits = "";
	for (let y = 0; y < 8; y++) {
		for (let x = 0; x < 8; x++) {
			const left = hashBuffer[y * 9 + x] ?? 0;
			const right = hashBuffer[y * 9 + x + 1] ?? 0;
			bits += left > right ? "1" : "0";
		}
	}
	const h = BigInt(`0b${bits}`).toString(16).padStart(16, "0");

	const channels = 3;
	let c = "";
	for (let i = 0; i < 16; i++) {
		const offset = i * channels;
		c += hex2(colorBuffer[offset] ?? 0);
		c += hex2(colorBuffer[offset + 1] ?? 0);
		c += hex2(colorBuffer[offset + 2] ?? 0);
	}

	return { h, c };
}

async function mapWithConcurrency(items, limit, worker) {
	const results = new Array(items.length);
	let cursor = 0;
	const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
		while (cursor < items.length) {
			const index = cursor++;
			results[index] = await worker(items[index], index);
		}
	});
	await Promise.all(runners);
	return results;
}

async function main() {
	if (!fs.existsSync(ALBUMS_DIR)) {
		console.error(`相册目录不存在：${ALBUMS_DIR}`);
		process.exit(1);
	}

	let previous = {};
	if (fs.existsSync(OUT_FILE)) {
		try {
			previous = JSON.parse(fs.readFileSync(OUT_FILE, "utf8"));
		} catch (error) {
			console.warn("旧 album-similarity.json 无法解析，全部重算：", error.message);
		}
	}

	const folders = fs
		.readdirSync(ALBUMS_DIR, { withFileTypes: true })
		.filter((entry) => entry.isDirectory())
		.map((entry) => entry.name)
		.sort();

	const result = {};
	let computed = 0;
	let reused = 0;
	let failed = 0;

	for (const folder of folders) {
		const folderPath = path.join(ALBUMS_DIR, folder);
		const infoPath = path.join(folderPath, "info.json");
		if (!fs.existsSync(infoPath)) continue;

		let info;
		try {
			info = JSON.parse(fs.readFileSync(infoPath, "utf8"));
		} catch {
			continue;
		}
		if (info.hidden === true || info.mode === "external") continue;

		const files = fs
			.readdirSync(folderPath)
			.filter((file) => {
				const ext = path.extname(file).toLowerCase();
				return (
					IMAGE_EXTENSIONS.has(ext) &&
					file !== "cover.jpg" &&
					file !== "cover.webp"
				);
			})
			.sort();

		const oldAlbum = previous[folder] ?? {};
		const signatures = await mapWithConcurrency(files, 4, async (file) => {
			const filePath = path.join(folderPath, file);
			const stat = fs.statSync(filePath);
			const old = oldAlbum[file];
			if (old && old.t === stat.mtimeMs && typeof old.h === "string" && typeof old.c === "string") {
				reused++;
				return [file, old];
			}
			try {
				const sig = await computeSignature(filePath);
				computed++;
				return [file, { ...sig, t: stat.mtimeMs }];
			} catch (error) {
				failed++;
				console.warn(`跳过无法解析的图片：${folder}/${file}（${error.message}）`);
				return null;
			}
		});

		const albumMap = {};
		for (const item of signatures) {
			if (item) albumMap[item[0]] = item[1];
		}
		if (Object.keys(albumMap).length > 0) {
			result[folder] = albumMap;
		}
	}

	const lines = ["{"];
	const albumKeys = Object.keys(result).sort();
	albumKeys.forEach((album, albumIndex) => {
		const entries = Object.keys(result[album]).sort();
		lines.push(`  ${JSON.stringify(album)}: {`);
		entries.forEach((file, fileIndex) => {
			const s = result[album][file];
			const comma = fileIndex < entries.length - 1 ? "," : "";
			lines.push(
				`    ${JSON.stringify(file)}: { "h": ${JSON.stringify(s.h)}, "c": ${JSON.stringify(s.c)}, "t": ${Number(s.t)} }${comma}`,
			);
		});
		const albumComma = albumIndex < albumKeys.length - 1 ? "," : "";
		lines.push(`  }${albumComma}`);
	});
	lines.push("}");

	fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
	fs.writeFileSync(OUT_FILE, `${lines.join("\n")}\n`, "utf8");

	console.log(
		`完成：${albumKeys.length} 个相册，复用 ${reused} 张，新算 ${computed} 张，失败 ${failed} 张 → ${path.relative(ROOT, OUT_FILE)}`,
	);
}

await main();
