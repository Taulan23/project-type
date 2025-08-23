#!/bin/bash

# Скрипт для открытия приложения Wasteland Notes
echo "🚀 Открываю Wasteland Notes..."
echo "📍 Домен: fastnotes.pro"
echo "🌐 URL: https://fastnotes.pro"
echo "🔒 HTTPS: Включен"
echo ""

# Проверяем статус API
API_STATUS=$(curl -s https://fastnotes.pro/api/health 2>/dev/null)
if [ $? -eq 0 ]; then
    STATUS=$(echo $API_STATUS | grep -o '"status":"[^"]*"' | cut -d'"' -f4)
    NOTES_COUNT=$(echo $API_STATUS | grep -o '"notesCount":[0-9]*' | cut -d':' -f2)
    echo "✅ API статус: $STATUS"
    echo "📝 Количество заметок: $NOTES_COUNT"
else
    echo "❌ API недоступен"
fi

echo ""

# Открываем в браузере по умолчанию
if [[ "$OSTYPE" == "darwin"* ]]; then
    # macOS
    open "https://fastnotes.pro"
elif [[ "$OSTYPE" == "linux-gnu"* ]]; then
    # Linux
    xdg-open "https://fastnotes.pro" 2>/dev/null || sensible-browser "https://fastnotes.pro" 2>/dev/null || echo "Пожалуйста, откройте https://fastnotes.pro в браузере"
else
    echo "Пожалуйста, откройте https://fastnotes.pro в браузере"
fi

echo "✅ Приложение должно открыться в браузере"
