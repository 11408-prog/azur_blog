import * as fs from "node:fs";
import * as path from "node:path";
import sharp from "sharp";

import { albumEncryptionConfig } from "../config/albumConfig";
import { withBase } from "../config/siteConfig";
import type { AlbumGroup, Photo } from "../types/album";

export async function scanAlbums(): Promise<AlbumGroup[]> {
	const albumsDir = path.join(process.cwd(), "public/images/albums");
	const albums: AlbumGroup[] = [];

	// 检查目录是否存在
	if (!fs.existsSync(albumsDir)) {
		console.warn("相册目录不存在:", albumsDir);
		return [];
	}

	// 获取所有子文件夹
	const albumFolders = fs
		.readdirSync(albumsDir, { withFileTypes: true })
		.filter((dirent) => dirent.isDirectory())
		.map((dirent) => dirent.name);

	// 处理每个相册文件夹
	for (const folder of albumFolders) {
		const albumPath = path.join(albumsDir, folder);
		const album = await processAlbumFolder(albumPath, folder);
		if (album) {
			albums.push(album);
		}
	}

	return albums;
}

async function processAlbumFolder(
	folderPath: string,
	folderName: string,
): Promise<AlbumGroup | null> {
	// 检查必要文件
	const infoPath = path.join(folderPath, "info.json");

	if (!fs.existsSync(infoPath)) {
		console.warn(`相册 ${folderName} 缺少 info.json 文件`);
		return null;
	}

	// 读取相册信息
	const infoContent = fs.readFileSync(infoPath, "utf-8");
	interface AlbumInfo {
		mode?: string;
		cover?: string;
		photos?: Record<string, unknown>[];
		hidden?: boolean;
		title?: string;
		description?: string;
		date?: string;
		location?: string;
		tags?: string[];
		/** 为 true 时使用 albumConfig.ts 的全局统一密码/提示词 */
		encrypted?: boolean;
		password?: string;
		passwordHint?: string;
	}
	let info: AlbumInfo;
	try {
		info = JSON.parse(infoContent);
	} catch (e) {
		console.error(`相册 ${folderName} 的 info.json 格式错误:`, e);
		return null;
	}

	// 检查是否为外链模式
	const isExternalMode = info.mode === "external";
	let photos: Photo[] = [];
	let cover: string;

	if (isExternalMode) {
		// 外链模式：从 info.json 中获取封面和照片
		if (!info.cover) {
			console.warn(`相册 ${folderName} 外链模式缺少 cover 字段`);
			return null;
		}

		cover = info.cover as string;
		photos = processExternalPhotos(
			(info.photos ?? []) as Parameters<typeof processExternalPhotos>[0],
			folderName,
		);
	} else {
		// 本地模式：优先用 info.json 的 cover 字段（相册目录内的图片文件名），
		// 其次回退到固定的 cover.webp / cover.jpg 文件
		const localImageExtensions = [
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
		];
		const requestedCover = (info.cover || "").trim();
		let coverFile: string | null = null;

		if (requestedCover) {
			if (
				path.basename(requestedCover) !== requestedCover ||
				requestedCover.includes("/") ||
				requestedCover.includes("\\")
			) {
				console.warn(
					`相册 ${folderName} 的 cover 字段只能写相册目录内的图片文件名（不能带路径）: ${requestedCover}`,
				);
			} else if (
				!localImageExtensions.includes(
					path.extname(requestedCover).toLowerCase(),
				)
			) {
				console.warn(
					`相册 ${folderName} 的 cover 字段不是图片文件（支持 ${localImageExtensions.join("/")}）: ${requestedCover}`,
				);
			} else {
				// 同名 .webp 存在时优先用 webp：既兼容批量转 webp 后原图（png/jpg）被删的情况，
				// 也与照片列表的规则一致
				const coverExt = path.extname(requestedCover);
				const coverBase = path.basename(requestedCover, coverExt);
				const webpSibling = `${coverBase}.webp`;
				const requestedExists = fs.existsSync(
					path.join(folderPath, requestedCover),
				);
				const webpSiblingExists =
					coverExt.toLowerCase() !== ".webp" &&
					fs.existsSync(path.join(folderPath, webpSibling));

				if (!requestedExists && !webpSiblingExists) {
					console.warn(
						`相册 ${folderName} 的 cover 指定文件不存在: ${requestedCover}`,
					);
				} else {
					coverFile = webpSiblingExists ? webpSibling : requestedCover;
				}
			}
		}

		if (!coverFile) {
			// 没写 cover、或 cover 写错文件时，仍回退到默认封面文件
			if (fs.existsSync(path.join(folderPath, "cover.webp"))) {
				coverFile = "cover.webp";
			} else if (fs.existsSync(path.join(folderPath, "cover.jpg"))) {
				coverFile = "cover.jpg";
			}
		}

		if (!coverFile) {
			console.warn(
				`相册 ${folderName} 缺少封面：在 info.json 里加 "cover": "相册目录内的图片文件名"，或放 cover.webp / cover.jpg`,
			);
			return null;
		}

		// 站点部署在子路径（/azur_blog）下时必须带 base，否则图片指向域名根，线上 404
		cover = withBase(`/images/albums/${folderName}/${coverFile}`);
		photos = await scanPhotos(folderPath, folderName);
	}

	// 检查是否隐藏相册
	if (info.hidden === true) {
		console.log(`相册 ${folderName} 已设置为隐藏，跳过显示`);
		return null;
	}

	// 加密解析：
	// - info.json 写 "encrypted": true → 使用 albumConfig.ts 的统一密码/提示词
	// - info.json 显式写 password → 优先使用单相册的密码/提示词（兼容旧写法）
	const encrypted = info.encrypted === true || Boolean(info.password);
	const password = encrypted
		? info.password || albumEncryptionConfig.password || undefined
		: undefined;
	const passwordHint = password
		? info.passwordHint || albumEncryptionConfig.passwordHint || undefined
		: undefined;
	if (encrypted && !password) {
		console.warn(
			`相册 ${folderName} 启用了加密，但既是空密码、全局密码也为空（检查 src/config/albumConfig.ts），本次不加密`,
		);
	}

	// 列表卡片用小封面：优先 thumbs/cover.webp（cover.webp/jpg 的缩略图）；
	// info.cover 指向某张照片时直接用该照片的 thumbnail。没有就回退原封面。
	let coverThumb: string | undefined;
	if (!isExternalMode) {
		const coverFileName = cover.slice(cover.lastIndexOf("/") + 1);
		if (/^cover\.(webp|jpg)$/i.test(coverFileName)) {
			if (fs.existsSync(path.join(folderPath, "thumbs", "cover.webp"))) {
				coverThumb = withBase(
					`/images/albums/${folderName}/thumbs/cover.webp`,
				);
			}
		} else {
			coverThumb = photos.find((photo) => photo.src === cover)?.thumbnail;
		}
	}

	// 构建相册对象
	return {
		id: folderName,
		title: info.title || folderName,
		description: info.description || "",
		cover,
		coverThumb,
		date: info.date || new Date().toISOString().split("T")[0],
		location: info.location || "",
		tags: info.tags || [],
		photos,
		password,
		passwordHint,
	};
}

