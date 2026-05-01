#!/usr/bin/env bash
set -euo pipefail

echo "==> JASI deploy: build + Vercel production"

if ! command -v npm >/dev/null 2>&1; then
  echo "Error: npm no está instalado."
  exit 1
fi

if ! command -v vercel >/dev/null 2>&1; then
  echo "Error: Vercel CLI no está instalado."
  echo "Instálalo con: npm i -g vercel"
  exit 1
fi

if [[ ! -f ".env" ]]; then
  echo "Error: falta el archivo .env con variables de Supabase."
  exit 1
fi

if [[ ! -d ".git" && ! -f ".vercelignore" ]]; then
  echo "Error: sin .git el CLI subiría node_modules entero. Añade .vercelignore o ejecuta git init."
  exit 1
fi

if [[ ! -d ".vercel" ]]; then
  echo "Aviso: proyecto no vinculado a Vercel. Intentando link automático..."
  vercel link --yes
fi

echo "==> Instalando dependencias"
npm install

echo "==> Compilando proyecto"
npm run build

echo "==> Sincronizando variables de entorno de Vercel (production)"
vercel pull --yes --environment=production

echo "==> Recordatorio: en Vercel → Environment Variables (Production): VITE_SUPABASE_* y opcional"
echo "    VITE_APP_URL (dominio público de esta app). En Supabase → Auth → Redirect URLs: .../auth/callback"

echo "==> Desplegando a producción"
if [[ "${VERCEL_DEPLOY_IPV4_FIRST:-1}" == "1" ]]; then
  export NODE_OPTIONS="${NODE_OPTIONS:+$NODE_OPTIONS }--dns-result-order=ipv4first"
fi
vercel deploy --prod --yes

echo "==> Deploy finalizado"
