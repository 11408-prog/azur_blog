/**
 * 删除一篇文章，以及这篇文章用到的图片
 *
 * 安全约定（这是删除脚本，所以比写文章脚本严格得多）：
 *   1. 默认只出计划，不删任何东西；必须显式输入 YES 才动手；
 *   2. 每一步都列出完整文件清单和体积；
 *   3. 图片只要还被别的文件引用就跳过，绝不误删共用图；
 *   4. 文件送进 Windows 回收站，不是直接抹掉；
 *   5. --dry-run 全程只读，连目录都不会动。
 *
 * 用法（在项目根目录执行）：
 *   node 脚本/mjs/delete-post.mjs "标题关键字"          # 列出计划，然后问 YES
 *   node 脚本/mjs/delete-post.mjs "标题" --dry-run      # 只看计划，不确认也不删
 *   node 脚本/mjs/delete-post.mjs "标题" --yes          # 跳过确认（不推荐）
 *   node 脚本/mjs/delete-post.mjs "src/content/posts/论文" --dry-run  # 也可以直接给文件/分类目录路径
 *
 * 支持的参数：
 *   --file          直接指定文章路径（测试/精确匹配用）
 *   --keep-images   只删文章，保留图片
 *   --dry-run       只打印计划，不删也不移动任何文件
 *   --yes           跳过 YES 确认
 *   --interactive, -i  强制交互式（双击 .bat 时自动带上）
 *   --help          显示帮助
 */

import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

// 脚本在 <项目根>/脚本/ 下，项目根是上一级
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const POSTS_DIR = path.join(ROOT, "src", "content", "posts");
const PUBLIC_DIR = path.join(ROOT, "public");

