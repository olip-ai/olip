# OLIP developer SDK · 0.1.0 release candidate

Check fictional OLIP 1.0 handoff data offline. Use wire 0.1 and 0.2 payloads. Structure checks include schema formats. Digest checks compare the handoff projection against a supplied hash. A match does not establish consent, verify a signature or send data.

## Run from local archives

Use Node.js 20+ for JavaScript or TypeScript. Run the following in an empty project beside the archive. Use the actual archive filename.

```sh
npm install --offline --ignore-scripts ./olip-ai-sdk-0.1.0-rc.1.tgz
```

Save as example.mjs, then run `node example.mjs`. TypeScript users can import the same functions in an .mts file with NodeNext resolution. TypeScript declarations include the SchemaKey union and the Payloads mapping. They describe shapes. Always validate incoming data at runtime.

```js
import { readFileSync } from 'node:fs';
import { validate, checkPreview, consentDigest } from '@olip-ai/sdk';
const data = readFileSync('node_modules/@olip-ai/sdk/examples/preview.json');
console.log(validate('0.1/handoff-preview', data));
console.log(await checkPreview(data));
```

For Python 3.10+ in a fresh virtual environment, install the local wheel with `python -m pip install ./olip_sdk-0.1.0rc1-py3-none-any.whl`. This resolves pinned jsonschema and referencing dependencies. For offline installation supply a compatible local wheel directory with `--no-index --find-links wheels`.

```python
from importlib.resources import files
from olip_sdk import validate, check_preview, consent_digest
data = files("olip_sdk").joinpath("preview.json").read_bytes()
print(validate("0.1/handoff-preview", data))
print(check_preview(data))
```

## Contract

- validate accepts an exact schema ID and JSON text or UTF-8 bytes. Pass the inner object from a protocol example. checkPreview / check_preview accepts the raw handoff preview. Both return a list of checks with a stable code, outcome, check, protocolRelease, pointer and transmitted=false. An empty pointer refers to the entire document. A failed prerequisite stops digest processing.
- consentDigest / consent_digest returns the computed SHA-256 string for a well-formed preview even if the given hash differs. It raises a code-only error for refused input. Use checkPreview or check_preview for comparisons. Never log raw input or computed digests.
- Input limits are 256 KiB and 48 levels. Duplicate keys, unsafe integers, non-finite values and unpaired surrogates are rejected. The digest profile additionally rejects decimal or exponent tokens and duplicate shared paths. These are SDK limits. They do not modify the published schemas.
- The engine uses all 21 frozen schema documents with 20 selectable roots. Shared definitions and the standalone public key set example are excluded. Browser digest comparisons require Web Crypto. The TypeScript and Python implementations sort keys and paths by UTF-16 code unit and preserve array order.
- The Node CLI is olip-check and the Python CLI is olip-check-py. Supply a schema ID or preview as a single argument and pipe one unwrapped JSON document via stdin. Exit codes are 0 for pass, 1 for failure and 2 for usage, unsupported or unavailable checks.
- No network access is needed during validation. This preview includes no telemetry, transport or authorization operations. Protect inputs even when working locally. Use fictional examples only.

## Build from the repository

From the root, install the pinned site dependencies with npm ci. Use Node 22.12+, TypeScript 5.9.3 on PATH, zip, and Python 3.12 with build 1.6.1, setuptools 84.2.1 and wheel 0.48.0. Run `python packages/build.py` to create local packages in packages/out. See NOTICE and licenses for attribution. This build does not publish to a registry.
