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

## Registry rehearsal

Use npm 11.21.3 and the tools above with Twine 7.0.0. Keep PIP_FIND_LINKS set to the wheel directory. Use an extracted olip-ai/olip gh-pages snapshot at 27b2d0f8c42c141af9eb3243e99a9e26bc8eb03f as ../pages. Run after the build and archive checks above.

```sh
(cd packages/out && sha256sum -c ../release/SHA256SUMS.txt)
python -m twine check --strict packages/out/*.whl packages/out/*.tar.gz
python packages/tests/registry.py
python packages/tests/public_gate.py
npm run stage:sdk -- ../pages
node packages/tests/site.cjs ../pages
node scripts/scan-publication.mjs packages/out/site
npm run scan
```

The local indexes serve the actual npm archive and Python wheel. The test clears the npm cache between the dry run and installation, preloads Python dependencies from the wheel directory, requires an actual request for each package and runs six examples. The interface tests cover both the preview and an in-memory simulation of enabled registry commands. The standalone preview embeds the original downloads. The normal staging command produces a review page with registry copying disabled.

## Publication procedure

1. Confirm rights to @olip-ai on npm and olip-sdk on PyPI. A public 404 does not establish ownership. Verify the expected repository, maintainer identity, package names and account access before publishing. Review all three archive hashes against the signed-off commit and existing OLIP.ai downloads.
2. Check the DCO sign-offs, required CI checks and explicit release approval for the exact main commit. Run the manual sdk-release.yml workflow with the default rehearse choice. It has no registry write step in this mode. Check that preparation passed.
3. For approved publication, configure the olip-npm and olip-pypi GitHub environments for main only, require reviewer approval and bind each registry’s trusted publisher to olip-ai/olip, sdk-release.yml and the matching environment. See [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/) and [PyPI pending publishers](https://docs.pypi.org/trusted-publishers/creating-a-project-through-oidc/). Pending PyPI configuration does not reserve a name. If initial npm publication needs a maintainer session, stop for that step. Use only the reviewed tarball with public access and the next tag. Never request credentials in chat.
4. Set the repository variable OLIP_SDK_APPROVED_SHA to the reviewed full SHA only after approval. Dispatch each destination separately on that same main SHA with the identical reviewed_sha input. Check that the publication job actually ran and the independent confirmation job passed. A skipped job is not a release. Clear the release variable after use. No tag, account setup or website change is automatic.
5. After both registries serve the expected bytes, repeat the quickstart from fresh public installs, check provenance and confirm the Pages head and current SDK file are unchanged. Run `npm run stage:sdk -- ../pages --release`. It reads both public indexes and rehashes the downloads, rejecting a missing archive, changed file, wrong tag or withdrawn PyPI file. Review the resulting packages/out/site/sdk/index.html. Publish only sdk/index.html after website approval. Test the real page, clipboard, validator links and all downloads after deployment.

If only one registry succeeds, keep the existing archive page. Inspect the exact public version and files before any retry. Do not overwrite or reuse an uploaded version. For a faulty release, revert only the SDK page, coordinate deprecation or withdrawal with maintainers, and prepare a new reviewed candidate. Never deploy the historical documentation build.
