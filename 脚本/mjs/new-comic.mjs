#!/usr/bin/env node
/**
 * 把指定文件夹里的图片按「自然顺序」生成一本漫画（漫画板块）
 *
 * 做什么：
 *   1. 读文件夹第一层的图片，按文件名自然排序（p2 在 p10 前面，1 在 2 前面）；
 *   2. 逐张转成 WebP（默认最长边 1600、质量 85），按 001.webp、002.webp… 编号
 *      写入 public/images/comics/<文件夹名>/，编号就是阅读顺序；
 *   3. 用第一张生成列表封面 cover.webp（宽 480）、写 info.json（标题=文件夹名，日期=今天）。
 *
 * 漫画板块的密码门与密码/提示不在这里处理：页面（/comics/）统一套用
 * src/config/albumConfig.ts 里和加密相册相同的密码与提示。
 *
 * 用法：
 *   node 脚本/mjs/new-comic.mjs <图片文件夹> [选项]
 *   node 脚本/mjs/new-comic.mjs <图片文件夹> --dry-run     只看顺序，不写文件
 *   node 脚本/mjs/new-comic.mjs <图片文件夹> --title "标题" --force
 *
 * 选项：
 *   --title <标题>        漫画标题，默认 = 文件夹名
 *   --date <YYYY-MM-DD>   发布日期，默认今天
 *   --max-width <px>      图片最长边上限，默认 1600（不放大）
 *   --quality <1-100>     WebP 质量，默认 85
 *   --force               目标文件夹已存在时清空重写
 *   --dry-run             只打印处理顺序，不写任何文件
 *   --help, -h            显示本帮助
 *
 * 注意：
 *   - 只读文件夹第一层的图片（jpg/jpeg/png/webp/gif/bmp/tif/avif/svg），不进子文件夹；
 *   - 目标文件夹名 = public/images/comics/<文件夹名>，也就是说漫画 id 和标题默认就是文件夹名；
 *   - 同一个文件夹重复导入时，加了 --force 会整目录清空重建，旧的多余页面不会残留。
 */
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = path.resolve(
	path.dirname(fileURLToPath(import.meta.url)),
	"..",
	"..",
);
const COMICS_DIR = path.join(ROOT, "public", "images", "comics");
const COVER_WIDTH = 480;
const COVER_QUALITY = 78;

const IMAGE_EXTENSIONS = new Set([
	".jpg",
	".jpeg",
	".png",
	".gif",
	".webp",
	".bmp",
	".tif",
	".tiff",
	".avif",
	".svg",
]);

const naturalCompare = new Intl.Collator("zh-CN", {
	numeric: true,
	sensitivity: "base",
}).compare;

const HELP = `把图片文件夹按顺序生成一本漫画（public/images/comics/<文件夹名>/）

用法:
  node 脚本/mjs/new-comic.mjs <图片文件夹> [选项]

选项:
  --title <标题>        漫画标题，默认 = 文件夹名
  --date <YYYY-MM-DD>   发布日期，默认今天
  --max-width <px>      图片最长边上限，默认 1600（不放大）
  --quality <1-100>     WebP 质量，默认 85
  --force               目标文件夹已存在时清空重写
  --dry-run             只打印处理顺序，不写任何文件
  --help, -h            显示本帮助

说明:
  - 只读文件夹第一层图片，按文件名自然排序（p2 在 p10 前面）
  - 输出 001.webp、002.webp…（编号即阅读顺序）+ cover.webp + info.json
  - 漫画 id/标题默认就是文件夹名；密码与加密相册共用，不用在这里设置
`;

const options = {
	folder: "",
	title: "",
	date: "",
	maxWidth: 1600,
	quality: 85,
	force: false,
	dryRun: false,
};

function fail(message) {
	console.error(`[错误] ${message}`);
	process.exit(1);
}

function log(message) {
	console.log(`[new-comic] ${message}`);
}

function formatBytes(bytes) {
	if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
	return `${(bytes / 1024).toFixed(0)} KB`;
}

const cliArgs = process.argv.slice(2);
for (let i = 0; i < cliArgs.length; i++) {
	const arg = cliArgs[i];
	if (arg === "--help" || arg === "-h") {
		console.log(HELP);
		process.exit(0);
	} else if (arg === "--dry-run") {
		options.dryRun = true;
	} else if (arg === "--force") {
		options.force = true;
	} else if (arg === "--title") {
		options.title = cliArgs[++i] || "";
	} else if (arg === "--date") {
		options.date = cliArgs[++i] || "";
	} else if (arg === "--max-width" || arg === "--quality") {
		const value = Number(cliArgs[++i]);
		if (!Number.isFinite(value) || value <= 0) {
			fail(`${arg} 需要一个正整数`);
		}
		if (arg === "--max-width") options.maxWidth = Math.round(value);
		else options.quality = Math.min(100, Math.max(1, Math.round(value)));
	} else if (arg.startsWith("-")) {
		fail(`不认识的选项：${arg}（--help 查看用法）`);
	} else if (!options.folder) {
		options.folder = arg;
	} else {
		fail(`多余的参数：${arg}（只需要一个图片文件夹）`);
	}
}

