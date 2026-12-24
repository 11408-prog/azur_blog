# 相册功能使用说明

Mizuki 主题的相册功能采用**自动扫描**机制，只需创建文件夹、放置图片和配置文件即可，无需手动编写代码（外链相册则需要手动定义每张图片的 `src` 等信息）。

## 快速开始

创建一个相册只需 3 步：

1. 在 `public/images/albums/` （本说明文件所在目录）下创建一个文件夹（文件夹名即为相册 ID）
2. 在文件夹中放置 `cover.webp`（推荐）或 `cover.jpg`（封面图）和其他照片
3. 创建 `info.json` 配置文件

完成！相册会自动出现在相册列表页面。

## 目录结构

```
public/images/albums/
├── my-travel-2024/              # 相册文件夹（文件夹名 = 相册ID）
│   ├── info.json                # 相册配置文件（必需）
│   ├── cover.webp               # 封面图（推荐；也可用 cover.jpg）
│   ├── photo1.jpg               # 相册照片
│   ├── photo2.jpg
│   └── photo3.jpg
├── daily-life/                  # 另一个相册
│   ├── info.json
│   ├── cover.jpg
│   └── ...
└── README.md                    # 本说明文件
```

## 配置文件说明

### 本地图片模式

在相册文件夹中创建 `info.json`：

```json
{
  "title": "我的旅行相册",
  "description": "2024年夏天的美好回忆",
  "date": "2024-08-01",
  "location": "日本东京",
  "tags": ["旅行", "风景", "夏天"],
  "hidden": false
}
```

**配置项说明：**

| 字段 | 必需 | 说明 | 默认值 |
|------|------|------|--------|
| `title` | 是 | 相册标题 | 使用文件夹名 |
| `description` | 否 | 相册描述 | 空 |
| `date` | 否 | 相册日期（格式：YYYY-MM-DD） | 当前日期 |
| `location` | 否 | 拍摄地点 | 空 |
| `tags` | 否 | 标签数组，格式为 `维度:值`（见下方「标签维度」） | `[]` |
| `hidden` | 否 | 是否隐藏相册（隐藏后不会生成详情页） | `false` |
| `cover` | 否 | 本地模式的封面：写相册目录里的图片文件名（如 `"150477893_p6 - Essex.png"`），不用另存 `cover.webp`；不写时回退找 `cover.webp` → `cover.jpg` | 空 |
| `encrypted` | 否 | 设为 `true` 启用加密：自动套用 `src/config/albumConfig.ts` 里的统一密码和提示词，不需要每个相册单独设置 | `false` |
| `password` | 否 | 单相册自定义密码；写了会覆盖统一密码 | 空 |
| `passwordHint` | 否 | 单相册自定义密码提示；写了会覆盖统一提示词 | 空 |

### 标签维度（2026-12-21 起）

标签写成 `维度:值` 的形式，列表页会按维度分组显示筛选栏，组内单选、组间 AND：

| 维度 | 例子 | 说明 |
| --- | --- | --- |
| `ip` | `ip:碧蓝航线` | 作品 |
| `medium` | `medium:3D` | 形式：2D / 3D |
| `char` | `char:企业` | 角色，只打高频角色 |
| `rating` | `rating:R18` | 尺度，只给成人相册打 |

示例：

```json
"tags": ["ip:碧蓝航线", "medium:3D", "char:企业", "rating:R18"]
```

维度可以随意新增，筛选栏会自动多出一组，不用改代码。批量整理用 `node 脚本/mjs/tag-albums.mjs`（先看 `--dry-run`）。

> 相册目录里的 `thumbs/` 子目录是列表缩略图（`脚本/mjs/make-thumbnails.mjs` 自动生成，已被 git 忽略），不用手动维护；扫描器只扫相册根目录的图片，不会把它当成照片。

> 注意：`layout` / `columns` 目前**没有被代码读取**，写了也不会生效。详情页固定是瀑布流，列表页列数由 `src/pages/albums.astro` 的 CSS 控制。
>
> 加密只是**挡住随手点开的访客**：统一密码/提示词和单相册密码都以明文存在于公开仓库和线上 `info.json`，图片文件也在 `public/` 下可直接访问，不要当作真正的保密。

### 外链图片模式

如果想使用外部图片链接（例如使用图床），设置 `mode: "external"`：

```json
{
  "mode": "external",
  "title": "外链相册示例",
  "description": "使用外部图片链接的相册",
  "date": "2024-08-28",
  "location": "网络",
  "tags": ["外链", "示例"],
  "cover": "https://example.com/cover.jpg",
  "photos": [
    {
      "id": "photo-1",
      "src": "https://example.com/photo1.jpg",
      "alt": "图片描述",
      "title": "图片标题",
      "description": "详细描述",
      "tags": ["标签1"],
      "width": 1920,
      "height": 1280
    }
  ]
}
```

