#!/bin/bash

echo "Настройка SSL сертификата для fastnotes.pro..."

# Остановка Nginx
echo "Останавливаем Nginx..."
systemctl stop nginx

# Получение SSL сертификата
echo "Получаем SSL сертификат..."
certbot certonly --standalone -d fastnotes.pro -d www.fastnotes.pro --non-interactive --agree-tos --email admin@fastnotes.pro

if [ $? -eq 0 ]; then
    echo "SSL сертификат успешно получен!"
    
    # Обновление конфигурации Nginx с SSL
    echo "Обновляем конфигурацию Nginx..."
    cat > /etc/nginx/sites-available/wasteland-notes.conf << 'EOF'
upstream wasteland_notes_backend {
    least_conn;
    server 127.0.0.1:3000 max_fails=3 fail_timeout=30s;
    keepalive 32;
}

server {
    listen 80;
    listen [::]:80;
    server_name fastnotes.pro www.fastnotes.pro;

    # Redirect all HTTP traffic to HTTPS
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name fastnotes.pro www.fastnotes.pro;

    root /root/dist;
    index index.html;

    # SSL configuration
    ssl_certificate /etc/letsencrypt/live/fastnotes.pro/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/fastnotes.pro/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers ECDHE-RSA-AES128-GCM-SHA256:ECDHE-RSA-AES256-GCM-SHA384:ECDHE-RSA-AES128-SHA256:ECDHE-RSA-AES256-SHA384;
    ssl_prefer_server_ciphers off;
    ssl_session_cache shared:SSL:10m;
    ssl_session_timeout 10m;

    # Security headers
    add_header X-Content-Type-Options "nosniff";
    add_header X-Frame-Options "DENY";
    add_header Referrer-Policy "no-referrer-when-downgrade";
    add_header X-XSS-Protection "1; mode=block";
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains";
    add_header Permissions-Policy "geolocation=(), microphone=(), camera=()";

    gzip on;
    gzip_vary on;
    gzip_min_length 1024;
    gzip_types text/plain text/css text/xml text/javascript application/javascript application/json;

    location / {
        try_files $uri $uri/ /index.html;

        location ~* \.(jpg|jpeg|png|gif|ico|css|js|woff|woff2|ttf|svg)$ {
            expires 1y;
            add_header Cache-Control "public, immutable";
        }
    }

    location /api/notes {
        proxy_pass http://wasteland_notes_backend;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;

        proxy_buffering on;
        proxy_buffer_size 4k;
        proxy_buffers 8 4k;
        proxy_busy_buffers_size 8k;
    }

    location /api/health {
        proxy_pass http://wasteland_notes_backend;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        access_log off;
    }

    location ~ /\. {
        deny all;
        access_log off;
        log_not_found off;
    }
}
EOF

    # Проверка конфигурации
    echo "Проверяем конфигурацию Nginx..."
    nginx -t

    if [ $? -eq 0 ]; then
        # Запуск Nginx
        echo "Запускаем Nginx..."
        systemctl start nginx
        systemctl status nginx
        
        echo "SSL настройка завершена успешно!"
        echo "Ваш сайт доступен по адресу: https://fastnotes.pro"
    else
        echo "Ошибка в конфигурации Nginx!"
        exit 1
    fi
else
    echo "Ошибка при получении SSL сертификата!"
    echo "Убедитесь, что DNS записи обновлены и указывают на этот сервер."
    systemctl start nginx
    exit 1
fi
