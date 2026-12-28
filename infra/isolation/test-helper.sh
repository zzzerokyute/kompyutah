#!/bin/sh
set -eu
cd "$(dirname "$0")/../e2b/desktop-template"
# Build the actual policy layer in isolation from the desktop downloads.
{
  echo 'FROM debian:trixie-slim'
  echo 'RUN apt-get update -qq && apt-get install -y -qq sudo python3'
  sed -n '/^COPY .*desktop-maintenance/,/visudo/p' e2b.Dockerfile | sed '$s/ \\$//'
} | docker build -q -f - -t kompyutah-maintenance-test .
docker run -i --rm --network none kompyutah-maintenance-test sh -eu <<'TEST'
run() { su -s /bin/sh agent -c "sudo -n /usr/local/sbin/desktop-maintenance $*"; }
run startup
test "$(stat -c %a /tmp/.X11-unix)" = 1777
if run startup extra || run unknown || su -s /bin/sh agent -c 'sudo -n /bin/sh -c true'; then exit 1; fi
file=/run/kompyutah-import/home.tar.gz
echo fixture > "$file"
test "$(run migration)" = fixture
test ! -e "$file"
ln -s /etc/passwd "$file"
if run migration >/dev/null; then exit 1; fi
rmdir /tmp/.X11-unix
ln -s /etc /tmp/.X11-unix
if run startup; then exit 1; fi
echo "maintenance checks passed"
TEST
