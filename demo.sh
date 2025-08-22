#!/bin/bash

echo "🔥 Wasteland Notes - Демонстрация работы"
echo "========================================"

echo "📊 Проверка серверов..."
echo "Backend (http://localhost:4000):"
curl -s http://localhost:4000/api/health | grep -o '"status":"[^"]*"'
echo "Frontend (http://localhost:3000):"
curl -s http://localhost:3000/api/health | grep -o '"status":"[^"]*"'

echo -e "\n\n🚀 Создание тестовой заметки..."
RESPONSE=$(curl -s -X POST http://localhost:3000/api/notes \
  -H "Content-Type: application/json" \
  -d '{"content": "Это секретное сообщение которое самоуничтожится через 10 секунд! 🔥", "autoDeleteAt": 0}')

echo "✅ Заметка создана!"

# Извлекаем URL из ответа
URL=$(echo $RESPONSE | grep -o 'http://[^"]*')
NOTE_ID=$(echo $RESPONSE | grep -o '"id":"[^"]*"' | cut -d'"' -f4)

echo "🔗 URL заметки: $URL"
echo "📝 ID заметки: $NOTE_ID"

echo -e "\n\n📖 Получение заметки (сейчас работает)..."
curl -s "http://localhost:4000/api/notes/$NOTE_ID" | grep -o '"content":"[^"]*"'

echo -e "\n\n⏰ Ожидание 12 секунд для автоматического уничтожения..."
sleep 12

echo -e "\n💥 Попытка получить заметку снова (должна быть уничтожена)..."
curl -s "http://localhost:4000/api/notes/$NOTE_ID" | grep -o '"error":"[^"]*"'

echo -e "\n\n✅ Демонстрация завершена!"
echo "🌐 Откройте в браузере: http://localhost:3000"
