#!/bin/sh
# Build de Vercel con candado por rama (autorizado por la dueña del proyecto).
#
#   • Ramas de Nomad App (nomad-mobile-app, claude/nomad-mobile-app*):
#       compila la APP MÓVIL conectada al CRM real con escritura POR FASES → app.nomadtravelcrm.com
#       Fase actual: 2c (2b + captura y edición de reservaciones, con los recálculos de totales del CRM).
#       Subir de fase requiere autorización de la dueña del proyecto (ver mobile/docs/CONEXION-CRM.md).
#   • Cualquier otra rama (incluida main) o sin rama conocida:
#       compila el CRM de escritorio EXACTAMENTE igual que antes (npm run build → dist/)
#
# Vercel define VERCEL_GIT_COMMIT_REF con el nombre de la rama que se está desplegando.
set -e

case "${VERCEL_GIT_COMMIT_REF:-}" in
  nomad-mobile-app|claude/nomad-mobile-app*)
    echo "▶ Rama de Nomad App (${VERCEL_GIT_COMMIT_REF}): compilando la app móvil · escritura fase 2c"
    # Fase forzada aquí (no depende de variables de Vercel). Cambiarla requiere autorización.
    VITE_MOBILE_DATA=supabase VITE_MOBILE_WRITE_LEVEL=2c npm run mobile:build
    rm -rf dist
    cp -R mobile/dist dist
    ;;
  *)
    echo "▶ Rama '${VERCEL_GIT_COMMIT_REF:-desconocida}': compilando el CRM de escritorio"
    npm run build
    ;;
esac
