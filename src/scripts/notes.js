/// CONSTANTES ///
const content = document.getElementById("noteContent");
const tablist = document.getElementById("tabs");
const titleBar = document.querySelector('.title-bar');
const noteTitleElement = document.getElementById('title-note');
const editBtn = document.getElementById("edit-note");
const newBtn = document.getElementById("newNote-add");
const toggleDeleteBtn = document.getElementById('toggleDeleteBtns');
const exitNoteBtn = document.getElementById('exit-note');
const noteView = document.querySelector('.note-view');
document.getElementById('note-list-bar').style.display = 'flex';

/// VARIÁVEIS ///
let sortableInstance = null;
let rawContent = "";
let editing = false;
let isEditingTitle = false;
let oldTitleName = "";
let saveTimeout;
let isFirstLoad = true;
let currentNote = "";
let activeDiv = null;
let showHidden = false;

/// FOLDERS ///
const MEDIA_BASE = 'documents://Notes/Media';
const BASE = 'documents://Notes';
const LIST_URL = `${BASE}/.NotesList`;

/// RENDERIZAÇÃO ///
function parseText(text) {
    return text
        // Links
        .replace(/\[([^=\]]+)=([^\]]+)\]/g, (_, label, url) => `<a href="${url}">${label}</a>`)

        // Títulos
        .replace(/^### (.*)$/gm, '<h3 class="label-m">$1</h3>')
        .replace(/^## (.*)$/gm, '<h2 class="title">$1</h2>')
        .replace(/^# (.*)$/gm, '<h1 class="title-m">$1</h1>')

        // Imagens
        .replace(/\/img\//g, () => `<div class="image-uploader-placeholder" onclick="triggerImageUpload()"><p>Escolher imagem</p></div>`)
        .replace(/\{image=([^}]+)\}/g, (_, url) => `<img loading="lazy" src="${MEDIA_BASE}/${url}" class="image">`)

        // Linhas ocultas
        .replace(/^\/\/ .*\n?/gm, "");
}
function decodeHtml(text) {
    return text
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&#039;/g, "'")
}
function getTextFromEditor() {
    return [...content.children].map(d => d.dataset.raw ?? d.textContent).join('\n');
}
const lineOf = n => (n?.nodeType === 3 ? n.parentNode : n)?.closest?.('#noteContent > div') ?? null;
function setLineRaw(d) {
    const raw = d.dataset.raw ?? d.textContent;
    delete d.dataset.raw;
    d.hidden = false;
    d.textContent = raw;
    if (!raw) d.innerHTML = '<br>';
}
function setCaret(d, off) {
    const r = document.createRange();
    const t = d.firstChild;
    if (t?.nodeType === 3) r.setStart(t, Math.min(off, t.length)); else r.setStart(d, 0);
    r.collapse(true);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
}
function caretOffset(d) {
    const s = getSelection();
    const r = document.createRange();
    r.selectNodeContents(d);
    r.setEnd(s.anchorNode, s.anchorOffset);
    return r.toString().length;
}
function scheduleSave() {
    clearTimeout(saveTimeout);
    saveTimeout = setTimeout(() => {
        rawContent = getTextFromEditor();
        saveNote().catch(e => console.error("Erro ao salvar:", e));
    }, 500);
}

function highlightLinks() {
    if (!window.CSS || !CSS.highlights) return;
    CSS.highlights.delete('lk-sym');
    CSS.highlights.delete('lk-title');
    CSS.highlights.delete('lk-url');
    const d = activeDiv;
    if (!d?.isConnected) return;

    const sym = [], title = [], url = [];
    const re = /\[([^=\]\n]+)=([^\]\n]+)\]/g;
    const walker = document.createTreeWalker(d, NodeFilter.SHOW_TEXT);
    let node;

    while ((node = walker.nextNode())) {
        const mk = (a, b) => {
            const r = new Range();
            r.setStart(node, a);
            r.setEnd(node, b);
            return r;
        };
        re.lastIndex = 0;
        let m;
        while ((m = re.exec(node.data))) {
            const s = m.index;
            const t0 = s + 1, t1 = t0 + m[1].length;
            const u0 = t1 + 1, u1 = u0 + m[2].length;
            sym.push(mk(s, t0), mk(t1, u0), mk(u1, u1 + 1));
            title.push(mk(t0, t1));
            url.push(mk(u0, u1));
        }
    }

    CSS.highlights.set('lk-sym', new Highlight(...sym));
    CSS.highlights.set('lk-title', new Highlight(...title));
    CSS.highlights.set('lk-url', new Highlight(...url));
}

