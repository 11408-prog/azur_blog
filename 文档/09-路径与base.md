# 09 路径与 base：手写的根路径必须过 `withBase()`

站点部署在子路径 `/azur_blog/` 下，所以所有站内路径都要带上这个前缀。

## 问题是什么

**Astro 只自动处理它自己管的路径**：`_astro` 产物、`<Image>` 优化图、以及你主动调用 `withBase()` 的地方。
凡是**代码里手写的 `"/xxx"` 字符串**，Astro 一律原样输出，**不会加 base**。

后果：本地 dev 完全正常（dev 时 base 和根路径等价），**一上线全 404**。首次上线时实际翻车的清单：

| 出问题的东西 | 位置 | 线上表现 |
| --- | --- | --- |
| 横幅标题和打字机全不显示 | `MainGridLayout.astro` 的 `isHomePage` | 子路径下 `pathname` 是 `/azur_blog/` 而不是 `/`，首页判定失败，文字层带 `hidden` |
| 导航栏首页高亮失效 | `Navbar.astro` 同样的判断 | 首页不高亮 |
| 相册封面和所有照片 404 | `utils/album-scanner.ts` 写死 `/images/albums/...` | 详情页满屏破图 |
| 音乐播放器封面不显示 | `music-player/constants.ts` 只给 `url` 加了 base，漏了 `cover` | 封面空白 |
| 页面内联脚本 404 | 多个 `pages/*.astro` 里的 `<script src="/js/...">` | 筛选标签、友链交互失效 |
| 404 页"返回首页"跳错 | `pages/404.astro` 的 `href="/"` | 点到域名根 |
| 相册返回按钮 | `albums/[id]/index.astro` 的 `href="/albums/"` | 404 |
| 看板娘 iframe | `features/pio/Pio.astro` | 空白。现已改用 `BASE_URL` 拼接路径；当前启用 PSD 看板娘（`type: "psd"`），宿主页 `psd-pet.html` 与 PSD 文件 URL 都按 base 传入 iframe，可正常在 `/azur_blog/` 下加载。标准 Live2D 的 `live2d-host.html` 内部仍写死根路径（当前未使用） |

## 规定

**1. 任何以 `/` 开头的站内路径，一律套 `withBase()`**，别直接写字符串：

```ts
// ✗ 错的：线上 404
const cover = `/images/albums/${name}/cover.webp`;

// ✓ 对的
import { withBase } from "../config";
const cover = withBase(`/images/albums/${name}/cover.webp`);
```

`withBase` 定义在 `src/config/siteConfig.ts`，并已从 `src/config/index.ts` 重新导出。

**2. 判断"是不是首页 / 某个路由"时，先剥掉 base 前缀再比**：

```ts
const BASE = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
const rel = p.startsWith(BASE) ? p.slice(BASE.length) || "/" : p;
const isHome = rel === "/";
```

**3. `.astro` 里 `is:inline` 的 script 属性用表达式**，因为 `is:inline` 不经过 Astro 处理，必须显式传：

```astro
<script is:inline src={withBase("/js/x.js")}></script>
```

**4. 自查**：

```bash
grep -rnE '(href|src|action)="/[a-zA-Z]' src --include=*.astro | grep -v withBase
```

注意这条 grep 只抓**字面量**路径。写成 `src={image}` 这种变量绑定的抓不到，要另外搜数据文件里的裸路径（例如 `src/data/*.ts` 里以 `/` 开头的图片路径）。

**5. 典型案例（2026-11-30 修）**：`src/components/features/diary/MomentCard.astro` 原本是 `src={image}`，数据里写 `/images/diary/1.webp`，线上实际请求了 `https://11408-prog.github.io/images/diary/1.webp`（少了 `/azur_blog`）→ 404。已改成 `withBase(image)`。

两个坑：**`data-src`（灯箱大图）和 `src` 必须一起改**，只改 `src` 会出现「缩略图正常、点开大图 404」；另外 `withBase` 对不以 `/` 开头的字符串原样返回，所以外链 `https://...` 不需要特殊判断。

**6. 典型案例（2026-12-19 修）**：`Banner.astro` 和 `FullscreenWallpaper.astro` 的**单图模式**（`<script is:inline define:vars>` 里手写 `<img src>`）最初直接用了 `banner.src` 的裸路径 `/assets/desktop-banner/background.jpg`，没有走 `ViewportImage`（轮播模式会自动 `publicImageUrl` 补 base），结果子路径下请求域名根的 `/assets/...` → 404，背景图不显示。已改成 `withBase` 后再传入 `define:vars`。以后新增这类内联拼接图片 URL 的脚本，都要手动补 `withBase`。

## 已修复的页面

- `skills` / `projects` / `timeline` / `devices` / `friends` 的 `<script is:inline src=...>` 均已在 2026-12-14 改成 `withBase("/js/...")`。

## 为什么文章里的图片不用管

Markdown 正文里的 `/img/xxx.png` 会自动被打成 `/azur_blog/_astro/xxx.webp`：只要图片存在于 `src/assets/public/` 的影子目录里（见 [04](./04-图标图片与横幅.md)），就会走 Astro 的图片优化通道，路径由 Astro 生成，自动带 base。2026-11-02 实测全站 html 里**没有**裸的 `/img/` 引用。

## `_redirects` 在 GitHub Pages 上无效

旧站 `gh-pages` 里那份 `/azur_blog/* /:splat 200` 是 Cloudflare Pages / Netlify 的语法，**GitHub Pages 完全不读这个文件**。
所以"旧链接重定向"在本项目只能靠**生成 HTML 跳转页**来实现，不要指望 `_redirects`。这项仍是待办，见 [11](./11-迁移记录与待办.md)。
