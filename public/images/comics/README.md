# 漫画板块数据目录

`/comics/` 漫画板块的数据放在这里：**一本漫画一个文件夹**，文件夹名就是漫画的 id（也会进 URL `/comics/<文件夹名>/`）。

## 推荐用法：用脚本导入

别手动建目录，直接把爬好的图片文件夹交给脚本：

```bash
# 双击 脚本\建漫画.bat（可把文件夹拖到 bat 上），或命令行：
node 脚本/mjs/new-comic.mjs "D:/pixiv/某本子"
node 脚本/mjs/new-comic.mjs "D:/pixiv/某本子" --dry-run   # 只看顺序，不写文件
```

脚本会按文件名的自然顺序（`p2` 在 `p10` 前面）把图片转成 WebP，编号成 `001.webp`、`002.webp`…（编号即阅读顺序），生成 480 宽的 `cover.webp` 列表封面，并写好 `info.json`（标题默认=文件夹名）。

## 目录结构

```
public/images/comics/
└── 某本子/                 # 文件夹名 = 漫画 id，也是默认标题
    ├── info.json           # 可选：{ "title": "...", "date": "YYYY-MM-DD" }
    ├── 001.webp            # 第 1 页
    ├── 002.webp            # 第 2 页
    ├── ...
    └── cover.webp          # 列表封面（cover.jpg 也行；缺失时回退第一页）
```

- 页序：文件夹第一层的图片按**文件名自然排序**，不像相册那样打乱；子文件夹不会读。
- `cover.webp` / `cover.jpg` 不进正文页。
- 密码门不在这里配置：整个 `/comics/` 板块统一用 `src/config/albumConfig.ts` 的 `albumEncryptionConfig`（和加密相册相同的密码与提示），页面 HTML 在构建时加密、浏览器端解密。
- 边界同加密相册：只加密页面，图片文件本身在 `public/` 下是公开 URL。