**外链模式额外字段：**

| 字段 | 必需 | 说明 |
|------|------|------|
| `mode` | 是 | 设置为 `"external"` 启用外链模式 |
| `cover` | 是 | 封面图片 URL （仅外链模式需要） |
| `photos` | 是 | 照片数组，每张照片包含 `src`、`alt`、`title` 等字段，详见下表 |

**photos 数组中每张图片的字段说明（仅外链模式需要）：**

| 字段 | 必需 | 说明 | 示例 |
|------|------|------|------|
| `id` | 否 | 照片唯一标识符 | `"photo-1"` |
| `src` | 是 | 照片 URL 地址 | `"https://example.com/photo.jpg"` |
| `thumbnail` | 否 | 缩略图 URL（当前页面的 `PhotoCard` 尚未使用这个字段） | `"https://example.com/thumb.jpg"` |
| `alt` | 否 | 图片替代文本（用于无障碍访问） | `"美丽的日落"` |
| `title` | 否 | 照片标题 | `"海边日落"` |
| `description` | 否 | 照片详细描述 | `"2024年夏天在海边拍摄的日落"` |
| `tags` | 否 | 照片标签数组 | `["日落", "海边"]` |
| `date` | 否 | 拍摄日期（格式：YYYY-MM-DD） | `"2024-08-01"` |
| `location` | 否 | 拍摄地点 | `"冲绳海滩"` |
| `width` | 否 | 照片宽度（像素） | `1920` |
| `height` | 否 | 照片高度（像素） | `1280` |
| `camera` | 否 | 相机型号 | `"Canon EOS R5"` |
| `lens` | 否 | 镜头型号 | `"RF 24-70mm F2.8"` |
| `settings` | 否 | 拍摄参数（字符串） | `"f/2.8, 1/500s, ISO 100"` |

> **注意**：
> - 本地图片模式**不需要**配置 `photos` 字段，系统会自动扫描文件夹中的所有图片文件
> - 外链模式**必须**手动配置 `photos` 数组，至少需要提供 `src` 字段
> - 外链照片的 `thumbnail` 字段目前不会被页面使用，无需特意配置

## 图片格式建议

### 封面图片（cover.webp / cover.jpg）
- **尺寸**：800×600px（4:3 比例）
- **格式**：WebP（推荐）或 JPG；两者同时存在时优先 `cover.webp`
- **大小**：建议 < 200KB

### 相册照片
- **格式**：JPG、JPEG、PNG、WebP、GIF、SVG、AVIF
- **尺寸**：建议最大宽度 1920px
- **优化**：建议压缩后上传，提升加载速度

## 布局说明

- 相册详情页固定使用瀑布流，相关 CSS 在 `src/styles/albums.css`。
- `info.json` 里写 `layout` / `columns` 目前没有效果，代码没有读取这两个字段。
- 列表页的列数写在 `src/pages/albums.astro` 的 `<style>` 里：手机 1 列、≥640px 2 列、切到网格模式时 3 列。

## 示例相册

项目包含以下示例相册供参考：

### ExternalExample
- **外链图片模式**示例，`hidden: true`，不会生成页面

### HiddenExample
- **本地图片 + 隐藏**示例，`hidden: true`，不会生成页面
- 注意：隐藏相册在构建期就被跳过，不能通过直接访问 URL 打开

## 高级功能

### 文件名标签（实验性）

系统支持从文件名解析标签（格式：`基本名_标签1_标签2.ext`）：

```
photo_sunset_beach.jpg  →  标签：sunset, beach
```

### 隐藏相册

设置 `"hidden": true` 后，扫描器会在构建期跳过该相册：列表里看不到，详情页也不会生成，因此不能通过 URL 直接访问。

## 常见问题

**Q: 为什么我的相册没有显示？**  
A: 检查是否存在 `info.json`、`cover.webp` 或 `cover.jpg`，以及 `hidden` 是否设置为 `true`。改完要重新构建才会生效。

**Q: 可以使用其他图片格式吗？**  
A: 可以，支持 JPG、PNG、WebP、GIF、SVG、AVIF 等格式。

**Q: 如何优化图片加载速度？**  
A: 建议使用 WebP 等压缩率较高的格式压缩图片大小。使用外链模式时设置缩略图。

**Q: 如何更改相册排序？**  
A: 当前没有排序逻辑，相册顺序取决于文件系统读取顺序。修改 `date` 字段只会改变卡片上显示的日期，不会改变顺序。

**Q: 相册图片需要放影子副本到 `src/assets/public/` 吗？**
A: 不需要。相册卡片和详情页用的是原生 `<img>`，不经 Astro 图片优化；只有横幅那类 `<Image>` 组件才需要影子副本。
