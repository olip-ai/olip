"""Fixture responses only. No publication, credential or network access."""
import json
import sys
import unittest
from pathlib import Path

packages = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(packages / 'release'))
import verify_public as gate


class PublicGate(unittest.TestCase):
    def setUp(self):
        self.tgz, wheel, src, _ = gate.hashes
        self.version = '0.1.0-rc.1'
        self.url = 'https://registry.npmjs.org/@olip-ai/sdk/-/' + self.tgz
        self.npm = {'versions': {self.version: {'version': self.version, 'name': '@olip-ai/sdk',
                     'dist': {'tarball': self.url}}}, 'dist-tags': {'next': self.version}}
        self.pypi = {'info': {'name': 'olip-sdk', 'version': '0.1.0rc1'}, 'urls': []}
        self.data = {self.url: (packages / 'out' / self.tgz).read_bytes()}
        for name in (wheel, src):
            url = 'https://files.pythonhosted.org/packages/' + name
            self.data[url] = (packages / 'out' / name).read_bytes()
            self.pypi['urls'].append({'filename': name, 'digests': {'sha256': gate.hashes[name]},
                                      'url': url, 'yanked': False})

    def verify(self):
        self.data[gate.npm_url] = json.dumps(self.npm)
        self.data[gate.pypi_url] = json.dumps(self.pypi)
        gate.verify(get=self.data.__getitem__)

    def test_match(self):
        self.verify()

    def test_scoped_tarball_name(self):
        url = self.url.replace('olip-ai-sdk-', 'sdk-')
        self.npm['versions'][self.version]['dist']['tarball'] = url
        self.data[url] = self.data.pop(self.url)
        self.verify()

    def test_changed_bytes(self):
        for key, value in list(self.data.items()):
            self.data[key] = value + b'x'
            with self.assertRaises(ValueError):
                self.verify()
            self.data[key] = value

    def test_wrong_release_tag(self):
        self.npm['dist-tags']['latest'] = self.version
        with self.assertRaises(ValueError):
            self.verify()

    def test_missing_source(self):
        self.pypi['urls'].pop()
        with self.assertRaises(ValueError):
            self.verify()

    def test_yanked(self):
        self.pypi['urls'][0]['yanked'] = True
        with self.assertRaises(ValueError):
            self.verify()

    def test_wrong_host(self):
        self.pypi['urls'][0]['url'] = 'https://example.org/other.whl'
        with self.assertRaises(ValueError):
            self.verify()


if __name__ == '__main__':
    unittest.main()
