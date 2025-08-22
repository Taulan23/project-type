#!/bin/bash

echo "🌐 Открытие Wasteland Notes в браузере..."

# Проверяем операционную систему
if [[ "$OSTYPE" == "linux-gnu"* ]]; then
    # Linux
    xdg-open http://localhost:3000/demo.html 2>/dev/null &
elif [[ "$OSTYPE" == "darwin"* ]]; then
    # macOS
    open http://localhost:3000/demo.html 2>/dev/null &
else
    # Windows или другие
    echo "🔗 Откройте в браузере: http://localhost:3000/demo.html"
    echo "🔗 Или основной интерфейс: http://localhost:3000"
fi

echo "✅ Браузер открыт!"