// 图片尺寸缓存：scanAlbums 会被 3 个页面各调一次，避免重复读 1391 张图
const imageSizeCache = new Map<string, { width: number; height: number }>();

/** 稳定哈希（FNV-1a 32 位），用于确定性打乱顺序 */
export function stableHash(input: string): number {
	let hash = 0x811c9dc5;
	for (let i = 0; i < input.length; i++) {
		hash ^= input.charCodeAt(i);
		hash = Math.imul(hash, 0x01000193);
	}
	return hash >>> 0;
}

async function getImageSize(
	filePath: string,
): Promise<{ width: number; height: number } | null> {
	const cached = imageSizeCache.get(filePath);
	if (cached) return cached;
	try {
		// 直接用路径在 Windows 下遇到日文全角括号会解析失败（"Input file is missing"），
		// 改从文件描述符读，绕开路径编码问题
		const fd = fs.openSync(filePath, "r");
		let meta: { width?: number; height?: number } | null = null;
		try {
			meta = await sharp(fs.readFileSync(fd)).metadata();
		} finally {
			fs.closeSync(fd);
		}
		if (!meta || !meta.width || !meta.height) return null;
		const size = { width: meta.width, height: meta.height };
		imageSizeCache.set(filePath, size);
		return size;
	} catch {
		return null;
	}
}

