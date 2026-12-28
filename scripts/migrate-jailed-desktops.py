#!/usr/bin/env python3
"""Operator migration of legacy desktop disks into the jailed runtime.

Required environment:
  APP_ORIGIN, LEGACY_MSB_HOME, JAILED_MSB_HOME, JAILED_AGENT_USER,
  MSB_PATH, BACKUP_DIR, WEB_RESOURCE, POSTGRES_RESOURCE

The tool is idempotent per desktop. A completed desktop is skipped.
`--rollback DESKTOP_ID` restores that desktop's database row and stops the
jailed sandbox created by this run. Legacy disks stay in the backup.
"""

from __future__ import annotations

import argparse
import hashlib
import hmac
import json
import os
import secrets
import shutil
import stat
import subprocess
import tarfile
import time
import urllib.error
import urllib.request
import uuid
from base64 import b64encode
from pathlib import Path
from urllib.parse import quote

SKIP_NAMES = {
    ".cache",
    ".npm/_cacache",
    ".bun/install/cache",
    ".local/share/pnpm/store",
    ".local/share/mise/downloads",
    ".local/share/mise/shims",
    ".migrated-from-root",
}
CHROME_SKIP = {
    "Cache",
    "Code Cache",
    "GPUCache",
    "ShaderCache",
    "GrShaderCache",
    "GraphiteDawnCache",
    "DawnGraphiteCache",
    "DawnWebGPUCache",
    "GPUPersistentCache",
    "component_crx_cache",
    "SingletonLock",
    "SingletonCookie",
    "SingletonSocket",
}
PHASES = (
    "backed-up",
    "extracted",
    "started",
    "imported",
    "verified",
    "rolled-back",
)


def required(name: str) -> str:
    value = os.environ.get(name, "").strip()
    if not value:
        raise SystemExit(f"missing {name}")
    return value


def sh(args: list[str], input: str | None = None, check: bool = True) -> str:
    result = subprocess.run(
        args, input=input, text=True, capture_output=True, check=False
    )
    if check and result.returncode != 0:
        detail = (result.stderr or result.stdout or "").strip()
        raise RuntimeError(f"{' '.join(args)} failed: {detail}")
    return result.stdout


def container(resource: str) -> str:
    name = sh(
        [
            "docker",
            "ps",
            "--filter",
            f"label=coolify.resourceName={resource}",
            "--format",
            "{{.Names}}",
        ]
    ).strip()
    if not name or "\n" in name:
        raise SystemExit(f"expected one running {resource} container")
    return name


def web_container_env() -> dict[str, str]:
    cid = container(required("WEB_RESOURCE"))
    env = json.loads(sh(["docker", "inspect", cid, "--format", "{{json .Config.Env}}"]))
    parsed: dict[str, str] = {}
    for item in env:
        if "=" not in item:
            continue
        key, value = item.split("=", 1)
        parsed[key] = value
    return parsed


def web_env(key: str) -> str:
    value = web_container_env().get(key, "")
    if value:
        return value
    raise SystemExit(f"missing {key}")


def vault_secret_map() -> dict[str, str]:
    cid = container(required("WEB_RESOURCE"))
    script = (
        "(async()=>{"
        "const addr=(process.env.VAULT_ADDR||'').replace(/\\/$/,'');"
        "if(!addr){process.stdout.write('{}');return;}"
        "const token=process.env.VAULT_TOKEN||'';"
        "const response=await fetch(addr+'/v1/secret/data/kompyutah',"
        "{headers:{'X-Vault-Token':token}});"
        "if(!response.ok){console.error('vault read failed '+response.status);process.exit(2);}"
        "const data=((await response.json()).data||{}).data||{};"
        "process.stdout.write(JSON.stringify(data));"
        "})().catch((error)=>{console.error(error.message);process.exit(1);})"
    )
    raw = sh(["docker", "exec", cid, "node", "-e", script])
    payload = json.loads(raw or "{}")
    if not isinstance(payload, dict):
        raise SystemExit("vault secret payload is invalid")
    return {str(key): str(value) for key, value in payload.items()}


def web_auth_secret() -> str:
    env = web_container_env()
    if env.get("VAULT_ADDR", "").strip():
        secret = vault_secret_map().get("BETTER_AUTH_SECRET", "").strip()
        if not secret:
            raise SystemExit("missing vault BETTER_AUTH_SECRET")
        return secret
    secret = env.get("BETTER_AUTH_SECRET", "").strip()
    if not secret:
        raise SystemExit("missing BETTER_AUTH_SECRET")
    return secret