function renderContent() {
    editing = true;
    content.innerHTML = '';
    rawContent.split('\n').forEach(l => {
        const d = document.createElement('div');
        d.dataset.raw = l;
        content.appendChild(d);
        setLineRendered(d);
    });
    activeDiv = null;
}

/// CARREGAR / SALVAR ///
const noteUrl = (name) => `${BASE}/${encodeURIComponent(name)}.txt`;

async function renameNote(oldName, newName) {
    const cleanOld = oldName.trim();
    const cleanNew = newName.trim();

    if (!cleanNew) throw new Error('O novo nome não pode ser vazio.');
    if (cleanOld === cleanNew) return { success: true, newName: cleanNew };

    const oldRes = await fetch(noteUrl(cleanOld));
    if (!oldRes.ok) {
        throw new Error('O arquivo original da nota não foi encontrado.');
    }
    const content = await oldRes.text();

    const exists = await fetch(noteUrl(cleanNew));
    if (exists.ok) {
        throw new Error(`Já existe uma nota chamada "${cleanNew}".`);
    }

    const putRes = await fetch(noteUrl(cleanNew), { method: 'PUT', body: content });
    if (!putRes.ok) throw new Error('Falha ao criar a nota com o novo nome.');

    const listRes = await fetch(LIST_URL);
    if (listRes.ok) {
        const text = await listRes.text();
        const updated = text
        .split(/\r?\n/)
        .map((line) => (line.trim() === cleanOld ? cleanNew : line))
        .join('\n');

        const listPut = await fetch(LIST_URL, { method: 'PUT', body: updated });
        if (!listPut.ok) {
            await fetch(noteUrl(cleanNew), { method: 'DELETE' });
            throw new Error('Falha ao atualizar a lista de notas.');
        }
    }

    await fetch(noteUrl(cleanOld), { method: 'DELETE' });

    return { success: true, newName: cleanNew };
}

async function safeFetch(url, options) {
    try {
        return await fetch(url, options);
    } catch {
        return { ok: false, status: 0, text: async () => '' };
    }
}

async function createNoteFile(name) {
    const clean = name.trim();
    if (!clean) throw new Error('O nome da nota não pode ser vazio.');

    const exists = await safeFetch(noteUrl(clean));
    if (!exists.ok) {
        const put = await safeFetch(noteUrl(clean), { method: 'PUT', body: '' });
        if (!put.ok) throw new Error('Falha ao criar a nota.');
    }

    const listRes = await safeFetch(LIST_URL);
    const text = listRes.ok ? await listRes.text() : '';
    const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '');

    if (!lines.includes(clean)) {
        lines.unshift(clean);
        const listPut = await safeFetch(LIST_URL, { method: 'PUT', body: lines.join('\n') });
        if (!listPut.ok) throw new Error('Falha ao atualizar a lista de notas.');
    }

    return clean;
}
async function safeFetch(url, options) {
    try {
        return await fetch(url, options);
    } catch {
        return { ok: false, status: 0, text: async () => '' };
    }
}

