/**
 * 批量整理相册标签（一次性工具，可重复运行）
 *
 * 标签格式：维度:值，如 ip:碧蓝航线 / medium:3D / char:企业 / rating:R18
 * 维度：
 *   ip      作品，全部相册都打
 *   medium  形式（2D/3D），全部相册都打
 *   char    角色，按文件名自动归并，只打出现 2 本以上的高频角色
 *   rating  只给名字带 R18 的相册打 rating:R18
 *
 * 用法：node 脚本/mjs/tag-albums.mjs [--dry-run]
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const ALBUMS = path.join(ROOT, "public", "images", "albums");

// 角色归并规则：文件名里的各种写法 → 统一中文名
const CHAR_RULES = [
	[/St\.?[\s-]*Louis|セントルイス/i, "圣路易斯"],
	[/Gouden\s*Leeuw/i, "金色雄狮"],
	[/Cowpens|カウペンス/i, "考彭斯"],
	[/New[\s-]*Jersey|ニュージャージー|新泽西/i, "新泽西"],
	[/Hindenburg|ヒンデンブルク|兴登堡/i, "兴登堡"],
	[/Mogador|モガドール|莫加多尔/i, "莫加多尔"],
	[/Essex|エセックス/i, "埃塞克斯"],
	[/Sirius|シリウス|天狼星/i, "天狼星"],
	[/Belfast|ベルファスト|贝尔法斯特/i, "贝尔法斯特"],
	[/Implacable|インプラカブル|不倦/i, "不倦"],
	[/Franklin|フランクリン|富兰克林/i, "富兰克林"],
	[/Nakhimov|ナヒーモフ|纳希莫夫/i, "纳希莫夫"],
	[/Ticonderoga|ティコンデロガ|提康德罗加/i, "提康德罗加"],
	[/Enterprise|エンタープライズ|企业/i, "企业"],
	[/Yorktown|ヨークタウン|约克城/i, "约克城"],
	[/信濃|信浓|Shinano/i, "信浓"],
	[/大鳳|大凤|Taihou/i, "大凤"],
	[/武藏|武蔵|Musashi/i, "武藏"],
	[/Akagi|赤城/i, "赤城"],
	[/Amagi|天城/i, "天城"],
	[/镇海|鎮海|Chen\s*Hai/i, "镇海"],
	[/Kansas|カンザス|堪萨斯/i, "堪萨斯"],
	[/Cleopatra|クレオパトラ|克里奥帕特拉/i, "克里奥帕特拉"],
	[/Aegir|エーギル|埃吉尔/i, "埃吉尔"],
	[/Honolulu|ホノルル|火奴鲁鲁/i, "火奴鲁鲁"],
	[/Prinz[\s-]*Eugen|(?:^|[\s-])Eugen(?:[\s-]|$)|プリンツ・オイゲン|欧根亲王/i, "欧根亲王"],
	[/Emden|エムデン|埃姆登/i, "埃姆登"],
	[/Regensburg|レーゲンスブルク|雷根斯堡/i, "雷根斯堡"],
	[/Alvito|アルヴィト|阿尔维托/i, "阿尔维托"],
	[/椎名立希|立希/i, "椎名立希"],
	[/八幡海铃|海铃/i, "八幡海铃"],
	[/千早愛音|爱音/i, "千早爱音"],
	[/若叶睦|睦/i, "若叶睦"],
	[/Mortis/i, "Mortis"],
	[/Soyorin|爽世/i, "长崎爽世"],
	[/祥子/i, "丰川祥子"],
	[/拉菲Ⅱ|拉菲|ラフィー|Laffey/i, "拉菲"],
	[/愛宕|爱宕|Atago/i, "爱宕"],
	[/高雄|Takao/i, "高雄"],
	[/江風|江风|Kawakaze/i, "江风"],
	[/長風|长风/i, "长风"],
	[/独角兽|ユニコーン|Unicorn/i, "独角兽"],
	[/海伦娜|ヘレナ|Helena/i, "海伦娜"],
	[/莫洛托夫|モロトフ|Molotov/i, "莫洛托夫"],
	[/瑞鶴|瑞鹤|Zuikaku/i, "瑞鹤"],
	[/アルビオン|Albion|阿尔比恩/i, "阿尔比恩"],
	[/恶毒|Le[\s-]*malin|ル・マラン/i, "恶毒"],
	[/百眼巨人|アーガス|Argus/i, "百眼巨人"],
	[/那不勒斯|ナポリ|Napoli/i, "那不勒斯"],
	[/島風|岛风|Shimakaze/i, "岛风"],
	[/初月|Hatsuzuki/i, "初月"],
	[/時雨|时雨|Shigure/i, "时雨"],
	[/^2b(?:[\s-]|$)/i, "2B"],
];

const IMAGE_RE = /\.(webp|jpg|jpeg|png|gif|avif)$/i;

function fail(message) {
	console.error(`\n[错误] ${message}\n`);
	process.exit(1);
}

// 从相册目录里的文件名提取角色，归并到统一中文名
function collectChars(dir) {
	const groups = new Map();
	for (const file of fs.readdirSync(dir)) {
		if (!IMAGE_RE.test(file) || file.toLowerCase().startsWith("cover.")) continue;
		const match = file.match(/^(\d+)[_-]/);
		if (!match || groups.has(match[1])) continue;
		groups.set(match[1], file);
	}

	const found = new Set();
	for (const file of groups.values()) {
		const raw = file
			.replace(/^\d+[_-]p?\d*[_-]?/, "")
			.replace(IMAGE_RE, "")
			.replace(/^\s*-\s*/, "")
			.trim();
		for (const [pattern, canonical] of CHAR_RULES) {
			if (pattern.test(raw)) {
				found.add(canonical);
				break;
			}
		}
	}
	return found;
}

