# 安装桌面图标（Linux 版）

在终端输入以下命令，回车即可安装桌面快捷方式：

```bash
bash 安装桌面图标linux版.sh
```

需要 Node.js 和桌面工具 `xdg-user-dir`、`xdg-open`。Ubuntu / Debian 如果提示缺少依赖，先执行下面这行，再执行上面的命令：

```bash
sudo apt update && sudo apt install -y nodejs xdg-user-dirs xdg-utils
```

**终端打开方法**：在本文件所在文件夹空白处右键 → 在终端打开。

其他 Linux 发行版请使用对应的软件包管理器安装这些依赖。部分文件管理器双击 `.sh` 只会打开文本，建议按上述方式在终端运行。安装失败时请查看终端错误信息；只有显示「安装完成」才表示成功。

安装成功后，双击桌面「刷题宝典」图标即可刷题；首次提示不受信任时，右键图标 → 允许启动。

不想安装也可以直接双击「期末考试刷题系统.html」，用浏览器打开就能刷题，功能完全一样。

Windows 用户请双击「安装桌面图标windows版.cmd」；macOS 用户直接双击 HTML 文件使用。
