@echo off
chcp 65001 >nul
cd /d "%~dp0"

rem 启动本地小服务并用浏览器打开分析网页，网页会自动读取 latest_record.txt
set "PS1="
for %%F in ("%~dp0*.ps1") do set "PS1=%%~fF"

if not defined PS1 (
    echo 未找到服务脚本 ps1
    pause
    exit /b 1
)

powershell -NoProfile -ExecutionPolicy Bypass -File "%PS1%"
