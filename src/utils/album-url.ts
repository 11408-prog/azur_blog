import { withBase } from "../config/siteConfig";

/**
 * 单张照片详情页的 URL。
 * 用相册内序号（从 1 开始）做路由段，避免中文/空格/emoji 文件名直接进 URL。
 */
export function getAlbumPhotoUrl(albumId: string, photoIndex: number): string {
	return withBase(`/albums/${albumId}/${photoIndex + 1}/`);
}
