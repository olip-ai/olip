# Test the release candidate locally

Use a Linux machine with Node.js 22.24, TypeScript 5.9.3 on PATH, Playwright 1.56.1 with Chromium installed and available to Node, tar, zip and Python 3.12. Prepare a Python virtual environment with build 1.6.1, setuptools 84.2.1 and wheel 0.48.0. Run the commands from the repository root. The dependency preparation step requires registry access unless the caches are already populated.

```sh
npm ci
(cd protocol && npm ci)
export PIP_FIND_LINKS="$(mktemp -d)"
python -m pip download --only-binary=:all: --dest "$PIP_FIND_LINKS" jsonschema==4.26.0 referencing==0.37.0 setuptools==84.2.1 wheel==0.48.0
python packages/build.py
bash packages/tests/verify.sh
```

The package builder replaces the generated packages/out directory. Keep reviewed exports elsewhere. The verification script installs the archives offline into temporary projects, builds a wheel from the source distribution, checks the two CLIs and compares the same vectors in Python, JavaScript, compiled TypeScript and Chromium. It also runs the six examples extracted from the playground in those projects. Evidence appears in packages/out/evidence. The TypeScript consumer uses the compiled JavaScript runtime and generated declarations.

The standalone demo uses the extracted npm tarball. Open packages/out/OLIP-SDK-Playground.html in a Web Crypto capable browser. The validator preview for the two intake policy labels is a separate file under sdk/validator/dist. No credentials or production data are needed.

Before a release, repeat the existing protocol and site verification, compare the frozen hashes, verify name ownership and permissions, and review the exact artifacts for the proposed destination. Nothing in these scripts publishes a package or a site.

## SDK website preview

Use the package build and tests above first. Supply an extracted copy of the public
`olip-ai/olip` Pages snapshot at `9ed7d5a67f5ed181732b66cee121792a14ba6df7` as the
directory argument. The staging command reads this snapshot without changing it.

```sh
npm run stage:sdk -- ../pages
node packages/tests/site.cjs ../pages
npm run scan
node scripts/scan-publication.mjs packages/out/site
```

The staging script checks the three packages and offline HTML against their reviewed
SHA-256 values before generating the SDK page. It rejects changes to the target
metadata, validator or legacy ZIP, and refuses an occupied SDK route. A failed
build must never be published. The downloaded SHA-256 list compares bytes and
does not establish publisher identity. The verifier never opens an archive.

The website preview at `packages/out/OLIP-Sprint-04-Preview.html` embeds all four
downloads. Only the nine files under `packages/out/site/` are the proposed Pages
overlay. The full historical documentation build must stay off the live branch.
For an approved release, compare the source and Pages heads again, publish the
versioned downloads first, verify their bytes, then add the playground, validator
and discovery updates. Verify the deployed files, both directions of navigation,
and the previous validator ZIP. To roll back, revert just the overlay commits in
reverse order, retaining unrelated changes. No registry publication is involved.
