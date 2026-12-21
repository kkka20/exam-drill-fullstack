# Word 解析组件

- `cfb.min.js`：SheetJS CFB 1.2.2，来自发布包 `cfb@1.2.2/dist/cfb.min.js`，许可见 `cfb-LICENSE`。
- `mammoth.browser.min.js`：Mammoth 1.7.0，来自发布包 `mammoth@1.7.0/mammoth.browser.min.js`，许可见 `mammoth-LICENSE`。

文件保留原始发布内容。源码版从本地加载，`build.mjs` 将它们嵌入单文件版，Word 正文提取不再从 CDN 下载组件。`word-reader.js` 负责旧版 Word 97–2003 二进制文档的正文提取与文档类型检查；加密文档、Word 95 及更早版本、RTF 和伪装成 DOC 的网页/XML 文档会提示另存为 DOCX。
