#!/bin/bash
# Builds Mako from free sources into public/fighters/mako/mako.glb: pack body (Quaternius, CC0), scanned head (ICT-FaceKit, MIT), everything else made here.
# Needs Python 3.11 or newer. The first run loads the sources and tools; a full build then takes about ten minutes. MAKO_SIZE=2048 makes a quick draft.
set -euo pipefail
cd "$(dirname "$0")"
CACHE="$(cd ../../.. && pwd)/.cache/mako"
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
for step in body relief head skin eyes trousers belt boots hands chain hair pack; do
  echo "== $step"
  "$CACHE/venv/bin/python" "$step.py"
done
