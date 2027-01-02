@echo off
title 建路线联接（pathing）
setlocal
set "HERE=%~dp0"
set "HERE=%HERE:~0,-1%"
pushd "%HERE%\..\.."
set "ROOT=%CD%"
popd
echo 脚本目录：%HERE%
echo 路线库 ：%ROOT%\AutoPathing
echo.
if not exist "%ROOT%\AutoPathing" goto NOLIB
if exist "%HERE%\pathing" goto HASLINK
mklink /J "%HERE%\pathing" "%ROOT%\AutoPathing"
if errorlevel 1 goto NOADMIN
echo.
echo [完成] 已建好 pathing，指向 %ROOT%\AutoPathing
echo 脚本目录里应能看到一个带箭头图标的 pathing 文件夹。
echo.
pause
exit /b 0

:NOLIB
echo [失败] 上面这个位置没有 AutoPathing。
echo 请把整个脚本文件夹放到 你的BetterGI目录\User\JsScript\ 下面再运行本文件。
echo.
pause
exit /b 1

:HASLINK
echo [跳过] 脚本目录里已经有 pathing 了，不用重建。
echo.
pause
exit /b 0

:NOADMIN
echo.
echo [失败] 建联接失败，多半是没有管理员权限。
echo 请右键本文件 - 以管理员身份运行。
echo.
pause
exit /b 1