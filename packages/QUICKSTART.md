# Check a fictional handoff in five minutes

[Try the demo](https://olip.ai/sdk/) without installing anything. Choose **Change recipient**. The structure stays valid and the stored digest no longer matches. Restore the recipient to see a match again.

The SDK checks OLIP 1.0 wire versions 0.1 and 0.2 locally. A match does not prove identity, consent, signature validity or delivery. Never send data on the strength of this check alone.

## Pick one installation route

Use a new project directory or Python virtual environment. For a local archive, [download the matching file](https://olip.ai/sdk/#downloads), check it with **Verify locally** and run the command in that directory.

| Language | Local archive | Registry candidate |
|---|---|---|
| JavaScript or TypeScript | `npm install --offline --ignore-scripts ./olip-ai-sdk-0.1.0-rc.1.tgz` | `npm install @olip-ai/sdk@0.1.0-rc.1` |
| Python | `python -m pip install ./olip_sdk-0.1.0rc1-py3-none-any.whl` | `python -m pip install olip-sdk==0.1.0rc1` |

**Use the registry column only once the [playground](https://olip.ai/sdk/#downloads) enables that command.** The release candidate needs an explicit version. Python resolves dependencies at installation time. The examples themselves make no network calls.

## JavaScript and TypeScript

Use Node.js 20 or newer. Save as example.mjs and run `node example.mjs`.

```js
import { readFileSync } from 'node:fs';
import { checkPreview } from '@olip-ai/sdk';

const raw = readFileSync('node_modules/@olip-ai/sdk/examples/preview.json', 'utf8');
const preview = JSON.parse(raw);
console.log((await checkPreview(raw)).map(row => row.code));
preview.recipient.professional_id = 'prf_test_chen';
console.log((await checkPreview(JSON.stringify(preview))).map(row => row.code));
```

For TypeScript, save the same example as example.mts. Install the compiler and Node declarations with `npm install --save-dev typescript@5.9.3 @types/node@26.6.6`. Run `npx tsc --strict --module NodeNext --target ES2022 example.mts`, then `node example.mjs`.

## Python

Use Python 3.10 or newer. Save as example.py and run `python example.py`.

```python
import json
from importlib.resources import files
from olip_sdk import check_preview

raw = files("olip_sdk").joinpath("preview.json").read_bytes()
preview = json.loads(raw)
print([row["code"] for row in check_preview(raw)])
preview["recipient"]["professional_id"] = "prf_test_chen"
print([row["code"] for row in check_preview(json.dumps(preview))])
```

## Read the result

The first line should contain `SCHEMA_VALID` and `DIGEST_MATCH`. The second should contain `SCHEMA_VALID` and `DIGEST_MISMATCH`. Stop on any failed, unsupported or indeterminate check. Ask the person to review the changed recipient. The example edits only a bundled fictional fixture. Check external input as raw text or bytes before parsing to preserve duplicate-key detection.

See the [SDK contract](README.md) for input limits, return codes and offline setup.