async function scanPhotos(
	folderPath: string,
	albumId: string,
): Promise<Photo[]> {
	const photos: Photo[] = [];
	const files = fs.readdirSync(folderPath);

	const imageExtensions = [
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
	];

	const imageFiles = files.filter((file) => {
		const ext = path.extname(file).toLowerCase();
		return (
			imageExtensions.includes(ext) &&
			file !== "cover.jpg" &&
			file !== "cover.webp"
		);
	});

	const fileWebpMap = new Map<string, string>();
	for (const file of imageFiles) {
		const baseName = path.basename(file, path.extname(file));
		const ext = path.extname(file).toLowerCase();
		if (ext === ".jpg" || ext === ".jpeg" || ext === ".png") {
			if (imageFiles.includes(`${baseName}.webp`)) {
				fileWebpMap.set(file, `${baseName}.webp`);
			}
		}
	}

	// 打乱展示顺序：按「相册名 + 文件名」哈希确定性排序，避免同一 Pixiv 作品的多张图
	// （xxx_p0/p1/p2...）按文件名聚在一起造成审美疲劳；同一套文件每次构建顺序一致
	const shuffledFiles = imageFiles
		.map((file) => ({ file, key: stableHash(`${albumId}|${file}`) }))
		.sort((a, b) => a.key - b.key || a.file.localeCompare(b.file))
		.map((entry) => entry.file);

	for (let index = 0; index < shuffledFiles.length; index++) {
		const file = shuffledFiles[index];
		const filePath = path.join(folderPath, file);
		const stats = fs.statSync(filePath);

		const { baseName, tags } = parseFileName(file);

		// 同封面：照片也要带 base，否则详情页每张图都 404
		const actualFile = fileWebpMap.get(file) || file;
		const src = withBase(`/images/albums/${albumId}/${actualFile}`);

		// 缩略图由 脚本/mjs/make-thumbnails.mjs 生成在相册目录的 thumbs/ 下；
		// 存在时才给 thumbnail（没生成过的环境回退原图，例如 CI 直接 pnpm build）
		const thumbName = `${path.basename(actualFile, path.extname(actualFile))}.webp`;
		const thumbExists = fs.existsSync(
			path.join(folderPath, "thumbs", thumbName),
		);
		const thumbnail = thumbExists
			? withBase(`/images/albums/${albumId}/thumbs/${thumbName}`)
			: undefined;

		// 读取真实尺寸：有 width/height 后浏览器能提前锁定宽高比，
		// 避免 CSS 多列瀑布流在图片陆续加载时反复重新平衡导致的跳动
		const size = await getImageSize(path.join(folderPath, actualFile));

		photos.push({
			id: `${albumId}-photo-${index}`,
			src,
			thumbnail,
			alt: baseName,
			title: baseName,
			tags: tags,
			date: stats.mtime.toISOString().split("T")[0],
			width: size?.width,
			height: size?.height,
		});
	}

	return photos;
}

function processExternalPhotos(
	externalPhotos: {
		src: string;
		id?: string;
		thumbnail?: string;
		alt?: string;
		title?: string;
		description?: string;
		tags?: string[];
		date?: string;
		location?: string;
		width?: number;
		height?: number;
	}[],
	albumId: string,
): Photo[] {
	const photos: Photo[] = [];

	externalPhotos.forEach((photo, index) => {
		if (!photo.src) {
			console.warn(`相册 ${albumId} 的第 ${index + 1} 张照片缺少 src 字段`);
			return;
		}

		photos.push({
			id: photo.id || `${albumId}-external-photo-${index}`,
			src: photo.src,
			thumbnail: photo.thumbnail,
			alt: photo.alt || photo.title || `Photo ${index + 1}`,
			title: photo.title,
			description: photo.description,
			tags: photo.tags || [],
			date: photo.date || new Date().toISOString().split("T")[0],
			location: photo.location,
			width: photo.width,
			height: photo.height,
			// camera: photo.camera,
			// lens: photo.lens,
			// settings: photo.settings,
		});
	});

	return photos;
}

function parseFileName(fileName: string): { baseName: string; tags: string[] } {
	// 匹配文件名中的标签，格式为：文件名_标签1_标签2.扩展名
	const parts = path.basename(fileName, path.extname(fileName)).split("_");

	if (parts.length >= 3) {
		// 前 N-2 部分作为基本名称，最后 2 部分作为标签
		const baseName = parts.slice(0, -2).join("_");
		const tags = parts.slice(-2);
		return { baseName, tags };
	}

	if (parts.length === 2) {
		// 第一部分作为基本名称，第二部分作为标签
		return { baseName: parts[0], tags: [parts[1]] };
	}

	// 如果没有标签，返回不带扩展名的文件名
	const baseName = path.basename(fileName, path.extname(fileName));
	return { baseName, tags: [] };
}
