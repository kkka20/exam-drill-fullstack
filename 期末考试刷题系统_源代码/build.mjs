import {readFile, writeFile} from 'node:fs/promises';

const read = filename => readFile(new URL(filename, import.meta.url), 'utf8');
const [html, css, parser, app, forest, icon] = await Promise.all(['index.html', 'style.css', 'parser.js', 'app.js', 'forest.svg', 'app-icon.svg'].map(read));
const iconPng = await readFile(new URL('app-icon.png', import.meta.url));
const vendors=(await Promise.all(['vendor/cfb.min.js','vendor/mammoth.browser.min.js','word-reader.js'].map(read))).map(script=>script.replace(/<\/script/gi,'<\\/script'));
const licenses=await Promise.all(['vendor/cfb-LICENSE','vendor/mammoth-LICENSE'].map(read));
const standalone = html
  .replace('</head>', () => `<!-- Third-party licenses: SheetJS CFB 1.2.2; Mammoth 1.7.0\n${licenses.join('\n\n').replace(/-->/g,'-- >')}\n-->\n</head>`)
  .replace('href="app-icon.svg"', () => `href="data:image/svg+xml;base64,${Buffer.from(icon).toString('base64')}"`)
  .replace('href="app-icon.png"', () => `href="data:image/png;base64,${iconPng.toString('base64')}"`)
  .replace('src="forest.svg"', () => `src="data:image/svg+xml;base64,${Buffer.from(forest).toString('base64')}"`)
  .replace('<link rel="stylesheet" href="style.css">', () => `<style>\n${css}\n</style>`)
  .replace('<script src="vendor/cfb.min.js"></script>', () => '<script>\n'+vendors[0]+'\n</script>')
  .replace('<script src="vendor/mammoth.browser.min.js"></script>', () => '<script>\n'+vendors[1]+'\n</script>')
  .replace('<script src="word-reader.js"></script>', () => '<script>\n'+vendors[2]+'\n</script>')
  .replace('<script src="parser.js"></script>', () => `<script>\n${parser.replace(/<\/script/gi, '<\\/script')}\n</script>`)
  .replace('<script src="app.js"></script>', () => `<script>\n${app.replace(/<\/script/gi, '<\\/script')}\n</script>`);
await writeFile(new URL('../期末考试刷题系统.html', import.meta.url), standalone, 'utf8');
console.log('已生成单文件版：期末考试刷题系统.html');
