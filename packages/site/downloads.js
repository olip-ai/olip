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
  const review = __REVIEW__;
  let registry = true, timer, revision = 0;
  const label = () => el('copyInstall').querySelector('span');
  function method() {
    revision++;
    clearTimeout(timer);
    const lang = el('languages').querySelector('[aria-pressed="true"]').textContent;
    const py = lang === 'Python', ts = lang === 'TypeScript';
    el('registryMode').textContent = py ? 'PyPI' : 'npm';
    el('registryMode').setAttribute('aria-pressed',String(registry));
    el('archiveMode').setAttribute('aria-pressed',String(!registry));
    el('kit').hidden = registry;
    el('planned').hidden = !(registry && review);
    el('copyInstall').disabled = registry && review;
    label().textContent = 'Copy';
    el('installLine').textContent = registry
      ? py ? 'python -m pip install olip-sdk==0.1.0rc1' : 'npm install @olip-ai/sdk@0.1.0-rc.1'
      : el('install').textContent;
    el('setupHint').textContent = (py
      ? 'Use a Python 3.10+ virtual environment. Save the example as example.py.'
      : 'Use Node.js 20+ in a new project. ' + (ts
        ? 'Install TypeScript and @types/node. Save as example.mts.'
        : 'Save the example as example.mjs.')) + (registry ? '' : ' Run the install command beside the downloaded file.');
  }
  el('registryMode').onclick = () => {registry = true; method()};
  el('archiveMode').onclick = () => {registry = false; method()};
  el('copyInstall').onclick = async () => {
    if(registry && review)return;
    const current = ++revision;
    clearTimeout(timer);
    try {
      await navigator.clipboard.writeText(el('installLine').textContent);
      if(current !== revision)return;
      label().textContent = 'Copied';
    } catch {
      if(current !== revision)return;
      getSelection().selectAllChildren(el('installLine'));
      label().textContent = 'Selected';
    }
    timer = setTimeout(() => {label().textContent = 'Copy'},1900);
  };
  function renderPackage() {
    method();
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
  el('resetBtn').addEventListener('click',() => {registry = true; renderPackage()});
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
