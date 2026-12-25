import * as fs from "node:fs";
import * as path from "node:path";
import sharp from "sharp";

import { withBase } from "../config/siteConfig";
import type { Comic, ComicPage } from "../types/comic";

/**
 * 漫画板块扫描器
 *
 * 数据目录：public/images/comics/<本子文件夹>/
 * - 文件夹名 = 漫画 id（也作标题兜底）
 * - 图片文件按「自然顺序」排页（p2 在 p10 前面），不做相册那种打乱
 * - cover.webp / cover.jpg 不进正文页；封面缺失时用第一页
 * - 可选 info.json：{ "title": "...", "date": "YYYY-MM-DD" }
 *
 * 整个板块的密码与提示复用 src/config/albumConfig.ts（albumEncryptionConfig），
 * 加密是在页面层做的（见 src/pages/comics/），这里只负责列数据。
 */
const COMICS_DIR = path.join(process.cwd(), "public", "images", "comics");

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

const COVER_RE = /^cover\.(webp|jpg)$/i;

// 自然排序：1.webp < 2.webp < 10.webp，p2 < p10
const naturalCompare = new Intl.Collator("zh-CN", {
	numeric: true,
	sensitivity: "base",
}).compare;

// 扫描器会被列表页和详情页各调一次，缓存图片尺寸避免重复读文件
const imageSizeCache = new Map<
	string,
	{ width: number; height: number } | null
>();

async function getImageSize(
	filePath: string,
): Promise<{ width: number; height: number } | null> {
	if (imageSizeCache.has(filePath)) {
		return imageSizeCache.get(filePath) ?? null;
	}
	let size: { width: number; height: number } | null = null;
	try {
		// 从文件描述符读，绕开 Windows 下日文全角括号等路径的编码问题（同相册扫描器）
		const fd = fs.openSync(filePath, "r");
		try {
			const meta = await sharp(fs.readFileSync(fd)).metadata();
			if (meta.width && meta.height) {
				size = { width: meta.width, height: meta.height };
			}
		} finally {
			fs.closeSync(fd);
		}
	} catch {
		size = null;
	}
	imageSizeCache.set(filePath, size);
	return size;
}

interface ComicInfo {
	title?: string;
	date?: string;
}

function readComicInfo(folderPath: string): ComicInfo {
	const infoPath = path.join(folderPath, "info.json");
	if (!fs.existsSync(infoPath)) return {};
	try {
		const parsed = JSON.parse(fs.readFileSync(infoPath, "utf8"));
		return parsed && typeof parsed === "object" ? (parsed as ComicInfo) : {};
	} catch (error) {
		console.warn(
			`漫画 ${path.basename(folderPath)} 的 info.json 解析失败:`,
			error,
		);
		return {};
	}
}

async function readComic(
	folderPath: string,
	folderName: string,
): Promise<Comic | null> {
	const files = fs
		.readdirSync(folderPath, { withFileTypes: true })
		.filter(
			(entry) =>
				entry.isFile() &&
				IMAGE_EXTENSIONS.has(path.extname(entry.name).toLowerCase()) &&
				!COVER_RE.test(entry.name),
		)
		.map((entry) => entry.name)
		.sort(naturalCompare);

	if (files.length === 0) {
		console.warn(`漫画 ${folderName} 里没有图片，已跳过`);
		return null;
	}

	const info = readComicInfo(folderPath);
	const pages: ComicPage[] = [];
	for (const file of files) {
		const size = await getImageSize(path.join(folderPath, file));
		pages.push({
			src: withBase(`/images/comics/${folderName}/${file}`),
			width: size?.width,
			height: size?.height,
		});
	}

	let coverFile: string | null = null;
	if (fs.existsSync(path.join(folderPath, "cover.webp"))) {
		coverFile = "cover.webp";
	} else if (fs.existsSync(path.join(folderPath, "cover.jpg"))) {
		coverFile = "cover.jpg";
	}

	const today = new Date().toISOString().split("T")[0];
	return {
		id: folderName,
		title: (info.title || "").trim() || folderName,
		date: info.date || today,
		cover: coverFile
			? withBase(`/images/comics/${folderName}/${coverFile}`)
			: pages[0].src,
		pages,
	};
}

export async function scanComics(): Promise<Comic[]> {
	if (!fs.existsSync(COMICS_DIR)) return [];

	const folders = fs
		.readdirSync(COMICS_DIR, { withFileTypes: true })
		.filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
		.map((entry) => entry.name)
		.sort(naturalCompare);

	const comics: Comic[] = [];
	for (const folder of folders) {
		const comic = await readComic(path.join(COMICS_DIR, folder), folder);
		if (comic) comics.push(comic);
	}
	return comics;
}
