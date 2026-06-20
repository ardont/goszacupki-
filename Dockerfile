# Используем легкий официальный образ Python
FROM python:3.10-slim

# Устанавливаем рабочую директорию в контейнере
WORKDIR /app

# Отключаем буферизацию вывода Python для лучшего логирования
ENV PYTHONUNBUFFERED=1

# Копируем файл зависимостей
COPY requirements.txt .

# Устанавливаем зависимости
RUN pip install --no-cache-dir -r requirements.txt

# Копируем исходный код проекта
COPY backend/ ./backend/
COPY frontend/ ./frontend/
COPY data/ ./data/
COPY Untitled\ document.txt .

# Экспонируем порт 8000
EXPOSE 8000

# Команда при запуске: проверяем наличие базы данных, если ее нет - инициализируем, а затем запускаем uvicorn
CMD python -c "import os, subprocess; os.path.exists('procurement_simulator.db') or subprocess.run(['python', 'backend/db_init.py'])" && uvicorn backend.main:app --host 0.0.0.0 --port 8000
