#!/bin/sh
# Use only on a disposable Linux KVM host with an idle supervisor.
set -eu
test -c /dev/kvm
test "$(msb --version)" = 'msb 0.9.0-rc.2'
cg=$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["supervisor"]["jailer"]["cgroup_parent"])' "$MSB_HOME/config.json")
test -z "$(find "$cg" -mindepth 1 -type d)"
vm=kompyutah-jail-test-$$
msb create --local --name "$vm" --supervised --require-running --isolation-profile linux-jail-v1 \
  --jail-max-tasks 256 --jail-cpu-quota-millicores 2000 --cpus 2 --memory 1536M alpine
cleanup() {
  msb stop --local "$vm" || true
  msb remove --local "$vm"
}
trap cleanup EXIT
msb exec --local "$vm" -- uname -s | grep -qx Linux
msb inspect --local --format json "$vm" | python3 -c '
import json,sys
j=json.load(sys.stdin)["isolation"]
assert j["profile"]=="linux-jail-v1"
assert j["applied"]["max_tasks"]["value"]==256
assert j["applied"]["cpu_quota_millicores"]["value"]==2000'
python3 - "$cg" <<'PY'
import sys,pathlib
for path in pathlib.Path(sys.argv[1]).rglob("cpu.max"):
    p = path.parent
    quota,period = path.read_text().split()
    if quota == "max" or int(quota)!=2*int(period): continue
    if int((p/"memory.max").read_text()) != 2304*1024**2: continue
    if (p/"pids.max").read_text().strip()!="256": continue
    if (p/"cgroup.procs").read_text().strip(): break
else: sys.exit("No occupied jail with the expected limits")
print("jailed Linux boot and kernel limits verified")
PY