async function deleteNoteFile(name) {
    const clean = name.trim();

    const listRes = await safeFetch(LIST_URL);
    if (listRes.ok) {
        const text = await listRes.text();
        const lines = text.split(/\r?\n/).filter((l) => l.trim() !== clean);

        const listPut = await safeFetch(LIST_URL, { method: 'PUT', body: lines.join('\n') });
        if (!listPut.ok) throw new Error('Falha ao atualizar a lista de notas.');
    }

    const del = await safeFetch(noteUrl(clean), { method: 'DELETE' });
    if (!del.ok) throw new Error('Falha ao apagar a nota.');

    return clean;
}
async function saveNoteFile(name, content) {
    const clean = name.trim();
    if (!clean) throw new Error('O nome da nota não pode ser vazio.');

    let res;
    try {
        res = await fetch(noteUrl(clean), { method: 'PUT', body: content ?? '' });
    } catch {
        throw new Error('Falha ao salvar a nota.');
    }

    if (!res.ok) throw new Error('Falha ao salvar a nota.');
}
async function saveNotesOrder(content) {
    const body = Array.isArray(content) ? content.join('\n') : (content ?? '');

    let res;
    try {
        res = await fetch(LIST_URL, { method: 'PUT', body });
    } catch {
        throw new Error('Falha ao salvar a ordem das notas.');
    }

    if (!res.ok) throw new Error('Falha ao salvar a ordem das notas.');
}
const mediaUrl = (fileName) => `${MEDIA_BASE}/${encodeURIComponent(fileName)}`;

const ALLOWED_EXT = ['jpg', 'jpeg', 'png', 'gif', 'webp'];

function pickImageFile() {
    return new Promise((resolve) => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = ALLOWED_EXT.map((e) => `.${e}`).join(',');

        input.addEventListener('change', () => resolve(input.files?.[0] ?? null));
        input.addEventListener('cancel', () => resolve(null));

        input.click();
    });
}

async function selectAddImage() {
    const file = await pickImageFile();
    if (!file) return null;

    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (!ALLOWED_EXT.includes(ext)) return null;

    const uniqueFileName = `img_${Date.now()}.${ext}`;

    try {
        const res = await fetch(mediaUrl(uniqueFileName), { method: 'PUT', body: file });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return uniqueFileName;
    } catch (error) {
        console.error('Erro ao salvar a imagem:', error?.message ?? error);
        return null;
    }
}

async function loadNotes() {
    const res = await fetch(`${BASE}/.NotesList`);
    const data = await res.text();
    const names = data.split("\n").map(l => l.trim()).filter(Boolean);

    tablist.innerHTML = names.map(name =>
        `<p class="tab button" data-name="${name}">
            <span class="tab-name">${name}</span>
            <i id="delete-note" class="fa-solid fa-trash" style="display: none;"></i>
        </p>`).join("");

    if (sortableInstance) sortableInstance.destroy();
    sortableInstance = Sortable.create(tablist, {
        animation: 150,
        handle: '.tab',
        direction: 'vertical',
        forceFallback: true,
        fallbackOnBody: true,
        onEnd: async () => {
            const newOrder = [...tablist.querySelectorAll('.tab')].map(e => e.dataset.name).join('\n');
            await saveNotesOrder(newOrder);
        }
    });
}

tablist.addEventListener("click", (e) => {
    if (e.target.closest("#delete-note")) {
        const tab = e.target.closest(".tab");
        if (tab) deleteNote(tab.dataset.name);
        return;
    }
    const tab = e.target.closest(".tab");
    if (!tab) return;
    openTab(tab);
});

function openTab(tab) {
    if (!tab) return;
    currentNote = tab.dataset.name;
    openNote(tab, false);
}

async function openNote(tab, edit = false) {
    const name = tab.dataset.name;
    const safeName = encodeURIComponent(name);

    try {
        const res = await fetch(`${BASE}/${safeName}.txt`);
        if (!res.ok) throw new Error("Nota não encontrada");
        const data = await res.text();

        rawContent = decodeHtml(data);
        editing = edit;
        // editBtn.className = editing ? "button fa-solid fa-unlock" : "button fa-solid fa-lock";

        renderContent();
        noteTitleElement.textContent = name;
        window.location.hash = safeName;
        // document.getElementById('note-list-bar').style.display = 'none';
        document.querySelector('.note-view').style.display = 'flex';
        // document.getElementById('open-note-bar').style.display = 'flex';
    } catch (err) {
        console.error("Erro ao carregar a nota:", err);
    }
}

