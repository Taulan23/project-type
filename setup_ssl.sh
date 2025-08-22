#!/bin/bash
# Скрипт для настройки SSL сертификата после изменения DNS
# Замените your-email@domain.com на ваш реальный email

echo "Настройка SSL сертификата для fastnotes.pro..."

# Получить SSL сертификат
certbot --nginx -d fastnotes.pro -d www.fastnotes.pro --agree-tos --email your-email@domain.com --redirect --hsts

# Перезапустить nginx
systemctl reload nginx

echo "SSL сертификат успешно настроен!"
echo "Проверьте работу сайта: https://fastnotes.pro"