def psql(sql: str) -> str:
    pg = container(required("POSTGRES_RESOURCE"))
    user = sh(["docker", "exec", pg, "printenv", "POSTGRES_USER"]).strip()
    db = sh(["docker", "exec", pg, "printenv", "POSTGRES_DB"]).strip()
    return sh(
        ["docker", "exec", "-i", pg, "psql", "-U", user, "-d", db, "-At"],
        input=sql,
    )


def sign(token: str, secret: str) -> str:
    digest = hmac.new(secret.encode(), token.encode(), hashlib.sha256).digest()
    return quote(token + "." + b64encode(digest).decode(), safe="")


def request(method: str, path: str, cookie: str | None = None, timeout: int = 60):
    headers = {
        "origin": required("APP_ORIGIN"),
        "accept": "application/json",
        "user-agent": "kompyutah-migrate/1",
    }
    if cookie:
        headers["cookie"] = cookie
    req = urllib.request.Request(
        required("APP_ORIGIN") + path, headers=headers, method=method
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.status, resp.read()
    except urllib.error.HTTPError as error:
        return error.code, error.read()


def state_path(backup_dir: Path, desktop_id: str) -> Path:
    return backup_dir / desktop_id / "state.json"


def read_state(backup_dir: Path, desktop_id: str) -> dict:
    path = state_path(backup_dir, desktop_id)
    if not path.exists():
        return {"desktopId": desktop_id, "phase": None}
    return json.loads(path.read_text())


def write_state(backup_dir: Path, desktop_id: str, state: dict) -> None:
    path = state_path(backup_dir, desktop_id)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(state, indent=2) + "\n")
    tmp.replace(path)


def volatile_home_file(name: str) -> bool:
    live_prefixes = (
        ".config/chromium/",
        ".config/google-chrome/",
        ".config/BraveSoftware/",
        ".mozilla/",
    )
    if name.startswith(live_prefixes):
        return True
    return name.endswith(("-journal", "-wal", "-shm"))


def verify_sample(hashes: dict[str, str]) -> list[str]:
    preferred = [
        name
        for name in hashes
        if name in {".Xresources", "resume-marker"}
        or name.startswith("notes/")
        or name.startswith("workspace/")
    ]
    stable = [
        name
        for name in hashes
        if name not in preferred and not volatile_home_file(name)
    ]
    sample = (preferred + stable)[:12]
    if sample:
        return sample
    return list(hashes)[:12]


def next_phase(current: str | None, target: str) -> bool:
    if current == "verified":
        return False
    if current == "rolled-back":
        return True
    if current is None:
        return True
    return PHASES.index(target) > PHASES.index(current)


def skipped(rel: str) -> bool:
    parts = rel.split("/")
    if parts[0] in SKIP_NAMES or rel in SKIP_NAMES:
        return True
    if rel.startswith(".config/chromium/") and parts[-1] in CHROME_SKIP:
        return True
    return False


def is_whiteout(path: Path) -> bool:
    try:
        info = path.lstat()
    except FileNotFoundError:
        return True
    return stat.S_ISCHR(info.st_mode) and info.st_rdev == 0


def collect_tree(root: Path) -> list[tuple[str, Path]]:
    found: list[tuple[str, Path]] = []
    if not root.is_dir():
        return found
    for folder, dirs, files in os.walk(root):
        rel_dir = os.path.relpath(folder, root)
        prefix = "" if rel_dir == "." else rel_dir.replace(os.sep, "/") + "/"
        dirs[:] = [
            name
            for name in dirs
            if not skipped(prefix + name) and not is_whiteout(Path(folder) / name)
        ]
        for name in files:
            rel = prefix + name
            path = Path(folder) / name
            if skipped(rel) or is_whiteout(path):
                continue
            found.append((rel, path))
    return found


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def copy_disk(source: Path, dest: Path) -> str:
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists():
        dest.unlink()
    copied = subprocess.run(
        ["cp", "--sparse=always", "--reflink=auto", str(source), str(dest)],
        text=True,
        capture_output=True,
        check=False,
    )
    if copied.returncode != 0:
        detail = (copied.stderr or copied.stdout or "").lower()
        if "illegal option" in detail or "unrecognized" in detail:
            shutil.copy2(source, dest)
        else:
            raise RuntimeError(
                f"cp failed for {source.name}: {(copied.stderr or copied.stdout or '').strip()}"
            )
    source_sha = sha256_file(source)
    copy_sha = sha256_file(dest)
    if source_sha != copy_sha:
        dest.unlink(missing_ok=True)
        raise RuntimeError(f"disk copy checksum mismatch for {source.name}")
    os.chmod(dest, 0o600)
    return source_sha


