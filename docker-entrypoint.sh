#!/bin/sh
set -e

APP_USER=nextjs
APP_GROUP=nodejs
DATA_DIR="${DATA_DIR:-/app/data}"
UPLOADS_DIR="${UPLOADS_DIR:-$DATA_DIR/uploads}"
MAINTENANCE_DIR="${MAINTENANCE_DIR:-$DATA_DIR/maintenance}"

# Phase 1 (root): repair volume ownership, then drop privileges.
# Volumes created by older releases can contain root-owned folders: Docker creates
# the mount point of a nested volume (the old `maintenance-data` volume at
# /app/data/maintenance) as root inside `db-data`, and that folder stays behind
# after the nested volume is removed. Only entries not already owned by the app
# user are touched, so restarts stay fast even with many uploads.
if [ "$(id -u)" = "0" ]; then
  echo "==> RentalHRM: checking data volume ownership..."
  mkdir -p "$DATA_DIR" "$UPLOADS_DIR" "$MAINTENANCE_DIR" 2>/dev/null || true
  for dir in "$DATA_DIR" "$UPLOADS_DIR" "$MAINTENANCE_DIR"; do
    if [ -d "$dir" ]; then
      find "$dir" \( ! -user "$APP_USER" -o ! -group "$APP_GROUP" \) -exec chown "$APP_USER:$APP_GROUP" {} + 2>/dev/null || true
    fi
  done
  export HOME="/home/$APP_USER"
  exec su-exec "$APP_USER" "$0" "$@"
fi

# Phase 2 (app user).

# The SQLite database and the generated auth secret live here.
echo "==> RentalHRM: checking data directory at ${DATA_DIR}..."
mkdir -p "$DATA_DIR" 2>/dev/null || true
if [ ! -w "$DATA_DIR" ]; then
  echo "ERROR: ${DATA_DIR} is not writable by $(id -un) (uid $(id -u))." >&2
  echo "       Check the db-data volume mount in docker-compose.yml." >&2
  exit 1
fi

# Uploaded files (contract PDFs, payment QR images) live outside `public/` and are
# served by the app's /uploads route, so they must sit on a writable persistent
# volume. Failing here with a clear message beats discovering it mid-upload.
echo "==> RentalHRM: preparing uploads directory at ${UPLOADS_DIR}..."
mkdir -p "$UPLOADS_DIR" 2>/dev/null || true
if [ ! -w "$UPLOADS_DIR" ]; then
  echo "ERROR: ${UPLOADS_DIR} is not writable by $(id -un) (uid $(id -u))." >&2
  echo "       Check the uploads-data volume mount in docker-compose.yml." >&2
  exit 1
fi

# Maintenance mode mirrors its flag (read by src/proxy.ts on every request) here.
# It is only a cache of the database setting and is rebuilt on every start, so an
# unwritable directory is not fatal: fall back to a private temporary directory.
echo "==> RentalHRM: preparing maintenance directory at ${MAINTENANCE_DIR}..."
mkdir -p "$MAINTENANCE_DIR" 2>/dev/null || true
if [ ! -w "$MAINTENANCE_DIR" ]; then
  FALLBACK_DIR="${TMPDIR:-/tmp}/rentalhrm-maintenance"
  echo "WARNING: ${MAINTENANCE_DIR} is not writable by $(id -un); using ${FALLBACK_DIR} instead." >&2
  mkdir -p "$FALLBACK_DIR"
  MAINTENANCE_DIR="$FALLBACK_DIR"
fi
export MAINTENANCE_DIR

echo "==> RentalHRM: applying database migrations..."
npx prisma migrate deploy

echo "==> RentalHRM: enabling SQLite write-ahead logging..."
printf 'PRAGMA journal_mode=WAL;\n' | npx prisma db execute --stdin --schema prisma/schema.prisma

echo "==> RentalHRM: starting server..."
exec "$@"
