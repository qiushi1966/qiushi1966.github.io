# 经典文库 · qiushi1966.github.io

静态网站，GitHub Pages 托管。首页是五位导师（马克思、恩格斯、列宁、斯大林、毛泽东）的版画头像，头像本身不可点；下方五个姓名严格五等分等宽，点姓名进入人物页。人物页桌面端铺满全宽：左 3/4 单栏宽行展示人物生平简介（每行约 50 字，随屏幕放大字号；简介以生平经历为主线，毛泽东篇写到新中国成立后及“文化大革命”的历史评价），右 1/4 是吸边著作栏（独立滚动），窄屏自动改为上下排列。全站使用苹果系统字体（SF Pro / 苹方 PingFang SC）。

全书目共 106 部：65 篇文章、短篇和重要讲话在站内弹窗阅读（`assets/js/texts.js`，节选或导读）；《资本论》等 41 部超大书籍在新标签页打开对应检索结果。

线上地址：https://qiushi1966.github.io/

## 页面

| 文件 | 说明 |
| --- | --- |
| `index.html` | 首页版画 + 人物页（hash 路由 `#/marx` `#/engels` `#/lenin` `#/stalin` `#/mao`） |
| `life.html` | 旧的「毛泽东生平」长页（已不再从首页链接，保留作备份） |
| `assets/js/books.js` | **书目与人物生平数据**：人物简介 + 书目 + 检索词 |
| `assets/js/texts.js` | **站内文章正文**：按书名索引的节选 / 导读 |
| `assets/js/app.js` | 路由、渲染、深浅色切换、检索地址拼接、阅读弹窗 |
| `assets/css/site.css` | 全部样式（黑白灰、深浅两套主题、苹果式圆角与缓动） |
| `assets/img/hero-five.webp` | 首页五人版画（取自用户截图，裁切清理后存为 webp） |

## 改内容只需要动 books.js

```js
{
  key: 'marx', name: '马克思', en: 'Karl Marx',
  life: '1818—1883', tag: '一句话身份',
  zone: [0, 21.5],              // 首页版画上该人物的横向区间（百分比）
  bio: ['第一段', '第二段', ...], // 人物简介，一段一个字符串
  books: [
    { t: '共产党宣言', a: '马克思、恩格斯', y: 1848,
      s: 'gut', q: 'The Communist Manifesto' }
  ]
}
```

- `s` 点书名后去哪检索：`ncpssd`（国家哲学社会科学文献中心）或 `gut`（Project Gutenberg）
- `q` 检索词；省略则用书名 `t`。`gut` 的 `q` 要写英文题名，`ncpssd` 用中文书名
- `body`／`texts.js` 有该书名：显示「站内」徽标，点击后在站内 78% 弹窗阅读，不再外跳。文章正文优先取 `texts.js[书名]`，其次取书目自带的 `body`
- `foot`（可选）弹窗底部说明，省略用默认文案
- 新增站内文章：在 `texts.js` 里按书名加一项 `{ body: ['第一段', ...], foot: '…' }` 即可

增删书、改检索词、改简介，全在这一个文件里改，不必碰 HTML 和 CSS。

## 检索地址怎么拼

- Gutenberg：`https://www.gutenberg.org/ebooks/search/?query=<q>`
- 文献中心：`https://www.ncpssd.org/Literature/articlelist?sType=0&search=<base64>`，
  base64 的内容是 `(IKTE="<q>" OR IKPYTE="<q>"  OR IKST="<q>")`（注意 OR 前是两个空格，与站方生成的格式一致）

## 收录原则

站内不托管、不镜像整本书，41 部超大书籍只做「书名 → 第三方检索结果」的跳转，指向官方学术库或公版书库。
65 篇文章、短篇和重要讲话以节选或导读形式放在 `texts.js` 中，供站内弹窗阅读，弹窗底部注明节选或导读。
不收录 Z-Library 等盗版书库的链接。

## 本地预览

双击 `本地预览.command`，浏览器打开 http://localhost:8000 。按 `Ctrl+C` 停止服务。

## 发布

改完用 GitHub REST API（`.tools/gh_upload.py`）或 `git push` 推到 `main`，GitHub Pages 约 1–2 分钟自动部署。
