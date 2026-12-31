#!/bin/bash
# Builds what count.mjs needs: Intel's shader compiler without an Intel chip. About five minutes the first time, on Ubuntu 24.04 with nothing but a processor.
#   bash tools/measure/intel/build.sh [folder]        default: /tmp/intel-count
# Mesa ships the real compiler for Intel chips in its driver. A small library of the same project (the no-op shim) pretends that such a chip is there, so the driver runs, compiles and says what came out of it.
# The driver itself comes with the system. The shim has to be of the same version, so it is built from the source of that version.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; dir="${1:-/tmp/intel-count}"; mkdir -p "$dir"; cd "$dir"
sudo=""; [ "$(id -u)" = 0 ] || sudo=sudo
$sudo apt-get update -qq
$sudo apt-get install -y -qq build-essential curl xz-utils pkg-config meson ninja-build flex bison glslang-tools python3-mako python3-yaml python3-packaging libgl1-mesa-dri libegl-mesa0 libgles2 libdrm-dev libelf-dev libexpat1-dev zlib1g-dev libzstd-dev libxml2-dev libegl-dev libgles-dev libgbm-dev
version="$(dpkg-query -W -f '${Version}' libgl1-mesa-dri | sed 's/^[0-9]*://; s/[-~+].*//')"; echo "Mesa $version"
if [ ! -f shim.so ]; then
  [ -d "mesa-$version" ] || curl -fsSL "https://archive.mesa3d.org/mesa-$version.tar.xz" | tar xJ
  [ -d made ] || meson setup made "mesa-$version" --buildtype=release -Dplatforms= -Dgallium-drivers= -Dvulkan-drivers= -Dtools=drm-shim,intel -Dglx=disabled -Degl=disabled -Dgles1=disabled -Dgles2=disabled -Dopengl=false -Dllvm=disabled -Dgbm=disabled -Dvalgrind=disabled -Dlibunwind=disabled
  ninja -C made src/intel/tools/libintel_noop_drm_shim.so; cp made/src/intel/tools/libintel_noop_drm_shim.so shim.so
fi
gcc -O1 -Wall -o compile "$here/compile.c" -lEGL -lGLESv2
printf '#version 300 es\nvoid main() { gl_Position = vec4(0.); }\n' > try.vert; printf '#version 300 es\nprecision highp float; out vec4 c; void main() { c = vec4(1.); }\n' > try.frag
LD_PRELOAD="$dir/shim.so" INTEL_STUB_GPU_DEVICE_ID=0x9a49 INTEL_DEBUG=fs ./compile try.vert try.frag 2>&1 | grep -E '^@@ card|^SIMD' && echo "ready in $dir"
