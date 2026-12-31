@echo off
chcp 65001 >nul
setlocal EnableExtensions EnableDelayedExpansion
cd /d "%~dp0"

set "ACTION=all"
set "VERSION="
set "DRY_RUN="
set "RESULT=0"
set "PAUSE_AT_END="
set "FIRST=%~1"
set "SECOND=%~2"

if "%FIRST%"=="" set "PAUSE_AT_END=1"
if /i "%FIRST%"=="-h" goto :usage
if /i "%FIRST%"=="--help" goto :usage
if /i "%FIRST%"=="help" goto :usage

if /i "%FIRST%"=="dry-run" (
    set "ACTION=all"
    set "DRY_RUN=--dry-run"
    set "VERSION=%SECOND%"
) else if /i "%FIRST%"=="all" (
    set "ACTION=all"
    set "VERSION=%SECOND%"
) else if /i "%FIRST%"=="build" (
    set "ACTION=build"
    set "VERSION=%SECOND%"
) else if /i "%FIRST%"=="remote" (
    set "ACTION=remote"
    set "VERSION=%SECOND%"
) else if /i "%FIRST%"=="wechat" (
    set "ACTION=wechat"
    set "VERSION=%SECOND%"
) else if not "%FIRST%"=="" (
    set "VERSION=%FIRST%"
)

where node >nul 2>nul
if errorlevel 1 (
    echo [错误] 未找到 Node.js，请先安装 Node.js 20 或更高版本。
    set "RESULT=1"
    goto :finish
)

if not exist "tools\packaging\packaging.config.jsonc" (
    echo [错误] 未找到本地打包配置 tools\packaging\packaging.config.jsonc。
    echo 请先把 tools\packaging\packaging.config.example.jsonc 复制为 packaging.config.jsonc，并填写真实凭证。
    set "RESULT=1"
    goto :finish
)

if not defined VERSION (
    echo.
    echo 请输入本次发布的版本号，不要带 v，例如 0.0.3。
    set /p "VERSION=版本号："
)
if not defined VERSION (
    echo [错误] 未输入版本号。
    set "RESULT=1"
    goto :finish
)

set "ACTION_LABEL=完整流程：构建 - OSS 上传校验 - 微信上传"
if /i "%ACTION%"=="build" set "ACTION_LABEL=仅构建并校验产物"
if /i "%ACTION%"=="remote" set "ACTION_LABEL=仅上传 remote 到 OSS 并校验"
if /i "%ACTION%"=="wechat" set "ACTION_LABEL=仅上传微信小游戏代码"
if defined DRY_RUN set "ACTION_LABEL=预演模式：只校验配置、工具和密钥"

if defined DRY_RUN goto :run
if /i "%ACTION%"=="build" goto :run

echo.
echo 即将执行：!ACTION_LABEL!
echo 版本号：!VERSION!
echo 提示：同一版本可以重复上传，OSS 同名文件会被覆盖。
set "CONFIRM="
set /p "CONFIRM=确认继续上传？输入 Y 后回车："
if /i not "!CONFIRM!"=="Y" goto :cancelled

:run
echo.
if defined DRY_RUN (
    echo [执行] !ACTION_LABEL! 版本 !VERSION!
    node tools\packaging\pack.mjs all --version "!VERSION!" --dry-run
) else (
    echo [执行] !ACTION_LABEL! 版本 !VERSION!
    node tools\packaging\pack.mjs "!ACTION!" --version "!VERSION!"
)
set "RESULT=!ERRORLEVEL!"
goto :finish

:cancelled
echo.
echo 已取消，未执行任何操作。
set "RESULT=1"
goto :finish

:usage
echo 用法：
echo   pack.bat                 交互输入版本号并执行完整流程
echo   pack.bat 0.0.3           执行完整流程
echo   pack.bat dry-run 0.0.3   只预检，不构建、不上传
echo   pack.bat build 0.0.3     仅构建并校验产物
echo   pack.bat remote 0.0.3    复用当前产物上传 OSS 并校验
echo   pack.bat wechat 0.0.3    复用当前产物上传微信小游戏代码
echo.
echo 说明：带参数执行结束后不等待按键；双击或直接运行 pack.bat 会在结束时暂停。
exit /b 0

:finish
echo.
if "!RESULT!"=="0" (
    echo [完成] 版本 !VERSION!：!ACTION_LABEL! 结束。
) else (
    echo [失败] 版本 !VERSION!：!ACTION_LABEL! 未完成，退出码 !RESULT!。
    echo 请查看上方日志，修复问题后再执行。
)
if defined PAUSE_AT_END (
    echo.
    echo 按任意键关闭窗口...
    pause >nul
)
exit /b !RESULT!
