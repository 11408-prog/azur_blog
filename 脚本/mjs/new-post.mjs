/**
 * 新建一篇文章 —— 不手写 front matter，由脚本生成带引号的骨架
 *
 * 为什么要有这个脚本：
 *   手写 front matter 有三个老坑（见 文档/03）：
 *   1. title 忘加引号，标题里有冒号就让整篇文章消失；
 *   2. tags 里写纯数字（如 408）会被 YAML 当数字，导致整站构建失败；
 *   3. 分类目录决定 URL，忘了建目录就会落在 posts 根下。
 *   脚本负责：把 title/tags 一律加引号、按目录建好路径、检查重名、
 *   写完做一次 YAML 校验，失败自动回滚。
 *
 * 用法（在项目根目录执行）：
 *   node 脚本/mjs/new-post.mjs                              # 交互式，一项一项问
 *   node 脚本/mjs/new-post.mjs "标题"                        # 标题给出来，其余交互
 *   node 脚本/mjs/new-post.mjs "标题" --dir 教程 --tags 扩散模型,教程
 *   node 脚本/mjs/new-post.mjs "标题" --dry-run              # 只打印，不写文件
 *
 * 支持的参数：
 *   --dir       文章放在 src/content/posts/ 下的哪个目录（决定 URL），可写多级 408/数据结构
 *   --category  front matter 里的 category，默认「学习」（现有文章只有「学习」「热爱」两种）
 *   --tags      标签，多个用逗号分隔，会自动加引号
 *   --description 摘要
 *   --image     封面图：/img/xxx.jpg、./cover.webp、https://... 或只写文件名
 *   --slug      文件名，默认由标题推导
 *   --date      日期 2026-12-01 或完整 ISO，默认今天
 *   --draft     标成草稿（draft: true，不会发布）
 *   --file      直接指定完整输出路径（测试用）
 *   --force     文件已存在时覆盖
 *   --interactive, -i  强制交互式（双击 .bat 时自动带上）
 *   --dry-run   只打印，不写文件
 *   --help      显示帮助
 */

import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { fileURLToPath } from "node:url";

// 脚本在 <项目根>/脚本/ 下，项目根是上一级
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const POSTS_DIR = path.join(ROOT, "src", "content", "posts");
const COVER_PREFIX = "/img/文章封面/";
const DEFAULT_CATEGORY = "学习";

