#!/usr/bin/env bash
set -euo pipefail

TARGET="$1"
export DOCKER_IMAGE="$2"
export IMAGE_TAG="${3:-}"

APP_DIR=/home/folioo
REGISTRY_HOST=asia-northeast3-docker.pkg.dev
HEALTH_CHECK_ATTEMPTS=36
HEALTH_CHECK_INTERVAL_SECONDS=5
TRAEFIK_SETTLE_SECONDS=10

cd "$APP_DIR"
ENV_FILE=".env.$TARGET"
DC=(sudo -E docker compose --env-file "$ENV_FILE" -f docker-compose.infra.yml -f "docker-compose.$TARGET.yml")

if ! command -v jq >/dev/null; then
  sudo apt-get update -y -qq && sudo apt-get install -y -qq jq
fi

curl -sf -H 'Metadata-Flavor: Google' \
  'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token' \
  | jq -r .access_token \
  | sudo -E docker login -u oauth2accesstoken --password-stdin "https://$REGISTRY_HOST"

sudo docker network create folioo-network >/dev/null 2>&1 || true
"${DC[@]}" up -d traefik

if grep -q '^TUNNEL_TOKEN=' "$ENV_FILE"; then
  "${DC[@]}" up -d cloudflared
else
  echo "TUNNEL_TOKEN not set for $TARGET: skipping cloudflared"
fi

service_container() {
  "${DC[@]}" ps --format json 2>/dev/null | jq -sr --arg service "$1" '.[] | select(.Service == $service) | .Name'
}

if ! RUNNING_SERVICES=$("${DC[@]}" ps --format json | jq -sr '.[].Service'); then
  echo "Failed to read running services: aborting without touching slots"
  exit 1
fi
ACTIVE_SERVICE=$(printf '%s\n' "$RUNNING_SERVICES" | grep -E "^$TARGET-(blue|green)$" | head -1 || true)
case "$ACTIVE_SERVICE" in
  "$TARGET-blue") NEW_SLOT=green ;;
  *) NEW_SLOT=blue ;;
esac
NEW_SERVICE="$TARGET-$NEW_SLOT"
echo "Active: ${ACTIVE_SERVICE:-none} / New: $NEW_SERVICE"

"${DC[@]}" --profile "$NEW_SLOT" pull "$NEW_SERVICE"
"${DC[@]}" --profile "$NEW_SLOT" up -d "$NEW_SERVICE"
NEW_CONTAINER=$(service_container "$NEW_SERVICE")

remove_new_container() {
  sudo docker logs --tail 80 "$NEW_CONTAINER" 2>/dev/null || true
  sudo docker rm -f "$NEW_CONTAINER" >/dev/null 2>&1 || true
}

container_state() {
  sudo docker inspect --format='{{.State.Status}}/{{.State.Health.Status}}/{{.RestartCount}}' "$1" 2>/dev/null || echo not_found
}

for attempt in $(seq 1 "$HEALTH_CHECK_ATTEMPTS"); do
  STATUS=$(sudo docker inspect --format='{{.State.Health.Status}}' "$NEW_CONTAINER" 2>/dev/null || echo not_found)
  if [[ "$STATUS" == healthy ]]; then
    echo "$NEW_SERVICE healthy (check $attempt)"
    break
  fi
  if [[ "$STATUS" == unhealthy ]]; then
    echo "$NEW_SERVICE unhealthy: rolling back"
    remove_new_container
    exit 1
  fi
  if [[ "$attempt" -eq "$HEALTH_CHECK_ATTEMPTS" ]]; then
    echo "$NEW_SERVICE health check timed out: rolling back"
    remove_new_container
    exit 1
  fi
  echo "Waiting ($attempt/$HEALTH_CHECK_ATTEMPTS) status=$STATUS"
  sleep "$HEALTH_CHECK_INTERVAL_SECONDS"
done
HEALTHY_STATE=$(container_state "$NEW_CONTAINER")

if [[ -n "$ACTIVE_SERVICE" ]]; then
  OLD_CONTAINER=$(service_container "$ACTIVE_SERVICE")
  if [[ -n "$OLD_CONTAINER" ]]; then
    echo "Waiting ${TRAEFIK_SETTLE_SECONDS}s for traefik to route to $NEW_SERVICE"
    sleep "$TRAEFIK_SETTLE_SECONDS"
    SETTLED_STATE=$(container_state "$NEW_CONTAINER")
    if [[ "$SETTLED_STATE" != "$HEALTHY_STATE" ]]; then
      echo "$NEW_SERVICE changed during settle ($HEALTHY_STATE -> $SETTLED_STATE): keeping $OLD_CONTAINER, rolling back"
      remove_new_container
      exit 1
    fi
    echo "Stopping old slot $OLD_CONTAINER"
    sudo docker stop -t 30 "$OLD_CONTAINER" >/dev/null
    sudo docker rm "$OLD_CONTAINER" >/dev/null
  fi
fi

sudo docker image prune -f >/dev/null
echo "$TARGET deployment completed"
