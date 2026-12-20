#!/usr/bin/env bash
# Mirror a checkout into another folder (for example from a shared mount into a VM's
# local disk) without deleting the receiver's own run/ and artifacts/ in this skill.
# A plain `rsync --delete` would remove the app machine's pid files, and stack.sh down
# could then no longer stop what it started.
#   bash mirror.sh <source-checkout> <dest-checkout>
# A git worktree's .git is a file that points at the main checkout. It is copied as-is,
# so git does not work in the copy. Nothing in this skill needs git there.
set -euo pipefail

src="${1:?source checkout}"
dest="${2:?destination checkout}"
[[ -f "$src/package.json" ]] || { echo "mirror: $src is not a checkout" >&2; exit 1; }
mkdir -p "$dest"
skill=.cursor/skills/verify-kompyutah
rsync -a --delete \
  --exclude node_modules --exclude .next --exclude /out --exclude /cache --exclude /dist --exclude .turbo \
  --filter "P /$skill/run/**" --filter "P /$skill/artifacts/**" \
  "${src%/}/" "${dest%/}/"
echo "mirror: $src -> $dest"
