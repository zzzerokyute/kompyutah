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


if __name__ == "__main__":
    unittest.main()
