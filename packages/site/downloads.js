// The immutable file list is supplied by the staging script. File bytes stay local.
(() => {
  let check = 0;
  const files = __FILES__;
  const el = id => document.getElementById(id);
  const size = item => (item.bytes / 1024).toFixed(1) + ' KiB';
  function point(link, item) {
    link.download = item.name;
    link.href = item.url;
  }
  function renderPackage() {
    check++;
    result('', '');
    const lang = el('languages').querySelector('[aria-pressed="true"]').textContent;
    const py = lang === 'Python';
    const item = files[py ? 1 : 0];
    el('kind').textContent = py ? 'Py' : lang === 'TypeScript' ? 'TS' : 'JS';
    el('packageName').textContent = py ? 'Python wheel' : 'JavaScript + TypeScript';
    el('packageSize').textContent = (py ? 'Python 3.10+' : 'Node.js 20+') + '  ·  ' + size(item);
    point(el('archive'), item);
    el('archive').querySelector('span').textContent = py ? 'Download .whl' : 'Download .tgz';
  }
  for (const item of files) {
    const link = document.createElement('a'), hash = document.createElement('code');
    point(link,item);
    link.textContent = item.name + ' · ' + size(item);
    hash.textContent = item.sha256;
    el('inventory').append(link,hash);
  }
  point(el('offline'),files[3]);
  el('sums').href = __SUMS__;
  el('languages').addEventListener('click',renderPackage);
  el('resetBtn').addEventListener('click',renderPackage);
  renderPackage();

  function result(message, state) {
    el('verdict').textContent = message;
    el('verdict').dataset.result = state;
  }
  el('verify').onclick = () => {
    check++;
    el('file').value = '';
    result('', '');
    el('file').click();
  };
  el('file').onchange = async () => {
    const file = el('file').files[0], id = ++check;
    if (!file) return;
    const mismatch = () => result('No match. Do not install this file. Download a fresh copy and check again.', 'bad');
    if (!files.some(f => f.bytes === file.size)) return mismatch();
    result('Checking file…', '');
    try {
      const digest = await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
      if (id !== check) return;
      const hash = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2,'0')).join('');
      const item = files.find(f => f.sha256 === hash);
      if (!item) return mismatch();
      result('File matches ' + item.name, 'ok');
    } catch {
      if (id === check) result('Unable to check this file. Use the SHA-256 list below.', 'bad');
    }
  };
})();