async function saveNote() {
    if (!currentNote) return;
    await saveNoteFile(currentNote, rawContent);
}

async function deleteNote(name) {
    await deleteNoteFile(name);
    await loadNotes();

    if (!tablist.querySelector('.tab')) {
        rawContent = '';
        content.innerHTML = '';
    }
}

async function createNote() {
    const baseName = 'Nova nota';
    let name = baseName;
    let counter = 1;
    while ([...tablist.querySelectorAll('.tab')].some(t => t.dataset.name === name)) {
        name = `${baseName} (${counter})`;
        counter++;
    }

    rawContent = '';
    content.innerHTML = '';

    try {
        await createNoteFile(name);
        await loadNotes();
    } catch (err) {
        console.error("Erro ao criar nota:", err);
    }
}
async function exitNote() {
    clearTimeout(saveTimeout);
    if (editing) {
        rawContent = getTextFromEditor();
        await saveNote();
        editing = false;
    }
    closeElement(noteView, 'is-closing');
}

/// EDIÇÃO ///
async function editToggle() {
    editing = !editing;
    if (!editing) {
        rawContent = getTextFromEditor();
        await saveNote();
    }
    // editBtn.className = editing ? "button fa-solid fa-unlock" : "button fa-solid fa-lock";
    renderContent();
}
const headingClass = t =>
    /^### /.test(t) ? 'label-m' : /^## /.test(t) ? 'title' : /^# /.test(t) ? 'title-m' : '';

function refreshActive() {
    highlightLinks();
    CSS.highlights.delete('md-sym');
    const d = activeDiv;
    if (!d?.isConnected) return;
    d.className = headingClass(d.textContent);
    const m = d.textContent.match(/^#{1,3} /);
    const t = d.firstChild;
    if (!m || t?.nodeType !== 3) return;
    const r = new Range();
    r.setStart(t, 0);
    r.setEnd(t, m[0].length);
    CSS.highlights.set('md-sym', new Highlight(r));
}
const isHiddenLine = raw => /^\/\/ /.test(raw);
function setLineRendered(d) {
    const raw = d.dataset.raw ?? d.textContent;
    d.className = '';
    d.dataset.raw = raw;
    if (isHiddenLine(raw)) {
        d.hidden = !showHidden;
        if (showHidden) {
            d.innerHTML = parseText(raw.slice(3)) || '<br>';
            d.classList.add('hidden-line');
        } else {
            d.innerHTML = '<br>';
        }
        return;
    }
    d.hidden = false;
    d.innerHTML = parseText(raw) || '<br>';
}

// content.addEventListener('input', () => {
//     if (!editing) return;
//     rawContent = getTextFromEditor();
//     highlightLinks();
//     clearTimeout(saveTimeout);
//     saveTimeout = setTimeout(() => {
//         saveNote().catch(e => console.error("Erro ao salvar:", e));
//     }, 500);
// });
content.addEventListener('mousedown', (e) => {
    if (e.target.closest('[data-raw] a, .image-uploader-placeholder')) e.preventDefault();
});

content.addEventListener("click", (e) => {
    const link = e.target.closest('a');
    if (!link) return;
    e.preventDefault();
    const url = link.getAttribute('href');
    if (url) window.electronAPI.openLink(url);
});

async function triggerImageUpload() {
    const imageProtocolPath = await selectAddImage();
    if (!imageProtocolPath) return;

    rawContent = rawContent.replace('/img/', `{image=${imageProtocolPath}}`);
    renderContent();
    await saveNote();
}

/// TÍTULO ///
noteTitleElement.addEventListener('click', () => {
    if (isEditingTitle) return;
    oldTitleName = noteTitleElement.textContent.trim();
    isEditingTitle = true;
    noteTitleElement.contentEditable = true;
    noteTitleElement.focus();
});
document.addEventListener('selectionchange', () => {
    const s = getSelection();
    if (!s.rangeCount || !content.contains(s.anchorNode)) return;
    const d = lineOf(s.anchorNode);
    if (!d || d === activeDiv) return;
    const prev = activeDiv;
    activeDiv = d;
    if (prev?.isConnected) setLineRendered(prev);
    if (d.dataset.raw !== undefined) { setLineRaw(d); setCaret(d, d.textContent.length); }
    refreshActive();
});

content.addEventListener('focus', () => {
    if (editing) return;
    editing = true;
    renderContent();
    const r = document.createRange();
    r.selectNodeContents(content);
    r.collapse(false);
    const s = getSelection();
    s.removeAllRanges();
    s.addRange(r);
});

content.addEventListener('blur', () => {
    if (activeDiv?.isConnected) setLineRendered(activeDiv);
    activeDiv = null;
    clearTimeout(saveTimeout);
    rawContent = getTextFromEditor();
    saveNote().catch(console.error);
});

document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'h') {
        e.preventDefault();
        showHidden = !showHidden;
        [...content.children].forEach(d => {
            if (d !== activeDiv && isHiddenLine(d.dataset.raw ?? '')) setLineRendered(d);
        });
    }
});
content.addEventListener('keydown', (e) => {
    const d = activeDiv, s = getSelection();
    if (!d || !s.isCollapsed) return;
    const off = caretOffset(d), text = d.textContent;

    if (e.key === 'Enter') {
        e.preventDefault();
        const nd = document.createElement('div');
        d.after(nd);
        d.textContent = text.slice(0, off);
        nd.textContent = text.slice(off);
        if (!nd.textContent) nd.innerHTML = '<br>';
        activeDiv = nd;
        setLineRendered(d);
        setCaret(nd, 0);
        refreshActive();
        scheduleSave();
    } else if (e.key === 'Backspace' && off === 0 && d.previousElementSibling) {
        e.preventDefault();
        const p = d.previousElementSibling;
        const pr = p.dataset.raw ?? p.textContent;
        d.textContent = pr + text;
        p.remove();
        setCaret(d, pr.length);
        scheduleSave();
    } else if (e.key === 'Delete' && off === text.length && d.nextElementSibling) {
        e.preventDefault();
        const n = d.nextElementSibling;
        d.textContent = text + (n.dataset.raw ?? n.textContent);
        n.remove();
        setCaret(d, off);
        scheduleSave();
    }
});
content.addEventListener('paste', (e) => {
    e.preventDefault();
    const t = e.clipboardData.getData('text/plain').replace(/\r?\n/g, ' ');
    document.execCommand('insertText', false, t);
});
content.addEventListener('input', () => { highlightLinks(); refreshActive(); scheduleSave(); });


