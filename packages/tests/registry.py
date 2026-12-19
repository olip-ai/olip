"""Rehearse both versioned installs with disposable local indexes and no public writes."""
import base64
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote

root = Path(__file__).resolve().parents[2]
out = root / 'packages/out'
manifest = (root / 'packages/release/SHA256SUMS.txt').read_text()
files = {}
for row in manifest.splitlines():
    digest, name = row.split('  ')
    data = (out / name).read_bytes()
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError('Candidate drift: ' + name)
    files[name] = data
tgz, wheel, source, demo = files
with tarfile.open(out / tgz) as archive:
    package = json.load(archive.extractfile('package/package.json'))
    if (package['name'], package['version']) != ('@olip-ai/sdk', '0.1.0-rc.1') or package.get('scripts'):
        raise ValueError('Unexpected npm identity or lifecycle scripts')

requests = []
class Registry(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        route = unquote(self.path)
        requests.append(route)
        if route == '/@olip-ai/sdk':
            checksum = base64.b64encode(hashlib.sha512(files[tgz]).digest()).decode()
            dist = dict(tarball=base + '/' + tgz, integrity='sha512-' + checksum)
            doc = {'name': package['name'], 'dist-tags': {'next': package['version']},
                   'versions': {package['version']: dict(package, dist=dist)}}
            body, kind = json.dumps(doc).encode(), 'application/json'
        elif route == '/simple/olip-sdk/':
            links = ['<a href="/%s#sha256=%s">%s</a>' %
                     (f, hashlib.sha256(files[f]).hexdigest(), f) for f in (wheel, source)]
            body, kind = ('<!doctype html>\n' + '\n'.join(links)).encode(), 'text/html'
        elif route[1:] in (tgz, wheel, source):
            body, kind = files[route[1:]], 'application/octet-stream'
        else:
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header('Content-Type', kind)
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

with tempfile.TemporaryDirectory() as work, ThreadingHTTPServer(('127.0.0.1', 0), Registry) as server:
    base = 'http://127.0.0.1:' + str(server.server_port)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    tmp = Path(work)
    env = dict(PATH=os.environ['PATH'], HOME=work, NO_PROXY='127.0.0.1',
               npm_config_registry=base, npm_config_audit='false', npm_config_fund='false',
               npm_config_userconfig=os.devnull, npm_config_fetch_retries='0',
               PIP_CONFIG_FILE=os.devnull, PIP_DISABLE_PIP_VERSION_CHECK='1')
    def run(*args, cwd=tmp, expect=None):
        result = subprocess.run(args, cwd=cwd, env=env, stdout=subprocess.PIPE,
                                text=True, timeout=120, check=True)
        if expect and expect not in result.stdout:
            raise ValueError(f'{args[0]} did not return {expect}')
        return result.stdout

    try:
        result = json.loads(run('npm', 'publish', out / tgz, '--dry-run', '--tag', 'next',
                                '--access', 'public', '--ignore-scripts', '--json'))
        result = result.get(package['name'], result)
        if result['name'] != package['name'] or result['version'] != package['version']:
            raise ValueError('npm dry run disagrees with manifest')
        print('PASS npm dry run, public access, next tag')
        project = tmp / 'app'
        env['npm_config_cache'] = str(tmp / 'clean-cache')
        project.mkdir()
        (project / 'package.json').write_text('{"private":true,"type":"module"}')
        run('npm', 'install', '@olip-ai/sdk@0.1.0-rc.1', cwd=project)
        for name in ('@types/node', 'undici-types'):
            shutil.copytree(root / 'node_modules' / name, project / 'node_modules' / name)
        run(sys.executable, '-m', 'venv', tmp / 'py')
        python = tmp / 'py/bin/python'
        # Resolve dependencies from the wheelhouse, then force name resolution at the local index.
        run(python, '-m', 'pip', 'install', '--no-index', '--find-links', os.environ['PIP_FIND_LINKS'],
            'jsonschema==4.26.0', 'referencing==0.37.0')
        env['PIP_INDEX_URL'] = base + '/simple/'
        run(python, '-m', 'pip', 'install', 'olip-sdk==0.1.0rc1')
        run(python, '-m', 'pip', 'check')
        for route in ('/@olip-ai/sdk', '/' + tgz, '/simple/olip-sdk/', '/' + wheel):
            if route not in requests:
                raise ValueError('Missing request ' + route + repr(requests))
        for scenario, code in [('original','DIGEST_MATCH'), ('changed','DIGEST_MISMATCH')]:
            for ext in ('mjs','mts','py'):
                file = 'example.' + ext
                shutil.copy(out / 'evidence' / (scenario + '-' + file), project / file)
                if ext == 'mts':
                    run('tsc','--strict','--module','NodeNext','--target','ES2022', file, cwd=project)
                if ext == 'py':
                    run(python, '-I', file, cwd=project, expect=code)
                else:
                    run('node', 'example.mjs', cwd=project, expect=code)
        guide = (root / 'packages/QUICKSTART.md').read_text()
        for lang, ext in [('js', 'mjs'), ('js', 'mts'), ('python', 'py')]:
            code = re.search(r'```' + lang + r'\n(.*?)```', guide, re.S).group(1)
            (project / ('guide.' + ext)).write_text(code)
            if ext == 'mts':
                run('tsc','--strict','--module','NodeNext','--target','ES2022','guide.mts',cwd=project)
            command = [python, '-I', 'guide.py'] if ext == 'py' else ['node', 'guide.mjs']
            lines = run(*command, cwd=project).splitlines()
            for line, expected in zip(lines, ('DIGEST_MATCH', 'DIGEST_MISMATCH'), strict=True):
                if expected not in line or 'SCHEMA_VALID' not in line:
                    raise ValueError('Quickstart output differs')
        print('PASS guide examples in all three languages')
        print('PASS registry installs and six examples', run('node','-v').strip(), sys.version.split()[0])
    finally:
        server.shutdown()
