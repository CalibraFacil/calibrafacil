#!/bin/sh
set -eu
cd "$(dirname "$0")"

step() { printf '\n==> %s\n' "$1"; }
fail() {
  printf '\ndemo.sh: %s\n' "$1" >&2
  exit 1
}

command -v docker >/dev/null 2>&1 ||
  fail "Docker is required: https://docs.docker.com/get-docker/"
docker compose version >/dev/null 2>&1 ||
  fail "the Docker Compose plugin (docker compose, v2) is required."
docker info >/dev/null 2>&1 ||
  fail "Docker is installed but this user cannot reach it (is the daemon running?)."

if [ ! -e .env ]; then
  ./setup.sh --local >/dev/null
  echo "Wrote deploy/.env with fresh secrets for a local trial."
fi
grep -q '^APP_URL=http://app.localhost$' .env ||
  fail "deploy/.env is not a local trial (APP_URL is not http://app.localhost). The demo laboratories are for trying Calibra Fácil on this computer; DEPLOYMENT.md sets up your own."

export COMPOSE_FILE=compose.yaml:compose.build.yaml

step "Building the images from this checkout (the first time takes 10 to 20 minutes)"
docker compose build

step "Starting PostgreSQL, the object store, Gotenberg and the test inbox"
docker compose up --detach --wait --wait-timeout 300 --quiet-pull postgres s3 gotenberg mailpit

step "Creating the database schema and the storage buckets"
docker compose run --rm -T init

step "Filling two demo laboratories (about a minute)"
docker compose run --rm -T --no-deps api bun src/cli/seed-demo.ts

step "Starting the app"
docker compose up --detach --wait --wait-timeout 600 --quiet-pull

cat <<'DONE'

Calibra Fácil is running.

  Lab app        http://app.localhost
  Client portal  http://portal.localhost
  Inbox          http://localhost:8025   (every e-mail lands here, sign-in links included)

Sign-in is passwordless: type an address below, then open the link from the inbox.

  Laboratório Modelo (Curitiba, Brazil)
    admin@laboratorio.test           owner
    revisor@laboratorio.test         reviewer (approves what the technician submits)
    tecnico@laboratorio.test         technician
  Kalibrierlabor Rheinland GmbH (Köln, Germany)
    leitung@kalibrierlabor.test      owner
  Client portal
    compras@grupohorizonte.example   a buyer who sees two customers

From deploy/:
  ./smoke.sh --demo                              check that every part answers
  docker compose down                            stop (the data is kept)
  docker compose down --volumes && ./demo.sh     start over
DONE
