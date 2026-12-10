/**
 * 新建一条日记 —— 不手改 diary.ts，由脚本往数组里插一条记录
 *
 * 为什么要有这个脚本：
 *   diary.ts 是手写数组，直接改容易漏逗号、忘缩进、id 撞车，
 *   还可能把中文引号、换行写坏。脚本负责：算 id、转义字符串、
 *   补图片路径前缀、插到数组末尾、写完做一次语法检查。
 *
 * 用法（在项目根目录执行）：
 *   node 脚本/new-diary.mjs                          # 交互式，一项一项问
 *   node 脚本/new-diary.mjs "今天去了西湖"            # 内容作为第一个参数，其余交互
 *   node 脚本/new-diary.mjs "今天去了西湖" --images 2026-9-25.webp --tags 生活,恋爱
 *   node 脚本/new-diary.mjs "..." --dry-run           # 只打印要插入的内容，不写文件
 *
 * 支持的参数：
 *   --images   图片，多个用逗号分隔。只写文件名会自动补 /images/diary/ 前缀
 *   --tags     标签，多个用逗号分隔
 *   --location 地点，例如 "杭州 · 西湖"
 *   --mood     心情，例如 "🙂"
 *   --date     日期，2026-09-25 或完整 ISO（2026-09-25T21:25:00Z）；默认当前时间
 *   --file     指定要改的文件，默认 src/data/diary.ts（测试用）
 *   --dry-run  只打印，不写文件
 *   --help     显示帮助
 */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { fileURLToPath } from "node:url";

// 脚本在 <项目根>/脚本/ 下，项目根是上一级
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIARY_FILE = path.join(ROOT, "src", "data", "diary.ts");
const IMAGE_DIR = path.join(ROOT, "public", "images", "diary");
const IMAGE_PREFIX = "/images/diary/";

const HELP = `新建一条日记，自动写进 src/data/diary.ts

最省事:
  双击 脚本\\写日记.bat                          一项一项问，写完窗口不会关

命令行:
  node 脚本/new-diary.mjs                       交互式
  node 脚本/new-diary.mjs "内容" [选项]          内容直接给，其余走参数

换行:
  内容里写 \\n 就是换行（例：今天去了西湖\\n风很大）
  想显示字面的 \\n 就写 \\\\n

选项:
  --images <a.webp,b.webp>   图片，只写文件名会自动补 ${IMAGE_PREFIX}
                             也可以直接把图片文件拖进窗口
  --tags <标签1,标签2>        标签
  --location <文字>          地点
  --mood <文字>              心情
  --date <日期>              2026-09-25 或完整 ISO，默认当前时间
  --file <路径>              要改的文件，默认 src/data/diary.ts
  --interactive, -i          强制交互式（双击 .bat 时自动带上）
  --dry-run                  只打印，不写文件
  --help                     显示本帮助

写完记得:
  pnpm build         构建（或双击 脚本\\start-site.bat 看效果）
  脚本\\deploy.bat    发布上线
`;

function fail(message) {
	console.error(`\n[错误] ${message}\n`);
	process.exit(1);
}

function parseArgs(argv) {
	const options = { dryRun: false, help: false, rest: [] };

	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i];

		if (arg === "--help" || arg === "-h") {
			options.help = true;
			continue;
		}
		if (arg === "--dry-run") {
			options.dryRun = true;
			continue;
		}
		if (arg === "--interactive" || arg === "-i") {
			options.interactive = true;
			continue;
		}
		if (arg.startsWith("--")) {
			const key = arg.slice(2);
			const value = argv[i + 1];
			if (value === undefined || value.startsWith("--")) {
				fail(`参数 --${key} 后面缺少值`);
			}
			options[key] = value;
			i++;
			continue;
		}

		options.rest.push(arg);
	}

	return options;
}

function splitList(value) {
	if (!value) return [];
	return value
		.split(/[,，]/)
		.map((item) => item.trim())
		.filter(Boolean);
}

// 交互模式一行就是一个问题，没法直接敲回车换行。
// 这里把内容里手打的 \n 变成真换行；\\n 表示字面上的 \n，避免误伤路径。
function expandNewlines(text) {
	return text
		.replace(/\\\\n/g, "\u0000")
		.replace(/\\n/g, "\n")
		.replace(/\u0000/g, "\\n");
}