const HELP = `删除一篇文章，以及只被这篇文章用到的图片

最省事:
  双击 脚本\\删除文章.bat                  输入标题关键字或直接粘贴文章/分类路径，看清清单后输入 YES

也可以输入:
  - 标题里的任意几个字        例：扩散模型
  - 分类名 / 相对路径         例：论文  或  论文/xxx.md
  - 完整路径（文件或目录都行） 例：C:\\...\\src\\content\\posts\\论文
    （给目录时会列出该目录下的文章，多篇让你选序号）

命令行:
  node 脚本/mjs/delete-post.mjs "标题关键字"    列出计划，然后问 YES
  node 脚本/mjs/delete-post.mjs "标题" --dry-run  只打印，什么都不删

选项:
  --file <路径>     直接指定文章路径，不做搜索
  --keep-images    只删文章，保留图片
  --dry-run        只打印计划，不删、不移动任何文件
  --yes            跳过 YES 确认（不推荐，误删只能从回收站捞）
  --interactive, -i 强制交互式（双击 .bat 时自动带上）
  --help           显示本帮助

说明:
  - 图片被别的文章/页面/日记引用时会自动跳过；
  - 删除走 Windows 回收站，不是直接抹掉；
  - 删除后还要自己提交源码并跑 脚本\\deploy.bat 才会更新线上。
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
		if (arg === "--yes") {
			options.yes = true;
			continue;
		}
		if (arg === "--keep-images") {
			options.keepImages = true;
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

function humanSize(bytes) {
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
	return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isInside(child, parent) {
	const relative = path.relative(parent, child);
	return (
		relative === "" ||
		(!relative.startsWith("..") && !path.isAbsolute(relative))
	);
}

function walk(dir, extensions) {
	const found = [];
	if (!fs.existsSync(dir)) return found;

	const visit = (current) => {
		for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
			if (entry.name.startsWith(".") || entry.name === "node_modules") {
				continue;
			}
			const full = path.join(current, entry.name);
			if (entry.isDirectory()) {
				visit(full);
				continue;
			}
			if (extensions && !extensions.has(path.extname(entry.name).toLowerCase())) {
				continue;
			}
			found.push(full);
		}
	};

	visit(dir);
	return found;
}

function readFrontmatter(source) {
	if (!source.startsWith("---")) return {};
	const end = source.indexOf("\n---", 3);
	if (end === -1) return {};
	const block = source.slice(3, end);
	const data = {};
	const title = block.match(/^title:\s*(.+)$/m);
	const image = block.match(/^image:\s*(.+)$/m);
	if (title) data.title = stripQuotes(title[1]);
	if (image) data.image = stripQuotes(image[1]);
	return data;
}

function stripQuotes(value) {
	return value.trim().replace(/^["']|["']$/g, "").trim();
}

// 找文章：精确路径 > 文件名包含 > 标题包含
function findPosts(query) {
	const files = walk(POSTS_DIR, new Set([".md", ".mdx"]));
	const needle = query.trim().toLowerCase();
	if (!needle) return [];

	const result = [];
	for (const file of files) {
		const relative = path.relative(POSTS_DIR, file).replace(/\\/g, "/");
		const source = fs.readFileSync(file, "utf8");
		const title = readFrontmatter(source).title ?? "";
		const base = path.basename(file).toLowerCase();

		let score = 0;
		if (relative.toLowerCase() === needle || relative.toLowerCase() === `${needle}.md`) {
			score = 100;
		} else if (base === needle || base === `${needle}.md`) {
			score = 90;
		} else if (base.startsWith(needle) || title.toLowerCase().startsWith(needle)) {
			score = 60;
		} else if (base.includes(needle) || title.toLowerCase().includes(needle)) {
			score = 30;
		} else if (relative.toLowerCase().includes(needle)) {
			score = 20;
		}
		if (score > 0) result.push({ file, relative, title, score });
	}

	result.sort((a, b) => b.score - a.score || a.relative.localeCompare(b.relative, "zh-CN"));
	return result;
}

// 把输入直接当作路径/目录来解析：
//   - 支持粘贴完整绝对路径（文件或目录），也支持相对 posts/ 或项目根的路径
//   - 目录会列出其中的所有文章（只有一篇就直接选中，多篇再让用户选）
function describePost(file) {
	const relative = path.relative(POSTS_DIR, file).replace(/\\/g, "/");
	const title = readFrontmatter(fs.readFileSync(file, "utf8")).title ?? "";
	return { file, relative, title };
}

function resolvePathQuery(query) {
	const cleaned = query.trim().replace(/^["']|["']$/g, "").trim();
	if (!cleaned) return null;
	const looksLikePath = path.isAbsolute(cleaned) || /[\\/]/.test(cleaned);
	if (!looksLikePath) return null;

	let target = null;
	if (path.isAbsolute(cleaned)) {
		target = path.normalize(cleaned);
		if (!fs.existsSync(target)) {
			return { error: `路径不存在：${cleaned}` };
		}
	} else {
		for (const base of [ROOT, POSTS_DIR]) {
			const attempt = path.resolve(base, cleaned);
			if (fs.existsSync(attempt)) {
				target = attempt;
				break;
			}
		}
		if (!target) {
			return { error: `路径不存在：${cleaned}（完整路径也认，也可以直接输标题关键字）` };
		}
	}

	if (!isInside(target, POSTS_DIR)) {
		return { error: `这个路径不在文章目录 src/content/posts/ 里：${cleaned}` };
	}

	const stat = fs.statSync(target);
	if (stat.isDirectory()) {
		const posts = walk(target, new Set([".md", ".mdx"]))
			.sort((a, b) => a.localeCompare(b, "zh-CN"))
			.map(describePost);
		if (posts.length === 0) {
			return { error: `这个目录里没有 .md 文章：${cleaned}` };
		}
		return { posts };
	}
	if (!stat.isFile() || !/\.(md|mdx)$/i.test(target)) {
		return { error: `不是 .md / .mdx 文章文件：${cleaned}` };
	}
	return { posts: [describePost(target)] };
}

// 从文章里抽出它引用的图片路径（front matter + 正文）
function extractImageRefs(source) {
	const refs = [];
	const frontmatter = readFrontmatter(source);
	if (frontmatter.image) refs.push(frontmatter.image);

	// Markdown 图片：![alt](path "title")，也支持 <path>
	const mdImage = /!\[[^\]]*\]\(\s*<?([^)\s>]+)>?(?:\s+["'][^"']*["'])?\s*\)/g;
	let match = mdImage.exec(source);
	while (match !== null) {
		refs.push(match[1]);
		match = mdImage.exec(source);
	}

	// HTML <img src="..."> / <Image src="...">
	const htmlImage = /<(?:img|Image)\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi;
	match = htmlImage.exec(source);
	while (match !== null) {
		refs.push(match[1]);
		match = htmlImage.exec(source);
	}

	return refs;
}

// 把引用路径换成磁盘绝对路径；外链、锚点、转义图返回 null
function resolveImageRef(ref, postDir) {
	let value = ref.trim();
	if (!value) return null;
	if (/^(https?:)?\/\//i.test(value) || /^data:/i.test(value)) return null;

	value = value.replace(/^<|>$/g, "").split(/[?#]/)[0];
	if (!value) return null;
	value = decodeURI(value);

	if (value.startsWith("/")) {
		return path.join(PUBLIC_DIR, value.replace(/^\/+/, ""));
	}
	return path.resolve(postDir, value);
}

// 找引用这些图片的文件：排除目标文章本身
function scanReferences(candidates, postFile) {
	const extensions = new Set([
		".md", ".mdx", ".astro", ".ts", ".tsx", ".svelte", ".js", ".mjs", ".json", ".css", ".html",
	]);
	const files = [
		...walk(POSTS_DIR, extensions),
		...walk(path.join(ROOT, "src"), extensions),
		...walk(PUBLIC_DIR, extensions),
	];
	const unique = [...new Set(files)].filter((file) => path.resolve(file) !== path.resolve(postFile));
	const sources = unique.map((file) => ({ file, text: fs.readFileSync(file, "utf8") }));

	const shared = new Map();
	for (const candidate of candidates) {
		const matchers = [];
		if (isInside(candidate, PUBLIC_DIR)) {
			const sitePath = `/${path.relative(PUBLIC_DIR, candidate).replace(/\\/g, "/")}`;
			matchers.push({ literal: sitePath });
		}
		// 只按文件名匹配还不够：`1.jpg` 会命中 `enterprise_1.jpg`
		// 或一长串 md5 封面名。加边界，避免把不相关的图片当成共用。
		const base = path.basename(candidate).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
		matchers.push({
			regex: new RegExp(`(?<![A-Za-z0-9_-])${base}(?![A-Za-z0-9_-])`),
		});

		const usedBy = sources
			.filter(({ text }) =>
				matchers.some((matcher) =>
					matcher.literal
						? text.includes(matcher.literal)
						: matcher.regex.test(text),
				),
			)
			.map(({ file }) => path.relative(ROOT, file).replace(/\\/g, "/"));

		shared.set(candidate, usedBy);
	}
	return shared;
}

// 送进回收站。一次性把所有路径传给 PowerShell，避免每个文件都 Add-Type 一次。
function sendToRecycleBin(files) {
	const encoded = files.map((file) => Buffer.from(file, "utf8").toString("base64"));
	const list = encoded.map((value) => `'${value}'`).join(",");
	const script = [
		"Add-Type -AssemblyName Microsoft.VisualBasic",
		`$items = @(${list})`,
		"foreach ($b64 in $items) {",
		"  $p = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($b64))",
		"  [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($p, 'OnlyErrorDialogs', 'SendToRecycleBin')",
		"}",
	].join("\n");

	const probe = spawnSync(
		"powershell",
		["-NoProfile", "-NonInteractive", "-Command", script],
		{ encoding: "utf8" },
	);

	if (probe.error) {
		console.warn(
			"[提示] 无法调用回收站（找不到 powershell），改为直接删除。Git 里仍可恢复。",
		);
		for (const file of files) fs.unlinkSync(file);
		return;
	}
	if (probe.status !== 0) {
		const detail = (probe.stderr || "").trim();
		fail(`回收站删除失败，文件可能只删了一部分：${detail || `退出码 ${probe.status}`}`);
	}
}

// 只移除已经空掉的目录，且 crawling 范围限定在 posts / public 内
function pruneEmptyDirs(start, boundary) {
	let current = path.dirname(start);
	while (isInside(current, boundary) && current !== boundary) {
		try {
			fs.rmdirSync(current);
		} catch {
			break;
		}
		current = path.dirname(current);
	}
}

async function pickFromList(candidates, prompt) {
	console.log("\n找到多篇匹配的文章：");
	candidates.forEach((item, index) => {
		console.log(`  ${index + 1}) ${item.relative}${item.title ? `  — ${item.title}` : ""}`);
	});
	console.log("");

	const answer = (await prompt("输入序号选择，其他输入取消: ")).trim();
	if (!/^\d+$/.test(answer)) return null;
	const index = Number(answer) - 1;
	return candidates[index] ?? null;
}

async function main() {
	const options = parseArgs(process.argv.slice(2));
	if (options.help) {
		console.log(HELP);
		return;
	}

	if (!fs.existsSync(POSTS_DIR)) {
		fail(`找不到文章目录：${path.relative(ROOT, POSTS_DIR)}`);
	}

	let postFile;
	if (options.file) {
		postFile = path.resolve(options.file);
		if (!fs.existsSync(postFile)) fail(`文件不存在：${options.file}`);
		if (!isInside(postFile, POSTS_DIR)) {
			fail("--file 必须指向 src/content/posts/ 里的文章");
		}
	} else {
		let query = (options.rest[0] || "").trim();
		const interactive = options.interactive === true || process.stdin.isTTY;

		// 双击 .bat 时没有参数，在这里问标题；命令行里不给标题就直接报错
		if (!query && interactive) {
			const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
			try {
				query = (
					await rl.question(
						"文章标题关键字、文件名或路径（可直接粘贴完整路径；输关键字，回车取消）: ",
					)
				).trim();
			} finally {
				rl.close();
			}
		}
		if (!query) {
			fail(
				'没有给出文章。用法：node 脚本/mjs/delete-post.mjs "标题关键字"（或双击 脚本\\删除文章.bat）',
			);
		}
		const pathResult = resolvePathQuery(query);
		const found = pathResult?.error ? [] : (pathResult?.posts ?? findPosts(query));
		if (pathResult?.error) fail(pathResult.error);
		if (found.length === 0) {
			fail(`没有找到匹配的文章：${query}。试试标题里的几个字，或粘贴文章/分类的完整路径。`);
		}
		if (found.length === 1) {
			postFile = found[0].file;
		} else if (found[0].score > found[1].score) {
			// 有一个明显最佳匹配，直接用它，但仍会在清单里打印完整路径
			postFile = found[0].file;
		} else {
			const interactive =
				options.interactive === true || (!options.dryRun && process.stdin.isTTY);
			if (!interactive) {
				console.log("\n匹配到多篇，无法自动选择。请写得更具体，或用 --file 指定路径：");
				found.slice(0, 20).forEach((item) => console.log(`  ${item.relative}`));
				fail("取消，什么都没删。");
			}
			const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
			let selected;
			try {
				selected = await pickFromList(found, (text) => rl.question(text));
			} finally {
				rl.close();
			}
			if (!selected) fail("取消，什么都没删。");
			postFile = selected.file;
		}
	}

	const source = fs.readFileSync(postFile, "utf8");
	const postDir = path.dirname(postFile);
	const relativePost = path.relative(ROOT, postFile).replace(/\\/g, "/");

	let images = [];
	if (!options.keepImages) {
		const refs = extractImageRefs(source);
		const resolved = [...new Set(
			refs.map((ref) => resolveImageRef(ref, postDir)).filter(Boolean),
		)];

		const candidates = resolved.filter((file) => {
			if (path.resolve(file) === path.resolve(postFile)) return false;
			if (
				!isInside(file, PUBLIC_DIR) &&
				!isInside(file, POSTS_DIR)
			) {
				console.warn(`[提示] 图片在文章目录之外，跳过：${file}`);
				return false;
			}
			return fs.existsSync(file);
		});

		const shared = scanReferences(candidates, postFile);
		images = candidates
			.map((file) => ({ file, usedBy: shared.get(file) ?? [] }))
			.filter((item) => {
				if (item.usedBy.length === 0) return true;
				console.log(
					`[跳过] ${path.relative(ROOT, item.file).replace(/\\/g, "/")} 还被 ${item.usedBy[0]} 引用`,
				);
				return false;
			});
	}

	const toDelete = [postFile, ...images.map((item) => item.file)];
	const totalBytes = toDelete.reduce((sum, file) => sum + fs.statSync(file).size, 0);

	console.log(`\n将删除 1 篇文章 + ${images.length} 张图片（共 ${humanSize(totalBytes)}）：\n`);
	for (const file of toDelete) {
		const kind = file === postFile ? "文章" : "图片";
		const size = humanSize(fs.statSync(file).size);
		console.log(`  [${kind}] ${path.relative(ROOT, file).replace(/\\/g, "/")}  (${size})`);
	}
	console.log("");

	if (options.dryRun) {
		console.log("[dry-run] 没有删除任何文件，也没有移动文件。\n");
		return;
	}

	if (!options.yes) {
		const interactive = options.interactive === true || process.stdin.isTTY;
		if (!interactive) {
			fail("没有确认，什么都没删。要跳过确认请显式加 --yes。");
		}
		const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
		let answer;
		try {
			answer = (
				await rl.question("输入 YES 确认删除（其他任何输入都会取消）: ")
			).trim();
		} finally {
			rl.close();
		}
		if (answer.toUpperCase() !== "YES") {
			console.log("\n已取消，什么都没删。\n");
			return;
		}
	}

	sendToRecycleBin(toDelete);
	pruneEmptyDirs(postFile, POSTS_DIR);
	for (const item of images) {
		if (isInside(item.file, PUBLIC_DIR)) {
			pruneEmptyDirs(item.file, path.join(PUBLIC_DIR, "img"));
		}
	}

	console.log(`[ok] 已送入回收站：${relativePost} 和 ${images.length} 张图片`);
	console.log("[ok] 空的分类目录已清理（非空的保留）");
	console.log("\n下一步：");
	console.log("  检查 pnpm dev 是否正常（或双击 脚本\\start-site.bat）");
	console.log("  脚本\\auto-deploy.cmd    提交源码并发布上线\n");
}

main().catch((error) => {
	fail(error instanceof Error ? error.message : String(error));
});
