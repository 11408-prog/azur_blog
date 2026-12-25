export interface ComicPage {
	/** 已带 base 的页面图片地址 */
	src: string;
	width?: number;
	height?: number;
}

export interface Comic {
	/** 目录名，也是路由段（/comics/<id>/） */
	id: string;
	title: string;
	date: string;
	/** 列表封面（cover.webp / cover.jpg，缺失时回退第一页），已带 base */
	cover: string;
	pages: ComicPage[];
}