// 2026-09-25 -> 2026-09-25T12:00:00Z；已是完整 ISO 就原样返回
function normalizeDate(input) {
	if (!input) {
		return new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
	}

	const text = input.trim();
	const dateOnly = /^\d{4}-\d{2}-\d{2}$/;

	if (dateOnly.test(text)) {
		return `${text}T12:00:00Z`;
	}

	const parsed = new Date(text);
	if (Number.isNaN(parsed.getTime())) {
		fail(`看不懂这个日期：${input}（用 2026-09-25 或 2026-09-25T21:25:00Z）`);
	}
	return parsed.toISOString().replace(/\.\d{3}Z$/, "Z");
}

function buildEntry(entry) {
	const lines = ["\t{", `\t\tid: ${entry.id},`];

	lines.push(`\t\tcontent: ${JSON.stringify(entry.content)},`);
	lines.push(`\t\tdate: ${JSON.stringify(entry.date)},`);

	if (entry.images.length > 0) {
		const items = entry.images.map((src) => JSON.stringify(src)).join(", ");
		lines.push(`\t\timages: [${items}],`);
	}
	if (entry.tags.length > 0) {
		const items = entry.tags.map((tag) => JSON.stringify(tag)).join(", ");
		lines.push(`\t\ttags: [${items}],`);
	}
	if (entry.location) {
		lines.push(`\t\tlocation: ${JSON.stringify(entry.location)},`);
	}
	if (entry.mood) {
		lines.push(`\t\tmood: ${JSON.stringify(entry.mood)},`);
	}

	lines.push("\t},");
	return lines.join("\n");
}

// 在 diary.ts 里找到数组结尾的 "];"，把新对象插到它前面
function insertEntry(source, block) {
	const arrayStart = source.indexOf("const diaryData: DiaryItem[]");
	if (arrayStart === -1) {
		fail("在文件里找不到 `const diaryData: DiaryItem[]`，diary.ts 结构可能被改过");
	}

	const arrayEnd = source.indexOf("\n];", arrayStart);
	if (arrayEnd === -1) {
		fail("找不到数组结尾的 `];`，diary.ts 结构可能被改过");
	}

	const head = source.slice(0, arrayEnd);
	const tail = source.slice(arrayEnd);

	return `${head}\n${block}${tail}`;
}

function collectIds(source) {
	const ids = [];
	const re = /\bid:\s*(\d+)/g;
	let match = re.exec(source);
	while (match !== null) {
		ids.push(Number(match[1]));
		match = re.exec(source);
	}
	return ids;
}

