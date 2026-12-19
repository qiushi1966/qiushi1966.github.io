# 经典文库 · qiushi1966.github.io

静态网站，GitHub Pages 托管。首页是五位导师（马克思、恩格斯、列宁、斯大林、毛泽东）的版画头像，头像本身不可点，只点下方五个姓名进入人物页。人物页桌面端铺满全宽：左 3/4 单栏宽行展示生平简介（每行约 50 字，随屏幕放大字号），右 1/4 是吸边著作栏（独立滚动），窄屏自动改为上下排列。书目标注 `body` 的短文点击后在站内 78% 弹窗阅读；其余著作新标签页打开对应检索结果。

线上地址：https://qiushi1966.github.io/

## 页面

| 文件 | 说明 |
| --- | --- |
| `index.html` | 首页版画 + 人物页（hash 路由 `#/marx` `#/engels` `#/lenin` `#/stalin` `#/mao`） |
| `life.html` | 旧的「毛泽东生平」长页（已不再从首页链接，保留作备份） |
| `assets/js/books.js` | **唯一的书目数据文件**：人物生平段落 + 书目 + 检索词 |
| `assets/js/app.js` | 路由、渲染、深浅色切换、检索地址拼接 |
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
- `body`（可选）短文正文，字符串数组，一段一个元素。有此字段的书目显示「站内」徽标，点击后在本页 78% 弹窗内展开阅读，不再外跳
- `foot`（可选）弹窗底部说明，省略用默认文案

增删书、改检索词、改简介，全在这一个文件里改，不必碰 HTML 和 CSS。

## 检索地址怎么拼

- Gutenberg：`https://www.gutenberg.org/ebooks/search/?query=<q>`
- 文献中心：`https://www.ncpssd.org/Literature/articlelist?sType=0&search=<base64>`，
  base64 的内容是 `(IKTE="<q>" OR IKPYTE="<q>"  OR IKST="<q>")`（注意 OR 前是两个空格，与站方生成的格式一致）

## 收录原则

站内不托管、不镜像整书，长篇只做「书名 → 第三方检索结果」的跳转，指向官方学术库或公版书库。
少数短文以节选形式内嵌在 `books.js` 里，供站内弹窗阅读，并在弹窗底部注明节选。
不收录 Z-Library 等盗版书库的链接。

## 本地预览

双击 `本地预览.command`，浏览器打开 http://localhost:8000 。按 `Ctrl+C` 停止服务。

## 发布

改完用 GitHub REST API（`.tools/gh_upload.py`）或 `git push` 推到 `main`，GitHub Pages 约 1–2 分钟自动部署。
