#!/bin/bash
echo "🚀 Запуск Wasteland Notes локально..."
echo "�� API: http://localhost:3000/api/health"
echo "🌐 Frontend: http://localhost:3000"
echo "📝 Создать заметку: curl -X POST http://localhost:3000/api/notes -H 'Content-Type: application/json' -d '{\"content\":\"Ваша заметка\"}'"
echo "----------------------------------------"
node server.js
