"""Integrity regressions. Each mutation has an isolated, disposable copy."""
import io
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
import zipfile

from release_archive import ROOT, archive, verify

INDEX = "releases/1.0.0/index.json"
MANIFEST = "protocol/v2/compat/OLIP-1.0-SHA256SUMS.txt"
TARGET = "protocol/schemas/receipt.json"


class Freeze(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        index = json.loads((ROOT / INDEX).read_bytes())
        paths = [INDEX, "tools/verify-freeze.mjs", "README.md", "src/data/release.json",
                 "package.json", "protocol/package.json", "protocol/v2/package.json"]
        paths.extend("protocol/" + item["path"] for item in index["artifacts"])
        paths.extend(item["path"] for item in index["accompanying_files"])
        for name in paths:
            destination = self.root / name
            destination.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(ROOT / name, destination)

    def run_check(self, reason=None):
        result = subprocess.run(["node", "tools/verify-freeze.mjs"], cwd=self.root,
                                capture_output=True, text=True)
        if reason is None:
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn("45/45", result.stdout)
        else:
            self.assertNotEqual(result.returncode, 0)
            self.assertIn(reason, result.stderr)

    def change(self, name, old, new):
        p = self.root / name
        text = p.read_text()
        self.assertIn(old, text)
        p.write_text(text.replace(old, new, 1))

    def test_clean(self):
        self.run_check()

    def test_single_byte(self):
        p = self.root / TARGET
        p.write_bytes(b" " + p.read_bytes()[1:])
        self.run_check("Changed bytes")

    def test_renamed_or_missing(self):
        p = self.root / TARGET
        p.rename(p.with_suffix(".moved"))
        self.run_check("ENOENT")

    def test_duplicate_manifest_entry(self):
        p = self.root / MANIFEST
        lines = p.read_text().splitlines()
        lines[-1] = lines[-2]
        p.write_text("\n".join(lines) + "\n")
        self.run_check("Duplicate path")

    def test_path_traversal(self):
        self.change(MANIFEST, "schemas/receipt.json", "../receipt.json")
        self.run_check("Malformed manifest")

    def test_invalid_hash(self):
        self.change(MANIFEST, "6d91904d", "INVALID!")
        self.run_check("Malformed manifest")

    def test_pin(self):
        self.change(MANIFEST, "# Source", "# Altered source")
        self.run_check("Unreviewed freeze manifest")

    def test_symlinked_parent(self):
        p = self.root / "protocol/schemas"
        p.rename(self.root / "moved")
        p.symlink_to(self.root / "moved", target_is_directory=True)
        self.run_check("Symlink refused")

    def test_index(self):
        self.change(INDEX, '"frozen_file_count": 45', '"frozen_file_count": 44')
        self.run_check("Release index drift")

    def test_readme(self):
        self.change("README.md", "| **5.2.1**", "| **5.2.2**")
        self.run_check("README version drift")

    def test_package(self):
        self.change("protocol/package.json", '"0.2.0-draft"', '"0.2.1-draft"')
        self.run_check("Package metadata drift")

    def test_site(self):
        self.change("src/data/release.json", '"schemas_0_1": 16', '"schemas_0_1": 15')
        self.run_check("Count drift")

    def test_archive(self):
        expected = archive(self.root)
        self.assertEqual(expected, archive(self.root))
        with zipfile.ZipFile(io.BytesIO(expected)) as z:
            self.assertEqual(len(set(z.namelist())), 49)
            self.assertIsNone(z.testzip())
        path = self.root / "candidate.zip"
        path.write_bytes(expected)
        verify(path, expected)
        with zipfile.ZipFile(path, "a") as z:
            z.writestr("unexpected.txt", b"extra")
        with self.assertRaisesRegex(ValueError, "Archive differs"):
            verify(path, expected)

    def test_editor_credit_is_exact(self):
        folder = self.root / "scan"
        folder.mkdir()
        credit = next(line for line in (ROOT / 'README.md').read_text(encoding='utf-8').splitlines() if line.startswith('**Editor**'))
        for name, line, code in [("README.md", credit, 0), ("README.md", credit + " added", 1),
                                 ("copy.md", credit, 1)]:
            path = folder / name
            path.write_text(line)
            result = subprocess.run(["node", ROOT / "scripts/scan-publication.mjs", folder],
                                    capture_output=True, text=True)
            self.assertEqual(result.returncode, code, result.stdout)
            if code:
                self.assertIn("internal_name", result.stdout)
            path.unlink()


if __name__ == "__main__":
    unittest.main()
