@echo off
chcp 65001 >nul
cd /d "%~dp0"

rem 在后台启动本地小服务（不显示窗口）并用浏览器打开分析网页，网页会自动读取 latest_record.txt
set "PS1="
for %%F in ("%~dp0*.ps1") do set "PS1=%%~fF"

if not defined PS1 (
    echo 未找到服务脚本 ps1
    pause
    exit /b 1
)

start "" powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%PS1%"
