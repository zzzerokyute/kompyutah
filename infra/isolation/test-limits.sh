#!/bin/sh
set -eu
# Disposable local cgroups only. Never run on the production daemon.
docker run --rm -i --network none --cpus .25 --memory 64m --memory-swap 64m --pids-limit 8 --tmpfs /budget:size=4m python:3.13-alpine python - <<'PY'
import errno, os, pathlib, time
cg = pathlib.Path("/sys/fs/cgroup")
def counter(file, name):
    return int(dict(line.split() for line in (cg/file).read_text().splitlines())[name])
assert (cg/"cpu.max").read_text().strip() == "25000 100000"
assert (cg/"memory.max").read_text().strip() == str(64 << 20)
assert (cg/"pids.max").read_text().strip() == "8"
before = counter("cpu.stat", "nr_throttled")
end = time.monotonic() + 1
while time.monotonic() < end:
    pass
assert counter("cpu.stat","nr_throttled") > before
children = []
try:
    for _ in range(9):
        pid = os.fork()
        if not pid:
            time.sleep(5)
            os._exit(0)
        children.append(pid)
    raise AssertionError("task limit missing")
except BlockingIOError as e:
    assert e.errno == errno.EAGAIN and counter("pids.events","max") > 0
finally:
    for pid in children:
        os.kill(pid,9)
        os.waitpid(pid,0)
if not os.fork():
    bytearray(96 << 20)
    os._exit(0)
assert os.wait()[1] == 9 and counter("memory.events","oom_kill") > 0
try:
    pathlib.Path("/budget/first").write_bytes(bytes(3 << 20))
    pathlib.Path("/budget/second").write_bytes(bytes(3 << 20))
    raise AssertionError("aggregate limit missing")
except OSError as e:
    assert e.errno == errno.ENOSPC
print("CPU throttled, task creation denied, memory OOM enforced, aggregate tmpfs full")
PY
