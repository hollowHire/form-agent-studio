#!/bin/sh
set -eu

: "${DATA_DIR:=/app/data}"
mkdir -p "$DATA_DIR"

# Mounted volumes replace image ownership; prepare them before dropping privileges.
if [ "$(id -u)" = "0" ]; then
  chown -R node:node "$DATA_DIR"
  exec su-exec node:node "$@"
fi

exec "$@"
