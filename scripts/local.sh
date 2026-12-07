#!/usr/bin/env bash
# Runs Browse Local on a Mac with Docker (OrbStack), for trying it out and testing. Not for a real instance: see
# docs/operations/running-an-instance.md for that.
#
#   scripts/local.sh setup            first time: Docker, the settings file, build, start, load the Riverton sample
#   scripts/local.sh start            start it again (and rebuild if the code changed) and open it in the browser
#   scripts/local.sh stop             stop it; your data is kept
#   scripts/local.sh signin [EMAIL]   print the newest sign-in link from the log (email isn't sent locally)
#   scripts/local.sh status           what's running
#   scripts/local.sh logs             follow the web app's log
#   scripts/local.sh reset            erase the database and photos and start over (asks first)
#
# Add --portland to setup, start, signin, status, logs or reset to use Portland's data (instances/portland) instead of
# the Riverton sample. Each has its own database, so switching keeps both; only one runs at a time, on the same port.
set -euo pipefail

cd "$(dirname "$0")/.."

PORT_DEFAULT=8080

# Which data: Riverton (the default) or Portland, each as its own Docker project with its own volumes.
COMMAND=""
DATA=riverton
EXTRA=()
for arg in "$@"; do
  case "$arg" in
    --portland) DATA=portland ;;
    --riverton) DATA=riverton ;;
    *) if [[ -z "$COMMAND" ]]; then COMMAND="$arg"; else EXTRA+=("$arg"); fi ;;
  esac
done
if [[ "$DATA" == portland ]]; then
  export COMPOSE_PROJECT_NAME=browse-local-portland
  OTHER_PROJECT=browse-local
  FLAG=" --portland"
  SUPER_EMAIL=super-admin@home-organization.example
else
  export COMPOSE_PROJECT_NAME=browse-local
  OTHER_PROJECT=browse-local-portland
  FLAG=""
  SUPER_EMAIL=admin@riverton.example
fi

say() { printf '\033[1m%s\033[0m\n' "$*"; }
warn() { printf '\033[33m%s\033[0m\n' "$*" >&2; }
die() {
  printf '\033[31m%s\033[0m\n' "$*" >&2
  exit 1
}

port() {
  local p
  p=$(grep -E '^WEB_PORT=' .env 2>/dev/null | cut -d= -f2 || true)
  echo "${p:-$PORT_DEFAULT}"
}
url() { echo "http://localhost:$(port)"; }

ask() {
  local answer
  read -r -p "$1 [y/N] " answer
  [[ "$answer" =~ ^[Yy] ]]
}

# ---- Docker ----------------------------------------------------------------------------------------------------------

find_docker() {
  command -v docker >/dev/null 2>&1 && return 0
  # OrbStack and Docker Desktop put the command here; a terminal opened before installing won't have it on the path.
  for dir in "$HOME/.orbstack/bin" /Applications/Docker.app/Contents/Resources/bin; do
    if [[ -x "$dir/docker" ]]; then
      export PATH="$dir:$PATH"
      return 0
    fi
  done
  return 1
}

ensure_docker() {
  [[ "$(uname -s)" == Darwin ]] || die "This script is for macOS. On Linux, follow docs/operations/running-an-instance.md."
  if ! find_docker; then
    if [[ -d /Applications/OrbStack.app || -d /Applications/Docker.app ]]; then
      say "Opening Docker for the first time..."
    else
      command -v brew >/dev/null 2>&1 || die "Docker isn't installed, and neither is Homebrew. Install Homebrew from https://brew.sh, then run this again."
      say "Docker isn't installed. OrbStack is a light way to run it on a Mac (free for personal use)."
      ask "Install OrbStack with Homebrew now?" || die "Install OrbStack (https://orbstack.dev) or Docker Desktop, then run this again."
      brew install --cask orbstack
    fi
  fi
  if ! docker info >/dev/null 2>&1; then
    if [[ -d /Applications/OrbStack.app ]]; then open -a OrbStack; else open -a Docker; fi
    say "Waiting for Docker to start (finish any setup window it opens)..."
    for _ in $(seq 1 90); do
      find_docker && docker info >/dev/null 2>&1 && break
      sleep 2
    done
    docker info >/dev/null 2>&1 || die "Docker didn't start. Open OrbStack (or Docker Desktop), wait until it says it's running, then run this again."
  fi
  docker compose version >/dev/null 2>&1 || die "This Docker has no 'docker compose'. Update OrbStack or Docker Desktop."
}

# ---- The app ---------------------------------------------------------------------------------------------------------

ensure_env() {
  if [[ -f .env ]]; then
    grep -qE '^SECRET_KEY=.+' .env || warn ".env has no SECRET_KEY; super admins can't set up their authenticator until it does."
    return
  fi
  say "Making .env with new random keys..."
  cp .env.example .env
  # Same values each start; making new ones later would lock out what's saved in the database.
  sed -i '' \
    -e "s/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=$(openssl rand -hex 16)/" \
    -e "s/^SECRET_KEY=.*/SECRET_KEY=$(openssl rand -hex 32)/" \
    -e "s/^HASH_SALT=.*/HASH_SALT=$(openssl rand -hex 32)/" \
    .env
}

