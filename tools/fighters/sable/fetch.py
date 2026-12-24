"""Fetches the free source of Sable's face into the cache: ICT-FaceKit (MIT). The body comes with tools/fighters/shared/fetch.sh, the cloth scans with clothes_scans.py."""
import os, subprocess
from common import CACHE

SRC = os.path.join(CACHE, 'src')
FACE = os.path.join(SRC, 'ict-facekit/FaceXModel')


def fetch():
    os.makedirs(SRC, exist_ok=True)
    if not os.path.exists(FACE): subprocess.run(['git', 'clone', '--depth', '1', 'https://github.com/ICT-VGL/ICT-FaceKit', os.path.join(SRC, 'ict-facekit')], check=True)


if __name__ == '__main__': fetch(); print('sources in', SRC)
