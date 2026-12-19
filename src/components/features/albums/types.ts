import type { AlbumGroup } from "../../../types/album";

export interface AlbumCardProps {
	album: AlbumGroup;
}

export interface PhotoCardProps {
	src: string;
	alt?: string;
	albumId: string;
	href: string;
	width?: number;
	height?: number;
}
