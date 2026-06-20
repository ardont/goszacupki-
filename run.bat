@echo off
chcp 65001 > nul
echo ===================================================
echo Запуск Симулятора Закупок (Росэторг)
echo ===================================================

if not exist .venv (
    echo [ОШИБКА] Виртуальное окружение .venv не найдено.
    echo Пожалуйста, запустите сначала install.bat.
    pause
    exit /b 1
)

echo Запуск веб-сервера на http://localhost:8000
echo Для доступа из локальной сети используйте IP-адрес этого компьютера.
echo.
.venv\Scripts\python.exe -m uvicorn backend.main:app --host 0.0.0.0 --port 8000 --reload
pause