async function finishTitleEdit() {
    if (!isEditingTitle) return;

    noteTitleElement.contentEditable = false;
    isEditingTitle = false;

    const newName = noteTitleElement.textContent.trim();
    const cleanOldName = oldTitleName.trim();

    if (!newName || newName === cleanOldName) {
        noteTitleElement.textContent = cleanOldName;
        return;
    }

    if (!/^[a-z0-9 áéíóúâêîôûãõçíàèìòù()]+$/i.test(newName)) {
        alert(`Nome inválido.`);
        noteTitleElement.textContent = cleanOldName;
        return;
    }

    try {
        await renameNote(cleanOldName, newName);
        window.location.hash = encodeURIComponent(newName);
        await loadNotes();
    } catch (err) {
        console.error("Erro ao renomear o título:", err);
        alert("Não foi possível salvar o novo nome.");
        noteTitleElement.textContent = cleanOldName;
    }
}

/// ATALHOS ///
// editBtn.addEventListener('click', async (event) => {
//     await editToggle(event);
// });
newBtn.addEventListener('click', createNote);

toggleDeleteBtn.addEventListener('click', () => {
    const deleteBtns = document.querySelectorAll('#delete-note');
    const isVisible = [...deleteBtns].some(btn => btn.style.display !== 'none');
    deleteBtns.forEach(btn => { btn.style.display = isVisible ? 'none' : 'block'; });
});

document.addEventListener('keydown', async (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (editing) await editToggle();
    }
});

/// INICIALIZAÇÃO ///
loadNotes().catch(err => console.error("Erro ao carregar notas no início:", err));