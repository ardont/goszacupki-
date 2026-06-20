@echo off
chcp 65001 > nul
echo ===================================================
echo Запуск Симулятора Закупок через Docker
echo ===================================================

:: Проверка наличия Docker
docker --version >nul 2>&1
if errorlevel 1 (
    echo [ОШИБКА] Docker не установлен на вашем компьютере.
    pause
    exit /b 1
)

echo Запуск контейнеров...
echo Приложение будет доступно по адресу: http://localhost:8000
echo.
docker-compose up
if errorlevel 1 (
    echo [ОШИБКА] Произошла ошибка при запуске контейнеров.
    pause
    exit /b 1
)
pause
