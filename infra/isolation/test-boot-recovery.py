#!/usr/bin/env python3
"""Unit tests for previous-boot runtime recovery."""

from __future__ import annotations

import hashlib
import json
import os
import socket
import sqlite3
import stat
import sys
import tempfile
import unittest
from pathlib import Path

import importlib.machinery
import importlib.util

HELPER = Path(__file__).with_name("kompyutah-boot-recovery")
LOADER = importlib.machinery.SourceFileLoader("boot_recovery", str(HELPER))
SPEC = importlib.util.spec_from_loader(LOADER.name, LOADER)
assert SPEC is not None
recovery = importlib.util.module_from_spec(SPEC)
sys.modules[LOADER.name] = recovery
LOADER.exec_module(recovery)

PREVIOUS_BOOT = "11111111-1111-1111-1111-111111111111"
CURRENT_BOOT = "22222222-2222-2222-2222-222222222222"
RUNTIME_BOOT = bytes(range(16))
SANDBOX = "desk-recovery"
DISK_MARKER = b"root-disk-bytes-must-not-change"


def encode_record(record: dict) -> bytes:
    return b"MSBHOST1" + json.dumps(record, separators=(",", ":")).encode("utf-8")


class Fixture:
    def __init__(self) -> None:
        self.temp = tempfile.TemporaryDirectory()
        self.home = Path(self.temp.name)
        self.home.chmod(0o700)
        (self.home / "db").mkdir(mode=0o700)
        (self.home / "run" / "sandboxes").mkdir(parents=True, mode=0o700)
        (self.home / "run" / "jail-roots").mkdir(parents=True, mode=0o700)
        (self.home / "sandboxes").mkdir(mode=0o700)
        (self.home / "volumes").mkdir(mode=0o700)
        disk = self.home / "sandboxes" / "root.ext4"
        disk.write_bytes(DISK_MARKER)
        volume = self.home / "volumes" / "home.ext4"
        volume.write_bytes(b"home-volume-bytes")
        self.listeners: list[socket.socket] = []
        self.db = self.home / "db" / "msb.db"
        self._init_db()

    def close(self) -> None:
        for listener in self.listeners:
            listener.close()
        self.temp.cleanup()

    def _init_db(self) -> None:
        connection = sqlite3.connect(self.db)
        connection.executescript(
            """
            CREATE TABLE "run" (
              "id" integer NOT NULL PRIMARY KEY AUTOINCREMENT,
              "sandbox_id" integer NOT NULL,
              "pid" integer,
              "status" text NOT NULL,
              "exit_code" integer,
              "exit_signal" integer,
              "termination_reason" text,
              "termination_detail" text,
              "signals_sent" text,
              "started_at" datetime_text,
              "terminated_at" datetime_text,
              FOREIGN KEY ("sandbox_id") REFERENCES "sandbox" ("id") ON DELETE CASCADE
            );
            CREATE TABLE supervisor_run (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              run_id INTEGER UNIQUE REFERENCES run(id) ON DELETE CASCADE,
              sandbox_lineage_id BLOB NOT NULL,
              control_mode TEXT NOT NULL CHECK (control_mode IN ('direct', 'supervised')),
              runtime_boot_id BLOB NOT NULL UNIQUE,
              launch_attempt_id BLOB UNIQUE,
              observed_lifecycle TEXT NOT NULL,
              active_config_generation BIGINT,
              runtime_revision BIGINT,
              ownership_epoch BIGINT,
              last_control_event_revision BIGINT,
              process_identity BLOB,
              agent_endpoint TEXT NOT NULL,
              launch_plan_digest BLOB,
              jail_plan_digest BLOB,
              runtime_bundle_digest BLOB,
              created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
              activated_at DATETIME,
              terminal_at DATETIME,
              terminal_disposition TEXT,
              jail_limits_applied BLOB,
              jail_binding_names TEXT,
              jail_binding_generation INTEGER NOT NULL DEFAULT 0
            );
            """
        )
        connection.commit()
        connection.close()

    def insert_catalog_run(
        self,
        connection: sqlite3.Connection,
        run_id: int,
        sandbox_id: int,
        status: str,
    ) -> None:
        connection.execute(
            "INSERT INTO run (id, sandbox_id, status) VALUES (?, ?, ?)",
            (run_id, sandbox_id, status),
        )

    def insert_supervisor_run(
        self,
        connection: sqlite3.Connection,
        *,
        run_id: int | None,
        record: dict | bytes,
        runtime_boot: bytes,
        agent_endpoint: str,
        terminal: bool,
    ) -> None:
        blob = record if isinstance(record, bytes) else encode_record(record)
        connection.execute(
            """
            INSERT INTO supervisor_run (
              run_id, sandbox_lineage_id, control_mode, runtime_boot_id,
              observed_lifecycle, process_identity, agent_endpoint, terminal_at
            ) VALUES (?, ?, 'supervised', ?, ?, ?, ?, ?)
            """,
            (
                run_id,
                bytes([1] * 16),
                runtime_boot,
                "terminated" if terminal else "running",
                blob,
                agent_endpoint,
                "2026-01-01 00:00:00" if terminal else None,
            ),
        )

    def socket_dir(self) -> Path:
        digest = hashlib.sha256(SANDBOX.encode()).hexdigest()[:24]
        path = self.home / "run" / "sandboxes" / digest
        path.mkdir(mode=0o700, exist_ok=True)
        return path

    def bind_socket(self, path: Path) -> os.stat_result:
        listener = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        listener.bind(str(path))
        self.listeners.append(listener)
        return path.lstat()

    def add_run(
        self,
        run_id: int = 1,
        sandbox_id: int = 7,
        host_boot: str = PREVIOUS_BOOT,
        status: str = "Running",
        saved_dev: int | None = None,
        include_sockets: bool = True,
        include_staging: bool = True,
        process: bool = True,
        extra_record: dict | None = None,
        newer_run: bool = False,
    ) -> dict:
        sockets = {}
        if include_sockets:
            directory = self.socket_dir()
            sockets["agent"] = self.bind_socket(directory / "agent.sock")
            sockets["control"] = self.bind_socket(directory / "control.sock")
        staging_info = None
        broker_info = None
        runtime_hex = RUNTIME_BOOT.hex()
        if include_staging:
            staging = self.home / "run" / "jail-roots" / runtime_hex
            broker = self.home / "run" / "jail-roots" / f"{runtime_hex}-broker"
            staging.mkdir(mode=0o700)
            broker.mkdir(mode=0o700)
            staging_info = staging.lstat()
            broker_info = broker.lstat()
        device = saved_dev
        record = {
            "run_id": run_id,
            "sandbox_id": sandbox_id,
            "sandbox_name": SANDBOX,
            "lineage": [1] * 16,
            "boot": list(RUNTIME_BOOT),
            "launcher": {"pid": 11, "host_boot": host_boot, "start_ticks": 1},
            "process": (
                {"pid": 12, "host_boot": host_boot, "start_ticks": 2} if process else None
            ),
            "run_dir": str(self.home / "run"),
            "runtime_dir": str(self.home / "run" / "runtime"),
            "agent_endpoint": str(self.socket_dir() / "agent.sock"),
            "endpoints": None,
            "jail": None,
        }
        if include_sockets:
            agent_dev = sockets["agent"].st_dev if device is None else device
            control_dev = sockets["control"].st_dev if device is None else device
            record["endpoints"] = [
                [agent_dev, sockets["agent"].st_ino],
                [control_dev, sockets["control"].st_ino],
            ]
        if include_staging and staging_info is not None and broker_info is not None:
            staging_dev = staging_info.st_dev if device is None else device
            broker_dev = broker_info.st_dev if device is None else device
            record["jail"] = {
                "plan_digest": [1] * 32,
                "bundle_digest": [2] * 32,
                "runtime_policy_digest": [3] * 32,
                "bootstrap_policy_digest": [4] * 32,
                "cgroup_path": "/sys/fs/cgroup/example",
                "cgroup_dev": 1,
                "cgroup_ino": 1,
                "staging_path": str(self.home / "run" / "jail-roots" / runtime_hex),
                "staging_dev": staging_dev,
                "staging_ino": staging_info.st_ino,
                "broker_staging": [
                    str(self.home / "run" / "jail-roots" / f"{runtime_hex}-broker"),
                    broker_dev,
                    broker_info.st_ino,
                ],
            }
        if extra_record:
            record.update(extra_record)
        connection = sqlite3.connect(self.db)
        self.insert_catalog_run(connection, run_id, sandbox_id, status)
        self.insert_supervisor_run(
            connection,
            run_id=run_id,
            record=record,
            runtime_boot=RUNTIME_BOOT,
            agent_endpoint=str(self.socket_dir() / "agent.sock"),
            terminal=status != "Running",
        )
        if newer_run:
            self.insert_catalog_run(connection, run_id + 1, sandbox_id, "Running")
        connection.commit()
        connection.close()
        return record

    def recover(self, boot_id: str = CURRENT_BOOT, **kwargs):
        return recovery.recover(
            self.home, boot_id=boot_id, require_mount=False, **kwargs
        )

    def release_sockets(self) -> None:
        for listener in self.listeners:
            listener.close()
        self.listeners.clear()

    def db_bytes(self) -> bytes:
        return self.db.read_bytes()

    def disk_bytes(self) -> bytes:
        return (self.home / "sandboxes" / "root.ext4").read_bytes()

    def volume_bytes(self) -> bytes:
        return (self.home / "volumes" / "home.ext4").read_bytes()


