#!/bin/bash
# Loads the free character packs (Quaternius, CC0) once into tools/fighters/shared/packs/: bodies with hair, clothes, movements.
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p packs
for p in bodies outfits clips; do
  [ -d "packs/$p" ] && continue
  curl -fL --retry 5 -o "packs/$p.zip" "https://github.com/marginsystems/fighting-game/releases/download/sources/$p.zip"
  mkdir -p "packs/$p.part" && unzip -q -o "packs/$p.zip" -d "packs/$p.part" && mv "packs/$p.part" "packs/$p"
done
ls packs/*
