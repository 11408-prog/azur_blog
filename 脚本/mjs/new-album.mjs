/**
 * 新建一个相册 —— 在 public/images/albums/<目录名>/ 下建目录并生成 info.json
 *
 * 为什么要有这个脚本：
 *   1. 目录名就是相册 ID，也会进 URL。带 # / % / 空格会把链接弄坏；
 *   2. 相册没有 cover.webp / cover.jpg 时，扫描器会直接跳过整个相册（线上根本不显示），
 *      所以封面要么脚本复制进去，要么明确提醒你补；
 *   3. info.json 手写容易漏引号、漏逗号、把 layout/columns 当成有效字段
 *      （这两个字段当前代码根本不读，见 public/images/albums/README.md）；
 *   4. 写完做一次 JSON 解析校验，失败自动回滚，不留下坏文件。
 *
 * 用法（在项目根目录执行）：
 *   node 脚本/mjs/new-album.mjs                                  交互式，一项一项问
 *   node 脚本/mjs/new-album.mjs "我的旅行" --tags "ip:旅行,medium:2D" --cover D:\pic\cover.webp
 *   node 脚本/mjs/new-album.mjs "标题" --dry-run                  只打印，不写文件
 *
 * 支持的参数：
 *   --title        相册标题（也可直接作为第一个位置参数）
 *   --dir          相册目录名/ID，默认由标题推导
 *   --description  描述
 *   --date         日期 YYYY-MM-DD，默认今天
 *   --location     地点
 *   --tags         标签，多个用逗号分隔（中英文逗号都认）；推荐 `维度:值`（ip: / medium: / char: / rating:），不带前缀的普通标签会归到「标签」筛选组
 *   --hidden       隐藏相册（构建期跳过，列表和详情页都不生成）
 *   --encrypted    启用加密，使用 src/config/albumConfig.ts 的统一密码和提示词
 *   --password     单独覆盖本相册密码（注意：密码在公开仓库里是明文）；给了它就不再用统一密码
 *   --hint         单独覆盖本相册密码提示，仅在有 --password 时写入
 *   --cover        封面图：webp / jpg / png 等本地图片，可把文件直接拖进窗口；
 *                  webp/jpg 直接复制为 cover.webp/cover.jpg，png 等自动转成 cover.webp
 *   --photos       要放进相册的照片：本地图片文件或整个文件夹（可拖多个），
 *                  自动复制到相册目录；重名时内容相同复用，不同自动加 -2、-3……
 *                  不指定 --cover 时自动取第一张照片当封面（png 会转成 cover.webp）
 *   --file         直接指定 info.json 的完整路径（测试用）
 *   --force        目录已存在时允许覆盖 info.json 和封面
 *   --interactive, -i  强制交互式（双击 .bat 时自动带上）
 *   --dry-run      只打印，不写文件、不复制封面
 *   --help         显示帮助
 *
 * 注意：本脚本只生成本地图片模式的骨架。外链模式（mode: "external"）需要
 * 手写 photos 数组，请直接编辑 info.json，参考 public/images/albums/README.md。
 */

import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

// 脚本在 <项目根>/脚本/ 下，项目根是上一级
const ROOT = path.resolve(
	path.dirname(fileURLToPath(import.meta.url)),
	"..",
	"..",
);
const ALBUMS_DIR = path.join(ROOT, "public", "images", "albums");