def disk_needs_recovery(disk: Path) -> bool:
    info = sh(["tune2fs", "-l", str(disk)])
    return "needs_recovery" in info


def recover_disk_copy(source: Path, backup_copy: Path, work_copy: Path) -> dict:
    original_sha = sha256_file(source)
    if backup_copy.exists():
        if sha256_file(backup_copy) != original_sha:
            raise RuntimeError(f"backup disk no longer matches {source.name}")
    else:
        copy_disk(source, backup_copy)
    copy_disk(backup_copy, work_copy)
    recovered = False
    if disk_needs_recovery(work_copy):
        result = subprocess.run(
            ["e2fsck", "-fy", str(work_copy)],
            text=True,
            capture_output=True,
            check=False,
        )
        if result.returncode not in (0, 1, 2):
            detail = (result.stderr or result.stdout or "").strip()
            raise RuntimeError(f"e2fsck failed on copy of {source.name}: {detail}")
        recovered = True
    if sha256_file(source) != original_sha:
        raise RuntimeError(f"original disk changed during recovery of {source.name}")
    return {
        "originalSha256": original_sha,
        "journalRecovered": recovered,
        "workCopy": str(work_copy),
    }


def pack_home_trees(agent_root: Path, overlay_root: Path, archive: Path) -> dict[str, str]:
    agent = dict(collect_tree(agent_root))
    root = dict(collect_tree(overlay_root / "root"))
    hashes: dict[str, str] = {}
    archive.parent.mkdir(parents=True, exist_ok=True)
    with tarfile.open(archive, "w:gz") as tar:
        for rel, path in sorted(agent.items()):
            tar.add(path, arcname=rel, recursive=False)
            if path.is_file() and not path.is_symlink():
                hashes[rel] = hashlib.sha256(path.read_bytes()).hexdigest()
        for rel, path in sorted(root.items()):
            dest = rel if rel not in agent else f"from-root/{rel}"
            tar.add(path, arcname=dest, recursive=False)
            if path.is_file() and not path.is_symlink():
                hashes[dest] = hashlib.sha256(path.read_bytes()).hexdigest()
    os.chmod(archive, 0o600)
    return hashes


def pack_legacy_home(upper: Path, archive: Path) -> dict[str, str]:
    return pack_home_trees(upper / "home" / "agent", upper, archive)


def mount_disk(disk: Path, mountpoint: Path) -> None:
    mountpoint.mkdir(parents=True, exist_ok=True)
    sh(["mount", "-o", "loop,ro", str(disk), str(mountpoint)])


def umount(mountpoint: Path) -> None:
    sh(["umount", str(mountpoint)], check=False)


def named_home_disk(legacy_home: Path, sandbox: str, desktop_id: str = "") -> Path:
    candidates: list[Path] = []
    if sandbox:
        candidates.append(legacy_home / "volumes" / f"home-{sandbox}" / "disk.raw")
    if desktop_id:
        candidates.append(
            legacy_home / "volumes" / f"home-desk-{desktop_id}" / "disk.raw"
        )
        candidates.append(legacy_home / "volumes" / f"home-{desktop_id}" / "disk.raw")
    for path in candidates:
        if path.exists():
            return path
    if candidates:
        return candidates[0]
    return legacy_home / "volumes" / "home-missing" / "disk.raw"


def msb(args: list[str]) -> str:
    user = required("JAILED_AGENT_USER")
    home = required("JAILED_MSB_HOME")
    binary = required("MSB_PATH")
    passwd = sh(["getent", "passwd", user]).strip().split(":")
    return sh(
        [
            "runuser",
            "-u",
            user,
            "--",
            "env",
            f"HOME={passwd[5]}",
            f"MSB_HOME={home}",
            binary,
            *args,
        ]
    )