// 没带参数：双击 bat 时交互问一下（拖文件夹进来会带引号，要去掉）
if (!options.folder) {
	if (!process.stdin.isTTY) {
		console.error(HELP);
		fail("缺少 <图片文件夹>");
	}
	const rl = readline.createInterface({
		input: process.stdin,
		output: process.stdout,
	});
	const answer = await rl.question(
		"把图片文件夹拖进这个窗口（或粘贴路径），然后回车：\n> ",
	);
	rl.close();
	options.folder = answer
		.trim()
		.replace(/^["']|["']$/g, "")
		.trim();
}

options.folder = options.folder
	.trim()
	.replace(/^["']|["']$/g, "")
	.trim();
if (!options.folder) fail("没有提供图片文件夹");

const sourceDir = path.resolve(options.folder);
if (!fs.existsSync(sourceDir) || !fs.statSync(sourceDir).isDirectory()) {
	fail(`文件夹不存在或不是文件夹：${sourceDir}`);
}

const folderName = path.basename(sourceDir);
if (!folderName || folderName === "." || folderName === "..") {
	fail(`读不出文件夹名：${sourceDir}`);
}
const title = (options.title || "").trim() || folderName;
const date =
	(options.date || "").trim() || new Date().toISOString().slice(0, 10);
if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
	fail(`--date 格式要求 YYYY-MM-DD：${date}`);
}

const entries = fs.readdirSync(sourceDir, { withFileTypes: true });
const pageFiles = entries
	.filter(
		(entry) =>
			entry.isFile() &&
			IMAGE_EXTENSIONS.has(path.extname(entry.name).toLowerCase()),
	)
	.map((entry) => entry.name)
	.sort(naturalCompare);

if (pageFiles.length === 0) {
	fail(
		`文件夹第一层没有图片（只看 jpg/png/webp 等图片文件，不进子文件夹）：${sourceDir}`,
	);
}
const subDirs = entries
	.filter((entry) => entry.isDirectory())
	.map((entry) => entry.name);
if (subDirs.length > 0) {
	log(
		`提示：忽略子文件夹 ${subDirs.slice(0, 3).join("、")}${subDirs.length > 3 ? " 等" : ""}（只导入第一层图片）`,
	);
}

const targetDir = path.join(COMICS_DIR, folderName);
const pad = String(pageFiles.length).length;
const digits = Math.max(3, pad);
const pageName = (index) => `${String(index + 1).padStart(digits, "0")}.webp`;

if (
	fs.existsSync(targetDir) &&
	fs.readdirSync(targetDir).length > 0 &&
	!options.force
) {
	fail(
		`目标已存在：${path.relative(ROOT, targetDir)}；要整本重写请加 --force（会清空该目录）`,
	);
}

log(`源文件夹：${sourceDir}`);
log(
	`目标漫画：${path.relative(ROOT, targetDir)}（标题：${title}，${pageFiles.length} 页）`,
);

if (options.dryRun) {
	pageFiles.forEach((file, index) => {
		log(`${pageName(index)}  ←  ${file}`);
	});
	log(
		`--dry-run：封面会用 ${pageFiles[0]}，info.json 写 title=${title}、date=${date}；没有写任何文件`,
	);
	process.exit(0);
}

if (fs.existsSync(targetDir) && options.force) {
	fs.rmSync(targetDir, { recursive: true, force: true });
	log("已清空旧的漫画目录（--force）");
}
fs.mkdirSync(targetDir, { recursive: true });

let totalBytes = 0;
for (let index = 0; index < pageFiles.length; index++) {
	const sourceFile = path.join(sourceDir, pageFiles[index]);
	const destFile = path.join(targetDir, pageName(index));
	await sharp(sourceFile)
		.rotate()
		.resize({
			width: options.maxWidth,
			height: options.maxWidth,
			fit: "inside",
			withoutEnlargement: true,
		})
		.webp({ quality: options.quality })
		.toFile(destFile);
	const size = fs.statSync(destFile).size;
	totalBytes += size;
	log(`${pageName(index)}  ←  ${pageFiles[index]}（${formatBytes(size)}）`);
}

// 列表封面：用第一张重新缩一张小的，列表页不用加载整页大图
const coverPath = path.join(targetDir, "cover.webp");
await sharp(path.join(sourceDir, pageFiles[0]))
	.rotate()
	.resize({ width: COVER_WIDTH, withoutEnlargement: true })
	.webp({ quality: COVER_QUALITY })
	.toFile(coverPath);

// info.json：保留已有的额外字段（手动加过的），只更新 title / date
let info = {};
const infoPath = path.join(targetDir, "info.json");
if (fs.existsSync(infoPath)) {
	try {
		const parsed = JSON.parse(fs.readFileSync(infoPath, "utf8"));
		if (parsed && typeof parsed === "object") info = parsed;
	} catch {
		// 旧文件坏了就重写一个干净的
	}
}
info = { ...info, title, date };
fs.writeFileSync(infoPath, `${JSON.stringify(info, null, "\t")}\n`, "utf8");

log(
	`完成：${pageFiles.length} 页，页面共 ${formatBytes(totalBytes)}，封面 ${formatBytes(fs.statSync(coverPath).size)}`,
);
log(`漫画地址（构建后）：/comics/${encodeURIComponent(folderName)}/`);
log(
	"漫画板块需要密码才能看，密码与提示在 src/config/albumConfig.ts（和加密相册相同）",
);
