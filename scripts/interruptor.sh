#!/usr/bin/env bash
# Apaga y enciende OMP en producción sin borrar datos. Se ejecuta en Cloud Shell.
# Uso: bash scripts/interruptor.sh estado | apagar | plan-gratis | encender
# Guía: docs/apagar-y-encender.md
set -Eeuo pipefail

PROJECT=ormeprassig-public
REGION=us-central1
BACKUP_BUCKET="gs://$PROJECT-respaldo"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CLOSED_RULES='rules_version = "2";
service cloud.firestore {
  match /databases/{database}/documents {
    match /{document=**} { allow read, write: if false; }
  }
}'

export CLOUDSDK_CORE_PROJECT="$PROJECT" CLOUDSDK_CORE_DISABLE_PROMPTS=1
trap 'echo "DETENIDO en la línea $LINENO. Copia este mensaje y el error de arriba." >&2' ERR

confirm() {
  local answer
  read -r -p "$1 Escribe $2 para continuar: " answer
  [ "$answer" = "$2" ] || { echo "Cancelado."; exit 1; }
}

billing_status() {
  gcloud billing projects describe "$PROJECT" --format='value(billingEnabled)'
}

# Incluye el panel y las funciones Gen2: todas son servicios de Cloud Run.
scale_services() {
  local names
  names=$(gcloud run services list --region "$REGION" --format='value(metadata.name)')
  [ -n "$names" ] || return 0
  xargs -P 5 -I{} gcloud run services update {} --region "$REGION" --scaling="$1" --quiet <<<"$names"
}

# $1: pause o resume. $2: estado actual de las tareas que cambian.
switch_jobs() {
  local names
  names=$(gcloud scheduler jobs list --location "$REGION" --filter="state=$2" --format='value(name.basename())')
  [ -n "$names" ] || return 0
  xargs -I{} gcloud scheduler jobs "$1" {} --location "$REGION" --quiet <<<"$names"
}

rules_api() {
  curl -sS --fail-with-body -X "$1" "https://firebaserules.googleapis.com/v1/projects/$PROJECT/$2" \
    -H "Authorization: Bearer $(gcloud auth print-access-token)" \
    -H "X-Goog-User-Project: $PROJECT" \
    -H 'Content-Type: application/json' \
    --data @-
}

# Publica en Firestore las reglas recibidas por la entrada estándar.
publish_rules() {
  local ruleset
  ruleset=$(jq -Rs '{source: {files: [{name: "firestore.rules", content: .}]}}' | rules_api POST rulesets | jq -er .name)
  jq -n --arg name "projects/$PROJECT/releases/cloud.firestore" --arg ruleset "$ruleset" \
    '{release: {name: $name, rulesetName: $ruleset}}' | rules_api PATCH releases/cloud.firestore >/dev/null
}

show_status() {
  local billing
  billing=$(billing_status)
  if [ "$billing" != True ]; then
    echo "Facturación desvinculada: plan gratuito (Spark)."
    return
  fi
  echo "Facturación vinculada: plan Blaze."
  echo "== Servicios (MODO manual con INSTANCIAS 0 = apagado)"
  gcloud run services list --region "$REGION" --format='table(
    metadata.name:label=SERVICIO,
    metadata.annotations["run.googleapis.com/scalingMode"]:label=MODO,
    metadata.annotations["run.googleapis.com/manualInstanceCount"]:label=INSTANCIAS)'
  echo "== Tareas programadas (PAUSED = apagada)"
  gcloud scheduler jobs list --location "$REGION" --format='table(name.basename():label=TAREA, state:label=ESTADO)'
}

turn_off() {
  echo "Cerrando el acceso a los datos..."
  publish_rules <<<"$CLOSED_RULES"
  echo "Pausando las tareas programadas..."
  switch_jobs pause ENABLED
  echo "Apagando el panel y las funciones (tarda unos minutos)..."
  scale_services 0
  echo "OMP está apagado. No se borró ningún dato."
}

back_up() {
  local name location folder
  name="omp-$(date +%Y%m%d-%H%M%S)"
  folder="$HOME/respaldos/$name"
  location=$(gcloud firestore databases describe --database='(default)' --format='value(locationId)')
  case "$location" in
    nam5) location=us ;;
    eur3) location=eu ;;
  esac
  gcloud storage buckets describe "$BACKUP_BUCKET" >/dev/null 2>&1 ||
    gcloud storage buckets create "$BACKUP_BUCKET" --location="$location" \
      --uniform-bucket-level-access --public-access-prevention
  gcloud firestore export "$BACKUP_BUCKET/$name"
  (umask 077 && mkdir -p "$folder")
  gcloud storage cp --recursive "$BACKUP_BUCKET/$name" "$folder/firestore"
  "$ROOT/node_modules/.bin/firebase" auth:export "$folder/usuarios.json" --project "$PROJECT"
  (umask 077 && tar -czf "$folder.tar.gz" -C "$HOME/respaldos" "$name")
  rm -r "$folder"
  cloudshell download "$folder.tar.gz"
  echo "Respaldo creado: $folder.tar.gz"
}

link_billing() {
  local accounts
  accounts=$(gcloud billing accounts list --filter='open=true' --format='value(name.basename())')
  if [ "$(grep -c . <<<"$accounts")" -ne 1 ]; then
    echo "Hace falta una sola cuenta de facturación abierta. Vincúlala a mano y repite:"
    echo "https://console.cloud.google.com/billing/linkedaccount?project=$PROJECT"
    exit 1
  fi
  gcloud billing projects link "$PROJECT" --billing-account="$accounts"
}

case "${1:-}" in
  estado)
    show_status
    ;;
  apagar)
    confirm "Nadie podrá usar OMP ni el panel." APAGAR
    turn_off
    ;;
  plan-gratis)
    [ -x "$ROOT/node_modules/.bin/firebase" ] || { echo "Falta instalar OMP: ejecuta npm ci y repite."; exit 1; }
    gcloud services enable cloudbilling.googleapis.com
    confirm "Se apagará OMP, se hará un respaldo y después se quitará la facturación." APAGAR
    turn_off
    back_up
    confirm "Comprueba que el respaldo está en tu computadora." DESVINCULAR
    gcloud billing projects unlink "$PROJECT"
    echo "Listo: el proyecto está en el plan gratuito."
    ;;
  encender)
    billing=$(billing_status)
    if [ "$billing" != True ]; then
      confirm "Volverá el plan de pago (Blaze)." ENCENDER
      link_billing
      echo "Facturación vinculada. Espera 10 minutos, vuelve a publicar las funciones y el panel"
      echo "(docs/apagar-y-encender.md) y repite: bash scripts/interruptor.sh encender"
      exit 0
    fi
    echo "Encendiendo el panel y las funciones (tarda unos minutos)..."
    scale_services auto
    echo "Reanudando las tareas programadas..."
    switch_jobs resume PAUSED
    echo "Abriendo el acceso a los datos..."
    publish_rules <"$ROOT/firestore.rules"
    echo "OMP está encendido."
    ;;
  *)
    echo "Uso: bash scripts/interruptor.sh estado | apagar | plan-gratis | encender"
    exit 1
    ;;
esac