def owner_session(user_id: str) -> tuple[str, str]:
    token = secrets.token_urlsafe(24)
    sid = str(uuid.uuid4())
    psql(
        "insert into session (id, expires_at, token, created_at, updated_at, user_id) "
        f"values ('{sid}', now() + interval '2 hours', '{token}', now(), now(), '{user_id}');"
    )
    cookie = f"__Secure-better-auth.session_token={sign(token, web_auth_secret())}"
    return sid, cookie


def drop_session(session_id: str) -> None:
    psql(f"delete from session where id='{session_id}';")


def wait_running(cookie: str, timeout: int = 180) -> dict:
    deadline = time.time() + timeout
    last: dict = {}
    while time.time() < deadline:
        status, body = request("GET", "/api/desktop", cookie)
        if status == 200:
            payload = json.loads(body.decode() or "{}")
            last = payload.get("desktop") or payload
            if last.get("status") == "running":
                return last
            if last.get("status") == "error":
                raise RuntimeError(f"desktop entered error: {last}")
        time.sleep(3)
    raise RuntimeError(f"desktop did not reach running: {last}")


def guest_hashes(sandbox_id: str, names: list[str]) -> dict[str, str]:
    if not names:
        return {}
    script = (
        "import hashlib, pathlib, sys\n"
        "for name in sys.argv[1:]:\n"
        "    path = pathlib.Path('/home/agent') / name\n"
        "    print(name + ' ' + (hashlib.sha256(path.read_bytes()).hexdigest() if path.is_file() else 'MISSING'))\n"
    )
    output = msb(["exec", sandbox_id, "--", "python3", "-c", script, *names])
    result = {}
    for line in output.splitlines():
        name, digest = line.split(" ", 1)
        result[name] = digest
    return result


def import_archive(sandbox_id: str, archive: Path) -> None:
    user = required("JAILED_AGENT_USER")
    staging_dir = Path(required("JAILED_MSB_HOME")) / "upgrades"
    staging_dir.mkdir(parents=True, exist_ok=True)
    staged = staging_dir / f"{sandbox_id}.tar.gz"
    shutil.copy2(archive, staged)
    os.chmod(staged, 0o600)
    sh(["chown", f"{user}:{user}", str(staging_dir), str(staged)])
    msb(["exec", "-u", "root", sandbox_id, "--", "mkdir", "-p", "/run/kompyutah-import"])
    msb(
        [
            "copy",
            str(staged),
            f"{sandbox_id}:/run/kompyutah-import/home.tar.gz",
        ]
    )
    staged.unlink(missing_ok=True)
    msb(
        [
            "exec",
            "-u",
            "root",
            sandbox_id,
            "--",
            "chown",
            "root:root",
            "/run/kompyutah-import/home.tar.gz",
        ]
    )
    extract = (
        "set -eo pipefail; "
        "sudo -n /usr/local/sbin/desktop-maintenance migration | "
        "tar -xzf - -C /home/agent --no-same-owner; "
        "mise reshim || true"
    )
    msb(["exec", "-u", "agent", sandbox_id, "--", "sh", "-c", extract])


def backup_desktop(row: dict, backup_dir: Path, legacy_home: Path) -> dict:
    desktop_id = row["id"]
    dest = backup_dir / desktop_id
    dest.mkdir(parents=True, exist_ok=True)
    (dest / "row.json").write_text(json.dumps(row, indent=2) + "\n")
    sandbox = row.get("sandbox_id") or ""
    if not sandbox:
        home_disk = named_home_disk(legacy_home, "", desktop_id)
        if home_disk.exists():
            home_backup = dest / "legacy-home.disk.raw"
            if home_backup.exists():
                home_sha = sha256_file(home_disk)
                if sha256_file(home_backup) != home_sha:
                    raise RuntimeError("named home backup no longer matches the live disk")
            else:
                home_sha = copy_disk(home_disk, home_backup)
            return {
                "source": None,
                "backup": None,
                "homeDisk": str(home_disk),
                "homeBackup": str(home_backup),
                "homeSha256": home_sha,
                "missing": False,
                "empty": False,
            }
        return {
            "source": None,
            "backup": None,
            "missing": False,
            "empty": True,
        }
    source = legacy_home / "sandboxes" / sandbox
    if source.is_dir() and source.name == sandbox:
        archive = dest / "legacy-sandbox.tar"
        if not archive.exists():
            sh(["tar", "-C", str(source.parent), "-cf", str(archive), source.name])
        home_disk = named_home_disk(legacy_home, sandbox, desktop_id)
        home_backup = dest / "legacy-home.disk.raw"
        home_sha = None
        if home_disk.exists():
            if home_backup.exists():
                home_sha = sha256_file(home_disk)
                if sha256_file(home_backup) != home_sha:
                    raise RuntimeError("named home backup no longer matches the live disk")
            else:
                home_sha = copy_disk(home_disk, home_backup)
        return {
            "source": str(source),
            "backup": str(archive),
            "homeDisk": str(home_disk) if home_disk.exists() else None,
            "homeBackup": str(home_backup) if home_sha else None,
            "homeSha256": home_sha,
            "missing": False,
            "empty": False,
        }
    return {"source": None, "backup": None, "missing": True, "empty": False}


