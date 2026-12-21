import {access, chmod, readFile, writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

if (process.platform !== 'linux') {
  throw new Error('Windows 请双击「安装桌面图标windows版.cmd」。');
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const target = join(root, '期末考试刷题系统.html');
const icon = join(root, '期末考试刷题系统_源代码', 'app-icon.png');
await Promise.all([access(target), access(icon)]);
const desktop = execFileSync('xdg-user-dir', ['DESKTOP'], {encoding: 'utf8'}).trim();
if (!desktop) throw new Error('找不到桌面文件夹。');
const shortcut = join(desktop, '刷题宝典.desktop');
const escapeValue = value => value.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/\r/g, '\\r');
const quoteArgument = value => `"${escapeValue(value.replace(/[\\"`$]/g, '\\$&')).replace(/%/g, '%%')}"`;
const contents = [
  '[Desktop Entry]',
  'Version=1.0',
  'Type=Application',
  'Name=刷题宝典',
  'Comment=导入题库，继续练习',
  `Exec=xdg-open ${quoteArgument(target)}`,
  `Icon=${escapeValue(icon)}`,
  'Terminal=false',
  'StartupNotify=false',
  'Categories=Education;',
  'X-Tiku-Shortcut=true',
  ''
].join('\n');

if (!process.argv.includes('--install')) {
  console.log(`将创建：${shortcut}\n${contents}\n执行时添加 --install 完成安装。`);
} else {
  try {
    const previous = await readFile(shortcut, 'utf8');
    if (!previous.includes('X-Tiku-Shortcut=true')) throw new Error('桌面已有同名文件，请先重命名。');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  await writeFile(shortcut, contents, {encoding: 'utf8', mode: 0o755});
  await chmod(shortcut, 0o755);
  try {
    execFileSync('gio', ['set', shortcut, 'metadata::trusted', 'true'], {stdio: 'pipe'});
  } catch {
    console.log('首次打开时如有提示，请右键桌面图标，选择「允许启动」。');
  }
  console.log(`已创建桌面快捷方式：${shortcut}`);
}
