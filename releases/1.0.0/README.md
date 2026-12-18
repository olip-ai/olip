# OLIP 1.0.0 handoff files

Use [index.json](index.json) to locate 45 frozen files relative to [protocol/](../../protocol/). The [publisher's list](https://olip.ai/spec/1.0/OLIP-1.0-SHA256SUMS.txt) matches the [existing compatibility manifest](../../protocol/v2/compat/OLIP-1.0-SHA256SUMS.txt). Keep line endings unchanged. On Windows use a clean checkout with Git line-ending conversion disabled.

## Local verification

Run these commands from the repository root. The first requires Node.js 20 or later. The other commands also require Python 3.10 or later. Tests create disposable directories and require permission to create symbolic links.

```sh
node tools/verify-freeze.mjs
python3 tools/test_freeze.py -v
python3 tools/release_archive.py build olip-1.0.0.zip
python3 tools/release_archive.py check olip-1.0.0.zip
```

Building refuses to overwrite an existing file. The ZIP contains the frozen files under `protocol/` and the four repository-relative entries in `accompanying_files`. The index remains outside the ZIP. Fixed timestamps, stored entries and sorted paths make the result reproducible. The check compares the entire ZIP against a clean rebuild. Additional files, changed metadata and duplicate entries fail.

The [version table](../../README.md) separates the handoff wires from later releases. The website facts are a dated review of [the sponsor's status page](https://olip.ai/spec/status/). CI checks the local snapshot and historical package metadata offline. It does not query the website or assess consent, signatures, delivery or protocol conformance.

## Maintenance

The manifest hash is pinned independently in the verifier. Changes to frozen material require a new release directory. Never replace the 1.0.0 baseline to make a failed check pass. Request independent review of any proposed change to the pin, manifest, release metadata or verification logic.

For a reviewed metadata correction, compare the output of `node tools/verify-freeze.mjs --print-index` with the tracked index. The command only prints a candidate. It cannot rewrite the reviewed index or manifest. Keep corrections to later release labels out of the 45 frozen files.