const HELP = `新建一个相册，在 public/images/albums/<目录名>/ 下生成 info.json

最省事:
  双击 脚本\\建相册.bat                       一项一项问，写完窗口不会关

命令行:
  node 脚本/mjs/new-album.mjs "标题" [选项]       标题直接给，其余走参数
  node 脚本/mjs/new-album.mjs                    交互式

选项:
  --title <标题>       相册标题（也可直接作为第一个位置参数）
  --dir <目录名>       相册 ID，会进 URL；默认由标题推导
  --description <描述> 相册描述
  --date <日期>        YYYY-MM-DD，默认今天
  --location <地点>    拍摄地点
  --tags <标签1,标签2> 标签，中英文逗号都认；推荐 "维度:值"（ip:/medium:/char:/rating:），普通标签会归到「标签」筛选组
  --hidden            隐藏相册：构建期跳过，不生成页面
  --encrypted         启用加密：使用 src/config/albumConfig.ts 的统一密码和提示词
  --password <密码>    单独覆盖本相册密码（明文写进公开仓库；给了它就不再用统一密码）
  --hint <提示>        单独覆盖密码提示，需配合 --password
  --cover <图片路径>   封面图，webp/jpg/png 等本地文件；会复制进相册目录
                       （png 等非 webp/jpg 自动转成 cover.webp）
                       可从资源管理器把图片拖进窗口；不填时自动用第一张照片当封面
  --photos <路径,...>  照片：本地图片文件或整个文件夹（可拖多个，逗号/空格/换行分隔）；
                       会复制进相册目录，重名内容相同复用、不同自动加 -2/-3
  --file <路径>        直接指定 info.json 完整路径（测试用）
  --force              目录/文件已存在时覆盖
  --interactive, -i    强制交互式（双击 .bat 时自动带上）
  --dry-run            只打印，不写文件、不复制封面和照片
  --help               显示本帮助

写完记得:
  如果没在 --photos 里给照片，把照片放进相册目录（jpg/png/webp/gif/svg/avif 都行）
  pnpm dev             本地预览（或双击 脚本\\start-site.bat）
  脚本\\deploy.bat      发布上线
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
		if (arg === "--hidden") {
			options.hidden = true;
			continue;
		}
		if (arg === "--encrypted") {
			options.encrypted = true;
			continue;
		}
		if (arg === "--force") {
			options.force = true;
			continue;
		}
		if (arg.startsWith("--")) {
			const key = arg.slice(2);
			const value = argv[i + 1];
			// 值缺失，或者下一个又是选项（比如 --tags --hidden），都算没给值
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

function normalizeDate(input) {
	if (!input) {
		const now = new Date();
		return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
	}
	const value = String(input).trim();
	if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
		fail(`日期格式不对：${value}，应该像 2026-12-15`);
	}
	return value;
}

// 目录名 = 相册 ID = URL 的一部分。中文要保留（现有相册就是中文名），
// 但文件系统和 URL 的危险字符必须去掉。
function toDirName(value) {
	const cleaned = String(value || "")
		.trim()
		.replace(/[\\/:*?"<>|#%]/g, "")
		.replace(/[（(]/g, "-")
		.replace(/[）)]/g, "-")
		.replace(/[，、；;：]/g, "-")
		.replace(/\s+/g, "-")
		.replace(/-+/g, "-")
		.replace(/^[-.]+|[-.]+$/g, "");

	return cleaned.slice(0, 60);
}

function listExistingDirs() {
	if (!fs.existsSync(ALBUMS_DIR)) return [];
	return fs
		.readdirSync(ALBUMS_DIR, { withFileTypes: true })
		.filter(
			(entry) =>
				entry.isDirectory() &&
				fs.existsSync(path.join(ALBUMS_DIR, entry.name, "info.json")),
		)
		.map((entry) => entry.name);
}

// 相册扫描器支持的图片格式（见 src/utils/album-scanner.ts）
const ALBUM_IMAGE_EXTENSIONS = new Set([
	".jpg",
	".jpeg",
	".png",
	".gif",
	".webp",
	".svg",
	".avif",
	".bmp",
	".tiff",
	".tif",
]);

// 支持三种粘贴方式：
//   - Windows 拖入多个文件：`"a b.jpg" "c.jpg"`（成对引号，必须先识别）
//   - 逗号 / 换行分隔：`a.jpg, b.jpg`
//   - 资源管理器「复制文件地址」出来的空格分隔：`C:\x\a.png C:\x\b.png`
// 未加引号时，空格只有「后面紧跟新路径」或「前面已经是完整存在的路径」才算分隔，
// 否则当路径内部空格（如 `C:\my folder\a.png`），不会把单个带空格路径拆坏。
// 引号只在一项的开头生效，文件名中间的撇号（如 Apollo 17's）不受影响。
function splitImageItems(value) {
	if (!value) return [];
	const text = String(value);
	const items = [];
	let index = 0;

	const skipSeparators = () => {
		while (index < text.length && /[\s,，]/.test(text[index])) index++;
	};

	const existsAsPath = (candidate) => {
		const trimmed = candidate.trim().replace(/^["']|["']$/g, "");
		if (!trimmed) return false;
		if (fs.existsSync(trimmed)) return true;
		return !path.isAbsolute(trimmed) && fs.existsSync(path.resolve(trimmed));
	};

	while (index < text.length) {
		skipSeparators();
		if (index >= text.length) break;

		const quote = text[index];
		if (quote === '"' || quote === "'") {
			index++;
			const start = index;
			while (index < text.length && text[index] !== quote) index++;
			const item = text.slice(start, index).trim();
			if (item) items.push(item);
			if (index < text.length) index++;
			continue;
		}

		const start = index;
		while (index < text.length) {
			const ch = text[index];
			if (/[,，\r\n]/.test(ch)) break;
			if (/\s/.test(ch)) {
				const before = text.slice(start, index);
				let look = index;
				while (look < text.length && /[ \t]/.test(text[look])) look++;
				const after = text.slice(look);
				const nextStartsPath =
					/^(?:[A-Za-z]:[\\/]|\\\\|\/|\.{1,2}[\\/]|["'])/.test(after);
				if (nextStartsPath || existsAsPath(before)) break;
			}
			index++;
		}
		const item = text.slice(start, index).trim();
		if (item) items.push(item);
	}

	return items;
}

function sanitizePhotoName(file) {
	const ext = path.extname(file).toLowerCase();
	let stem = path
		.basename(file, path.extname(file))
		.normalize("NFC")
		.replace(/[\\/:*?"<>|#%&{}$!'@+`=\s]+/g, "-")
		.replace(/-+/g, "-")
		.replace(/^-+|-+$/g, "");
	if (stem.length > 80) stem = stem.slice(0, 80).replace(/-+$/g, "");
	if (!stem) stem = "image";
	return { stem, ext };
}

