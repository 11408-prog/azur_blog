import type { AlbumGroup } from "../types/album";

export interface PhotoSignature {
	/** 64 位 dHash，16 进制字符串 */
	h: string;
	/** 4×4 网格平均色，16 格 × 6 位 RGB 十六进制 */
	c: string;
	/** 源文件 mtime（增量生成用，页面不读） */
	t?: number;
}

export type AlbumSignatureMap = Record<
	string,
	Record<string, PhotoSignature>
>;

export function getPhotoFileKey(src: string): string {
	const clean = src.split("?")[0] ?? src;
	return clean.slice(clean.lastIndexOf("/") + 1);
}

function hashDistance(a: string, b: string): number {
	const len = Math.min(a.length, b.length);
	let diff = 0;
	for (let i = 0; i < len; i++) {
		const x = Number.parseInt(a[i] ?? "0", 16) ^ Number.parseInt(b[i] ?? "0", 16);
		if (Number.isNaN(x)) {
			diff += 4;
		} else {
			diff +=
				((x >> 3) & 1) + ((x >> 2) & 1) + ((x >> 1) & 1) + (x & 1);
		}
	}
	return diff + (64 - len) * 4;
}

function colorDistance(a: string, b: string): number {
	const len = Math.min(a.length, b.length);
	let total = 0;
	let cells = 0;
	for (let i = 0; i + 5 < len; i += 6) {
		const ar = Number.parseInt(a.slice(i, i + 2), 16);
		const ag = Number.parseInt(a.slice(i + 2, i + 4), 16);
		const ab = Number.parseInt(a.slice(i + 4, i + 6), 16);
		const br = Number.parseInt(b.slice(i, i + 2), 16);
		const bg = Number.parseInt(b.slice(i + 2, i + 4), 16);
		const bb = Number.parseInt(b.slice(i + 4, i + 6), 16);
		if ([ar, ag, ab, br, bg, bb].some((v) => Number.isNaN(v))) continue;
		total += (Math.abs(ar - br) + Math.abs(ag - bg) + Math.abs(ab - bb)) / 3;
		cells++;
	}
	return cells > 0 ? total / cells : 255;
}

/** 同一 Pixiv 作品的多张图：文件名前缀是相同的 illust id（6 位以上数字）。 */
function getSeriesId(fileName: string): string | null {
	const match = fileName.match(/^(\d{6,})[-_]/);
	return match ? match[1] : null;
}

function similarityScore(
	current: PhotoSignature,
	other: PhotoSignature,
	currentFile: string,
	otherFile: string,
): number {
	const hashSim = 1 - hashDistance(current.h, other.h) / 64;
	const colorSim = 1 - colorDistance(current.c, other.c) / 255;
	const idA = getSeriesId(currentFile);
	const idB = getSeriesId(otherFile);
	const seriesBonus = idA && idB && idA === idB ? 0.35 : 0;
	return hashSim * 0.6 + colorSim * 0.25 + seriesBonus;
}

/**
 * 返回同相册里与当前照片最相似的至多 limit 张（按相似度降序）。
 * 相似度 = dHash 结构相似 + 4×4 色调相似 + 同 Pixiv 作品 id 加权；
 * 没有签名（新图还没重新生成 JSON）时按相邻顺序兜底。
 */
export function rankRelatedPhotos(
	album: AlbumGroup,
	currentIndex: number,
	allSignatures: AlbumSignatureMap,
	limit = 8,
): number[] {
	const total = album.photos.length;
	if (total <= 1) return [];

	const albumSignatures = allSignatures[album.id] ?? {};
	const currentPhoto = album.photos[currentIndex];
	if (!currentPhoto) return [];

	const currentFile = getPhotoFileKey(currentPhoto.src);
	const currentSeries = getSeriesId(currentFile);
	const currentSig = albumSignatures[currentFile];

	const scored: { index: number; score: number }[] = [];

	for (let i = 0; i < total; i++) {
		if (i === currentIndex) continue;
		const photo = album.photos[i];
		if (!photo) continue;
		const file = getPhotoFileKey(photo.src);
		const sig = albumSignatures[file];

		let score: number;
		if (currentSig && sig) {
			score = similarityScore(currentSig, sig, currentFile, file);
		} else {
			const fileSeries = getSeriesId(file);
			const sameSeries =
				currentSeries && fileSeries && currentSeries === fileSeries;
			score = sameSeries ? 0.35 : -0.05;
		}

		// 同分时优先位置更近的，再按相册原始顺序
		score -= Math.abs(i - currentIndex) * 0.0001;
		scored.push({ index: i, score });
	}

	scored.sort((a, b) => {
		if (b.score !== a.score) return b.score - a.score;
		return a.index - b.index;
	});

	return scored.slice(0, limit).map((item) => item.index);
}
