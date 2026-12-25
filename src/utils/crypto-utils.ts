import { createCipheriv, pbkdf2Sync, randomBytes } from "node:crypto";

// 共享加密常量 — 客户端解密脚本（PasswordProtection.astro）通过 define:vars
// 直接使用这里的值，不需要再手动同步。
export const CRYPTO_CONSTANTS = {
	// OWASP 对 PBKDF2-HMAC-SHA256 的建议值约为 60 万次。
	// 加密页面是公开的静态文件，攻击者可以离线无限次尝试，迭代次数越高越安全。
	PBKDF2_ITERATIONS: 600000,
	SALT_LENGTH: 16,
	IV_LENGTH: 12,
	AUTH_TAG_LENGTH: 16,
	KEY_LENGTH: 32,
	VERIFY_PREFIX: "MIZUKI-VERIFY:", // 验证前缀：正确解密后内容以此开头
} as const;

/**
 * 用已派生好的 key 加密一段 HTML：每次调用都生成全新的随机 IV。
 * 输出格式：base64(salt[16] + iv[12] + authTag[16] + ciphertext)
 * 其中 ciphertext = AES-256-GCM-encrypt("MIZUKI-VERIFY:" + html)
 */
function encryptWithKey(html: string, salt: Buffer, key: Buffer): string {
	const { IV_LENGTH, VERIFY_PREFIX } = CRYPTO_CONSTANTS;

	const plaintext = VERIFY_PREFIX + html;

	const iv = randomBytes(IV_LENGTH);
	const cipher = createCipheriv("aes-256-gcm", key, iv);
	const encrypted = Buffer.concat([
		cipher.update(plaintext, "utf8"),
		cipher.final(),
	]);
	const authTag = cipher.getAuthTag();

	return Buffer.concat([salt, iv, authTag, encrypted]).toString("base64");
}

/**
 * 加密 HTML 内容
 *
 * 协议 v3：每次加密都使用随机的 salt 和 IV。
 * 旧版本用 HMAC(password, slug) 确定性地派生 salt 和 IV，
 * 文章修改后重新构建会用同一个密钥和 IV 加密不同的明文，
 * 这在 AES-GCM 下会泄露明文信息并允许伪造密文，所以必须随机化。
 *
 * 输出格式：base64(salt[16] + iv[12] + authTag[16] + ciphertext)
 * 其中 ciphertext = AES-256-GCM-encrypt("MIZUKI-VERIFY:" + html)
 *
 * 随机化之后同一篇文章每次构建的密文都不同，属于预期行为。
 */
export function encryptContent(html: string, password: string): string {
	const { PBKDF2_ITERATIONS, SALT_LENGTH, KEY_LENGTH } = CRYPTO_CONSTANTS;

	const salt = randomBytes(SALT_LENGTH);
	const key = pbkdf2Sync(
		password,
		salt,
		PBKDF2_ITERATIONS,
		KEY_LENGTH,
		"sha256",
	);

	return encryptWithKey(html, salt, key);
}

// 同一构建进程内的加密器缓存：密码 → (html) => 密文
const encryptorCache = new Map<string, (html: string) => string>();

/**
 * 获取「批量加密器」：同一个密码在整个 Node 进程里只做一次 PBKDF2 派生，
 * 之后每页只生成随机 IV 并做 AES-GCM 加密。
 *
 * 为什么需要：相册照片详情页可能有几百页共用同一个密码，逐页各跑一次
 * 60 万次 PBKDF2 会让构建多花好几分钟（实测约 300ms/页 → 约 1ms/页）。
 *
 * 安全性说明：
 * - salt 只在本进程内随机生成一次，同密码的各页共用（salt 本来就明文存在
 *   密文头里，作用只是防止跨密码的预计算，不是机密）；
 * - 每页仍然各自生成随机 IV，满足 AES-GCM「同一 key 下 IV 绝不重复」的要求；
 * - 输出格式与 encryptContent 完全一致，客户端解密代码不需要任何改动；
 * - 单独调用 encryptContent 时仍然每次随机 salt（保持原有行为与测试）。
 */
export function getContentEncryptor(
	password: string,
): (html: string) => string {
	let encryptor = encryptorCache.get(password);
	if (!encryptor) {
		const { PBKDF2_ITERATIONS, SALT_LENGTH, KEY_LENGTH } = CRYPTO_CONSTANTS;

		const salt = randomBytes(SALT_LENGTH);
		const key = pbkdf2Sync(
			password,
			salt,
			PBKDF2_ITERATIONS,
			KEY_LENGTH,
			"sha256",
		);

		encryptor = (html: string) => encryptWithKey(html, salt, key);
		encryptorCache.set(password, encryptor);
	}
	return encryptor;
}
