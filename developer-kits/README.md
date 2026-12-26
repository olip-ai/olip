# OLIP 1.0 developer kit, revision 1

[Download the kit](olip-1.0-kit-r1.zip) · [SHA-256](olip-1.0-kit-r1.zip.sha256) · [Historical release](../releases/1.0.0/README.md)

Revision 1 updates the development validator from Ajv 8.17.1 to 8.20.0 and corrects the quickstart directory. The original 45 frozen files and the protocol version stay unchanged. The [advisory](https://github.com/advisories/GHSA-2g4f-4pwh-qvx6) applies to a validator option. The dependency audit alone does not establish that this kit uses that option.

Use Node 22 and Python 3.12. From this directory on Linux run the following with fictional data only.

```sh
sha256sum -c olip-1.0-kit-r1.zip.sha256
unzip -q olip-1.0-kit-r1.zip -d work
cd work/olip-1.0-kit-r1
npm ci --ignore-scripts
npm audit --include=dev --audit-level=low
npm test
```

## Reproduce the archive

From a fresh checkout, begin in the developer-kits directory. The builder verifies the historical file before reading the archive. It never installs the historical dependencies.

```sh
curl -fsSL https://olip.ai/downloads/olip-1.0-kit.zip -o original.zip
python3 build_kit.py original.zip rebuilt
cmp rebuilt/olip-1.0-kit-r1.zip olip-1.0-kit-r1.zip
```
