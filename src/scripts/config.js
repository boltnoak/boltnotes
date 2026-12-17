function toggleConfig(el) {
    const option = el.dataset.code;

    el.classList.toggle('active');
    
    const isActive = el.classList.contains('active');

    updateConfig(option, isActive);
}
function hideShowPage(el, page) {
    const isActive = el.classList.contains('active');
    const home = window.parent.document.querySelector('iframe[src="pages/index.html"]');
    home.contentDocument.getElementById(page).style.display = isActive ? 'flex' : 'none';
}
async function updateFeturedChanger(e) {
    const isActive = e.classList.contains('active');
    const home = window.parent.document.querySelector('iframe[src="pages/index.html"]');

    home.contentDocument.querySelector('.featured-change-div').style.display = isActive ? 'flex' : 'none';
    home.contentDocument.getElementById('featured-title').style.display = isActive ? 'none' : 'flex';
    home.contentDocument.querySelector('.featured-change').style.display = isActive ? 'flex' : 'none';

    const config = await getConfig();
    home.contentDocument.querySelector(`.featured-option[data-value="${config.featured}"]`).onclick();
}
async function applyFeatured(e) {
    const featured = e.dataset.value;
    const home = window.parent.document.querySelector('iframe[src="pages/index.html"]');
    const option = home.contentDocument.querySelector(`.featured-option[data-value="${featured}"]`);
    const div = home.contentDocument.querySelector('.page-infos');

    if (option) {
        div.style.display = 'flex';
        home.contentWindow.changeFeatured(option);
    }
    if (featured === 'none') div.style.display = 'none';
}

document.addEventListener('DOMContentLoaded', async () => {
    const config = await getConfig();
    const currentFeatured = config.featured;
    const currentLang = config.language || 'en';

    const langOptions = document.querySelectorAll('.lang-option');
    langOptions.forEach(e => {
        const value = e.dataset.value;
        const isActive = value === currentLang;

        e.classList.toggle('active', isActive);
        e.addEventListener('click', async () => {
            langOptions.forEach(e => e.classList.remove('active'));
            document.querySelector(`.lang-option[data-value="${value}"]`).classList.add('active')
            await updateConfig('language', value);

            if (typeof applyLocale === 'function') applyLocale();
            if (window.parent && typeof window.parent.applyLocale === 'function') {
                if (typeof window.parent.loadLanguage === 'function') await window.parent.loadLanguage(lang);
                window.parent.applyLocale();
            }
        });
    });

    document.querySelectorAll('.theme-option').forEach(e => {
        e.classList.toggle('active', e.dataset.value === config.theme)
    });

    const selectorsContainers = document.querySelectorAll('.featured-selector-div a');
    const buttonsConfig = document.querySelectorAll('a[data-code]');
    selectorsContainers.forEach(async (e) => {
        const isActive = currentFeatured === e.dataset.value;

        e.classList.toggle('button-color', isActive);

        e.addEventListener('click', async () => {
            await changeFeatured(e.dataset.value);
        })
    });
    buttonsConfig.forEach(button => {
        const code = button.dataset.code;
        const isActive = config[code] === true;

        button.classList.toggle('active', isActive);
    });
});

function tabSwitch(el) {
    const code = el.dataset.code;
    const mainTitle = document.querySelector('.tab-configs-title');
    mainTitle.setAttribute('data-i18n', code);
    applyLocale();

    const tabs = document.querySelectorAll('.tab');
    const configs = document.querySelectorAll('.tab-configs');
    
    tabs.forEach(tab => tab.classList.remove('active'));
    el.classList.add('active');

    configs.forEach(config => config.classList.remove('active'));

    const targetConfig = document.getElementById(code);
    if (targetConfig) {
        targetConfig.classList.add('active');
    }
}

async function applySelectedTheme() {
    localStorage.removeItem('cached-theme-css');
    localStorage.removeItem('cached-theme-name');
    await applyTheme();

    if (window.parent && typeof window.parent.applyTheme === 'function') {
        window.parent.localStorage.removeItem('cached-theme-css');
        window.parent.localStorage.removeItem('cached-theme-name');
        await window.parent.applyTheme();
    }
}

