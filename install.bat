@echo off
chcp 65001 > nul
echo ===================================================
echo Установка зависимостей Симулятора Закупок
echo ===================================================

:: Проверка наличия Python
python --version >nul 2>&1
if errorlevel 1 (
    echo [ОШИБКА] Python не найден на вашем компьютере. Пожалуйста, установите Python 3.8+ и добавьте его в PATH.
    pause
    exit /b 1
)

:: Создание виртуального окружения, если его нет
if not exist .venv (
    echo Создание виртуального окружения .venv...
    python -m venv .venv
    if errorlevel 1 (
        echo [ОШИБКА] Не удалось создать виртуальное окружение.
        pause
        exit /b 1
    )
)

:: Установка зависимостей
echo Установка библиотек из requirements.txt...
.venv\Scripts\pip.exe install -r requirements.txt
if errorlevel 1 (
    echo [ОШИБКА] Не удалось установить зависимости.
    pause
    exit /b 1
)

:: Инициализация базы данных
echo Инициализация базы данных...
.venv\Scripts\python.exe backend\db_init.py
if errorlevel 1 (
    echo [ОШИБКА] Не удалось инициализировать базу данных.
    pause
    exit /b 1
)

echo.
echo ===================================================
echo Установка завершена успешно!
echo Теперь вы можете запустить симулятор с помощью run.bat.
echo ===================================================
pause
