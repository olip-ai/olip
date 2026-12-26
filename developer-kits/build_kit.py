"""Rebuild the OLIP 1.0 developer kit maintenance edition. Python 3.10+."""
from pathlib import Path
from hashlib import sha256
from zipfile import ZipFile, ZipInfo, ZIP_STORED
import json, sys

HERE = Path(__file__).resolve().parent
ORIGINAL = 'c154bffc0fb462af934a67451f909a9ad74bdc39eb9610916eccece474bf5239'
MANIFEST = 'OLIP-1.0-SHA256SUMS.txt'
PIN = 'b1e7339790ae0fc0a1f1029ec13f2a1137e89dec98ee9f1064bc3f6da6c7fb80'
NAME = 'olip-1.0-kit-r1'
def sha(b):
    return sha256(b).hexdigest()

def check(ok, detail):
    if not ok:
        raise ValueError(detail)

def frozen(files):
    check(sha(files[MANIFEST]) == PIN, 'Unexpected manifest')
    entries = [s.split('  ',1) for s in files[MANIFEST].decode().splitlines() if s and not s.startswith('#')]
    for expected, path in entries:
        check(sha(files[path]) == expected, path)
    return len(entries)

def generate(source, output):
    check(sha(source.read_bytes()) == ORIGINAL, 'Unexpected historical kit')
    with ZipFile(source) as z:
        old = {p.removeprefix('olip-1.0/'):z.read(p) for p in z.namelist() if not p.endswith('/')}
    frozen(old)
    files = old.copy()
    for name in ['package.json', 'package-lock.json']:
        files[name] = old[name].replace(b'8.17.1', b'8.20.0')
    lock = json.loads(files['package-lock.json'])
    pinned = json.loads((HERE / 'ajv-8.20.0.json').read_bytes())
    check(pinned['version'] == '8.20.0', 'Wrong validator')
    lock['packages']['node_modules/ajv'] = pinned
    files['package-lock.json'] = (json.dumps(lock,indent=2)+'\n').encode()
    files['docs/QUICKSTART.md'] = old['docs/QUICKSTART.md'].replace(b'cd olip-0.1-draft',b'cd olip-1.0-kit-r1').replace(b'npm install',b'npm ci --ignore-scripts')
    files['README.md'] = (b'# OLIP 1.0 developer kit, revision 1\n\n'
       b'This maintenance edition updates the development validator to Ajv 8.20.0. '
       b'The 1.0 protocol and original freeze manifest are unchanged.\n\n'
       b'From this folder with Node 22 and Python 3.12, run `npm ci --ignore-scripts`, '
       b'`npm audit --include=dev` and `npm test`. Use fictional records only.\n\n'
       b'## Original release notes\n\n'+old['README.md'])
    output.mkdir(exist_ok=True,parents=True)
    filename = output / (NAME+'.zip')
    with ZipFile(filename,'w',compression=ZIP_STORED) as target:
        for path, data in sorted(files.items()):
            item = ZipInfo(NAME+'/'+path, date_time=(2026,12,26,0,0,0))
            item.create_system = 3
            item.external_attr = 0o100644 << 16
            target.writestr(item,data)
    with ZipFile(filename) as z:
        out = {p.removeprefix(NAME+'/'):z.read(p) for p in z.namelist()}
    check(out == files, 'Zip round trip')
    check(set(out)==set(old) and {k for k in old if old[k]!=out[k]} ==
          {'README.md','package.json','package-lock.json','docs/QUICKSTART.md'}, 'Unexpected change')
    print(frozen(out),'frozen files verified')
    receipt = sha(filename.read_bytes())+'  '+filename.name+'\n'
    filename.with_suffix('.zip.sha256').write_bytes(receipt.encode())
    print(receipt.strip())

if __name__=='__main__':
    generate(Path(sys.argv[1]),Path(sys.argv[2]))
