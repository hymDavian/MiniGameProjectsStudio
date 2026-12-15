@echo off
chcp 65001 >nul
cd /d "%~dp0.."
echo 正在启动本地服务（避免 file:// 被浏览器拦截模块）...
echo 打开后请使用： http://127.0.0.1:4177/object-editor/
echo.
start "" "http://127.0.0.1:4177/object-editor/"
npx --yes serve -l 4177 .