function sameFileContent(a, b) {
	try {
		if (fs.statSync(a).size !== fs.statSync(b).size) return false;
		return Buffer.compare(fs.readFileSync(a), fs.readFileSync(b)) === 0;
	} catch {
		return false;
	}
}

function isInside(child, parent) {
	const relative = path.relative(parent, child);
	return (
		relative === "" ||
		(!relative.startsWith("..") && !path.isAbsolute(relative))
	);
}

// 规划要导入相册的照片。只做文件检查和重名分配，不实际复制（dry-run 和回滚都依赖它）。
//   - 本地文件/文件夹（含子目录）→ 分配相册目录内的文件名，记入 copies
//   - 已经在相册目录内的文件 → 不复制，直接算作已有照片
//   - 重名：内容相同复用；不同自动加 -2、-3……
function planAlbumPhotos(inputs, albumDir) {
	const copies = [];
	const items = [];
	const cache = new Map();
	const reserved = new Set();

	const allocate = (from) => {
		const { stem, ext } = sanitizePhotoName(from);
		for (let index = 1; ; index++) {
			const name = index === 1 ? `${stem}${ext}` : `${stem}-${index}${ext}`;
			const full = path.join(albumDir, name);
			if (reserved.has(full)) continue;
			reserved.add(full);
			if (!fs.existsSync(full)) {
				return { name, full, reused: false };
			}
			if (sameFileContent(from, full)) {
				return { name, full, reused: true };
			}
		}
	};

	const planFile = (from) => {
		const abs = path.resolve(from);
		if (cache.has(abs)) {
			items.push(cache.get(abs));
			return;
		}

		const baseName = path.basename(abs);
		if (
			baseName.toLowerCase() === "cover.jpg" ||
			baseName.toLowerCase() === "cover.webp"
		) {
			console.log(
				`[跳过] ${abs} 是封面保留文件名，不作为照片导入；封面请用 --cover 指定`,
			);
			return;
		}
		const ext = path.extname(abs).toLowerCase();
		if (!ALBUM_IMAGE_EXTENSIONS.has(ext)) {
			fail(`不支持的图片格式 ${ext || "(无扩展名)"}：${from}`);
		}

		let entry;
		if (isInside(abs, albumDir)) {
			// 已经在相册目录里，不重复复制
			entry = { file: abs, name: path.basename(abs), existing: true };
		} else {
			const target = allocate(abs);
			if (!target.reused) {
				copies.push({ from: abs, to: target.full, name: target.name });
			} else {
				console.log(`[复用] ${target.name} 内容相同，不重复复制`);
			}
			entry = {
				file: abs,
				name: target.name,
				existing: fs.existsSync(target.full),
			};
		}
		cache.set(abs, entry);
		items.push(entry);
	};

	const planDirectory = (dir) => {
		let count = 0;
		const visit = (current) => {
			const entries = fs
				.readdirSync(current, { withFileTypes: true })
				.filter((entry) => !entry.name.startsWith("."))
				.sort((a, b) => a.name.localeCompare(b.name, "zh-CN"));
			for (const entry of entries) {
				const full = path.join(current, entry.name);
				if (entry.isDirectory()) {
					visit(full);
					continue;
				}
				if (
					!ALBUM_IMAGE_EXTENSIONS.has(path.extname(entry.name).toLowerCase())
				) {
					continue;
				}
				planFile(full);
				count++;
			}
		};
		visit(dir);
		if (count === 0) fail(`这个文件夹里没有支持的图片：${dir}`);
	};

	for (const raw of inputs) {
		const text = raw
			.trim()
			.replace(/^["']|["']$/g, "")
			.trim();
		if (!text) continue;

		if (/^(https?:)?\/\//i.test(text) || text.startsWith("data:")) {
			fail(`不支持外链图片：${text}（本地相册模式只接受本地图片文件）`);
		}

		let candidate = null;
		if (fs.existsSync(text)) {
			candidate = path.resolve(text);
		} else if (
			!path.isAbsolute(text) &&
			fs.existsSync(path.resolve(ROOT, text))
		) {
			candidate = path.resolve(ROOT, text);
		} else if (
			!/[\\/]/.test(text) &&
			fs.existsSync(path.join(albumDir, text))
		) {
			// 只写文件名：当它是相册目录里已有的照片
			candidate = path.join(albumDir, text);
		}

		if (!candidate) {
			fail(
				`找不到照片文件或文件夹：${text}\n多个路径可用逗号、空格或换行分隔；路径本身带空格时请加双引号`,
			);
		}
		if (candidate === albumDir) {
			fail("不能把相册目录本身当照片导入，请指定图片文件或素材文件夹");
		}
		if (fs.statSync(candidate).isDirectory()) {
			planDirectory(candidate);
		} else {
			planFile(candidate);
		}
	}

	return { items, copies };
}

// 封面只认 cover.webp / cover.jpg（扫描器硬编码这两个名字）。
// webp / jpg 直接复制；png、avif 等其他图片用 sharp 转成 cover.webp，不能只改扩展名。
function normalizeCover(value) {
	if (!value) return null;
	let source = String(value)
		.trim()
		.replace(/^["']|["']$/g, "");

	if (!path.isAbsolute(source)) {
		source = path.resolve(ROOT, source);
	}

	if (!fs.existsSync(source)) {
		fail(`封面文件不存在：${source}`);
	}
	if (!fs.statSync(source).isFile()) {
		fail(`封面路径不是文件：${source}`);
	}

	const ext = path.extname(source).toLowerCase();
	let destName;
	let convert = false;
	if (ext === ".webp") destName = "cover.webp";
	else if (ext === ".jpg" || ext === ".jpeg") destName = "cover.jpg";
	else if (ALBUM_IMAGE_EXTENSIONS.has(ext)) {
		// png / avif / gif 等：转成 cover.webp
		destName = "cover.webp";
		convert = true;
	} else {
		fail(
			`封面格式不支持：${ext || "(无扩展名)"}。` +
				"请用 webp / jpg / png 等常见图片，脚本会把非 webp/jpg 自动转成 cover.webp",
		);
	}

	return { source, destName, convert };
}

function buildInfo(album) {
	// 与现有相册保持一致的字段顺序和 tab 缩进。
	// layout / columns 是模板残留字段，代码不读取，所以不写。
	const info = {
		title: album.title,
		hidden: album.hidden,
		description: album.description,
		date: album.date,
		location: album.location,
		tags: album.tags,
	};
	if (album.password) {
		info.password = album.password;
		if (album.hint) info.passwordHint = album.hint;
	} else if (album.encrypted) {
		info.encrypted = true;
	}
	return `${JSON.stringify(info, null, "\t")}\n`;
}

function verifyFile(file, album) {
	let data;
	try {
		data = JSON.parse(fs.readFileSync(file, "utf8"));
	} catch (error) {
		return `JSON 解析失败：${error instanceof Error ? error.message : String(error)}`;
	}
	if (data.title !== album.title) return "title 写进去后和预期不一致";
	if (data.hidden !== album.hidden) return "hidden 写进去后和预期不一致";
	if (!Array.isArray(data.tags) || data.tags.length !== album.tags.length) {
		return "tags 数量对不上";
	}
	if (data.tags.some((tag) => typeof tag !== "string")) {
		return "tags 里有非字符串";
	}
	if (album.password && data.password !== album.password) {
		return "password 写进去后和预期不一致";
	}
	if (album.encrypted && data.encrypted !== true) {
		return "encrypted 写进去后和预期不一致";
	}
	return null;
}

async function main() {
	const options = parseArgs(process.argv.slice(2));

	if (options.help) {
		console.log(HELP);
		return;
	}

	const existingDirs = listExistingDirs();

	let title = (options.title || options.rest[0] || "").trim();
	let dir = toDirName(options.dir || "");
	let description = (options.description || "").trim();
	let date = normalizeDate(options.date);
	let location = (options.location || "").trim();
	let tags = splitList(options.tags);
	let hidden = Boolean(options.hidden);
	let encrypted = Boolean(options.encrypted);
	const password = (options.password || "").trim();
	let hint = (options.hint || "").trim();
	let coverInput = (options.cover || "").trim();
	let photoInputs = splitImageItems(options.photos || "");

	// 双击 .bat 时 TTY 判断不一定可靠，所以 .bat 会显式带上 --interactive。
	// 已经用参数给全了就走非交互，避免脚本在终端里卡住。
	// 带 --file 时默认不交互（测试用），除非显式加 --interactive。
	const interactive =
		!title &&
		!options.dryRun &&
		(options.interactive === true || (process.stdin.isTTY && !options.file));

	if (interactive) {
		const rl = readline.createInterface({
			input: process.stdin,
			output: process.stdout,
		});

		// readline/promises 的 question() 返回 Promise，不能传回调；
		// 输入流提前关闭时它既不 resolve 也不 reject，所以和 close 事件赛跑。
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
			console.log("\n新建一个相册（回车使用默认值）\n");

			while (!title) {
				title = (await prompt("相册标题: ")).trim();
				if (closed) break;
				if (!title) console.log("  标题是必填的，再输入一次");
			}

			if (title) {
				if (existingDirs.length > 0) {
					console.log("\n  已有相册（目录名 = 相册 ID）：");
					const perLine = 3;
					for (let i = 0; i < existingDirs.length; i += perLine) {
						const chunk = existingDirs.slice(i, i + perLine);
						console.log(
							`   ${chunk
								.map((name, index) => `${i + index + 1}) ${name}`)
								.join("   ")}`,
						);
					}
				}

				const dirAnswer = (
					await prompt(
						"\n目录名（输序号用已有目录，或写新目录名，回车 = 由标题推导）: ",
					)
				).trim();

				if (/^\d+$/.test(dirAnswer)) {
					const index = Number(dirAnswer) - 1;
					if (index >= 0 && index < existingDirs.length) {
						dir = existingDirs[index];
					} else {
						console.log(`  没有第 ${dirAnswer} 个目录，改由标题推导`);
					}
				} else {
					dir = toDirName(dirAnswer);
				}

				description = (await prompt("描述（回车跳过）: ")).trim();
				const dateAnswer = (await prompt(`日期（回车 = ${date}）: `)).trim();
				if (dateAnswer) date = normalizeDate(dateAnswer);
				location = (await prompt("地点（回车跳过）: ")).trim();
				tags = splitList(
					await prompt(
						"标签（推荐 维度:值 如 ip:碧蓝航线,medium:2D；多个用逗号分隔，回车跳过）: ",
					),
				);

				const hiddenAnswer = (await prompt("隐藏相册？（y/N）: ")).trim();
				hidden = /^y(es)?$/i.test(hiddenAnswer);

				const encryptedAnswer = (
					await prompt("使用统一密码加密相册？（y/N）: ")
				).trim();
				encrypted = /^y(es)?$/i.test(encryptedAnswer);

				photoInputs = splitImageItems(
					await prompt(
						"照片（可直接拖入图片或文件夹，会自动复制进相册；多个可用逗号、空格或换行分隔，回车跳过）: ",
					),
				);

				const coverHint =
					photoInputs.length > 0
						? "封面图（webp/jpg/png 等，可拖入文件；回车 = 用第一张照片当封面）: "
						: "封面图（webp/jpg/png 等，可拖入文件；回车跳过）: ";
				coverInput = (await prompt(coverHint)).trim();
			}
		} finally {
			rl.close();
		}
	}

	if (!title) {
		fail(
			'没有标题。用法：node 脚本/mjs/new-album.mjs "相册标题"（在终端里直接运行、不带标题时会进入交互模式）',
		);
	}
	if (title.includes("\n")) {
		fail("标题里有换行，请改成一行");
	}

	dir = dir || toDirName(title);
	if (!dir) {
		fail("目录名推导后是空的，请用 --dir 明确指定一个目录名");
	}
	if (dir === "README.md") {
		fail("目录名不能是 README.md");
	}

	tags = [...new Set(tags)];
	if (password) {
		// 显式给了单相册密码时，以单相册密码为准，忽略 --encrypted
		encrypted = false;
	} else if (hint) {
		console.log(
			"[提示] 填了密码提示但没有 --password，hint 不会写入 info.json\n",
		);
		hint = "";
	}

	// --file 是测试用的逃逸口：父目录就是相册目录
	const albumDir = options.file
		? path.dirname(path.resolve(options.file))
		: path.join(ALBUMS_DIR, dir);
	const targetFile = options.file
		? path.resolve(options.file)
		: path.join(albumDir, "info.json");

	const existed = fs.existsSync(targetFile);
	if (existed && !options.force) {
		fail(
			`info.json 已存在：${path.relative(ROOT, targetFile)}\n` +
				"想覆盖就加 --force；想用别的目录名就加 --dir",
		);
	}

	// 照片会在规划阶段读文件、算重名，但真正复制要等校验通过前后统一执行
	const photoPlan =
		photoInputs.length > 0
			? planAlbumPhotos(photoInputs, albumDir)
			: { items: [], copies: [] };
	const photoItems = [
		...new Map(photoPlan.items.map((item) => [item.name, item])).values(),
	];
	const photoCopies = photoPlan.copies;

	// 没指定封面时，自动从将要导入的照片里挑一张当封面（优先 webp/jpg，没有就用第一张，
	// 非 webp/jpg 会在写入时自动转成 cover.webp）
	let coverSourceInput = coverInput;
	let coverAuto = false;
	if (!coverSourceInput && photoItems.length > 0) {
		const candidate =
			photoItems.find((item) => /\.(webp|jpe?g)$/i.test(item.file)) ??
			photoItems[0];
		if (candidate) {
			coverSourceInput = candidate.file;
			coverAuto = true;
		}
	}
	const coverPlan = normalizeCover(coverSourceInput);

	const album = {
		title,
		hidden,
		description,
		date,
		location,
		tags,
		encrypted,
		password,
		hint,
	};
	const content = buildInfo(album);
	const coverTarget = coverPlan
		? path.join(albumDir, coverPlan.destName)
		: null;
	const coverExisted = coverTarget ? fs.existsSync(coverTarget) : false;

	console.log(`\n将写入 ${path.relative(ROOT, targetFile)}：\n`);
	console.log(content);
	if (coverPlan) {
		console.log(
			`封面：${coverPlan.source}\n    → ${path.relative(ROOT, coverTarget)}` +
				(coverPlan.convert ? "（将转换为 cover.webp）" : "") +
				(coverAuto ? "（未指定 --cover，自动取第一张照片当封面）" : "") +
				(coverExisted ? "（已存在，--force 会覆盖）" : "") +
				"\n",
		);
	} else if (
		!fs.existsSync(path.join(albumDir, "cover.webp")) &&
		!fs.existsSync(path.join(albumDir, "cover.jpg"))
	) {
		console.log(
			"[注意] 还没有封面。没有 cover.webp / cover.jpg 的相册会被扫描器跳过，线上不显示。\n" +
				"       稍后把封面放进目录，或用 --cover 指定。\n",
		);
	}

	if (photoCopies.length > 0) {
		console.log(
			`将复制 ${photoCopies.length} 张照片到 ${path.relative(ROOT, albumDir)}：`,
		);
		for (const copy of photoCopies) {
			console.log(
				`  [${options.dryRun ? "dry-run 复制" : "复制"}] ${copy.from} -> ${path.relative(ROOT, copy.to)}`,
			);
		}
		console.log("");
	} else if (photoItems.length > 0) {
		console.log(
			`照片：${photoItems.length} 张已在相册目录或内容相同，无需复制。\n`,
		);
	}

	if (options.dryRun) {
		console.log("[dry-run] 没有建目录、没有写文件、也没有复制封面/照片。\n");
		return;
	}

	// ---- 从这里开始可能产生副作用，任何失败都要回滚 ----
	const dirCreated = !fs.existsSync(albumDir);
	const infoBackup = existed ? fs.readFileSync(targetFile, "utf8") : null;
	let coverBackup = null;
	const copiedPhotos = [];

	try {
		fs.mkdirSync(albumDir, { recursive: true });

		if (coverPlan && (!coverExisted || options.force)) {
			if (coverExisted) {
				coverBackup = fs.readFileSync(coverTarget);
			}
			if (coverPlan.convert) {
				await sharp(coverPlan.source)
					.rotate()
					.resize({
						width: 1200,
						height: 1200,
						fit: "inside",
						withoutEnlargement: true,
					})
					.webp({ quality: 86 })
					.toFile(coverTarget);
			} else {
				fs.copyFileSync(coverPlan.source, coverTarget);
			}
		}

		for (const copy of photoCopies) {
			fs.copyFileSync(copy.from, copy.to);
			copiedPhotos.push(copy.to);
		}

		fs.writeFileSync(targetFile, content, "utf8");

		const problem = verifyFile(targetFile, album);
		if (problem) {
			throw new Error(problem);
		}
	} catch (error) {
		// 只回滚本次真正动过的东西：刚复制的照片删掉；目录是脚本建的就删掉；
		// 目录本来就在（用户可能已经放了照片），只恢复 info.json 和封面。
		for (const file of copiedPhotos) {
			try {
				if (fs.existsSync(file)) fs.unlinkSync(file);
			} catch {
				// 单个文件清理失败不挡住其余回滚
			}
		}
		if (infoBackup !== null) {
			fs.writeFileSync(targetFile, infoBackup, "utf8");
		} else if (fs.existsSync(targetFile)) {
			fs.unlinkSync(targetFile);
		}
		if (coverBackup !== null) {
			fs.writeFileSync(coverTarget, coverBackup);
		} else if (coverTarget && !coverExisted && fs.existsSync(coverTarget)) {
			fs.unlinkSync(coverTarget);
		}
		if (dirCreated && fs.existsSync(albumDir)) {
			// 只删空目录，避免误删用户刚放进去的照片
			if (fs.readdirSync(albumDir).length === 0) {
				fs.rmdirSync(albumDir);
			}
		}
		fail(
			`写入后校验失败（${error instanceof Error ? error.message : String(error)}），已回滚，没有留下坏文件`,
		);
	}

	console.log(`[ok] 已创建：${path.relative(ROOT, targetFile)}`);
	console.log("[ok] JSON 校验通过");
	if (photoCopies.length > 0) {
		console.log(
			`[ok] 已复制 ${photoCopies.length} 张照片到 ${path.relative(ROOT, albumDir)}`,
		);
	}
	if (password) {
		console.log(
			"[注意] 密码会明文写进公开的仓库和线上 info.json，且图片文件可被直接下载；\n" +
				"       这只是挡住随手点开的访客，不是真保密。",
		);
	} else if (encrypted) {
		console.log(
			"[注意] 已启用加密：使用 src/config/albumConfig.ts 的统一密码和提示词；\n" +
				"       密码/提示词明文写在公开配置里，图片文件也可被直接下载，不是真保密。",
		);
	}
	console.log("\n下一步：");
	console.log(
		photoItems.length > 0
			? `  照片已在 ${path.relative(ROOT, albumDir)}（共 ${photoItems.length} 张）`
			: `  把照片放进 ${path.relative(ROOT, albumDir)}`,
	);
	console.log(
		"  pnpm dev                        本地预览（或双击 脚本\\start-site.bat）",
	);
	console.log("  脚本\\deploy.bat                 发布上线\n");
}

main().catch((error) => {
	fail(error instanceof Error ? error.message : String(error));
});