function normalizeImage(value) {
	const text = value.trim().replace(/^"|"$/g, "").replace(/^'|'$/g, "");
	if (!text) return "";
	if (/^https?:\/\//i.test(text)) return text;

	// 支持从资源管理器直接拖进来的绝对路径，只保留 public/images/diary/ 之后的部分
	const normalized = text.replace(/\\/g, "/");
	const marker = "/public/images/diary/";
	const at = normalized.toLowerCase().indexOf(marker);
	if (at !== -1) {
		return IMAGE_PREFIX + normalized.slice(at + marker.length);
	}

	if (normalized.startsWith("/")) return normalized;
	return IMAGE_PREFIX + normalized.replace(/^\.?\//, "");
}

function checkImages(images) {
	for (const src of images) {
		if (!src.startsWith(IMAGE_PREFIX)) continue;
		const fileName = src.slice(IMAGE_PREFIX.length);
		const full = path.join(IMAGE_DIR, fileName);
		if (!fs.existsSync(full)) {
			console.warn(
				`[提示] 图片不存在：public${src}（构建后线上会 404，确认文件名有没有写错）`,
			);
		}
	}
}

// 写完做一次只读语法检查，失败就回滚
function syntaxCheck(file) {
	const probe = spawnSync(
		process.execPath,
		["--experimental-strip-types", "--check", file],
		{ encoding: "utf8" },
	);

	// 旧版 Node 不认这个参数，跳过检查
	if (probe.error || /bad option|unknown option/i.test(probe.stderr || "")) {
		return true;
	}

	if (probe.status !== 0) {
		console.error(probe.stderr);
		return false;
	}
	return true;
}

async function main() {
	const options = parseArgs(process.argv.slice(2));

	if (options.help) {
		console.log(HELP);
		return;
	}

	const targetFile = options.file ? path.resolve(options.file) : DIARY_FILE;
	if (!fs.existsSync(targetFile)) {
		fail(`文件不存在：${targetFile}`);
	}

	const source = fs.readFileSync(targetFile, "utf8");
	const ids = collectIds(source);
	const nextId = ids.length > 0 ? Math.max(...ids) + 1 : 1;

	let content = (options.rest[0] || "").trim();
	let images = splitList(options.images);
	let tags = splitList(options.tags);
	let location = options.location || "";
	let mood = options.mood || "";
	let date = options.date;

	// 只有"没给内容"时才进入交互；给了内容就走非交互，避免脚本在终端里卡住。
	// 双击 .bat 启动时 TTY 判断不一定可靠，所以 .bat 会显式带上 --interactive。
	const interactive =
		!content &&
		!options.dryRun &&
		(options.interactive === true || process.stdin.isTTY);

	if (interactive) {
		const rl = readline.createInterface({
			input: process.stdin,
			output: process.stdout,
		});

		// 注意：这里 import 的是 readline/promises，rl.question() 返回 Promise，
		// 传回调会被忽略（曾经因此卡在第一个问题后不动）。必须 await；
		// 另外输入流提前关闭时 question 不会 reject 也不会 resolve，会和 close 事件赛跑。
		let closed = false;
		let markClosed;
		const closedSignal = new Promise((resolve) => {
			markClosed = resolve;
		});
		rl.once("close", () => {
			closed = true;
			markClosed("");
		});

		const prompt = async (text) => {
			if (closed) return "";
			try {
				return await Promise.race([rl.question(text), closedSignal]);
			} catch {
				closed = true;
				return "";
			}
		};

		try {
			console.log("\n写一条新日记（直接回车跳过可选项）\n");

			while (!content) {
				content = (await prompt("内容: ")).trim();
				if (closed) break;
				if (!content) console.log("  内容是必填的，再输入一次");
			}

			if (content) {
				images = splitList(
					await prompt(
						"图片（可把文件直接拖进窗口，多个用逗号分隔，回车跳过）: ",
					),
				);
				tags = splitList(
					await prompt("标签（多个用逗号分隔，回车跳过）: "),
				);
				location = (await prompt("地点（回车跳过）: ")).trim();
				mood = (await prompt("心情（回车跳过）: ")).trim();
			}
		} finally {
			rl.close();
		}
	}

	if (!content) {
		fail(
			'没有内容。用法：node 脚本/new-diary.mjs "今天做了什么"（在终端里直接运行、不带内容时会进入交互模式）',
		);
	}

	// 内容里的 \n 转成真换行（命令行里直接传多行文本也照样保留）
	content = expandNewlines(content);

	images = images.map(normalizeImage).filter(Boolean);
	tags = tags.filter(Boolean);

	const entry = {
		id: nextId,
		content,
		date: normalizeDate(date),
		images,
		tags,
		location,
		mood,
	};

	checkImages(images);

	const block = buildEntry(entry);
	const updated = insertEntry(source, block);

	console.log(`\n将写入 ${path.relative(ROOT, targetFile)}：\n`);
	console.log(block);
	console.log("");

	if (options.dryRun) {
		console.log("[dry-run] 没有写文件。去掉 --dry-run 才会真正写入。\n");
		return;
	}

	fs.writeFileSync(targetFile, updated, "utf8");

	if (!syntaxCheck(targetFile)) {
		fs.writeFileSync(targetFile, source, "utf8");
		fail("写入后语法检查失败，已回滚，diary.ts 保持原样");
	}

	console.log(`[ok] 已写入第 ${nextId} 条日记：${path.relative(ROOT, targetFile)}`);
	console.log("[ok] 语法检查通过");
	console.log("\n下一步：");
	console.log("  pnpm build                      本地构建（或双击 脚本\\start-site.bat）");
	console.log("  脚本\\deploy.bat                 发布上线\n");
}

main().catch((error) => {
	fail(error instanceof Error ? error.message : String(error));
});
