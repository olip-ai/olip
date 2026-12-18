// OLIP 1.0 integrity check. Node 20+, no packages, writes or network requests.
import {createHash} from 'node:crypto';
import {lstatSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const manifest = 'protocol/v2/compat/OLIP-1.0-SHA256SUMS.txt';
// Reviewed against the publisher's 2026-11-11 list. Never regenerate this pin from the working tree.
const pin = 'b1e7339790ae0fc0a1f1029ec13f2a1137e89dec98ee9f1064bc3f6da6c7fb80';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const check = (ok, reason) => { if (!ok) throw new Error(reason); };

function read(path) {
  let file = root;
  for (const part of path.split('/')) {
    check(/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(part), 'Unsafe path');
    file = join(file, part);
    check(!lstatSync(file).isSymbolicLink(), 'Symlink refused: ' + path);
  }
  check(lstatSync(file).isFile(), 'Regular file required: ' + path);
  return readFileSync(file);
}
const json = path => JSON.parse(read(path));

function describe(path, prefix, media_type, license, digest) {
  const bytes = read(prefix + path);
  const sha256 = sha(bytes);
  if (digest) check(sha256 === digest, 'Changed bytes: ' + path);
  return {path, sha256, bytes: bytes.length, media_type, ...(prefix ? {license} : {role: license})};
}

function generate() {
  const text = read(manifest).toString('utf8').replaceAll('\r\n', '\n');
  const rows = text.split('\n').filter(line => line && !line.startsWith('#'));
  const names = new Set();
  check(rows.length === 45, 'Expected 45 manifest entries');
  const artifacts = rows.map(row => {
    const m = /^([a-f0-9]{64})  ((?:examples(?:-0\.2)?|schemas(?:-0\.2)?|spec|openapi)\/[a-zA-Z0-9][a-zA-Z0-9._-]*\.(?:json|md))$/.exec(row);
    check(m, 'Malformed manifest entry');
    const [, digest, path] = m;
    check(!names.has(path), 'Duplicate path: ' + path);
    names.add(path);
    return describe(path, 'protocol/', path.endsWith('.json') ? 'application/json' : 'text/markdown',
      path.startsWith('examples') ? 'CC0-1.0' : 'CC-BY-4.0', digest);
  });
  check(sha(text) === pin, 'Unreviewed freeze manifest');
  const source_commit = 'fd8f3885ae065454a0b213d659b332f004a1e19e';
  const index = {
    release_version: '1.0.0', wire_versions: ['0.1', '0.2'], source_commit,
    source_url: 'https://github.com/olip-ai/olip/tree/' + source_commit + '/protocol',
    manifest_url: 'https://olip.ai/spec/1.0/OLIP-1.0-SHA256SUMS.txt',
    frozen_file_count: artifacts.length, license_reference: 'https://olip.ai/license/',
    supported_checks: ['frozen-file-integrity', 'release-metadata'],
    excluded_checks: ['payload-validation', 'authorization', 'receipt-verification', 'delivery', 'endpoint-conformance'],
    website_snapshot: {url: 'https://olip.ai/spec/status/', reviewed: '2026-12-17',
      current_release: '5.2.1', current_wire: '5.0', lifecycle_release: '2.0.0', lifecycle_wire: '2.0'},
    artifacts,
    accompanying_files: [
      describe('LICENSE.md', '', 'text/markdown', 'license-map'),
      describe('LICENSES/CC-BY-4.0.txt', '', 'text/plain', 'specification-license'),
      describe('LICENSES/CC0-1.0.txt', '', 'text/plain', 'examples-license'),
      describe('protocol/v2/compat/OLIP-1.0-SHA256SUMS.txt', '', 'text/plain', 'checksum-list')
    ]
  };
  return index;
}

function checkSummary(i) {
  const site = json('src/data/release.json');
  const snapshot = i.website_snapshot;
  const pkg = json('protocol/package.json');
  const v2 = json('protocol/v2/package.json');
  const web = json('package.json');
  check(pkg.private && web.private && v2.private && pkg.version === '0.2.0-draft' &&
    web.version === pkg.version && v2.version === snapshot.lifecycle_release, 'Package metadata drift');
  check(site.base.version === i.wire_versions[0] && site.promoted.version === i.wire_versions[1],
    'Historical site wire mismatch');
  for (const [folder, key] of [['schemas','schemas_0_1'],['schemas-0.2','schemas_0_2'],
    ['examples','examples_0_1'],['examples-0.2','examples_0_2']]) {
    check(site.counts[key] === i.artifacts.filter(a => a.path.startsWith(folder + '/')).length, 'Count drift: ' + key);
  }
  const readme = read('README.md').toString();
  for (const [release, versions] of [[i.release_version, i.wire_versions],
    [snapshot.lifecycle_release, [snapshot.lifecycle_wire]], [snapshot.current_release, [snapshot.current_wire]]]) {
    const row = readme.split('\n').find(line => line.startsWith('| **' + release + '**'));
    check(row && versions.every(v => row.split('|')[2].includes('`' + v + '`')), 'README version drift: ' + release);
  }
  for (const fact of [snapshot.url, 'lists **' + snapshot.current_release + '** as current as of ' + snapshot.reviewed,
    '`' + pkg.version + '`', i.frozen_file_count + '/45 files verified', i.manifest_url, 'releases/1.0.0/index.json']) {
    check(readme.includes(fact), 'README fact missing: ' + fact);
  }
}

try {
  const i = generate();
  checkSummary(i);
  const canonical = JSON.stringify(i, null, 2) + '\n';
  if (process.argv.length === 3 && process.argv[2] === '--print-index') {
    process.stdout.write(canonical);
  } else {
    check(process.argv.length === 2, 'Usage: node tools/verify-freeze.mjs [--print-index]');
    check(read('releases/1.0.0/index.json').toString().replaceAll('\r\n', '\n') === canonical, 'Release index drift');
    console.log('OLIP 1.0.0 · 45/45 files verified · release metadata consistent');
  }
} catch (error) {
  console.error('OLIP check failed: ' + error.message);
  process.exitCode = 1;
}