class BootRecoveryTests(unittest.TestCase):
    def setUp(self) -> None:
        self.fx = Fixture()

    def tearDown(self) -> None:
        self.fx.close()

    def active_socket(self, name: str) -> Path:
        return self.fx.socket_dir() / name

    def staging(self) -> Path:
        return self.fx.home / "run" / "jail-roots" / RUNTIME_BOOT.hex()

    def broker(self) -> Path:
        return self.fx.home / "run" / "jail-roots" / f"{RUNTIME_BOOT.hex()}-broker"

    def quarantine(self, run_id: int = 1) -> Path:
        return self.fx.home / "run" / "boot-recovery" / CURRENT_BOOT / str(run_id)

    def test_previous_boot_changed_device_quarantines_sockets_and_staging(self) -> None:
        self.fx.add_run(saved_dev=1)
        self.fx.release_sockets()
        before_db = self.fx.db_bytes()
        summary = self.fx.recover()
        self.assertEqual(summary["moved"], 4)
        self.assertFalse(self.active_socket("agent.sock").exists())
        self.assertFalse(self.active_socket("control.sock").exists())
        self.assertFalse(self.staging().exists())
        self.assertFalse(self.broker().exists())
        quarantined = self.quarantine()
        self.assertTrue((quarantined / "agent.sock").exists())
        self.assertTrue((quarantined / "control.sock").exists())
        self.assertTrue((quarantined / RUNTIME_BOOT.hex()).is_dir())
        self.assertTrue((quarantined / f"{RUNTIME_BOOT.hex()}-broker").is_dir())
        self.assertEqual(self.fx.db_bytes(), before_db)
        self.assertEqual(self.fx.disk_bytes(), DISK_MARKER)
        self.assertEqual(self.fx.volume_bytes(), b"home-volume-bytes")

    def test_changed_boot_id_is_required_before_any_move(self) -> None:
        self.fx.add_run(host_boot=CURRENT_BOOT, saved_dev=1)
        summary = self.fx.recover(boot_id=CURRENT_BOOT)
        self.assertEqual(summary["moved"], 0)
        self.assertTrue(self.active_socket("agent.sock").exists())
        self.assertTrue(self.staging().exists())

    def test_same_boot_leaves_running_vm_untouched(self) -> None:
        self.fx.add_run(host_boot=CURRENT_BOOT, saved_dev=None)
        summary = self.fx.recover(boot_id=CURRENT_BOOT)
        self.assertEqual(summary["moved"], 0)
        self.assertTrue(stat.S_ISSOCK(self.active_socket("agent.sock").lstat().st_mode))
        self.assertTrue(self.staging().is_dir())

    def test_previous_boot_same_device_leaves_cleanup_to_microsandbox(self) -> None:
        self.fx.add_run(saved_dev=None)
        self.fx.release_sockets()
        summary = self.fx.recover()
        self.assertEqual(summary["moved"], 0)
        self.assertTrue(self.active_socket("agent.sock").exists())
        self.assertTrue(self.staging().exists())

    def test_terminated_run_with_leftover_staging_is_quarantined(self) -> None:
        self.fx.add_run(
            status="Terminated",
            saved_dev=1,
            include_sockets=False,
            include_staging=True,
        )
        summary = self.fx.recover()
        self.assertEqual(summary["moved"], 2)
        self.assertFalse(self.staging().exists())
        self.assertFalse(self.broker().exists())
        self.assertTrue((self.quarantine() / RUNTIME_BOOT.hex()).is_dir())

    def test_unmounted_pool_is_rejected(self) -> None:
        self.fx.add_run(saved_dev=1)
        self.fx.release_sockets()
        with self.assertRaises(recovery.RecoveryError):
            recovery.recover(self.fx.home, boot_id=CURRENT_BOOT, require_mount=True)
        self.assertTrue(self.active_socket("agent.sock").exists())

    def test_inode_mismatch_leaves_run_alone(self) -> None:
        record = self.fx.add_run(saved_dev=1)
        self.fx.release_sockets()
        record["endpoints"][0][1] += 1
        connection = sqlite3.connect(self.fx.db)
        connection.execute(
            "UPDATE supervisor_run SET process_identity = ? WHERE run_id = 1",
            (encode_record(record),),
        )
        connection.commit()
        connection.close()
        summary = self.fx.recover()
        self.assertEqual(summary["blocked"], 1)
        self.assertTrue(self.active_socket("agent.sock").exists())
        self.assertTrue(self.staging().exists())

    def test_symlink_endpoint_is_rejected(self) -> None:
        self.fx.add_run(saved_dev=1)
        self.fx.release_sockets()
        agent = self.active_socket("agent.sock")
        agent.unlink()
        agent.symlink_to(self.fx.home / "sandboxes" / "root.ext4")
        summary = self.fx.recover()
        self.assertEqual(summary["blocked"], 1)
        self.assertTrue(agent.is_symlink())
        self.assertEqual(self.fx.disk_bytes(), DISK_MARKER)

    def test_nonempty_staging_is_rejected(self) -> None:
        self.fx.add_run(saved_dev=1)
        self.fx.release_sockets()
        (self.staging() / "unexpected").write_text("nope", encoding="utf-8")
        summary = self.fx.recover()
        self.assertEqual(summary["blocked"], 1)
        self.assertTrue(self.staging().exists())
        self.assertTrue(self.active_socket("agent.sock").exists())

    def test_unexpected_socket_path_is_rejected(self) -> None:
        self.fx.add_run(
            saved_dev=1,
            extra_record={"agent_endpoint": str(self.fx.home / "run" / "agent.sock")},
        )
        self.fx.release_sockets()
        summary = self.fx.recover()
        self.assertEqual(summary["blocked"], 1)
        self.assertTrue(self.active_socket("agent.sock").exists())

    def test_group_writable_staging_is_rejected(self) -> None:
        self.fx.add_run(saved_dev=1)
        self.fx.release_sockets()
        self.staging().chmod(0o770)
        summary = self.fx.recover()
        self.assertEqual(summary["blocked"], 1)
        self.assertTrue(self.staging().exists())

    def test_live_socket_is_rejected(self) -> None:
        self.fx.add_run(saved_dev=1)
        summary = self.fx.recover()
        # Fixture listeners keep the sockets live in /proc/net/unix.
        self.assertEqual(summary["blocked"], 1)
        self.assertEqual(summary["moved"], 0)
        self.assertTrue(self.active_socket("agent.sock").exists())

    def test_newer_run_skips_old_artifacts(self) -> None:
        self.fx.add_run(saved_dev=1, newer_run=True)
        for listener in self.fx.listeners:
            listener.close()
        self.fx.listeners.clear()
        summary = self.fx.recover()
        self.assertEqual(summary["moved"], 0)
        self.assertTrue(self.active_socket("agent.sock").exists())

    def test_malformed_record_is_left_alone(self) -> None:
        self.fx.add_run(saved_dev=1)
        connection = sqlite3.connect(self.fx.db)
        connection.execute(
            "UPDATE supervisor_run SET process_identity = ? WHERE run_id = 1",
            (b"MSBHOST1{not-json",),
        )
        connection.commit()
        connection.close()
        for listener in self.fx.listeners:
            listener.close()
        self.fx.listeners.clear()
        summary = self.fx.recover()
        self.assertEqual(summary["blocked"], 1)
        self.assertTrue(self.active_socket("agent.sock").exists())

    def test_unknown_record_magic_is_ignored(self) -> None:
        connection = sqlite3.connect(self.fx.db)
        self.fx.insert_catalog_run(connection, 1, 7, "Running")
        self.fx.insert_supervisor_run(
            connection,
            run_id=1,
            record=b"XXXXXXXX{}",
            runtime_boot=RUNTIME_BOOT,
            agent_endpoint=str(self.fx.socket_dir() / "agent.sock"),
            terminal=False,
        )
        connection.commit()
        connection.close()
        summary = self.fx.recover()
        self.assertEqual(summary["runs"], 0)
        self.assertEqual(summary["moved"], 0)

    def test_interrupt_then_rerun_is_idempotent(self) -> None:
        self.fx.add_run(saved_dev=1)
        for listener in self.fx.listeners:
            listener.close()
        self.fx.listeners.clear()
        with self.assertRaises(recovery.RecoveryError):
            self.fx.recover(interrupt_after=1, interrupt_run=1)
        self.assertTrue((self.quarantine() / "manifest.json").exists())
        summary = self.fx.recover()
        self.assertGreaterEqual(summary["moved"], 1)
        self.assertFalse(self.active_socket("agent.sock").exists())
        self.assertFalse(self.staging().exists())
        again = self.fx.recover()
        self.assertEqual(again["moved"], 0)
        self.assertEqual(self.fx.disk_bytes(), DISK_MARKER)

    def test_second_boot_keeps_earlier_quarantine(self) -> None:
        self.fx.add_run(saved_dev=1)
        for listener in self.fx.listeners:
            listener.close()
        self.fx.listeners.clear()
        self.fx.recover()
        first = self.quarantine()
        self.assertTrue((first / "agent.sock").exists())
        later_boot = "33333333-3333-3333-3333-333333333333"
        summary = self.fx.recover(boot_id=later_boot)
        self.assertEqual(summary["moved"], 0)
        self.assertTrue((first / "agent.sock").exists())

    def test_one_blocked_run_does_not_stop_another(self) -> None:
        self.fx.add_run(run_id=1, sandbox_id=7, saved_dev=1)
        other = "desk-other"
        digest = hashlib.sha256(other.encode()).hexdigest()[:24]
        directory = self.fx.home / "run" / "sandboxes" / digest
        directory.mkdir(mode=0o700)
        agent = directory / "agent.sock"
        control = directory / "control.sock"
        agent_info = self.fx.bind_socket(agent)
        control_info = self.fx.bind_socket(control)
        runtime_boot = bytes([9] * 16)
        staging = self.fx.home / "run" / "jail-roots" / runtime_boot.hex()
        broker = self.fx.home / "run" / "jail-roots" / f"{runtime_boot.hex()}-broker"
        staging.mkdir(mode=0o700)
        broker.mkdir(mode=0o700)
        record = {
            "run_id": 2,
            "sandbox_id": 8,
            "sandbox_name": other,
            "lineage": [2] * 16,
            "boot": list(runtime_boot),
            "launcher": {"pid": 21, "host_boot": PREVIOUS_BOOT, "start_ticks": 1},
            "process": {"pid": 22, "host_boot": PREVIOUS_BOOT, "start_ticks": 2},
            "run_dir": str(self.fx.home / "run"),
            "runtime_dir": str(self.fx.home / "run" / "runtime"),
            "agent_endpoint": str(agent),
            "endpoints": [
                [1, agent_info.st_ino],
                [1, control_info.st_ino],
            ],
            "jail": {
                "plan_digest": [1] * 32,
                "bundle_digest": [2] * 32,
                "runtime_policy_digest": [3] * 32,
                "bootstrap_policy_digest": [4] * 32,
                "cgroup_path": "/sys/fs/cgroup/example",
                "cgroup_dev": 1,
                "cgroup_ino": 1,
                "staging_path": str(staging),
                "staging_dev": 1,
                "staging_ino": staging.lstat().st_ino,
                "broker_staging": [str(broker), 1, broker.lstat().st_ino],
            },
        }
        connection = sqlite3.connect(self.fx.db)
        self.fx.insert_catalog_run(connection, 2, 8, "Running")
        self.fx.insert_supervisor_run(
            connection,
            run_id=2,
            record=record,
            runtime_boot=runtime_boot,
            agent_endpoint=str(agent),
            terminal=False,
        )
        connection.commit()
        connection.close()
        (self.staging() / "unexpected").write_text("block-first", encoding="utf-8")
        for listener in list(self.fx.listeners):
            listener.close()
        self.fx.listeners.clear()
        summary = self.fx.recover()
        self.assertEqual(summary["blocked"], 1)
        self.assertGreaterEqual(summary["moved"], 4)
        self.assertTrue(self.active_socket("agent.sock").exists())
        self.assertFalse(agent.exists())
        self.assertTrue((self.quarantine(2) / "agent.sock").exists())

    def test_missing_database_does_nothing(self) -> None:
        self.fx.db.unlink()
        summary = self.fx.recover()
        self.assertEqual(summary["moved"], 0)
        self.assertEqual(self.fx.disk_bytes(), DISK_MARKER)

    def test_detached_null_run_id_does_not_disable_recovery(self) -> None:
        self.fx.add_run(run_id=2, sandbox_id=8, saved_dev=1)
        self.fx.release_sockets()
        detached = {
            "run_id": 1,
            "sandbox_id": 7,
            "sandbox_name": "desk-detached",
            "lineage": [3] * 16,
            "boot": list(bytes([4] * 16)),
            "launcher": {"pid": 31, "host_boot": PREVIOUS_BOOT, "start_ticks": 1},
            "process": {"pid": 32, "host_boot": PREVIOUS_BOOT, "start_ticks": 2},
            "run_dir": str(self.fx.home / "run"),
            "runtime_dir": str(self.fx.home / "run" / "runtime"),
            "agent_endpoint": str(
                self.fx.home
                / "run"
                / "sandboxes"
                / hashlib.sha256(b"desk-detached").hexdigest()[:24]
                / "agent.sock"
            ),
            "endpoints": None,
            "jail": None,
        }
        connection = sqlite3.connect(self.fx.db)
        self.fx.insert_supervisor_run(
            connection,
            run_id=None,
            record=detached,
            runtime_boot=bytes([4] * 16),
            agent_endpoint=detached["agent_endpoint"],
            terminal=True,
        )
        connection.commit()
        connection.close()
        summary = self.fx.recover()
        self.assertEqual(summary["moved"], 4)
        self.assertFalse(self.active_socket("agent.sock").exists())
        self.assertTrue((self.quarantine(2) / "agent.sock").exists())
        self.assertEqual(self.fx.disk_bytes(), DISK_MARKER)

    def test_unparseable_detached_row_does_not_block_other_runs(self) -> None:
        self.fx.add_run(run_id=2, sandbox_id=8, saved_dev=1)
        self.fx.release_sockets()
        leftover = self.fx.home / "run" / "jail-roots" / ("ab" * 16)
        leftover.mkdir(mode=0o700)
        connection = sqlite3.connect(self.fx.db)
        self.fx.insert_supervisor_run(
            connection,
            run_id=None,
            record=b"MSBHOST1{not-json",
            runtime_boot=bytes([5] * 16),
            agent_endpoint=str(self.fx.home / "run" / "detached.sock"),
            terminal=True,
        )
        connection.commit()
        connection.close()
        summary = self.fx.recover()
        self.assertEqual(summary["blocked"], 1)
        self.assertEqual(summary["moved"], 4)
        self.assertTrue(leftover.is_dir())
        self.assertTrue((self.quarantine(2) / "agent.sock").exists())

    def test_helper_main_never_raises_when_home_is_missing(self) -> None:
        previous = os.environ.get("MSB_HOME")
        os.environ["MSB_HOME"] = str(self.fx.home / "missing")
        try:
            self.assertEqual(recovery.main(), 0)
        finally:
            if previous is None:
                os.environ.pop("MSB_HOME", None)
            else:
                os.environ["MSB_HOME"] = previous


if __name__ == "__main__":
    unittest.main()