wait_healthy() {
  say "Waiting for the web app at $(url)..."
  for _ in $(seq 1 90); do
    if curl -fsS "$(url)/health" >/dev/null 2>&1; then
      return 0
    fi
    sleep 2
  done
  docker compose logs web --tail 30 >&2 || true
  die "The web app didn't answer at $(url)/health. Its log is above."
}

up() {
  # The other data set uses the same port: stop it first (its data is kept).
  if [[ -n "$(docker compose -p "$OTHER_PROJECT" ps -q 2>/dev/null)" ]]; then
    say "Stopping the other local copy ($OTHER_PROJECT) first; its data is kept..."
    docker compose -p "$OTHER_PROJECT" down
  fi
  say "Building and starting (the first time takes a few minutes)..."
  docker compose up -d --build
  wait_healthy
}

loaded() {
  local n
  n=$(docker compose exec -T db psql -U browse_local -d browse_local -tAc "SELECT count(*) FROM districts" 2>/dev/null | tr -d '[:space:]' || true)
  [[ -n "$n" && "$n" != 0 ]]
}

load_sample() {
  if loaded; then
    say "Data already loaded; leaving it as it is."
    return
  fi
  if [[ "$DATA" == portland ]]; then
    say "Loading Portland: 81 neighborhoods and about 1,200 shops (takes a minute)..."
    # Portland's files aren't in the image, so they're mounted in, read-only (instances/portland/README.md).
    local seeds=()
    for f in instances/portland/seeds/*.json; do seeds+=(--seed "$f"); done
    docker compose run --rm -v "$PWD/instances/portland:/app/instances/portland:ro" web \
      setup instances/portland/setup.json --boundaries instances/portland/neighborhoods.geojson "${seeds[@]}"
  else
    say "Loading the Riverton sample town..."
    docker compose run --rm web setup samples/riverton/setup.json \
      --boundaries samples/riverton/neighborhoods.geojson --seed samples/riverton/seed.json
  fi
}

next_steps() {
  cat <<EOF

$(say "Browse Local is running at $(url)")

To sign in as a super admin:
  1. Open $(url)/signin/ and enter $SUPER_EMAIL
  2. Run:  scripts/local.sh signin$FLAG $SUPER_EMAIL
     and open the link it prints (email isn't sent locally, so links are written to the log)
  3. Add the key it shows to an authenticator app and enter the code
  4. Follow "Admin" in the header; the admin home lists the first steps
EOF
  [[ "$DATA" == portland ]] || echo "Other sample accounts: moderator@riverton.example, steward@riverton.example"
  echo "Stop with:  scripts/local.sh stop      Start again with:  scripts/local.sh start$FLAG"
}

signin_link() {
  local email="${1:-}"
  local link
  # Mail is written to the log as "mail (not sent: ...) to <email>: <subject>", with the link a few lines on.
  link=$(docker compose logs --no-log-prefix web 2>/dev/null | awk -v e="$email" '
    /^mail \(not sent/ { mine = (e == "" || index($0, " to " e ":") > 0) }
    mine && match($0, /http:\/\/[^ ]*\/signin\/verify\/\?token=[A-Za-z0-9_-]+/) { link = substr($0, RSTART, RLENGTH) }
    END { print link }')
  [[ -n "$link" ]] || die "No sign-in link in the log${email:+ for $email}. Ask for one at $(url)/signin/ first."
  echo "$link"
}

# ---- Commands --------------------------------------------------------------------------------------------------------

case "$COMMAND" in
  setup)
    ensure_docker
    ensure_env
    up
    load_sample
    next_steps
    open "$(url)" 2>/dev/null || true
    ;;
  start)
    ensure_docker
    [[ -f .env ]] || die "Not set up yet. Run: scripts/local.sh setup$FLAG"
    up
    loaded || warn "No data loaded yet. Run: scripts/local.sh setup$FLAG"
    say "Running at $(url)"
    open "$(url)" 2>/dev/null || true
    ;;
  stop)
    ensure_docker
    # Whichever copy is running, Riverton or Portland.
    docker compose -p browse-local down
    docker compose -p browse-local-portland down
    say "Stopped. Your data is kept; start again with: scripts/local.sh start (add --portland for Portland)"
    ;;
  signin)
    ensure_docker
    signin_link "${EXTRA[0]:-}"
    ;;
  status)
    ensure_docker
    docker compose ps
    ;;
  logs)
    ensure_docker
    docker compose logs -f web
    ;;
  reset)
    ensure_docker
    ask "Erase the local database and photos and start over?" || exit 0
    docker compose down -v
    up
    load_sample
    next_steps
    ;;
  *)
    sed -n '2,14p' "$0" | sed 's/^# \{0,1\}//'
    [[ -z "$COMMAND" ]] || exit 1
    ;;
esac
