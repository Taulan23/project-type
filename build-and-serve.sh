#!/bin/bash
echo "🔨 Сборка React приложения..."
npm run build

echo "📋 Копирование файлов в public..."
cp -r dist/* public/

echo "🚀 Запуск сервера..."
echo "📍 Главная страница: http://localhost:3000"
echo "📊 API Health: http://localhost:3000/api/health"
echo "----------------------------------------"
node server.js