const HELP = `新建一篇文章，在 src/content/posts/ 下生成带 front matter 的 .md

最省事:
  双击 脚本\\写文章.bat                        一项一项问，写完窗口不会关

命令行:
  node 脚本/mjs/new-post.mjs                      交互式
  node 脚本/mjs/new-post.mjs "标题" [选项]         标题直接给，其余走参数

选项:
  --dir <目录>           放在 posts 下的哪个目录，决定 URL，可写多级 408/数据结构
  --category <分类>      front matter 的 category，默认 ${DEFAULT_CATEGORY}
  --tags <标签1,标签2>    标签（纯数字也安全，会自动加引号）
  --description <摘要>    摘要，也可之后在文件里补
  --image <封面>         封面图，只写文件名会自动补 ${COVER_PREFIX}
                         也可直接把图片拖进窗口
  --slug <文件名>        文件名，默认由标题推导
  --date <日期>          2026-12-01 或完整 ISO，默认今天
  --draft                标成草稿，不会发布
  --file <路径>          直接指定输出路径（测试用）
  --force                文件已存在时覆盖
  --interactive, -i      强制交互式（双击 .bat 时自动带上）
  --dry-run              只打印，不写文件
  --help                 显示本帮助

写完记得:
  pnpm dev           本地预览（或双击 脚本\\start-site.bat）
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
		if (arg === "--draft") {
			options.draft = true;
			continue;
		}
		if (arg === "--force") {
			options.force = true;
			continue;
		}
		if (arg.startsWith("--")) {
			const key = arg.slice(2);
			const value = argv[i + 1];
			// 值缺失，或者下一个又是选项（比如 --tags --draft），都算没给值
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

// 2026-12-01 -> 2026-12-01；完整 ISO -> 取日期部分
function normalizeDate(input) {
	if (!input) {
		const now = new Date();
		const year = now.getFullYear();
		const month = String(now.getMonth() + 1).padStart(2, "0");
		const day = String(now.getDate()).padStart(2, "0");
		return `${year}-${month}-${day}`;
	}

	const text = input.trim();
	const dateOnly = /^\d{4}-\d{2}-\d{2}$/;
	if (dateOnly.test(text)) return text;

	const parsed = new Date(text);
	if (Number.isNaN(parsed.getTime())) {
		fail(`看不懂这个日期：${input}（用 2026-12-01 或 2026-12-01T10:00:00Z）`);
	}
	const year = parsed.getFullYear();
	const month = String(parsed.getMonth() + 1).padStart(2, "0");
	const day = String(parsed.getDate()).padStart(2, "0");
	return `${year}-${month}-${day}`;
}

// 标题 -> 文件名：去掉 Windows 非法字符，全角括号换成 -，空白压成 -
// 中文保留原样（现有文章都是中文文件名，URL 里浏览器会自己编码）
function toSlug(title) {
	const cleaned = title
		.trim()
		// # 会被当成 URL 锚点、% 会被当成转义开头，都不能留在文件名里
		.replace(/[\\/:*?"<>|#%]/g, "")
		.replace(/[（(]/g, "-")
		.replace(/[）)]/g, "-")
		.replace(/[，、；;：:]/g, "-")
		.replace(/[！!？?。\.]/g, "")
		.replace(/[《》<>【】\[\]“”‘’"']/g, "")
		// 中英混排时空格直接去掉（"用 TypeScript 写" -> "用TypeScript写"），
		// 纯英文时空格换成 -（"hello world" -> "hello-world"）
		.replace(/\s+/g, (match, offset, str) => {
			const isAscii = (char) => Boolean(char) && /[A-Za-z0-9]/.test(char);
			const before = str[offset - 1];
			const after = str[offset + match.length];
			return isAscii(before) && isAscii(after) ? "-" : "";
		})
		.replace(/-+/g, "-")
		.replace(/^-|-$/g, "");

	return cleaned.slice(0, 60) || "untitled";
}

function listExistingDirs() {
	if (!fs.existsSync(POSTS_DIR)) return [];
	return fs
		.readdirSync(POSTS_DIR, { withFileTypes: true })
		.filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
		.map((entry) => entry.name)
		.sort((a, b) => a.localeCompare(b, "zh-CN"));
}

function listExistingCategories() {
	const counts = new Map();
	const walk = (dir) => {
		for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
			const full = path.join(dir, entry.name);
			if (entry.isDirectory()) {
				walk(full);
				continue;
			}
			if (!/\.(md|mdx)$/i.test(entry.name)) continue;
			const source = fs.readFileSync(full, "utf8");
			const match = source.match(/^category:\s*['"]?([^'"\n]*)['"]?\s*$/m);
			if (!match) continue;
			const name = match[1].trim();
			if (!name) continue;
			counts.set(name, (counts.get(name) ?? 0) + 1);
		}
	};

	if (fs.existsSync(POSTS_DIR)) walk(POSTS_DIR);

	return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([name]) => name);
}

// 把 --dir 归一成安全的多级相对路径；拒绝 .. 和绝对路径
function normalizeDir(input) {
	const text = (input || "").trim();
	if (!text) return "";

	const normalized = text.replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
	const segments = normalized.split("/").filter(Boolean);

	for (const segment of segments) {
		if (segment === ".." || segment === ".") {
			fail("--dir 里不能有 . 或 ..，只写 posts 下的目录名");
		}
	}

	return segments.join("/");
}

// 封面：外链、/img/... 公共路径、./相对路径、裸文件名，以及拖进来的绝对路径。
// 绝对路径分两种：在 public/ 里的直接换成站点路径；在 public/ 外面的
// （比如直接拖 C:\Users\...\Pictures\xxx.jpg）复制一份到 public/img/文章封面/，
// 否则会写出 "/img/文章封面/C:/Users/..." 这种必然 404 的路径。
// 返回 { image, copy }，copy 只在真正写文件时才执行，--dry-run 不会动磁盘。
function normalizeImage(value) {
	const text = value.trim().replace(/^"|"$/g, "").replace(/^'|'$/g, "");
	if (!text) return { image: "" };
	if (/^https?:\/\//i.test(text)) return { image: text };

	// 拖进来的绝对路径可能有重复分隔符，先统一成单个 /
	const normalized = text.replace(/\\/g, "/").replace(/\/{2,}/g, "/");

	const inPublic = normalized.toLowerCase().indexOf("/public/");
	if (inPublic !== -1) {
		return { image: `/${normalized.slice(inPublic + "/public/".length)}` };
	}

	const isAbsolute =
		/^[A-Za-z]:\//.test(normalized) ||
		normalized.startsWith("//") ||
		/^\/(Users|home)\//.test(normalized);

	if (isAbsolute) {
		const baseName = path.basename(normalized).replace(/[\\/:*?"<>|]/g, "");
		if (!baseName) return { image: "" };
		const target = path.join(ROOT, "public", "img", "文章封面", baseName);
		return {
			image: COVER_PREFIX + baseName,
			copy: { from: normalized, to: target },
		};
	}

	if (normalized.startsWith("./") || normalized.startsWith("../")) {
		return { image: normalized };
	}
	if (normalized.startsWith("/")) return { image: normalized };

	return { image: COVER_PREFIX + normalized.replace(/^\.?\//, "") };
}

// 把 public/ 之外的封面复制进来；已经存在同名文件就复用，不覆盖
function copyCover(plan) {
	if (!plan.copy) return;

	const { from, to } = plan.copy;
	if (!fs.existsSync(from)) {
		console.warn(`[提示] 封面源文件不存在：${from}，封面留空`);
		plan.image = "";
		return;
	}

	if (fs.existsSync(to)) {
		const same =
			fs.statSync(from).size === fs.statSync(to).size &&
			fs.readFileSync(from).equals(fs.readFileSync(to));
		console.log(
			same
				? `[ok] 封面已在 public/img/文章封面/，直接复用：${path.basename(to)}`
				: `[提示] public/img/文章封面/ 里已有同名文件，复用旧的：${path.basename(to)}`,
		);
		return;
	}

	fs.mkdirSync(path.dirname(to), { recursive: true });
	fs.copyFileSync(from, to);
	console.log(`[ok] 封面已复制到 public/img/文章封面/${path.basename(to)}`);
}

// 只提示，不阻止：封面写错了文章照样能构建，只是卡片没图
function checkImage(image, postDir) {
	if (!image) return;
	if (/^https?:\/\//i.test(image)) return;

	if (image.startsWith("/")) {
		const full = path.join(ROOT, "public", image.replace(/^\/+/, ""));
		if (!fs.existsSync(full)) {
			console.warn(`[提示] 封面不存在：public${image}（构建后线上会 404）`);
		}
		return;
	}

	const full = path.resolve(postDir, image);
	if (!fs.existsSync(full)) {
		console.warn(`[提示] 封面不存在：${path.relative(ROOT, full)}`);
	}
}

// title / tags 一律用双引号包起来，这是这个脚本存在的主要理由
function quote(value) {
	return JSON.stringify(value);
}

function buildFrontmatter(post) {
	const lines = ["---"];
	lines.push(`title: ${quote(post.title)}`);
	lines.push(`published: ${post.published}`);

	if (post.category) lines.push(`category: ${quote(post.category)}`);
	if (post.tags.length > 0) {
		const items = post.tags.map((tag) => quote(tag)).join(", ");
		lines.push(`tags: [${items}]`);
	}
	if (post.description) lines.push(`description: ${quote(post.description)}`);
	if (post.image) lines.push(`image: ${quote(post.image)}`);
	if (post.draft) lines.push("draft: true");

	lines.push("---");
	lines.push("");
	return `${lines.join("\n")}\n`;
}

// 读回写好的文件做校验：结构对不对、YAML 能不能解析、字段值有没有串
async function verifyFile(file, post) {
	const source = fs.readFileSync(file, "utf8");

	if (!source.startsWith("---\n")) {
		return "文件没有以 --- 开头";
	}

	const end = source.indexOf("\n---", 4);
	if (end === -1) {
		return "front matter 缺少结尾的 ---";
	}

	const frontmatter = source.slice(4, end);

	if (!frontmatter.includes(`title: ${quote(post.title)}`)) {
		return "title 写进去后和预期不一致";
	}

	// yaml 是 astro 的传递依赖，装了就能做真解析；没装就退化成结构检查。
	// 它是 CJS 包，动态 import 后 parse 可能挂在 default 上，两种都试。
	try {
		const mod = await import("yaml");
		const parse = mod.parse ?? mod.default?.parse;
		if (typeof parse !== "function") return null;

		const data = parse(frontmatter);
		if (!data || typeof data !== "object") return "front matter 解析结果不是对象";
		if (data.title !== post.title) {
			return `YAML 解析出的 title 是 ${JSON.stringify(data.title)}，和输入不一致`;
		}
		if (post.tags.length > 0) {
			const parsedTags = data.tags;
			if (!Array.isArray(parsedTags) || parsedTags.length !== post.tags.length) {
				return "tags 数量对不上";
			}
			if (parsedTags.some((tag) => typeof tag !== "string")) {
				return "tags 里有非字符串（纯数字标签没加引号会这样）";
			}
		}
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		if (/Cannot find package|Cannot find module/i.test(message)) {
			return null;
		}
		return `YAML 解析失败：${message}`;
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
	const existingCategories = listExistingCategories();

	let title = (options.rest[0] || "").trim();
	let dir = normalizeDir(options.dir);
	let category = (options.category || "").trim();
	let tags = splitList(options.tags);
	let description = (options.description || "").trim();
	let image = (options.image || "").trim();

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
			console.log("\n写一篇新文章（回车使用默认值）\n");

			while (!title) {
				title = (await prompt("标题: ")).trim().replace(/\s+/g, " ");
				if (closed) break;
				if (!title) console.log("  标题是必填的，再输入一次");
			}

			if (title) {
				if (existingDirs.length > 0) {
					console.log("\n  已有目录（决定 URL）：");
					const perLine = 4;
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
						"\n目录（输序号或新目录名，多级用 / 分隔，回车 = posts 根目录）: ",
					)
				).trim();

				if (/^\d+$/.test(dirAnswer)) {
					const index = Number(dirAnswer) - 1;
					if (index >= 0 && index < existingDirs.length) {
						dir = existingDirs[index];
					} else {
						console.log(`  没有第 ${dirAnswer} 个目录，这次放到根目录`);
						dir = "";
					}
				} else {
					dir = normalizeDir(dirAnswer);
				}

				const categoryAnswer = (
					await prompt(
						`分类（${existingCategories.join(" / ") || DEFAULT_CATEGORY}，回车 = ${DEFAULT_CATEGORY}）: `,
					)
				).trim();
				category = categoryAnswer || DEFAULT_CATEGORY;

				tags = splitList(
					await prompt("标签（多个用逗号分隔，回车跳过）: "),
				);
				description = (
					await prompt("摘要（回车跳过，之后可在文件里补）: ")
				).trim();
				image = (
					await prompt("封面（可把图片拖进窗口，回车跳过）: ")
				).trim();
			}
		} finally {
			rl.close();
		}
	}

	if (!title) {
		fail(
			'没有标题。用法：node 脚本/mjs/new-post.mjs "文章标题"（在终端里直接运行、不带标题时会进入交互模式）',
		);
	}

	if (title.includes("\n")) {
		fail("标题里有换行，YAML 会解析出错，请改成一行");
	}

	category = category || DEFAULT_CATEGORY;
	tags = [...new Set(tags)];

	const coverPlan = normalizeImage(image);
	image = coverPlan.image;

	const slug = options.slug ? toSlug(options.slug) : toSlug(title);
	const postDir = options.file
		? path.dirname(path.resolve(options.file))
		: path.join(POSTS_DIR, dir);
	const targetFile = options.file
		? path.resolve(options.file)
		: path.join(postDir, `${slug}.md`);

	if (fs.existsSync(targetFile) && !options.force) {
		fail(
			`文件已存在：${path.relative(ROOT, targetFile)}\n想要覆盖就加 --force，想换个文件名就加 --slug`,
		);
	}

	const post = {
		title,
		published: normalizeDate(options.date),
		category,
		tags,
		description,
		image,
		draft: Boolean(options.draft),
	};

	const content = buildFrontmatter(post);
	const urlPath = `/posts/${[dir, slug].filter(Boolean).join("/")}/`;

	console.log(`\n将写入 ${path.relative(ROOT, targetFile)}：\n`);
	console.log(content);
	console.log(`访问路径：${urlPath}\n`);

	if (coverPlan.copy) {
		console.log(
			`封面来源：${coverPlan.copy.from}\n          → public/img/文章封面/${path.basename(coverPlan.copy.to)}\n`,
		);
	}

	if (options.dryRun) {
		console.log("[dry-run] 没有写文件，也没有复制封面。去掉 --dry-run 才会真正创建。\n");
		return;
	}

	// 复制封面要等过了 dry-run 的提前返回，否则 --dry-run 也会往 public/ 里塞文件。
	// 源文件不存在时 copyCover 会把 image 清空，所以这里要重建一次 front matter。
	copyCover(coverPlan);
	post.image = coverPlan.image;
	const finalContent = buildFrontmatter(post);

	checkImage(post.image, postDir);

	const existed = fs.existsSync(targetFile);
	const backup = existed ? fs.readFileSync(targetFile, "utf8") : null;

	fs.mkdirSync(postDir, { recursive: true });
	fs.writeFileSync(targetFile, finalContent, "utf8");

	const problem = await verifyFile(targetFile, post);
	if (problem) {
		if (existed && backup !== null) {
			fs.writeFileSync(targetFile, backup, "utf8");
		} else {
			fs.unlinkSync(targetFile);
		}
		fail(`写入后校验失败（${problem}），已回滚，没有留下坏文件`);
	}

	console.log(`[ok] 已创建：${path.relative(ROOT, targetFile)}`);
	console.log("[ok] front matter 校验通过");
	if (tags.some((tag) => /^\d+$/.test(tag))) {
		console.log("[ok] 纯数字标签已自动加引号，不会触发构建失败");
	}
	console.log("\n下一步：");
	console.log("  在文件里写正文，然后");
	console.log("  pnpm dev                        本地预览（或双击 脚本\\start-site.bat）");
	console.log("  脚本\\deploy.bat                 发布上线\n");
}

main().catch((error) => {
	fail(error instanceof Error ? error.message : String(error));
});
