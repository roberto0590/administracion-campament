#!/bin/bash
# ============================================================
# Script de deploy manual (sin pipeline)
# Campamento 2026
#
# USO desde tu PC (PowerShell/bash):
#   bash lightsail/deploy-manual.sh
#
# Variables requeridas (editar abajo o exportar antes):
#   export LIGHTSAIL_HOST=1.2.3.4
#   export LIGHTSAIL_KEY=C:/Users/cesar/.ssh/campamento-key.pem
# ============================================================

LIGHTSAIL_HOST="${LIGHTSAIL_HOST:-TU_IP_AQUI}"
LIGHTSAIL_USER="${LIGHTSAIL_USER:-ec2-user}"
LIGHTSAIL_KEY="${LIGHTSAIL_KEY:-C:/Users/cesar/.ssh/campamento-key.pem}"
APP_DIR="/opt/campamento"
JAR_PATH="target/administracion-campament-0.0.1-SNAPSHOT.jar"

echo "🔨 Compilando el proyecto..."
mvn clean package -DskipTests -q
echo "✓ JAR generado: $JAR_PATH"

echo ""
echo "📤 Subiendo JAR a Lightsail ($LIGHTSAIL_HOST)..."
scp -i "$LIGHTSAIL_KEY" \
    -o StrictHostKeyChecking=no \
    "$JAR_PATH" \
    "$LIGHTSAIL_USER@$LIGHTSAIL_HOST:$APP_DIR/app.jar"
echo "✓ JAR subido correctamente"

echo ""
echo "🔄 Reiniciando servicio en el servidor..."
ssh -i "$LIGHTSAIL_KEY" \
    -o StrictHostKeyChecking=no \
    "$LIGHTSAIL_USER@$LIGHTSAIL_HOST" \
    "sudo systemctl restart campamento && sleep 3 && sudo systemctl status campamento --no-pager"

echo ""
echo "✅ Deploy completado!"
echo "   🌐 http://$LIGHTSAIL_HOST/api/campamento-login.html"

