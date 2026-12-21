$ErrorActionPreference = 'Stop'

try {
    $installRoot = Split-Path -Parent $PSScriptRoot
    $target = Join-Path $installRoot '期末考试刷题系统.html'
    $icon = Join-Path $installRoot '期末考试刷题系统_源代码\app-icon.ico'
    if (!(Test-Path -LiteralPath $target) -or !(Test-Path -LiteralPath $icon)) {
        throw '程序文件或图标不完整，请保留整个程序文件夹。'
    }

    $desktop = [Environment]::GetFolderPath('DesktopDirectory')
    $shortcutPath = Join-Path $desktop '刷题宝典.lnk'
    $shell = New-Object -ComObject WScript.Shell
    if (Test-Path -LiteralPath $shortcutPath) {
        $existing = $shell.CreateShortcut($shortcutPath)
        if ($existing.TargetPath -ne $target) {
            throw '桌面已有指向其他位置的「刷题宝典」快捷方式，请先重命名。'
        }
    }

    $shortcut = $shell.CreateShortcut($shortcutPath)
    $shortcut.TargetPath = $target
    $shortcut.WorkingDirectory = $installRoot
    $shortcut.IconLocation = "$icon,0"
    $shortcut.Description = '刷题宝典 · 导入题库，继续练习'
    $shortcut.Save()
    if (!(Test-Path -LiteralPath $shortcutPath)) {
        throw '未能创建桌面快捷方式。'
    }
    Write-Host '安装完成！双击桌面上的「刷题宝典」即可开始。' -ForegroundColor Green
    Write-Host '请保留当前程序文件夹；移动文件夹后需重新安装快捷方式。'
    exit 0
} catch {
    Write-Host "安装失败：$($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
