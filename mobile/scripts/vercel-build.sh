#!/bin/sh
# Build de Vercel con candado por rama (autorizado por la dueña del proyecto).
#
#   • Ramas de Nomad App (nomad-mobile-app, claude/nomad-mobile-app*):
#       compila la APP MÓVIL conectada al CRM real en SOLO LECTURA → se sirve en app.nomadtravelcrm.com
#   • Cualquier otra rama (incluida main) o sin rama conocida:
#       compila el CRM de escritorio EXACTAMENTE igual que antes (npm run build → dist/)
#
# Vercel define VERCEL_GIT_COMMIT_REF con el nombre de la rama que se está desplegando.
set -e

case "${VERCEL_GIT_COMMIT_REF:-}" in
  nomad-mobile-app|claude/nomad-mobile-app*)
    echo "▶ Rama de Nomad App (${VERCEL_GIT_COMMIT_REF}): compilando la app móvil en SOLO LECTURA"
    # Solo lectura forzado aquí: habilitar escrituras (fase 2) requiere cambiar este script con autorización.
    VITE_MOBILE_DATA=supabase VITE_MOBILE_READONLY=true npm run mobile:build
    rm -rf dist
    cp -R mobile/dist dist
    ;;
  *)
    echo "▶ Rama '${VERCEL_GIT_COMMIT_REF:-desconocida}': compilando el CRM de escritorio"
    npm run build
    ;;
esac
