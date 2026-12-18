"""Build local candidates without registry publication. Run from the repository root."""
import gzip
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tarfile
from urllib.parse import urljoin, urldefrag

root = Path(__file__).resolve().parents[1]
os.chdir(root)
out = root / "packages/out"
js, py = out / "node", out / "python"
lib = py / "olip_sdk"
engine = root / "sdk/validator/dist"
os.environ["SOURCE_DATE_EPOCH"] = "1797552000"
os.environ["TZ"] = "UTC"


def run(*args, cwd=root):
    subprocess.run(args, check=True, cwd=cwd)


def write(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf8")


def ts_type(schema, base):
    """Generate structural hints. All value-level conditions still require validation."""
    if "$ref" in schema:
        url, ptr = urldefrag(urljoin(base, schema["$ref"]))
        sub = docs[url]
        for k in ptr.split("/")[1:]:
            sub = sub[k]
        return ts_type(sub, url)
    for op in ["anyOf", "oneOf"]:
        if op in schema:
            return "(" + " | ".join(ts_type(s, base) for s in schema[op]) + ")"
    if "const" in schema:
        return json.dumps(schema["const"])
    if "enum" in schema:
        return "(" + " | ".join(map(json.dumps, schema["enum"])) + ")"
    t = schema.get("type")
    if isinstance(t, list):
        return "(" + " | ".join(ts_type({**schema, "type": k}, base) for k in t) + ")"
    if t == "array":
        return "Array<" + ts_type(schema.get("items", {}), base) + ">"
    if t == "object" or (t is None and ("properties" in schema or "required" in schema)):
        props = schema.get("properties", {})
        need = schema.get("required", [])
        keys = list(dict.fromkeys([*props, *need]))
        fields = [json.dumps(k) + ("" if k in need else "?") + ": " + ts_type(props.get(k, {}), base) for k in keys]
        if schema.get("additionalProperties") is not False:
            fields.append("[key:string]: unknown")
        return "{ " + "; ".join(fields) + " }"
    return {"string": "string", "integer": "number", "number": "number",
            "boolean": "boolean", "null": "null"}.get(t, "unknown")


run("npm", "run", "build:validator")
if out.exists():
    shutil.rmtree(out)
shutil.copytree("packages/sdk", js)
shutil.copytree("packages/python", py, ignore=shutil.ignore_patterns("__pycache__"))
for dest in (js, py):
    shutil.copy(engine / "NOTICE", dest)
    (dest / "licenses").mkdir()
    for f in engine.glob("*.txt"):
        shutil.copy(f, dest / "licenses")
    shutil.copy("packages/README.md", dest)
    shutil.copy("LICENSE.md", dest / "licenses")
    shutil.copy("THIRD_PARTY_NOTICES.md", dest / "licenses")
for ext in [".mjs", ".d.mts"]:
    shutil.copy(engine / ("olip-validator" + ext), js)
# Pin Python format checks to the JS release's regular expressions and include the MIT notices.
formats = Path("node_modules/ajv-formats/dist/formats.js").read_text()
assert json.loads(Path("node_modules/ajv-formats/package.json").read_text())["version"] == "3.0.1"
patterns = {k: re.search(expr, formats, re.M)[1] for k, expr in [
    ("uri", r"^const URI = /(.+)/i;"), ("email", r"^    email: /(.+)/i,")]}
docs, catalog, roots = {}, {}, {}
for f in json.loads(Path("releases/1.0.0/index.json").read_text())["artifacts"]:
    match = re.fullmatch(r"schemas(-0\.2)?/([a-z0-9-]+)\.json", f["path"])
    if not match:
        continue
    wire, name = ("0.2" if match[1] else "0.1"), match[2]
    raw = (Path("protocol") / f["path"]).read_bytes()
    if hashlib.sha256(raw).hexdigest() != f["sha256"]:
        raise ValueError("Schema integrity check failed")
    doc = json.loads(raw)
    docs[doc["$id"]] = doc
    key, filename = wire + "/" + name, wire + "-" + name + ".json"
    (lib / filename).write_bytes(raw)
    catalog[key] = {"file": filename, "sha256": f["sha256"]}
    if name != "common":
        roots[key] = doc
assert len(roots) == 20 and len(docs) == 21
write(lib / "catalog.json", {"schemas":catalog, "formats":patterns})
required = {k:v["required"] for k,v in roots.items()}
decl = "export const required = " + json.dumps(required, indent=2) + " as const;\n"
decl += "export interface Payloads {\n" + "".join(
    "  " + json.dumps(k) + ": " + ts_type(v, v["$id"]) + ";\n" for k,v in roots.items()) + "}\n"
(js/"catalog.ts").write_text(decl)
(js/"examples").mkdir()
for name, src in [("casebrief","07-casebrief"), ("preview","08-handoff-preview")]:
    payload = json.loads(Path("protocol/examples/"+src+".json").read_text())["example"]
    write(js/"examples"/(name+".json"), payload)
    write(lib/(name+".json"), payload)
run("tsc","--module","NodeNext","--target","ES2022","--strict","--declaration",
    "--lib","ES2022,DOM","--typeRoots","./.types","index.ts",cwd=js)
run("npm","pack","--offline","--ignore-scripts","--pack-destination",out,cwd=js)
run(sys.executable, "-m", "build", "--no-isolation", "--outdir", out, cwd=py)
# setuptools includes local times and ownership in the sdist. Normalize only
# archive metadata so a clean rebuild can reproduce every release candidate.
sdist, = out.glob("*.tar.gz")
stamp = int(os.environ["SOURCE_DATE_EPOCH"])
temp = sdist.with_suffix(".tmp")
with tarfile.open(sdist, "r:gz") as src, temp.open("wb") as sink:
    with gzip.GzipFile(filename="", mode="wb", fileobj=sink, mtime=stamp) as compressed:
        with tarfile.open(fileobj=compressed, mode="w", format=tarfile.PAX_FORMAT) as dest:
            for member in sorted(src, key=lambda item: item.name):
                if not (member.isdir() or member.isfile()):
                    raise ValueError("Unexpected sdist member")
                stream = src.extractfile(member) if member.isfile() else None
                member.uid = member.gid = 0
                member.uname = member.gname = ""
                member.mtime = stamp
                member.mode = 0o755 if member.isdir() else 0o644
                member.pax_headers = {}
                dest.addfile(member, stream)
temp.replace(sdist)
