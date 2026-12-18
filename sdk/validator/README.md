# OLIP validator SDK · 1.0.0

Check **fictional JSON only** against the frozen OLIP 1.0.0 handoff release. The browser tool and this SDK run the same bundled module. No server, API key, installation or network lookup is needed after download. The release covers 15 wire 0.1 and five wire 0.2 payload schemas. The common definitions file and public key set example have no standalone validator. Later protocol releases are outside this scope.

## Quick start

Verify the ZIP against its published SHA-256 checksum, extract it, then run these commands from the extracted directory with Node.js 20 or later.

```sh
node cli.mjs --list
node cli.mjs 0.1/casebrief casebrief.json
node cli.mjs 0.1/casebrief - < casebrief.json
```

Use a file path or a single hyphen for standard input. Exit 0 means valid or listed, 1 means rejected input or schema failure, and 2 means incorrect usage or an unreadable file. Pass the inner payload of a protocol example, without its descriptive wrapper.

## JavaScript and TypeScript

Save as `check.mjs` beside the extracted files and run `node check.mjs`. TypeScript projects using NodeNext can import the module alongside the bundled `.d.mts` declarations.

```js
import {readFileSync} from 'node:fs';
import {schemas, validateJson} from './olip-validator.mjs';
const source = readFileSync('casebrief.json', 'utf8');
const report = validateJson('0.1/casebrief', source);
console.log(schemas.length, report.valid, report.issues);
```

- `schemas` lists exact IDs, wire versions, source URLs and SHA-256 hashes. Schema selection is explicit. No automatic fallback, type conversion or default insertion occurs.
- `validateJson(id, source)` accepts a JSON string up to 256 KiB of UTF-8 and 64 levels deep. Duplicate object keys, unsafe integers and nonfinite numbers are rejected. Use strings for identifiers that require full numeric precision. Numbers otherwise follow JavaScript JSON semantics.
- Reports include release, schema ID (null if unknown), valid, stage, total, truncated and up to 25 issues. Each issue has a code, path and hint. An empty path means the whole document. Paths use JSON Pointer syntax with a wildcard for user-defined state names. A syntax line may be included when available. Reports omit payload values.
- `await checkConsentDigest(source)` separately checks a wire 0.1 handoff preview, using Web Crypto on HTTPS, localhost or Node.js. Results are `invalid` with a validation report, `noncanonical` for unsupported numeric values, `unavailable` for missing hashing support, or `match` / `mismatch` with the computed digest and canonical JSON. **The canonical JSON contains payload data. Keep it private.**

Passing a schema check confirms only structure and supported formats. A matching digest only compares the canonical projection with the supplied hash. Neither check authenticates a sender, verifies a signature, proves consent, establishes professional eligibility or confirms delivery or acceptance.

## Building from source

From the repository root, run `npm ci`, then `npm run build:validator` with Node.js 22.12+ and the zip command. The build checks the frozen manifest, precompiles local schemas and writes the module to `sdk/validator/dist/` and the ZIP and checksum to `static/sdk/`. Run `npm test` to rebuild and test. Generated files are excluded from source control.

See NOTICE and the included license texts for attribution and terms.

To prepare a targeted website update, run `npm run build:validator-page`. Open `sdk/validator/dist/OLIP-Validator-Preview.html` locally to review it with the download embedded. Only the three files under `sdk/validator/dist/staged/` are deployment candidates. Preserve all other hosted files. The full site build includes historical documentation and is for regression testing only.
