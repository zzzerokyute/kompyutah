#!/usr/bin/env python3
import hashlib
import importlib.util
import os
import tarfile
import tempfile
import unittest
from pathlib import Path

SPEC = importlib.util.spec_from_file_location(
    "migrate_jailed_desktops",
    Path(__file__).with_name("migrate-jailed-desktops.py"),
)
mod = importlib.util.module_from_spec(SPEC)
assert SPEC.loader is not None
SPEC.loader.exec_module(mod)


class MigrationHelpersTest(unittest.TestCase):
    def test_next_phase_resumes_and_skips_verified(self):
        self.assertTrue(mod.next_phase(None, "backed-up"))
        self.assertFalse(mod.next_phase("extracted", "backed-up"))
        self.assertTrue(mod.next_phase("extracted", "started"))
        self.assertFalse(mod.next_phase("verified", "imported"))
        self.assertTrue(mod.next_phase("rolled-back", "backed-up"))

    def test_pack_legacy_home_keeps_user_files_and_skips_cache(self):
        with tempfile.TemporaryDirectory() as tmp:
            upper = Path(tmp) / "upper"
            (upper / "root" / "notes").mkdir(parents=True)
            (upper / "root" / "notes" / "todo.txt").write_text("keep-me")
            (upper / "root" / ".cache").mkdir()
            (upper / "root" / ".cache" / "skip").write_text("nope")
            (upper / "home" / "agent").mkdir(parents=True)
            (upper / "home" / "agent" / "marker").write_text("agent-file")
            archive = Path(tmp) / "home.tar.gz"
            hashes = mod.pack_legacy_home(upper, archive)
            self.assertEqual(
                hashes["notes/todo.txt"],
                hashlib.sha256(b"keep-me").hexdigest(),
            )
            self.assertEqual(
                hashes["marker"],
                hashlib.sha256(b"agent-file").hexdigest(),
            )
            with tarfile.open(archive, "r:gz") as tar:
                names = set(tar.getnames())
            self.assertIn("notes/todo.txt", names)
            self.assertIn("marker", names)
            self.assertNotIn(".cache/skip", names)

    def test_state_round_trip(self):
        with tempfile.TemporaryDirectory() as tmp:
            backup = Path(tmp)
            mod.write_state(backup, "desk-1", {"phase": "extracted"})
            self.assertEqual(mod.read_state(backup, "desk-1")["phase"], "extracted")

    def test_pack_named_home_volume_root(self):
        with tempfile.TemporaryDirectory() as tmp:
            home = Path(tmp) / "home"
            overlay = Path(tmp) / "upper"
            (home / "notes").mkdir(parents=True)
            (home / "notes" / "todo.txt").write_text("from-volume")
            (home / ".cache").mkdir()
            (home / ".cache" / "skip").write_text("nope")
            (overlay / "root").mkdir(parents=True)
            (overlay / "root" / "from-root.txt").write_text("root-file")
            archive = Path(tmp) / "home.tar.gz"
            hashes = mod.pack_home_trees(home, overlay, archive)
            self.assertEqual(
                hashes["notes/todo.txt"],
                hashlib.sha256(b"from-volume").hexdigest(),
            )
            self.assertEqual(
                hashes["from-root.txt"],
                hashlib.sha256(b"root-file").hexdigest(),
            )
            with tarfile.open(archive, "r:gz") as tar:
                names = set(tar.getnames())
            self.assertIn("notes/todo.txt", names)
            self.assertNotIn(".cache/skip", names)

    def test_named_home_disk_finds_desktop_volume_when_sandbox_renamed(self):
        with tempfile.TemporaryDirectory() as tmp:
            legacy = Path(tmp)
            desktop_id = "d4b763d8-6ace-4cb6-bd81-7244ad54976d"
            volume = legacy / "volumes" / f"home-desk-{desktop_id}"
            volume.mkdir(parents=True)
            disk = volume / "disk.raw"
            disk.write_bytes(b"home")
            found = mod.named_home_disk(
                legacy, "desk-vkrvtomxlj7wrfgibb5haaicuefdzrpe", desktop_id
            )
            self.assertEqual(found, disk)

    def test_verify_sample_skips_live_chromium_databases(self):
        hashes = {
            ".config/chromium/Default/Account Web Data": "a",
            ".config/Social Browser/LicensingV2/state-anchor-v2.json": "b",
            "notes/todo.txt": "c",
            "workspace/readme.md": "d",
        }
        self.assertEqual(
            mod.verify_sample(hashes),
            ["notes/todo.txt", "workspace/readme.md"],
        )

    def test_web_auth_secret_prefers_vault_when_configured(self):
        original_env = mod.web_container_env
        original_vault = mod.vault_secret_map
        try:
            mod.web_container_env = lambda: {
                "VAULT_ADDR": "http://vault.example:8200",
                "BETTER_AUTH_SECRET": "container-secret",
            }
            mod.vault_secret_map = lambda: {"BETTER_AUTH_SECRET": "vault-secret"}
            self.assertEqual(mod.web_auth_secret(), "vault-secret")
            mod.web_container_env = lambda: {"BETTER_AUTH_SECRET": "container-secret"}
            self.assertEqual(mod.web_auth_secret(), "container-secret")
        finally:
            mod.web_container_env = original_env
            mod.vault_secret_map = original_vault

    def test_copy_disk_keeps_original_bytes(self):
        with tempfile.TemporaryDirectory() as tmp:
            source = Path(tmp) / "disk.raw"
            dest = Path(tmp) / "copy.raw"
            source.write_bytes(b"legacy-home-bytes")
            digest = mod.copy_disk(source, dest)
            self.assertEqual(digest, hashlib.sha256(b"legacy-home-bytes").hexdigest())
            self.assertEqual(source.read_bytes(), b"legacy-home-bytes")
            self.assertEqual(dest.read_bytes(), b"legacy-home-bytes")


if __name__ == "__main__":
    unittest.main()
