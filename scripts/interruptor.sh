#!/usr/bin/env bash
# Apaga y enciende OMP en producción sin borrar datos. Se ejecuta en Cloud Shell.
# Uso: bash scripts/interruptor.sh estado | apagar | plan-gratis | encender
# Guía: docs/apagar-y-encender.md
set -Eeuo pipefail

PROJECT=ormeprassig-public
REGION=us-central1
BACKUP_BUCKET="gs://$PROJECT-respaldo"
# Lo que estaba encendido antes de apagar. Vive en la carpeta personal de Cloud Shell.
STATE="$HOME/.omp-interruptor"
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

# Una línea por servicio: nombre y escala (auto o instancias fijas).
# Incluye el panel y las funciones Gen2: todas son servicios de Cloud Run.
list_services() {
  gcloud run services list --region "$REGION" --format='csv[no-heading](
    metadata.name,
    metadata.annotations["run.googleapis.com/scalingMode"],
    metadata.annotations["run.googleapis.com/manualInstanceCount"])' |
    awk -F, 'NF { print $1, ($2 == "manual" ? $3 : "auto") }'
}

# $1: ENABLED o PAUSED.
list_jobs() {
  gcloud scheduler jobs list --location "$REGION" --filter="state=$1" --format='value(name.basename())'
}

# Recibe líneas "nombre escala".
scale_services() {
  xargs -r -P 5 -L 1 bash -c 'gcloud run services update "$1" --region "$0" --scaling="$2" --quiet' "$REGION"
}

# $1: pause o resume. Recibe un nombre por línea.
switch_jobs() {
  xargs -r -I{} gcloud scheduler jobs "$1" {} --location "$REGION" --quiet
}

# $1: método. $2: recurso. El resto son opciones de curl.
rules_api() {
  curl -sS --fail-with-body -X "$1" "https://firebaserules.googleapis.com/v1/projects/$PROJECT/$2" \
    -H "Authorization: Bearer $(gcloud auth print-access-token)" \
    -H "X-Goog-User-Project: $PROJECT" \
    -H 'Content-Type: application/json' "${@:3}"
}

current_rules() {
  rules_api GET releases/cloud.firestore | jq -er .rulesetName
}

# Guarda las reglas recibidas por la entrada estándar y muestra su nombre. No las publica.
create_rules() {
  jq -Rs '{source: {files: [{name: "firestore.rules", content: .}]}}' |
    rules_api POST rulesets --data @- | jq -er .name
}

release_rules() {
  jq -n --arg name "projects/$PROJECT/releases/cloud.firestore" --arg ruleset "$1" \
    '{release: {name: $name, rulesetName: $ruleset}}' |
    rules_api PATCH releases/cloud.firestore --data @- >/dev/null
}

# Si OMP ya está cerrado por un apagado anterior, conserva su inventario: ahora todo aparece apagado.
save_state() {
  local rules
  rules=$(current_rules)
  [ "$rules" != "$(cat "$STATE/closed-rules" 2>/dev/null)" ] || return 0
  rm -rf "$STATE"
  mkdir -p "$STATE"
  echo "$rules" >"$STATE/rules"
  list_services >"$STATE/services"
  list_jobs ENABLED >"$STATE/jobs"
  create_rules <<<"$CLOSED_RULES" >"$STATE/closed-rules"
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
  echo "Guardando qué está encendido..."
  save_state
  echo "Cerrando el acceso a los datos..."
  release_rules "$(cat "$STATE/closed-rules")"
  echo "Pausando las tareas programadas..."
  list_jobs ENABLED | switch_jobs pause
  echo "Apagando el panel y las funciones (tarda unos minutos)..."
  list_services | awk '{ print $1, 0 }' | scale_services
  echo "OMP está apagado. No se borró ningún dato."
}

# Enciende solo lo que apagó el interruptor. Lo que ya no existe se omite.
restore_state() {
  local rules
  echo "Encendiendo el panel y las funciones (tarda unos minutos)..."
  list_services | awk 'NR == FNR { exists[$1]; next } $1 in exists' - "$STATE/services" | scale_services
  echo "Reanudando las tareas programadas..."
  list_jobs PAUSED | awk 'NR == FNR { paused[$1]; next } $1 in paused' - "$STATE/jobs" | switch_jobs resume
  # Aparte del if: dentro, un fallo al leerlas no detendría el script y se perdería el inventario.
  rules=$(current_rules)
  if [ "$rules" = "$(cat "$STATE/closed-rules")" ]; then
    echo "Abriendo el acceso a los datos..."
    release_rules "$(cat "$STATE/rules")"
  else
    echo "Se publicaron otras reglas mientras OMP estaba apagado: se conservan."
  fi
  rm -rf "$STATE"
}

turn_on_everything() {
  local rules
  echo "No hay inventario de lo que estaba encendido. Tareas en pausa que se reanudarían:"
  list_jobs PAUSED
  confirm "Se encenderá todo y se publicarán las reglas de esta carpeta." ENCENDER
  list_services | awk '{ print $1, "auto" }' | scale_services
  list_jobs PAUSED | switch_jobs resume
  rules=$(create_rules <"$ROOT/firestore.rules")
  release_rules "$rules"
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
    if [ -s "$STATE/closed-rules" ]; then restore_state; else turn_on_everything; fi
    echo "OMP está encendido."
    ;;
  *)
    echo "Uso: bash scripts/interruptor.sh estado | apagar | plan-gratis | encender"
    exit 1
    ;;
esac
