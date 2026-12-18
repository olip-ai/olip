"""Build or check the exact OLIP 1.0 archive without extracting any user-supplied files."""
import argparse
import hashlib
import io
import json
from pathlib import Path
import subprocess
import zipfile

ROOT = Path(__file__).resolve().parents[1]


def archive(root=ROOT):
    # Use only the verified projection, never untrusted paths from an index on disk.
    result = subprocess.run(["node", "tools/verify-freeze.mjs", "--print-index"],
                            cwd=root, check=True, stdout=subprocess.PIPE)
    index_file = root / "releases/1.0.0/index.json"
    if index_file.is_symlink() or index_file.read_bytes().replace(b"\r\n", b"\n") != result.stdout:
        raise ValueError("Release index drift")
    index = json.loads(result.stdout)
    files = [("protocol/" + item["path"], item) for item in index["artifacts"]]
    files.extend((item["path"], item) for item in index["accompanying_files"])
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        for name, item in sorted(files):
            data = (root / name).read_bytes()
            if hashlib.sha256(data).hexdigest() != item["sha256"]:
                raise ValueError("Changed during build: " + name)
            info = zipfile.ZipInfo(name, date_time=(2026, 11, 11, 0, 0, 0))
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            z.writestr(info, data, compress_type=zipfile.ZIP_STORED)
    return buf.getvalue()


def verify(path, expected):
    # Exact equality also rejects duplicate names, unexpected entries and appended data.
    with path.open("rb") as src:
        if src.read(len(expected) + 1) != expected:
            raise ValueError("Archive differs from the reproducible release")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("operation", choices=("build", "check"))
    parser.add_argument("file", type=Path)
    args = parser.parse_args()
    payload = archive()
    if args.operation == "build":
        with args.file.open("xb") as dest:
            dest.write(payload)
    verify(args.file, payload)
    print(hashlib.sha256(payload).hexdigest(), args.file.name)