function main() {
	const dryRun = process.argv.includes("--dry-run");
	const dirs = fs.readdirSync(ALBUMS, { withFileTypes: true })
		.filter((entry) => entry.isDirectory() && !/Example/.test(entry.name))
		.map((entry) => entry.name);

	// 第一遍：统计每个角色出现在几本相册
	const roleCount = new Map();
	const roleByAlbum = new Map();
	for (const dir of dirs) {
		const chars = collectChars(path.join(ALBUMS, dir));
		roleByAlbum.set(dir, chars);
		for (const char of chars) {
			roleCount.set(char, (roleCount.get(char) ?? 0) + 1);
		}
	}

	// 高频角色：出现 2 本以上
	const frequent = new Set(
		[...roleCount.entries()]
			.filter(([, count]) => count >= 2)
			.map(([char]) => char),
	);

	console.log(`\n高频角色（出现 ≥2 本，共 ${frequent.size} 个）：`);
	console.log(
		[...roleCount.entries()]
			.filter(([, count]) => count >= 2)
			.sort((a, b) => b[1] - a[1])
			.map(([char, count]) => `  ${char} × ${count}`)
			.join("\n"),
	);

	console.log("\n准备写入：\n");

	for (const dir of dirs) {
		const infoPath = path.join(ALBUMS, dir, "info.json");
		if (!fs.existsSync(infoPath)) fail(`缺少 info.json：${dir}`);
		const info = JSON.parse(fs.readFileSync(infoPath, "utf8"));

		const ip = dir.includes("立希") ? "少女乐队" : "碧蓝航线";
		const medium = dir.includes("3D") ? "3D" : "2D";
		const rating = /R18/.test(dir) ? "rating:R18" : null;

		const tags = [`ip:${ip}`, `medium:${medium}`];
		for (const char of [...(roleByAlbum.get(dir) ?? [])].sort((a, b) => a.localeCompare(b, "zh-CN"))) {
			if (frequent.has(char)) tags.push(`char:${char}`);
		}
		if (rating) tags.push(rating);

		info.tags = tags;
		console.log(
			`  ${dir}\n    ${tags.join("  ")}`,
		);

		if (!dryRun) {
			fs.writeFileSync(infoPath, JSON.stringify(info, null, "\t") + "\n", "utf8");
		}
	}

	if (dryRun) {
		console.log("\n[dry-run] 没有写入任何文件。\n");
		return;
	}
	console.log("\n[ok] 标签已写入全部相册。\n");
}

try {
	main();
} catch (error) {
	fail(error instanceof Error ? error.message : String(error));
}
