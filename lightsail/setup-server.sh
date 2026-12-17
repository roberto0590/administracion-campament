#!/bin/bash
# ============================================================
# Script de configuración inicial del servidor Lightsail
# Campamento 2026
#
# USO (conectado por SSH al servidor):
#   chmod +x setup-server.sh
#   sudo ./setup-server.sh
#
# Este script hace la configuración completa del servidor
# en un solo paso. Correrlo SOLO UNA VEZ al crear la instancia.
# ============================================================

set -e  # Salir inmediatamente si algo falla
RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; NC='\033[0m'

echo -e "${GREEN}============================================${NC}"
echo -e "${GREEN}  Setup Campamento 2026 — AWS Lightsail${NC}"
echo -e "${GREEN}============================================${NC}"

# ---------- 1. Actualizar sistema ----------
echo -e "\n${YELLOW}[1/6] Actualizando sistema...${NC}"
dnf update -y

# ---------- 2. Instalar dependencias ----------
echo -e "\n${YELLOW}[2/6] Instalando Java 17 y Nginx...${NC}"
dnf install -y java-17-amazon-corretto nginx unzip curl

java -version && echo -e "${GREEN}✓ Java instalado${NC}"

# ---------- 3. Crear estructura de directorios ----------
echo -e "\n${YELLOW}[3/6] Creando estructura de la aplicación...${NC}"
mkdir -p /opt/campamento
mkdir -p /var/log/campamento

# El usuario ec2-user ya existe en Amazon Linux, usarlo directamente
chown ec2-user:ec2-user /opt/campamento
chown ec2-user:ec2-user /var/log/campamento
echo -e "${GREEN}✓ Directorios creados${NC}"

# ---------- 4. Crear archivo .env de ejemplo ----------
echo -e "\n${YELLOW}[4/6] Creando archivo de variables de entorno...${NC}"

if [ ! -f /opt/campamento/.env ]; then
    cat > /opt/campamento/.env << 'EOF'
# ⚠️  EDITA ESTE ARCHIVO CON TUS VALORES REALES
# sudo nano /opt/campamento/.env

SERVER_PORT=8091
AWS_REGION=us-east-1
AWS_ACCESS_KEY_ID=REEMPLAZA_CON_TU_ACCESS_KEY
AWS_SECRET_ACCESS_KEY=REEMPLAZA_CON_TU_SECRET_KEY
TABLE_USERS=camp-users
TABLE_COMMISSIONS=camp-commissions
TABLE_FINANCE_MOVEMENTS=camp-finance-movements
TABLE_REGISTRATIONS=camp-registrations
TABLE_TASKS=camp-tasks
JWT_SECRET=REEMPLAZA_CON_UN_SECRETO_MUY_LARGO_Y_ALEATORIO
JWT_EXPIRATION_MINUTES=480
EOF
    chmod 600 /opt/campamento/.env
    chown root:root /opt/campamento/.env
    echo -e "${GREEN}✓ Archivo .env creado${NC}"
    echo -e "${RED}⚠️  IMPORTANTE: Edita /opt/campamento/.env con tus credenciales reales${NC}"
else
    echo -e "${GREEN}✓ Archivo .env ya existe, no se sobreescribió${NC}"
fi

# ---------- 5. Instalar servicio systemd ----------
echo -e "\n${YELLOW}[5/6] Configurando servicio systemd...${NC}"

cat > /etc/systemd/system/campamento.service << 'EOF'
[Unit]
Description=Campamento 2026 - Panel Administrativo
After=network.target

[Service]
Type=simple
User=ec2-user
Group=ec2-user
WorkingDirectory=/opt/campamento
EnvironmentFile=/opt/campamento/.env
ExecStart=/usr/bin/java -Xms256m -Xmx512m -XX:+UseG1GC -Djava.security.egd=file:/dev/./urandom -jar /opt/campamento/app.jar
Restart=always
RestartSec=15
StandardOutput=journal
StandardError=journal
SyslogIdentifier=campamento

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable campamento
echo -e "${GREEN}✓ Servicio campamento instalado y habilitado${NC}"

# ---------- 6. Configurar Nginx ----------
echo -e "\n${YELLOW}[6/6] Configurando Nginx...${NC}"

cat > /etc/nginx/conf.d/campamento.conf << 'EOF'
server {
    listen 80;
    server_name _;
    client_max_body_size 10M;
    proxy_connect_timeout 60s;
    proxy_read_timeout    60s;

    add_header X-Frame-Options        "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    server_tokens off;

    location / {
        proxy_pass            http://127.0.0.1:8091;
        proxy_http_version    1.1;
        proxy_set_header      Host              $host;
        proxy_set_header      X-Real-IP         $remote_addr;
        proxy_set_header      X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header      X-Forwarded-Proto $scheme;
        proxy_buffering       off;
    }
}
EOF

nginx -t && systemctl enable nginx && systemctl start nginx
echo -e "${GREEN}✓ Nginx configurado y corriendo${NC}"

# ---------- Resumen ----------
echo -e "\n${GREEN}============================================${NC}"
echo -e "${GREEN}  ✅ Setup completado!${NC}"
echo -e "${GREEN}============================================${NC}"
echo ""
echo -e "Próximos pasos:"
echo -e "  1. ${YELLOW}sudo nano /opt/campamento/.env${NC}  ← Editar con tus credenciales AWS"
echo -e "  2. Subir el JAR: scp app.jar ec2-user@\$(curl -s ifconfig.me):/opt/campamento/app.jar"
echo -e "  3. ${YELLOW}sudo systemctl start campamento${NC}"
echo -e "  4. ${YELLOW}sudo systemctl status campamento${NC}"
echo ""
IP=$(curl -s ifconfig.me 2>/dev/null || echo "TU_IP")
echo -e "Acceso al sistema: ${GREEN}http://${IP}/api/campamento-login.html${NC}"
echo ""