def restore_row(row: dict) -> None:
    sandbox = row.get("sandbox_id")
    sandbox_sql = "NULL" if not sandbox else f"'{sandbox}'"
    vnc_url = row.get("vnc_url")
    vnc_sql = "NULL" if not vnc_url else f"'{vnc_url}'"
    port = row.get("vnc_port")
    port_sql = "NULL" if port in (None, "") else str(int(port))
    psql(
        "update desktop set "
        f"sandbox_id={sandbox_sql}, status='{row['status']}', "
        f"image_version='{row['image_version']}', vnc_url={vnc_sql}, "
        f"vnc_port={port_sql}, updated_at=now() "
        f"where id='{row['id']}';"
    )


def rollback(desktop_id: str, backup_dir: Path) -> dict:
    state = read_state(backup_dir, desktop_id)
    row_path = backup_dir / desktop_id / "row.json"
    if not row_path.exists():
        raise SystemExit(f"no backup row for {desktop_id}")
    row = json.loads(row_path.read_text())
    sandbox = state.get("sandboxId") or row.get("sandbox_id")
    if sandbox:
        try:
            msb(["stop", sandbox])
        except RuntimeError:
            pass
        try:
            msb(["remove", "-f", sandbox])
        except RuntimeError:
            pass
    restore_row(row)
    state["phase"] = "rolled-back"
    write_state(backup_dir, desktop_id, state)
    return {"desktopId": desktop_id, "result": "rolled-back"}


