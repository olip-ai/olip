"""Only expose registry instructions when both public indexes serve the reviewed bytes."""
import hashlib
import json
import sys
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import urlopen

manifest = Path(__file__).with_name('SHA256SUMS.txt')
hashes = {name: digest for digest, name in
          (line.split('  ') for line in manifest.read_text().splitlines())}
npm_url = 'https://registry.npmjs.org/@olip-ai%2fsdk'
pypi_url = 'https://pypi.org/pypi/olip-sdk/0.1.0rc1/json'


def fetch(url):
    with urlopen(url, timeout=25) as response:
        if response.status != 200 or response.geturl() != url:
            raise ValueError('Unexpected response for ' + url)
        return response.read(4_000_001)


def check(name, url, host, get):
    parts = urlsplit(url)
    filenames = {name}
    if host == 'registry.npmjs.org':
        # Scoped npm uploads can use the unscoped filename on the registry.
        filenames.add(name.removeprefix('olip-ai-'))
    if (parts.scheme != 'https' or parts.netloc != host or
            parts.path.split('/')[-1] not in filenames or parts.query or parts.fragment):
        raise ValueError('Unexpected download location for ' + name)
    if hashlib.sha256(get(url)).hexdigest() != hashes[name]:
        raise ValueError('Mismatched archive ' + name)
    print('Verified', name)


def verify(target='both', get=fetch):
    tgz, wheel, source, _ = hashes
    if target in ('both', 'npm'):
        metadata = json.loads(get(npm_url))
        version = '0.1.0-rc.1'
        package = metadata['versions'][version]
        if (package['name'] != '@olip-ai/sdk' or package['version'] != version or
                metadata['dist-tags'].get('next') != version or
                metadata['dist-tags'].get('latest') == version):
            raise ValueError('Unexpected npm identity, version or tag')
        check(tgz, package['dist']['tarball'], 'registry.npmjs.org', get)
    if target in ('both', 'pypi'):
        metadata = json.loads(get(pypi_url))
        if metadata['info']['name'] != 'olip-sdk' or metadata['info']['version'] != '0.1.0rc1':
            raise ValueError('Unexpected PyPI identity or version')
        files = metadata['urls']
        if len(files) != 2 or {f['filename'] for f in files} != {wheel, source}:
            raise ValueError('Unexpected PyPI file list')
        for file in files:
            name = file['filename']
            if file['yanked'] or file['digests']['sha256'] != hashes[name]:
                raise ValueError('Withdrawn or changed PyPI file ' + name)
            check(name, file['url'], 'files.pythonhosted.org', get)


if __name__ == '__main__':
    args = sys.argv[1:]
    if args not in ([], ['npm'], ['pypi']):
        sys.exit('Expected npm, pypi or no argument for both')
    try:
        verify(*args)
    except (KeyError, TypeError, ValueError, OSError) as error:
        sys.exit('Registry publication unverified. Keep archive instructions. ' + str(error))
