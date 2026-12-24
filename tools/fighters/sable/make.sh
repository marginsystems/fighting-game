#!/bin/bash
# Builds public/fighters/sable/sable.glb from free sources, about ten minutes on four cores. Needs Python 3.11 or newer with
#   pip install numpy scipy numba opencv-python-headless pillow bpy trimesh embreex meshoptimizer
# Every script saves its piece in .cache/sable, so one alone can run again: python3 hair.py && python3 export.py
# One script a line: set -e does not stop at a fault in front of &&
set -e
bash "$(dirname "$0")/../shared/fetch.sh"
cd "$(dirname "$0")"
python3 fetch.py
python3 clothes_scans.py
python3 head.py
python3 hair.py
python3 head_skin.py             # the skin of the head follows the hairline
python3 stubble.py               # and so does the short hair
python3 guards.py
python3 boots.py
python3 clothes.py               # the leggings fold round what is strapped over them
python3 skin.py
python3 nails.py                 # fitted to the finished skin
python3 export.py