def migrate_one(row: dict, backup_dir: Path, legacy_home: Path) -> dict:
    desktop_id = row["id"]
    state = read_state(backup_dir, desktop_id)
    if state.get("phase") == "verified":
        return {"desktopId": desktop_id, "result": "skipped", "reason": "already verified"}

    report = {"desktopId": desktop_id, "result": "fail"}
    session_id = None
    mountpoint = backup_dir / desktop_id / "mnt"
    home_mount = backup_dir / desktop_id / "home-mnt"
    work_upper = backup_dir / desktop_id / "upper.work.ext4"
    work_home = backup_dir / desktop_id / "home.work.disk.raw"
    try:
        if next_phase(state.get("phase"), "backed-up"):
            backup = backup_desktop(row, backup_dir, legacy_home)
            state.update(backup)
            state["phase"] = "backed-up"
            write_state(backup_dir, desktop_id, state)
        if state.get("missing"):
            report["reason"] = "legacy disk missing"
            return report

        archive = backup_dir / desktop_id / "home.tar.gz"
        if state.get("empty"):
            state["hashes"] = {}
            state["journalRecovered"] = []
            state["phase"] = "extracted"
            write_state(backup_dir, desktop_id, state)
        elif next_phase(state.get("phase"), "extracted"):
            recovered = []
            home_disk = Path(state["homeDisk"]) if state.get("homeDisk") else None
            overlay_root = backup_dir / desktop_id / "empty-overlay"
            try:
                if state.get("source"):
                    disk = Path(state["source"]) / "upper.ext4"
                    if not disk.exists():
                        report["reason"] = "legacy upper disk missing"
                        return report
                    upper_info = recover_disk_copy(
                        disk,
                        backup_dir / desktop_id / "legacy-upper.ext4",
                        work_upper,
                    )
                    if upper_info["journalRecovered"]:
                        recovered.append("upper")
                    mount_disk(work_upper, mountpoint)
                    overlay_root = mountpoint / "upper"
                else:
                    overlay_root.mkdir(parents=True, exist_ok=True)
                if home_disk and home_disk.exists():
                    home_info = recover_disk_copy(
                        home_disk,
                        backup_dir / desktop_id / "legacy-home.disk.raw",
                        work_home,
                    )
                    if home_info["journalRecovered"]:
                        recovered.append("home")
                    mount_disk(work_home, home_mount)
                    agent_root = home_mount
                else:
                    agent_root = overlay_root / "home" / "agent"
                hashes = pack_home_trees(agent_root, overlay_root, archive)
                if home_disk and home_disk.exists():
                    packed_agent = [
                        name for name in hashes if not name.startswith("from-root/")
                    ]
                    if collect_tree(agent_root) and not packed_agent:
                        raise RuntimeError("named home volume packed no files")
                    if not hashes:
                        raise RuntimeError("named home volume packed no files")
            finally:
                umount(home_mount)
                umount(mountpoint)
                work_upper.unlink(missing_ok=True)
                work_home.unlink(missing_ok=True)
            state["hashes"] = hashes
            state["journalRecovered"] = recovered
            state["phase"] = "extracted"
            write_state(backup_dir, desktop_id, state)

        session_id, cookie = owner_session(row["user_id"])
        if next_phase(state.get("phase"), "started"):
            status, body = request("POST", "/api/desktop/start", cookie, timeout=180)
            if status != 200:
                raise RuntimeError(f"start failed {status}: {body[:300]!r}")
            running = wait_running(cookie)
            state["sandboxId"] = running.get("sandboxId") or row.get("sandbox_id")
            state["phase"] = "started"
            write_state(backup_dir, desktop_id, state)

        sandbox_id = state.get("sandboxId") or row.get("sandbox_id")
        if not sandbox_id:
            raise RuntimeError("sandbox id missing after start")

        if next_phase(state.get("phase"), "imported"):
            if archive.exists():
                import_archive(sandbox_id, archive)
            state["phase"] = "imported"
            write_state(backup_dir, desktop_id, state)

        hashes = state.get("hashes") or {}
        sample = verify_sample(hashes)
        observed = guest_hashes(sandbox_id, sample)
        mismatched = [
            name for name in sample if observed.get(name) != hashes.get(name)
        ]
        vnc_status, _ = request(
            "GET", f"/api/desktop/vnc/{desktop_id}/vnc.html", cookie, timeout=30
        )
        request("POST", "/api/desktop/pause", cookie, timeout=60)
        if vnc_status != 200 or mismatched:
            raise RuntimeError(
                f"verify failed vnc={vnc_status} mismatched={mismatched}"
            )
        psql(
            "update desktop set image_version='3', updated_at=now() "
            f"where id='{desktop_id}';"
        )
        state["phase"] = "verified"
        state["vnc"] = vnc_status
        write_state(backup_dir, desktop_id, state)
        report.update(
            {
                "result": "pass",
                "vnc": vnc_status,
                "filesChecked": len(sample),
                "sandboxId": sandbox_id,
                "journalRecovered": state.get("journalRecovered") or [],
            }
        )
        return report
    except Exception as error:
        report["reason"] = str(error)
        try:
            rollback(desktop_id, backup_dir)
            report["rollback"] = "ok"
        except Exception as rollback_error:
            report["rollback"] = str(rollback_error)
        return report
    finally:
        if session_id:
            drop_session(session_id)
        umount(home_mount)
        umount(mountpoint)
        work_upper.unlink(missing_ok=True)
        work_home.unlink(missing_ok=True)


def list_desktops() -> list[dict]:
    raw = psql(
        "select json_agg(row_to_json(t)) from ("
        "select id, user_id, sandbox_id, status, image_version, vnc_url, vnc_port "
        "from desktop order by created_at) t;"
    ).strip()
    if not raw or raw == "":
        return []
    return json.loads(raw) or []


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--desktop")
    parser.add_argument("--rollback")
    args = parser.parse_args()
    backup_dir = Path(required("BACKUP_DIR"))
    backup_dir.mkdir(parents=True, exist_ok=True)
    os.chmod(backup_dir, 0o700)
    if args.rollback:
        print(json.dumps(rollback(args.rollback, backup_dir)))
        return
    legacy_home = Path(required("LEGACY_MSB_HOME"))
    rows = list_desktops()
    if args.desktop:
        rows = [row for row in rows if row["id"] == args.desktop]
    results = [migrate_one(row, backup_dir, legacy_home) for row in rows]
    print(json.dumps(results, indent=2))
    if any(item["result"] == "fail" for item in results):
        raise SystemExit(1)


if __name__ == "__main__":
    main()
