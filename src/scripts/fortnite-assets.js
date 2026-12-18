const DOCS_BASE = 'documents://Fortnite/Assets';
const MANIFEST_URL = 'documents://Fortnite/assets-manifest.json';
const REMOTE_BASE = 'https://github.com/boltnoak/boltnotes-assets/releases/download/assets';
const docsUrl = (p) => `${DOCS_BASE}/${p}`;

async function readLocalManifest() {
    try {
        const res = await fetch(MANIFEST_URL, { cache: 'no-store' });
        return res.ok ? await res.json() : null;
    } catch { return null; }
}
async function writeManifest(data) {
    const res = await fetch(MANIFEST_URL, { method: 'PUT', body: JSON.stringify(data) });
    if (!res.ok) throw new Error(`Gravar manifest: HTTP ${res.status}`);
}

async function writeFile(path, data) {
    const res = await fetch(docsUrl(path), { method: 'PUT', body: data });
    if (!res.ok) throw new Error(`Gravar ${path}: HTTP ${res.status}`);
}

async function sha256(buf) {
    const h = await crypto.subtle.digest('SHA-256', buf);
    return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}


const slim = ({ name, folder, hash }) => ({ name, folder, hash });

async function installFile(f) {
    const res = await fetch(`${REMOTE_BASE}/${encodeURIComponent(f.name)}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf = await res.arrayBuffer();
    if ((await sha256(buf)) !== f.hash) throw new Error('hash não confere');
    await writeFile(f.name, buf);
}


async function fetchWithTimeout(url, options = {}, ms = 2000) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), ms);
    try {
        return await fetch(url, { ...options, signal: ctrl.signal });
    } finally {
        clearTimeout(t);
    }
}

let remoteManifestPromise = null;
function getRemoteManifest() {
    if (!remoteManifestPromise) {
        remoteManifestPromise = fetchWithTimeout(`${REMOTE_BASE}/manifest.json`, { cache: 'no-store' }, 5000)
            .then((r) => {
                if (!r.ok) throw new Error(`HTTP ${r.status}`);
                return r.json();
            })
            .catch((err) => { remoteManifestPromise = null; throw err; });
    }
    return remoteManifestPromise;
}

let manifestQueue = Promise.resolve();
function updateLocalManifest(mutate) {
    const run = manifestQueue.then(async () => {
        const m = (await readLocalManifest()) || { version: 0, packages: [] };
        mutate(m);
        await writeManifest(m);
    });
    manifestQueue = run.catch(() => {});
    return run;
}

async function ensureSeasonAsset(key) {
    const name = `${key}.webp`;
    const local = await readLocalManifest();
    if (local?.packages.some((p) => p.name === name)) return true;
    if (!navigator.onLine) return false;

    try {
        const remote = await getRemoteManifest();
        const file = remote.packages?.find((p) => p.name === name);
        if (!file) throw new Error(`${name} não existe no manifest remoto`);

        await installFile(file);
        await updateLocalManifest((m) => {
            m.packages = m.packages.filter((p) => p.name !== name);
            m.packages.push(slim(file));
        });
        return true;
    } catch (err) {
        console.error('Assets - asset:', err.message);
        return false;
    }
}