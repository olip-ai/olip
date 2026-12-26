# Open Legal Intake Protocol (OLIP)

When an AI assistant helps someone contact a lawyer, the person needs to see who will receive the message and exactly what will be shared. OLIP defines the steps for review, approval and a receipt from the receiving system.

[Try a fictional request](https://olip.ai/try/) · [Change the recipient](https://olip.ai/sdk/) · [Inspect a sample](https://olip.ai/validator/) · [Read the release index](releases/1.0.0/index.json)

## Change the lawyer without changing the question

`node review/example.mjs`

The original preview matches. A different recipient, message or revision fails the comparison. Restoring the original values restores the match.

[Developer kit revision 1](developer-kits/README.md) · [Reproduce the checks](review/RESULTS.md) · [GitHub runs](https://github.com/olip-ai/olip/actions)

## A form can be valid and still name the wrong lawyer

In the OLIP 1.0 example, switch Dana Alvarez to Mina Chen. Both names fit the form. Only the original recipient matches the saved preview. Restore Dana to see the comparison pass again.

| Observation | What it tells you |
| --- | --- |
| The form passes | The required information has the expected shape. |
| The preview matches | The compared details are unchanged. Separate evidence of approval is still needed. |
| The receiving system signs a receipt | The system acknowledged receipt. Whether a person read it or accepted the matter remains a separate question. |

[Run the example locally](packages/QUICKSTART.md) · [Review the design decisions](protocol/governance/DECISION-LOG.md) · [Test the boundaries](REVIEW-EXAMPLE.md)

## Which version do I need?

| Release | Wire version | Where to start |
|---|---|---|
| **1.0.0** · Frozen handoff | `0.1` core and `0.2` optional additions | [Core](protocol/spec/OLIP-0.1-DRAFT.md) and [additions](protocol/spec/OLIP-0.2-DRAFT.md) for consent, delivery and status |
| **2.0.0** · Lifecycle | `2.0` | [Lifecycle kit](protocol/v2/) for intake screening, consultation, engagement, messages and closure |
| **3.0 draft** · Proposal | Experimental | [Agent compatibility proposal](protocol/v3-draft/) for evaluation only |
| **5.2.1** · Sealed thread | `5.0` | [Published specification](https://olip.ai/spec/5.0/) and reference materials on the website |

The [sponsor's status page](https://olip.ai/spec/status/) lists **5.2.1** as current as of 2026-12-17. This repository includes earlier reference kits and a historical website snapshot. The root site and handoff kit retain the private package version `0.2.0-draft`. Use the wire versions in the table when exchanging messages.

**Fictional data only.** No account is required. OLIP has no standards-body adoption or certification. The examples provide technical information and do not give legal advice.

## Validate a fictional handoff

[Open the SDK playground](https://olip.ai/sdk/) or [run a five-minute example](packages/QUICKSTART.md) in JavaScript, TypeScript or Python. The SDK candidate targets the frozen 1.0 payloads.

The [validator SDK](sdk/validator/) powers the browser and the offline command-line tool. It checks 20 payload schemas in the frozen 1.0.0 release and offers a separate consent digest comparison. It does not verify signatures or establish consent.

## Verify the frozen handoff

From the repository root with Node.js 20 or later, run the offline check. No installation is needed.

```sh
node tools/verify-freeze.mjs
```

Expected result — **45/45 files verified** against the [published manifest](https://olip.ai/spec/1.0/OLIP-1.0-SHA256SUMS.txt). The release includes 21 schema documents, 19 examples, one OpenAPI document and four specification files. The original filenames containing `DRAFT` remain unchanged to preserve the published paths. The check establishes file integrity only.

[How to reproduce the archive and run regression tests](releases/1.0.0/README.md)

## Run a fictional exchange

In the first terminal, start the local mock with Node.js 20 or later.

```sh
cd protocol
npm ci
npm start
```

In a second terminal, start at the repository root. The walkthrough demonstrates success, refusal and withdrawal. The conformance command tests the local mock.

```sh
cd protocol
npm run walkthrough
npm run conformance -- --base http://127.0.0.1:8787
```

## Repository layout

| Folder | What | License |
|---|---|---|
| `protocol/spec/`, `protocol/schemas/`, `protocol/schemas-0.2/`, `protocol/openapi/` | Specification text, JSON Schemas, status machine, taxonomy, OpenAPI | CC BY 4.0, with the OWFa 1.0 patent commitment |
| `protocol/reference/`, `protocol/alt-python/`, `protocol/conformance/`, `protocol/tests/`, `protocol/scripts/` | Reference endpoints, clients, MCP adapter, conformance suite, tests | Apache 2.0 |
| `protocol/examples/`, `protocol/examples-0.2/`, `protocol/conformance/fixtures.example.json` | Fictional examples and fixtures | CC0 1.0 |
| `docs/`, `spec/`, `src/`, `static/`, `scripts/`, config files | Website source (Docusaurus) | Website text: CC BY 4.0; website code: Apache 2.0 |

See [LICENSE.md](LICENSE.md) for the exact mapping. The name "OLIP" is not licensed by any of these licenses.

## Test the handoff and build the historical website

```bash
npm ci && (cd protocol && npm ci)
(cd protocol && npm test)   # schemas, both endpoints, conformance, interop, MCP adapter, walkthrough
npm test                    # website: release facts, browser simulation, content drift
npm run build               # static site in build/
npm run scan                # pre-publication scan for secrets and personal data
```

Continuous integration runs the same commands on every pull request (`.github/workflows/ci.yml`).

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md). Every normative change ships with a schema change, a fictional example and a conformance test. Sign off your commits (`git commit -s`, Developer Certificate of Origin). Security problems: [SECURITY.md](SECURITY.md), never a public issue.

## Sponsorship and governance

**Editor** · Christian Kameir

Digital Crossings Inc. is the initial sponsor. Anyone may implement OLIP and run the conformance suite without paying the sponsor, using its products or holding any account. There is no certification and no paid ranking. See [GOVERNANCE.md](GOVERNANCE.md).
