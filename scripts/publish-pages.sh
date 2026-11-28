#!/usr/bin/env bash
# Publish the built frontend to the repository root.
#
# Why this exists: this repository's GitHub Pages site is configured with the
# legacy "Deploy from a branch" source (main / root), not "GitHub Actions".
# Building into the root makes the dashboard available at
# https://<user>.github.io/goldpulse/ without any account-level settings.
#
# If you later switch Settings -> Pages -> Source to "GitHub Actions", the
# .github/workflows/pages.yml workflow takes over and this script is optional.
set -euo pipefail

cd "$(dirname "$0")/.."

npm --prefix frontend run build

# Remove the previous artifact (only files produced by this script).
rm -rf assets fonts icons
rm -f index.html app-config.json manifest.webmanifest sw.js workbox-*.js

cp -r frontend/dist/. .

# Disable Jekyll so files/directories are served exactly as built.
touch .nojekyll

echo "Published frontend/dist -> repository root"
