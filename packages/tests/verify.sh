#!/usr/bin/env bash
# Local package consumer tests on Linux. Never contacts public registries.
set -euo pipefail
root="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$root"
artifacts="$root/packages/out"
project="$(mktemp -d)"
trap 'rm -rf -- "$project"' EXIT
export PIP_NO_INDEX=1 PIP_DISABLE_PIP_VERSION_CHECK=1
: "${PIP_FIND_LINKS:?Set PIP_FIND_LINKS to the local wheel directory first}"
python3 -m venv "$project/py"
py="$project/py/bin/python"
"$py" -m pip install "$artifacts"/*.whl
"$py" -m pip check
"$py" -m pip wheel --no-deps "$artifacts"/*.tar.gz -w "$project/rebuilt"
for folder in js ts; do
  mkdir "$project/$folder"
  (
    cd "$project/$folder"
    echo '{"private":true,"type":"module"}' >package.json
    npm install --offline --ignore-scripts --no-audit --no-fund "$artifacts"/*.tgz
  )
done
node packages/tests/parity.mjs "$project"
node packages/demo/build.mjs
npm run build:validator-page
node packages/tests/demo.cjs "$project"
# Reuse the site's locked Node declarations for the two Node file-reading snippets.
mkdir -p "$project/ts/node_modules/@types"
cp -R node_modules/@types/node "$project/ts/node_modules/@types/"
cp -R node_modules/undici-types "$project/ts/node_modules/"
for scenario in original changed; do
  expected=DIGEST_MATCH
  if [[ "$scenario" == changed ]]; then expected=DIGEST_MISMATCH; fi
  cp "$project/$scenario-example.mjs" "$project/js/example.mjs"
  cp "$project/$scenario-example.mts" "$project/ts/example.mts"
  (cd "$project/js" && node example.mjs) | grep -F "$expected"
  (cd "$project/ts" && tsc --strict --module NodeNext --target ES2022 example.mts && node example.mjs) | grep -F "$expected"
  "$py" -I "$project/$scenario-example.py" | grep -F "$expected"
done
echo 'PASS all six displayed code examples'
mkdir -p "$artifacts/evidence"
cp "$project"/{parity.json,olip-checks.json,OLIP-Sprint-03-*.png,*-example.*} "$artifacts/evidence/"
