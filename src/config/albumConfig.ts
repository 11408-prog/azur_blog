/**
 * 相册统一加密配置
 *
 * 相册的 info.json 写 `"encrypted": true` 时，自动套用这里的密码和提示词，
 * 不需要每个相册重复设置；想给单个相册换密码，仍可在 info.json 里显式写
 * `password` / `passwordHint` 覆盖（覆盖优先于这里）。
 *
 * 注意：这里是构建期明文配置，会进入公开仓库；图片文件本身也在 public/ 下可直接访问。
 * 这道加密只能挡住随手点开的访客，不是真正的保密。
 */
export interface AlbumEncryptionConfig {
	/** 统一密码 */
	password: string;
	/** 统一密码提示 */
	passwordHint: string;
}

export const albumEncryptionConfig: AlbumEncryptionConfig = {
	password: "107912103",
	passwordHint: "烟峦和白灰一起去找企业玩",
};
