#!/bin/bash
# Builds Mako from free sources into public/fighters/mako/mako.glb: pack body (Quaternius, CC0), scanned head (ICT-FaceKit, MIT), everything else made here.
# Needs Python 3.11 or newer. The first run loads the sources and tools; a full build then takes about ten minutes. MAKO_CACHE names another folder for everything in between. MAKO_OUT names another place for the finished file. MAKO_SIZE=2048 makes a quick draft.
set -euo pipefail
HERE="$PWD"          # folders named by the caller count from where the caller stands
away() { case "$1" in /*) echo "$1" ;; *) echo "$HERE/$1" ;; esac; }
cd "$(dirname "$0")"
if [ -n "${MAKO_CACHE:-}" ]; then CACHE="$(away "$MAKO_CACHE")"; else CACHE="$(cd ../../.. && pwd)/.cache/mako"; fi
export MAKO_CACHE="$CACHE"
if [ -n "${MAKO_OUT:-}" ]; then MAKO_OUT="$(away "$MAKO_OUT")"; export MAKO_OUT; mkdir -p "$(dirname "$MAKO_OUT")"; fi
mkdir -p "$CACHE"
bash ../shared/fetch.sh > /dev/null
if [ ! -d "$CACHE/facekit/FaceXModel" ]; then
  git clone --filter=blob:none https://github.com/ICT-VGL/ICT-FaceKit "$CACHE/facekit"
  git -C "$CACHE/facekit" checkout -q da5f95a607f5e6b37755b38d3385d7f2853732e5
fi
if [ ! -x "$CACHE/venv/bin/python" ]; then
  python3 -m venv "$CACHE/venv"
  "$CACHE/venv/bin/python" -m pip install -q bpy==5.3.1 numpy==2.5.5 scipy==1.18.1 numba==0.68.1 opencv-python-headless==5.1.0.95 pillow==13.0.0 scikit-image==0.26.0 trimesh==5.2.6 xatlas==0.0.11
fi
# the order counts: clothes, wraps and chain lie on the finished skin, the belt lies on the trousers, the hair grows on the head. "sim" lets the cloth of the trousers fall into its folds
for step in body relief head skin eyes "trousers sim" belt boots hands chain hair pack; do
  echo "== $step"
  set -- $step
  "$CACHE/venv/bin/python" "$1.py" "${@:2}"
done
