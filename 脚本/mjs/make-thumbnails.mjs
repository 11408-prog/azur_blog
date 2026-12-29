#!/usr/bin/env node
/**
 * 给相册图片批量生成列表用缩略图（WebP，默认宽 400、质量 72）。
 *
 * 输出：public/images/albums/<相册>/thumbs/<原文件名去扩展名>.webp
 * 相册扫描器（src/utils/album-scanner.ts）检测到缩略图存在时会写入
 * photo.thumbnail，列表页/详情页相关推荐优先用它，照片详情主图和灯箱仍用原图。
 *
 * 缩略图是派生物：已被 .gitignore 忽略、不入库；deploy-pages.ps1 和
 * build-and-open.ps1 在构建前会自动增量生成。新增/替换相册图片后跑一次即可。
 *
 * 用法：
 *   node 脚本/mjs/make-thumbnails.mjs               增量生成（只补缺失/原图更新的）
 *   node 脚本/mjs/make-thumbnails.mjs --dry-run     只统计，不写文件
 *   node 脚本/mjs/make-thumbnails.mjs --force       全部重生成
 *   node 脚本/mjs/make-thumbnails.mjs 碧蓝航线-5   只处理指定相册
 *   node 脚本/mjs/make-thumbnails.mjs --width 360 --quality 70
 *   node 脚本/mjs/make-thumbnails.mjs --help
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = path.resolve(
	path.dirname(fileURLToPath(import.meta.url)),
	"..",
	"..",
);
const ALBUMS_DIR = path.join(ROOT, "public", "images", "albums");
const THUMBS_DIR_NAME = "thumbs";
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

const HELP = `给相册图片生成列表缩略图（WebP）

用法:
  node 脚本/mjs/make-thumbnails.mjs [相册名...] [选项]

选项:
  --dry-run         只统计，不创建目录、不写文件
  --force           忽略已有缩略图，全部重新生成
  --width <px>      缩略图最大宽度，默认 400（不放大原图）
  --quality <1-100> WebP 质量，默认 72
  --help, -h        显示本帮助

说明:
  - 输出到 public/images/albums/<相册>/thumbs/<原名>.webp
  - 默认增量：已有且不比原图旧的跳过；原图删除后遗留的缩略图会顺手清理
  - 相册扫描器只在 thumbs/ 里有对应文件时才使用缩略图，否则回退原图
  - deploy-pages.ps1 / build-and-open.ps1 构建前会自动调用（增量，很快）
`;

const options = {
	dryRun: false,
	force: false,
	width: 400,
	quality: 72,
	albums: [],
};
const cliArgs = process.argv.slice(2);
for (let i = 0; i < cliArgs.length; i++) {
	const arg = cliArgs[i];
	if (arg === "--help" || arg === "-h") {
		console.log(HELP);
		process.exit(0);
	} else if (arg === "--dry-run") {
		options.dryRun = true;
	} else if (arg === "--force") {
		options.force = true;
	} else if (arg === "--width" || arg === "--quality") {
		const value = Number(cliArgs[++i]);
		if (!Number.isFinite(value) || value <= 0) {
			console.error(`[错误] ${arg} 需要一个正整数`);
			process.exit(1);
		}
		if (arg === "--width") options.width = Math.min(1600, Math.max(64, Math.round(value)));
		else options.quality = Math.min(100, Math.max(1, Math.round(value)));
	} else if (arg.startsWith("-")) {
		console.error(`[错误] 不认识的选项：${arg}（--help 查看用法）`);
		process.exit(1);
	} else {
		options.albums.push(arg);
	}
}

if (!fs.existsSync(ALBUMS_DIR)) {
	console.error(`[错误] 找不到相册目录：${path.relative(ROOT, ALBUMS_DIR)}`);
	process.exit(1);
}

function isImageFile(name) {
	return IMAGE_EXTENSIONS.has(path.extname(name).toLowerCase());
}

function isCover(name) {
	return /^cover\.(webp|jpg)$/i.test(name);
}

function planAlbum(albumDir, albumName) {
	const entries = fs.readdirSync(albumDir, { withFileTypes: true });
	const files = entries
		.filter((e) => e.isFile() && isImageFile(e.name) && !isCover(e.name))
		.map((e) => e.name);
	const present = new Set(files);

	// 和扫描器一致：同名 .webp 存在时，原 jpg/jpeg/png 不会被当成照片
	const actualFiles = files.filter((file) => {
		const ext = path.extname(file).toLowerCase();
		if (ext === ".jpg" || ext === ".jpeg" || ext === ".png") {
			const base = path.basename(file, ext);
			if (present.has(`${base}.webp`)) return false;
		}
		return true;
	});

	const thumbsDir = path.join(albumDir, THUMBS_DIR_NAME);
	const wantedThumbs = new Set();
	const jobs = [];
	let upToDate = 0;

	for (const file of actualFiles) {
		const src = path.join(albumDir, file);
		// 同名不同扩展的源图会映射到同一个缩略图名；这里只保留第一个（webp 优先）
		const thumbName = `${path.basename(file, path.extname(file))}.webp`;
		if (wantedThumbs.has(thumbName)) continue;
		wantedThumbs.add(thumbName);

		const dest = path.join(thumbsDir, thumbName);
		if (!options.force && fs.existsSync(dest)) {
			const outStat = fs.statSync(dest);
			const srcStat = fs.statSync(src);
			if (outStat.size > 0 && outStat.mtimeMs >= srcStat.mtimeMs) {
				upToDate++;
				continue;
			}
		}
		jobs.push({ albumName, src, dest });
	}

	// 相册列表卡片用的封面也出一张缩略图（cover.webp/jpg → thumbs/cover.webp），
	// 否则列表页会直接加载原封面（个别 1.4MB），手机首屏很慢。
	for (const coverName of ["cover.webp", "cover.jpg"]) {
		const coverSrc = path.join(albumDir, coverName);
		if (!fs.existsSync(coverSrc)) continue;
		const thumbName = "cover.webp";
		// 不覆盖照片缩略图同名的情况（正常照片不会叫 cover.webp，isCover 已排除）
		if (!wantedThumbs.has(thumbName)) {
			wantedThumbs.add(thumbName);
			const dest = path.join(thumbsDir, thumbName);
			let skip = false;
			if (!options.force && fs.existsSync(dest)) {
				const outStat = fs.statSync(dest);
				const srcStat = fs.statSync(coverSrc);
				if (outStat.size > 0 && outStat.mtimeMs >= srcStat.mtimeMs) {
					upToDate++;
					skip = true;
				}
			}
			if (!skip) jobs.push({ albumName, src: coverSrc, dest });
		}
		break; // cover.webp 优先，存在的那个就是扫描器用的封面
	}

	const stale = [];
	if (fs.existsSync(thumbsDir)) {
		for (const name of fs.readdirSync(thumbsDir)) {
			if (name.toLowerCase().endsWith(".webp") && !wantedThumbs.has(name)) {
				stale.push(path.join(thumbsDir, name));
			}
		}
	}

	return { jobs, stale, upToDate };
}

async function runPool(items, concurrency, worker) {
	let next = 0;
	const runners = Array.from(
		{ length: Math.min(concurrency, items.length) },
		async () => {
			while (next < items.length) {
				const index = next++;
				await worker(items[index], index);
			}
		},
	);
	await Promise.all(runners);
}

async function main() {
	const allAlbumDirs = fs
		.readdirSync(ALBUMS_DIR, { withFileTypes: true })
		.filter((e) => e.isDirectory() && !e.name.startsWith("."))
		.map((e) => e.name)
		.sort((a, b) => a.localeCompare(b, "zh-CN"));

	let albumNames = allAlbumDirs;
	if (options.albums.length > 0) {
		albumNames = [];
		for (const requested of options.albums) {
			const match = allAlbumDirs.find((name) => name === requested);
			if (!match) {
				console.error(`[错误] 找不到相册目录：${requested}`);
				process.exit(1);
			}
			albumNames.push(match);
		}
	}

	const plans = [];
	let totalJobs = 0;
	let totalUpToDate = 0;
	let totalStale = 0;
	for (const albumName of albumNames) {
		const plan = planAlbum(path.join(ALBUMS_DIR, albumName), albumName);
		plans.push({ albumName, ...plan });
		totalJobs += plan.jobs.length;
		totalUpToDate += plan.upToDate;
		totalStale += plan.stale.length;
	}

	for (const p of plans) {
		if (p.jobs.length || p.stale.length) {
			console.log(
				`  ${p.albumName}: 待生成 ${p.jobs.length}，最新 ${p.upToDate}，清理过期 ${p.stale.length}`,
			);
		}
	}

	if (options.dryRun) {
		console.log(
			`[dry-run] 缩略图 ${options.width}px/q${options.quality}：将生成 ${totalJobs}，最新 ${totalUpToDate}，清理 ${totalStale}；没有写文件。`,
		);
		return;
	}

	let done = 0;
	let failed = 0;

	for (const p of plans) {
		for (const file of p.stale) {
			fs.unlinkSync(file);
		}
		if (p.jobs.length > 0) {
			fs.mkdirSync(path.join(ALBUMS_DIR, p.albumName, THUMBS_DIR_NAME), {
				recursive: true,
			});
		}
	}

	if (totalStale > 0) {
		console.log(`[清理] 删除 ${totalStale} 张过期缩略图`);
	}

	const concurrency = Math.min(4, Math.max(1, os.cpus().length));
	await runPool(plans.flatMap((p) => p.jobs), concurrency, async (job) => {
		try {
			await sharp(job.src, { animated: false })
				.rotate()
				.resize({ width: options.width, withoutEnlargement: true })
				.webp({ quality: options.quality })
				.toFile(job.dest);
			done++;
			if (done % 50 === 0) {
				console.log(`  ...已生成 ${done}/${totalJobs}`);
			}
		} catch (error) {
			failed++;
			const rel = path
				.relative(ROOT, job.src)
				.replaceAll("\\", "/");
			const message =
				error instanceof Error ? error.message : String(error);
			console.warn(`[warn] 无法转换 ${rel}：${message}`);
		}
	});

	console.log(
		`[ok] 缩略图完成（${options.width}px/q${options.quality}）：生成 ${done}，最新 ${totalUpToDate}，清理 ${totalStale}，失败 ${failed}`,
	);
	if (failed > 0) {
		console.log("     失败的文件会在下次运行时重试；页面会回退使用原图。");
	}
}

await main();
