/**
 * 拆分过大的相册：按作品 ID 分组，整套图不拆散，均衡分配到若干新相册。
 *
 * 用法（在项目根执行）：
 *   node 脚本/mjs/split-album.mjs 碧蓝航线-4 --into 4 --dry-run
 *   node 脚本/mjs/split-album.mjs 碧蓝航线-4 --into 4 --prefix 碧蓝航线-3D
 *
 * --dry-run 只打印计划，不移动任何文件。
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const ALBUMS = path.join(ROOT, "public", "images", "albums");
const IMAGE_RE = /\.(jpg|jpeg|png|gif|webp|avif|bmp)$/i;
const GROUP_RE = /^(\d+)_p\d+/;

function fail(msg) {
	console.error(`\n[错误] ${msg}\n`);
	process.exit(1);
}

function parseArgs(argv) {
	const o = { rest: [], dryRun: false };
	for (let i = 0; i < argv.length; i++) {
		const a = argv[i];
		if (a === "--dry-run") { o.dryRun = true; continue; }
		if (a.startsWith("--")) {
			const v = argv[i + 1];
			if (v === undefined || v.startsWith("--")) fail(`参数 ${a} 后面缺少值`);
			o[a.slice(2)] = v;
			i++;
			continue;
		}
		o.rest.push(a);
	}
	return o;
}

function humanSize(bytes) {
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
	return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// 从 "118445051_p0 - インプラカブル（Implacable）MMDモデル.webp" 里取角色名
function roleName(fileName, id) {
	const rest = fileName.replace(GROUP_RE, "").replace(/^\s*-\s*/, "");
	return rest.replace(IMAGE_RE, "").trim() || `作品${id}`;
}

function groupImages(dir) {
	const groups = new Map();
	for (const name of fs.readdirSync(dir)) {
		if (!IMAGE_RE.test(name) || name.toLowerCase().startsWith("cover.")) continue;
		const m = name.match(GROUP_RE);
		if (!m) {
			console.warn(`[提示] 文件名不合规律，跳过：${name}`);
			continue;
		}
		const id = m[1];
		if (!groups.has(id)) groups.set(id, []);
		groups.get(id).push({
			name,
			size: fs.statSync(path.join(dir, name)).size,
			role: roleName(name, id),
		});
	}
	// 每组内部按 p 序号排
	for (const files of groups.values()) {
		files.sort((a, b) => {
			const pa = Number(a.name.match(/_p(\d+)/)?.[1] ?? 0);
			const pb = Number(b.name.match(/_p(\d+)/)?.[1] ?? 0);
			return pa - pb;
		});
	}
	return [...groups.entries()].sort((a, b) => b[1].length - a[1].length);
}

// 贪心：每次把最大的组放进当前最轻的桶，保证整套不拆散
function distribute(groups, bucketCount) {
	const buckets = Array.from({ length: bucketCount }, () => ({
		groups: [],
		count: 0,
		size: 0,
	}));
	for (const [id, files] of groups) {
		const target = buckets.reduce(
			(min, b, i) => (b.count < buckets[min].count ? i : min),
			0,
		);
		const size = files.reduce((s, f) => s + f.size, 0);
		buckets[target].groups.push({ id, files, role: files[0].role });
		buckets[target].count += files.length;
		buckets[target].size += size;
	}
	return buckets;
}

function main() {
	const o = parseArgs(process.argv.slice(2));
	const source = o.rest[0];
	if (!source) fail('用法：node 脚本/mjs/split-album.mjs <相册目录名> --into <桶数> --prefix <新相册名前缀>');

	const into = Number(o.into);
	if (!Number.isInteger(into) || into < 2) fail("--into 必须是大于等于 2 的整数");
	const prefix = o.prefix || source;
	const srcDir = path.join(ALBUMS, source);
	if (!fs.existsSync(srcDir)) fail(`相册不存在：${source}`);

	const infoPath = path.join(srcDir, "info.json");
	if (!fs.existsSync(infoPath)) fail(`相册缺少 info.json：${source}`);
	const info = JSON.parse(fs.readFileSync(infoPath, "utf8"));

	const groups = groupImages(srcDir);
	if (groups.length < into) fail(`只有 ${groups.length} 组作品，拆不成 ${into} 个相册`);

	const buckets = distribute(groups, into);
	const total = buckets.reduce((s, b) => s + b.count, 0);

	console.log(`\n源相册：${source}  ${groups.length} 组作品 / ${total} 张\n`);
	buckets.forEach((b, i) => {
		const name = `${prefix}-${i + 1}`;
		console.log(`  ${name}`);
		console.log(`    ${b.groups.length} 组 / ${b.count} 张 / ${humanSize(b.size)}`);
		console.log(`    角色：${b.groups.map((g) => g.role).slice(0, 5).join("、")}${b.groups.length > 5 ? "…" : ""}`);
		console.log(`    最大组：${b.groups[0].files.length} 张（${b.groups[0].role}）`);
	});

	console.log(`\n新相册将继承 info.json 的：title 加序号、description、tags、encrypted、password`);
	console.log(`每个新相册的封面用 info.json 的 "cover" 字段指向组内第一张图，不额外复制文件。`);
	console.log(`源目录在所有文件移走后删除。\n`);

	if (o.dryRun) {
		console.log("[dry-run] 没有移动任何文件。\n");
		return;
	}

	// 真正执行：每个桶建目录 → 移动文件 → 写 info.json → 删源目录
	for (let i = 0; i < buckets.length; i++) {
		const b = buckets[i];
		const name = `${prefix}-${i + 1}`;
		const dest = path.join(ALBUMS, name);
		fs.mkdirSync(dest, { recursive: true });

		const moved = [];
		for (const g of b.groups) {
			for (const file of g.files) {
				fs.renameSync(path.join(srcDir, file.name), path.join(dest, file.name));
				moved.push(file.name);
			}
		}

		const cover = moved[0];
		const newInfo = {
			...info,
			title: `${info.title || source}-${i + 1}`,
			description: `${info.description || ""}（第 ${i + 1} 部分）`.trim(),
			cover,
			layout: info.layout || "masonry",
			columns: info.columns || 3,
		};
		delete newInfo.password;
		delete newInfo.passwordHint;
		delete newInfo.mode;
		fs.writeFileSync(path.join(dest, "info.json"), JSON.stringify(newInfo, null, "\t") + "\n", "utf8");

		console.log(`[ok] ${name}  ${moved.length} 张`);
	}

	// 源目录里只剩 cover.webp 和 info.json，删掉
	for (const left of fs.readdirSync(srcDir)) {
		fs.unlinkSync(path.join(srcDir, left));
	}
	fs.rmdirSync(srcDir);
	console.log(`[ok] 已删除源目录 ${source}\n`);
	console.log("下一步：重新构建并检查相册页。\n");
}

try {
	main();
} catch (e) {
	fail(e instanceof Error ? e.message : String(e));
}
