#!/bin/sh
# Build and (re)start the x402info MCP server on apps-1. First run: see README (app.env, data dir, Caddy).
set -eu
cd "$(dirname "$0")"
rsync -az --delete --exclude node_modules --exclude dist --exclude test --exclude .data --exclude '.env*' --exclude '*.log' ./ apps-1:/srv/apps/x402info-mcp/web/
ssh apps-1 'cd /srv/apps/x402info-mcp/web && docker compose up -d --build --force-recreate 2>&1 | tail -2 && sleep 3 && docker compose logs --tail 3 mcp'
