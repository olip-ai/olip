# Change the lawyer without changing the question

**Local review · December 26, 2026** · [Source before this change](https://github.com/olip-ai/olip/tree/0485f4c365b94b69bf450298d2789d9c349c77bb)

22 kit tests, 24 core tests, 97 lifecycle tests and 70 draft tests passed. The original 45 frozen files matched. The website, core, 2.0, draft and maintenance kit dependency audits each returned zero findings.

## Run it yourself

From a clean Git checkout use Python 3.12, plus Node 22 for the example. The short example needs no account or installation of packages.

```sh
node review/example.mjs
python3 review/check.py
```

The original preview matches. A different recipient, message or revision fails the comparison. Restoring the original values restores the match.

The [fictional handoff](../protocol/examples/08-handoff-preview.json) runs through the [reference implementation](../protocol/reference/lib/olip-core.mjs). A matching digest alone cannot establish identity, consent or delivery.

## What the checks cover

[The checker](check.py) inspects tracked text for selected credential markers, checks the required review files and tests three synthetic rejection cases.  These checks cannot rule out every security issue. Package results apply only to the dependency lists audited on the review date.

The [workflow](../.github/workflows/evidence.yml) includes building the documentation site and running the publication scanner. Look up the exact revision in [GitHub Actions](https://github.com/olip-ai/olip/actions) to distinguish a hosted result from this local review.

## Repeat the package checks

Use Node 22 and Python 3.12. The [maintenance kit](../developer-kits/README.md) has a separate test command. From a fresh checkout on Linux or macOS run the following in order.

```sh
set -e
for path in . protocol protocol/v2 protocol/v3-draft; do
  (cd "$path" && npm audit --include=dev --audit-level=low)
done
node tools/verify-freeze.mjs
for path in protocol protocol/v2 protocol/v3-draft; do
  (cd "$path" && npm ci --ignore-scripts && npm test)
done
```

These are local reference tests. The separate lifecycle and draft conformance runs use local hosts. Some checks depend on which features a host enables. A skipped check is untested.
