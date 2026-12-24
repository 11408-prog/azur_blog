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
 *   node 脚本/new-album.mjs                                  交互式，一项一项问
 *   node 脚本/new-album.mjs "我的旅行" --tags 旅行,风景 --cover D:\pic\cover.webp
 *   node 脚本/new-album.mjs "标题" --dry-run                  只打印，不写文件
 *
 * 支持的参数：
 *   --title        相册标题（也可直接作为第一个位置参数）
 *   --dir          相册目录名/ID，默认由标题推导
 *   --description  描述
 *   --date         日期 YYYY-MM-DD，默认今天
 *   --location     地点
 *   --tags         标签，多个用逗号分隔（中英文逗号都认）
 *   --hidden       隐藏相册（构建期跳过，列表和详情页都不生成）
 *   --encrypted    启用加密，使用 src/config/albumConfig.ts 的统一密码和提示词
 *   --password     单独覆盖本相册密码（注意：密码在公开仓库里是明文）；给了它就不再用统一密码
 *   --hint         单独覆盖本相册密码提示，仅在有 --password 时写入
 *   --cover        封面图：webp / jpg 的本地路径，可把文件直接拖进窗口；
 *                  会真复制到相册目录并命名 cover.webp / cover.jpg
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

// 脚本在 <项目根>/脚本/ 下，项目根是上一级
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ALBUMS_DIR = path.join(ROOT, "public", "images", "albums");

const HELP = `新建一个相册，在 public/images/albums/<目录名>/ 下生成 info.json

最省事:
  双击 脚本\\建相册.bat                       一项一项问，写完窗口不会关

命令行:
  node 脚本/new-album.mjs "标题" [选项]       标题直接给，其余走参数
  node 脚本/new-album.mjs                    交互式

选项:
  --title <标题>       相册标题（也可直接作为第一个位置参数）
  --dir <目录名>       相册 ID，会进 URL；默认由标题推导
  --description <描述> 相册描述
  --date <日期>        YYYY-MM-DD，默认今天
  --location <地点>    拍摄地点
  --tags <标签1,标签2> 标签，中英文逗号都认
  --hidden            隐藏相册：构建期跳过，不生成页面
  --encrypted         启用加密：使用 src/config/albumConfig.ts 的统一密码和提示词
  --password <密码>    单独覆盖本相册密码（明文写进公开仓库；给了它就不再用统一密码）
  --hint <提示>        单独覆盖密码提示，需配合 --password
  --cover <图片路径>   封面图，webp/jpg 本地文件；会真复制到相册目录
                       可从资源管理器把图片拖进窗口
  --file <路径>        直接指定 info.json 完整路径（测试用）
  --force              目录/文件已存在时覆盖
  --interactive, -i    强制交互式（双击 .bat 时自动带上）
  --dry-run            只打印，不写文件、不复制封面
  --help               显示本帮助

写完记得:
  把照片放进相册目录（支持 jpg/png/webp/gif/svg/avif）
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

// 封面只认 cover.webp / cover.jpg（扫描器硬编码这两个名字）。
// png/avif 等格式先转换，不能只改扩展名。
function normalizeCover(value) {
	if (!value) return null;
	let source = String(value).trim().replace(/^["']|["']$/g, "");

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
	if (ext === ".webp") destName = "cover.webp";
	else if (ext === ".jpg" || ext === ".jpeg") destName = "cover.jpg";
	else {
		fail(
			`封面格式不支持：${ext}。扫描器只认 cover.webp / cover.jpg；` +
				`请先用 sharp 或图片工具转成 webp/jpg，不要只改扩展名`,
		);
	}

	return { source, destName };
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
	let password = (options.password || "").trim();
	let hint = (options.hint || "").trim();
	let coverInput = (options.cover || "").trim();

	// 双击 .bat 时 TTY 判断不一定可靠，所以 .bat 会显式带上 --interactive。
	// 已经用参数给全了就走非交互，避免脚本在终端里卡住。
	// 带 --file 时默认不交互（测试用），除非显式加 --interactive。
	const interactive =
		!title &&
		!options.dryRun &&
		(options.interactive === true ||
			(process.stdin.isTTY && !options.file));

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

				description = (
					await prompt("描述（回车跳过）: ")
				).trim();
				const dateAnswer = (await prompt(`日期（回车 = ${date}）: `)).trim();
				if (dateAnswer) date = normalizeDate(dateAnswer);
				location = (await prompt("地点（回车跳过）: ")).trim();
				tags = splitList(
					await prompt("标签（多个用逗号分隔，回车跳过）: "),
				);

				const hiddenAnswer = (await prompt("隐藏相册？（y/N）: ")).trim();
				hidden = /^y(es)?$/i.test(hiddenAnswer);

				const encryptedAnswer = (
					await prompt("使用统一密码加密相册？（y/N）: ")
				).trim();
				encrypted = /^y(es)?$/i.test(encryptedAnswer);

				coverInput = (
					await prompt("封面图（webp/jpg，可拖入文件；回车跳过）: ")
				).trim();
			}
		} finally {
			rl.close();
		}
	}

	if (!title) {
		fail(
			'没有标题。用法：node 脚本/new-album.mjs "相册标题"（在终端里直接运行、不带标题时会进入交互模式）',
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
		console.log("[提示] 填了密码提示但没有 --password，hint 不会写入 info.json\n");
		hint = "";
	}

	const coverPlan = normalizeCover(coverInput);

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
				`想覆盖就加 --force；想用别的目录名就加 --dir`,
		);
	}

	const album = { title, hidden, description, date, location, tags, encrypted, password, hint };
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
				(coverExisted ? "（已存在，--force 会覆盖）" : "") +
				"\n",
		);
	} else if (!fs.existsSync(path.join(albumDir, "cover.webp")) &&
		!fs.existsSync(path.join(albumDir, "cover.jpg"))) {
		console.log(
			"[注意] 还没有封面。没有 cover.webp / cover.jpg 的相册会被扫描器跳过，线上不显示。\n" +
				"       稍后把封面放进目录，或用 --cover 指定。\n",
		);
	}

	if (options.dryRun) {
		console.log("[dry-run] 没有建目录、没有写文件、也没有复制封面。\n");
		return;
	}

	// ---- 从这里开始可能产生副作用，任何失败都要回滚 ----
	const dirCreated = !fs.existsSync(albumDir);
	const infoBackup = existed ? fs.readFileSync(targetFile, "utf8") : null;
	let coverBackup = null;

	try {
		fs.mkdirSync(albumDir, { recursive: true });

		if (coverPlan && (!coverExisted || options.force)) {
			if (coverExisted) {
				coverBackup = fs.readFileSync(coverTarget);
			}
			fs.copyFileSync(coverPlan.source, coverTarget);
		}

		fs.writeFileSync(targetFile, content, "utf8");

		const problem = verifyFile(targetFile, album);
		if (problem) {
			throw new Error(problem);
		}
	} catch (error) {
		// 只回滚本次真正动过的东西：目录是脚本建的就删掉；
		// 目录本来就在（用户可能已经放了照片），只恢复 info.json 和封面。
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
	console.log(`  把照片放进 ${path.relative(ROOT, albumDir)}`);
	console.log("  pnpm dev                        本地预览（或双击 脚本\\start-site.bat）");
	console.log("  脚本\\deploy.bat                 发布上线\n");
}

main().catch((error) => {
	fail(error instanceof Error ? error.message : String(error));
});