async function changeTheme(selectEl) {
    const selectedTheme = selectEl.dataset.value;

    updateConfig('theme', selectedTheme);

    await applySelectedTheme();
}
async function changeFeatured(el) {
    const selectedFeatured = el;
    updateConfig('featured', selectedFeatured);

    const selectorsContainers = document.querySelectorAll('.featured-selector-div a');
    selectorsContainers.forEach(e => {
        const isActive = el === e.dataset.value;
        e.classList.toggle('button-color', isActive);
    });
}

async function checkUpdates() {
    const text = document.querySelectorAll('#checkUpdates-text');
    const btn = window.parent ? window.parent.document.getElementById('update-btn') : null;
    if (!text || text.length === 0) return;

    let downloadIniciado = false;

    showMessage(text, `${window._t['check-updates-verify']}`, 'var(--text-light-gray)');

    window.electronAPI.updates.onUpdateProgress((percent) => {
        downloadIniciado = true;
        showMessage(text, `${window._t['downloading']}... ${Math.round(percent)}%`, 'var(--text)');
    });

    window.electronAPI.updates.onUpdateReady(() => {
        showMessage(text, `${window._t['check-updates-done']}`, 'var(--blue)');
        if (btn) btn.style.display = 'flex';
    });

    try {
        const result = await window.electronAPI.updates.checkUpdates();

        if (result.status === 'available') {
            if (!downloadIniciado) {
                showMessage(text, `${window._t['new-version']} v${result.version}! ${window._t['downloading']}...`, 'var(--text)');
            }
        } else {
            showMessage(text, `${window._t['check-updates-finished']}`, 'var(--blue)');
        }
    } catch (err) {
        console.error('Erro ao buscar atualizações:', err);
        showMessage(text, 'Erro ao buscar atualizações.', 'var(--red)');
    }
}
let listenersRegistrados = false;

function showMessage(element, msg, color) {
    const elementList = element instanceof NodeList || Array.isArray(element) 
        ? element 
        : [element];

    elementList.forEach(element => {
        if (!element) return;

        element.textContent = `${msg}`;
        applyLocale();
        element.style.color = color;
        element.style.opacity = 1;
        
        if (element.timeoutId) clearTimeout(element.timeoutId);
        
        element.timeoutId = setTimeout(() => {
            element.style.opacity = 0;
        }, 3500);
    });
}

async function createBackup() {
    const buttons = document.querySelectorAll('.backup-btn');
    buttons.forEach(b => b.disabled = true);

    try {
        const res = await window.electronAPI.backup.create();

        if (res.status === 'ok') {
            showToast(`Backup saved ${res.path}`);
        } else if (res.status === 'error') {
            console.error(res.message);
            showToast(`Failed to create backup: ${res.message}`);
        }
    } finally {
        buttons.forEach(b => b.disabled = false);
    }
}

async function restoreBackup() {
    const buttons = document.querySelectorAll('.backup-btn');
    buttons.forEach(b => b.disabled = true);

    try {
        const res = await window.electronAPI.backup.restore();

        if (res.status === 'invalid') {
            showToast('Invalid file.');
        } else if (res.status === 'error') {
            console.error(res.message);
            showToast(`Failed to restore backup: ${res.message}`);
        }
    } finally {
        buttons.forEach(b => b.disabled = false);
    }
}

async function changeTheme(e) {
    const theme = e.dataset.value;
    document.querySelectorAll('.theme-option').forEach(e => {
        e.classList.toggle('active', e.dataset.value === theme)
    });

    await updateConfig('theme', theme);
    window.parent.applyTheme()
    applyTheme()
}

document.addEventListener('DOMContentLoaded', async () => {
    const versionEl = document.getElementById('app-version');
    versionEl.innerText = `v${await window.electronAPI.getAppVersion()}`;
});