#!/bin/sh
# Rebuild msb 0.9.0-rc.2 for Linux x86_64 with microsandbox-jail-loader.patch and a pinned
# libkrun stdin probe fix (microsandbox-libkrun-stdin-isatty.patch). msb-jailer
# and libkrunfw stay the verified release files: the patch changes neither the
# version nor the compiled jail policies they must match.
# Usage: sh infra/isolation/build-msb.sh OUTPUT_DIRECTORY. Needs git, curl, mise and Docker.
set -eu
here=$(cd "$(dirname "$0")" && pwd -P)
out=${1:?output directory}
tag=v0.9.0-rc.2
commit=975d378d8fe956e52c9a15973137c4aaaa0cafa4
libkrun_rev=77cad8a1b7d3c519fe12fd1e1e8dc6b2c5d383a3
image=quay.io/pypa/manylinux_2_28_x86_64@sha256:0c87ccb5996dab6c3b7612ee4fda7b80c4ab3c44a86c2541e4a872afdf4f131b
tools="rust@1.101.0 zig@0.16.0 cargo:cargo-zigbuild@0.25.1"
release=https://github.com/microsandbox/microsandbox/releases/download/$tag
mkdir -p "$out"
out=$(cd "$out" && pwd -P)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
git clone -q --depth 1 --branch "$tag" https://github.com/microsandbox/microsandbox "$work/src"
test "$(git -C "$work/src" rev-parse HEAD)" = "$commit"
git -C "$work/src" apply "$here/microsandbox-jail-loader.patch"
git clone -q --depth 1 https://github.com/superradcompany/libkrun "$work/libkrun"
git -C "$work/libkrun" fetch -q --depth 1 origin "$libkrun_rev"
git -C "$work/libkrun" checkout -q "$libkrun_rev"
test "$(git -C "$work/libkrun" rev-parse HEAD)" = "$libkrun_rev"
git -C "$work/libkrun" apply "$here/microsandbox-libkrun-stdin-isatty.patch"
# Keep upstream cargo flags and all other locked sources intact.
git -C "$work/src" apply "$here/microsandbox-libkrun-source.patch"
mkdir "$work/embed" "$work/bundle"
curl -fsSL "$release/agentd-x86_64" -o "$work/embed/agentd"
curl -fsSL "$release/microsandbox-linux-x86_64.tar.gz" -o "$work/release.tgz"
(
  cd "$work"
  printf '%s  %s\n' \
    2d8ffa15008352ae8c11871b94274405e271e431b162438a054f48083640536b embed/agentd \
    65843c3bfd732aa82b746217b0735f1df1605a0b470a76bc75fe9a019af50f3d release.tgz >sums
  if command -v sha256sum >/dev/null; then sha256sum -c sums; else shasum -a 256 -c sums; fi
)
tar xzf "$work/release.tgz" -C "$work/bundle" msb-jailer libkrunfw.so.5.6.1
# shellcheck disable=SC2086
mise exec $tools -- rustup target add x86_64-unknown-linux-gnu
(
  cd "$work/src"
  # shellcheck disable=SC2086
  MSB_EMBED_ARTIFACTS_DIR="$work/embed" CARGO_TARGET_DIR="$work/target" mise exec $tools -- \
    cargo zigbuild --release --locked --target x86_64-unknown-linux-gnu.2.28 \
    --no-default-features --features embed-binaries,net,ssh,keyring -p microsandbox-cli --bin msb
  # The broker mounts this separate executable as /bundle/msb. Match upstream's jail RPATH.
  # shellcheck disable=SC2086
  RUSTFLAGS='-C link-arg=-Wl,-rpath,$ORIGIN' MSB_EMBED_ARTIFACTS_DIR="$work/embed" \
    CARGO_TARGET_DIR="$work/target-jail" mise exec $tools -- \
    cargo zigbuild --release --locked --target x86_64-unknown-linux-gnu.2.28 \
    --no-default-features --features embed-binaries,net,ssh,keyring,jail-runtime \
    -p microsandbox-cli --bin msb-jail-runtime
)
cp "$work/target/x86_64-unknown-linux-gnu/release/msb" "$work/bundle/msb"
cp "$work/target-jail/x86_64-unknown-linux-gnu/release/msb-jail-runtime" "$work/bundle/msb-jail-runtime"
docker run --rm --platform linux/amd64 -v "$work:/w" -w /w/bundle "$image" sh -ec '
  test "$(./msb --version)" = "msb 0.9.0-rc.2"
  ./msb-jailer --bundle-identity >/w/jailer.cbor
  ./msb-jail-runtime machine --jail-runtime-identity >/w/runtime.cbor
  cmp /w/jailer.cbor /w/runtime.cbor
  /opt/python/cp312-cp312/bin/python /w/src/scripts/ci/validate_linux_glibc.py --max-version 2.28 \
    msb msb-jailer msb-jail-runtime libkrunfw.so.5.6.1
'
COPYFILE_DISABLE=1 tar czf "$out/microsandbox-linux-x86_64-jail-loader.tar.gz" -C "$work/bundle" \
  msb msb-jailer msb-jail-runtime libkrunfw.so.5.6.1
cd "$out"
if command -v sha256sum >/dev/null; then
  sha256sum microsandbox-linux-x86_64-jail-loader.tar.gz
else
  shasum -a 256 microsandbox-linux-x86_64-jail-loader.tar.gz
fi
