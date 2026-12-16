#!/bin/sh
set -eu
cd "$(dirname "$0")"

demo=false
for arg in "$@"; do
  case "$arg" in
    --demo) demo=true ;;
    *)
      echo "usage: ./smoke.sh [--demo]" >&2
      exit 2
      ;;
  esac
done

fail() {
  printf 'smoke: %s\n' "$1" >&2
  exit 1
}
ok() { printf '  ok  %s\n' "$1"; }

[ -e .env ] || fail "deploy/.env is missing: run ./setup.sh --local (or ./demo.sh) first."
setting() { sed -n "s/^$1=//p" .env | tail -n 1 | sed 's/^"//; s/"$//'; }

app_url=$(setting APP_URL)
portal_url=$(setting PORTAL_URL)
case "$app_url$portal_url" in
  http://*http://*) ;;
  *) fail "smoke.sh checks a local trial over http://; APP_URL is $app_url." ;;
esac
app_host=${app_url#http://}
portal_host=${portal_url#http://}
http_bind=$(setting HTTP_BIND)
port=${http_bind##*:}
port=${port:-80}
mailpit=$(setting MAILPIT_BIND)
mailpit=${mailpit:-127.0.0.1:8025}

fetch() {
  host=$1
  shift
  curl -sS --max-time 20 --resolve "$host:$port:127.0.0.1" "$@"
}

echo "Containers"
for service in api worker web portal postgres gotenberg caddy s3; do
  status=missing
  for _ in $(seq 1 45); do
    id=$(docker compose ps -q "$service" 2>/dev/null || true)
    if [ -n "$id" ]; then
      status=$(docker inspect -f '{{.State.Health.Status}}' "$id")
      [ "$status" = healthy ] && break
    fi
    sleep 4
  done
  if [ "$status" != healthy ]; then
    docker compose logs --no-color --tail 50 "$service" >&2 || true
    fail "$service is $status"
  fi
  ok "$service healthy"
done
for service in api worker web portal; do
  uid=$(docker compose exec -T "$service" id -u)
  [ "$uid" != 0 ] || fail "$service runs as root"
done
ok "api, worker, web and portal run as unprivileged users"

echo "HTTP"
for host in "$app_host" "$portal_host"; do
  headers=$(fetch "$host" -fI "http://$host:$port/") ||
    fail "$host does not answer on port $port"
  for header in content-security-policy strict-transport-security x-content-type-options referrer-policy permissions-policy; do
    printf '%s\n' "$headers" | grep -qi "^$header:" || fail "$host: missing $header"
  done
  code=$(fetch "$host" -o /dev/null -w '%{http_code}' "http://$host:$port/api/cron/queue-backstop")
  [ "$code" = 404 ] || fail "$host serves /api/cron/* (HTTP $code); Caddy must block it"
  ok "$host answers with its security headers and hides /api/cron"
done
fetch "$app_host" -f "http://$app_host:$port/api/health" | grep -q '"status"' ||
  fail "the API health check does not answer"
ok "API health"
docker compose exec -T api bun src/cli/check-storage.ts >/dev/null ||
  fail "the API cannot write to the object store"
ok "object storage wired"

if [ "$demo" = true ]; then
  echo "Demo laboratories"
  issued=$(docker compose exec -T postgres psql -U calibra -d calibra -tAc \
    "select count(*) from calibration_job where organization_id = 'demo-lab' and status = 'APPROVED' and certificate_url is not null")
  [ "${issued:-0}" -gt 0 ] || fail "the demo laboratory has no issued certificate; run ./demo.sh"
  ok "$issued issued certificates with their PDF"

  address=admin@laboratorio.test
  count() {
    curl -fsS --max-time 10 "http://$mailpit/api/v1/search?query=to:$address" |
      sed -n 's/.*"messages_count":\([0-9]*\).*/\1/p'
  }
  before=$(count) || fail "the test inbox (Mailpit) does not answer on $mailpit"
  code=$(fetch "$app_host" -o /dev/null -w '%{http_code}' \
    -H "Origin: $app_url" -H "Content-Type: application/json" \
    -d "{\"email\":\"$address\",\"callbackURL\":\"$app_url/dashboard\"}" \
    "http://$app_host:$port/api/auth/lab/sign-in/magic-link")
  [ "$code" = 200 ] || fail "asking for a sign-in link answered HTTP $code"
  for _ in $(seq 1 30); do
    after=$(count)
    [ "${after:-0}" -gt "${before:-0}" ] && break
    sleep 1
  done
  [ "${after:-0}" -gt "${before:-0}" ] || fail "no sign-in e-mail reached the inbox"
  ok "a sign-in link for $address reached the inbox"
fi

echo "All checks passed."
