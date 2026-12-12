/// VARIÁVEIS ///
let cachedSeasons = null;
let cachedChapters = null;
let saveTimeout = null;
let statsReady = false;
let reviews = {};
let stats = {};

document.addEventListener('DOMContentLoaded', () => {
    const fortniteHomeBtn = document.getElementById('fortnite');
    const savedUrl = sessionStorage.getItem('fortniteLastUrl') || "";

    if (fortniteHomeBtn && savedUrl) {
        fortniteHomeBtn.href = `pages/fortnite.html?num=${savedUrl}`;
    }
});
document.querySelectorAll('.page[href]').forEach(a => {
    a.addEventListener('click', e => {
        e.preventDefault();
        window.parent.navigateShell(a.getAttribute('href'));
    });
});

const FORTNITE_STATS = "Fortnite/stats.json";

function buildIconPattern(el, cell = 64) {
    const icons = (el.dataset.icons || '').split(',').map(s => s.trim()).filter(Boolean);
    if (!icons.length) return;

    const { width, height } = el.getBoundingClientRect();
    if (!width || !height) return;

    const n = Math.ceil(Math.hypot(width, height) / cell) + 1;

    const grid = document.createElement('div');
    grid.className = 'icon-pattern-grid';
    grid.style.setProperty('--n', n);
    grid.style.setProperty('--cell', `${cell}px`);

    const frag = document.createDocumentFragment();
    for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
            const i = document.createElement('i');
            i.className = `fa-solid ${icons[(r + c) % icons.length]}`;
            frag.appendChild(i);
        }
    }
    grid.appendChild(frag);
    el.replaceChildren(grid);
}
document.querySelectorAll('.icon-pattern').forEach(el => buildIconPattern(el));

function getSeasonStats(code) {
    return (window.stats[code] ??= { rating: "N/A", levels: "0", wins: "0", locked: false });
}
let saveQueue = Promise.resolve();
function saveStats() {
    const run = saveQueue.then(() => saveJson(FORTNITE_STATS, window.stats));
    saveQueue = run.catch(() => {});
    return run;
}
async function initFortniteData() {
    try {
        const statsData = await loadJson(FORTNITE_STATS);
        if (statsData !== null && (typeof statsData !== 'object' || Array.isArray(statsData))) {
            throw new Error("stats.json inválido");
        }
        window.stats = statsData ?? {};
        statsReady = true;
    } catch (err) {
        console.error("Falha ao ler stats, nada será salvo", err);
    }
}

function changeFeatured(el) {
    const code = el.dataset.value;
    const featuredPanels = document.querySelectorAll('.featured-panel');
    const options = document.querySelectorAll('.featured-option');

    featuredPanels.forEach(el => {
        const singleFeaturedName = document.querySelector('#featured-title span');
        const singleFeaturedIcon = document.querySelector('#featured-title i');
        const optionName = document.querySelector(`.featured-option[data-value="${code}"] span`);
        const optionIcon = document.querySelector(`.featured-option[data-value="${code}"] i`);

        const isActive = el.dataset.value === code;
        el.style.display = isActive ? 'flex' : 'none';

        singleFeaturedName.textContent = optionName.textContent;
        singleFeaturedIcon.className = optionIcon.className;
    })
    options.forEach(el => {
        const isActive = el.dataset.value === code;
        el.classList.toggle('active', isActive);
    })
}

document.addEventListener('DOMContentLoaded', async () => {
    const config = await getConfig();
    const currentFeatured = config.featured;
    const currentFeaturedLang = currentFeatured.replace(/_/g, '-') || 'playing-now';

    const multipleFeatured = document.querySelector('.featured-change-div');
    const featuredToggles = document.querySelector('.featured-change');
    const singleFeatured = document.getElementById('featured-title');
    const isMultipleFeatured = config.show_featured_changer;

    multipleFeatured.style.display = isMultipleFeatured ? 'flex' : 'none';
    singleFeatured.style.display = !isMultipleFeatured ? 'flex' : 'none';
    featuredToggles.style.display = isMultipleFeatured ? 'flex' : 'none';

    const featuredDiv = document.querySelector('.page-infos');
    const featuredActiveOption = document.querySelector(`.featured-option[data-value="${currentFeatured}"]`);
    const featuredIcon = document.querySelector('#featured-title i');
    const featuredTitle = document.querySelector('.featured-title-text');

    const isNone = currentFeatured === 'none';
    const isBacklog = currentFeatured === 'playing_now';
    const isFNFastEdit = currentFeatured === 'fn_fast_edit';

    featuredDiv.style.display = isNone ? 'none' : 'flex';
    featuredIcon.classList.toggle('fa-gamepad', isBacklog);
    featuredIcon.classList.toggle('fa-square-poll-horizontal', isFNFastEdit);
    featuredTitle.textContent = `${window._t[currentFeaturedLang]}`;
    changeFeatured(featuredActiveOption);

    const toggles = [
        ['notes_on_home', document.getElementById('notes')],
        ['backlog_on_home', document.getElementById('games')],
        ['fortnite_on_home', document.getElementById('fortnite')]
    ]
    for (const [key, value] of toggles) value.style.display = config[key] ? 'flex' : 'none';

    requestAnimationFrame(() => {
        document.body.classList.add('ready');
    });
});

////////////////
/// FORTNITE ///
////////////////
const isChapterKey = (key) => /^chapter\d+$/i.test(key);
function getChapterOf(code) {
    const key = cachedSeasons?.[code]?.chapter;
    if (!key) return null;
    return { key, name: cachedChapters?.[key]?.name ?? key };
}
function getChapterShort(key) {
    const num = key.match(/^chapter(\d+)$/i)?.[1];
    return num ? `C${num}` : `${cachedChapters?.[key]?.name ?? key} `;
}
function getChapterNumbers() {
    return Object.keys(cachedChapters || {})
        .filter(isChapterKey)
        .map(key => parseInt(key.replace(/\D/g, ''), 10))
        .sort((a, b) => a - b);
}

function flattenSeasons(raw) {
    const flat = {};
    for (const [chapterKey, chapter] of Object.entries(raw)) {
        if (!chapter || typeof chapter !== 'object') continue;
        for (const [code, info] of Object.entries(chapter)) {
            if (!info || typeof info !== 'object') continue;
            flat[code] = { ...info, chapter: chapterKey };
        }
    }
    return flat;
}
async function loadCloudChapters() {
    if (cachedChapters) return cachedChapters;

    const config = await getConfig();
    const language = config.language || "en";
    const url = `https://gist.githubusercontent.com/boltnoak/a836e64254fca6d8263c6d66347e021d/raw/fn-seasons-${language}.json`;

    const content = await fetchWithCache(url, `fn-seasons-${language}`);
    cachedChapters = content || {};
    cachedSeasons = flattenSeasons(cachedChapters);
    return cachedChapters;
}
async function loadCloudSeasonInfo() {
    if (!cachedSeasons) await loadCloudChapters();
    return cachedSeasons;
}

function getLatestSeason(data) {
    const latest = Object.entries(data)[0];
    const [code, season] = latest;
    return { code, season } || null;
}

async function initFeaturedFortnite() {
    await initFortniteData();
    const seasons = await loadCloudSeasonInfo();
    const latest = getLatestSeason(seasons);
    if (!latest) return;

    const { code, season } = latest;

    await ensureSeasonPackage(code);

    const chapter = getChapterOf(code);
    const chapterLabel = getChapterShort(chapter.key);

    await applyLocale();
    const seasonLabel = window._t?.['fn-season'];
    const seasonLetter = seasonLabel ? seasonLabel.trim().charAt(0).toUpperCase() : 'T';
    const isMiniSeason = /ms\d+$/i.test(code);
    const match = isMiniSeason ? null : code.toUpperCase().match(/S(\d+)$/);
    let prefix = '';
    if (match) {
        prefix = `${chapterLabel} | ${seasonLabel} ${match[1]}`;
        if (season.name) prefix = `${chapterLabel}${seasonLetter}${match[1]} | ${season.name}`;
    } else if (isMiniSeason) {
        prefix = `${season.name}`;
    } else {
        prefix = `${seasonLabel} ${season.name}`;
    }

    document.getElementById('recent-season-name').textContent = prefix.trim();
    document.querySelector('.recent-season').dataset.season = code;

    await fillValues();
    const status = document.querySelectorAll('.status-info');
    status.forEach((e) => e.classList.add('ready'));
    document.getElementById('recentSeason-image').src = `documents://Fortnite/Assets/${code}.webp`;
}

window.reloadFortnite = async () => {
    cachedChapters = null;
    cachedSeasons = null;
    await initFeaturedFortnite();
};

async function updateStatsJSON(status, mode, el) {
    if (!statsReady) return;

    const code = document.querySelector('.recent-season').dataset.season;
    const season = getSeasonStats(code);
    const previous = season[status];
    const current = Number(previous) || 0;
    season[status] = String(mode ? current + 1 : Math.max(0, current - 1));

    try {
        await saveStats();
    } catch (error) {
        console.error(error);
        season[status] = previous;
        return;
    }

    el.textContent = season[status];
    const levelsBar = document.querySelector('.level-progress-bar-fill');
    const levelsText = document.querySelector('.level-progress-text');
    const percent = Math.max(0, Math.min((season.levels / 200) * 100, 100));
    const formatted = percent % 1 === 0 ? percent.toFixed(0) : percent.toFixed(0);
    levelsText.textContent = `${window._t['progress']} - ${formatted}%`;
    levelsBar.style.width = `${formatted}%`;
}

async function fillValues() {
    const code = document.querySelector('.recent-season').dataset.season;
    const season = window.stats?.[code] || {};
    
    const levels = document.querySelector('.status-level');
    const wins = document.querySelector('.status-win');
    const levelsBar = document.querySelector('.level-progress-bar-fill');
    const levelsText = document.querySelector('.level-progress-text');
    const levelAdd = document.querySelector('.statusLevel-add');
    const levelMinus = document.querySelector('.statusLevel-minus');
    const winAdd = document.querySelector('.statusWin-add');
    const winMinus = document.querySelector('.statusWin-minus');

    levels.textContent = season.levels || "1";
    wins.textContent = season.wins || "0";
    
    const percent = Math.max(0, Math.min((season.levels / 200) * 100, 100));
    const formatted = percent % 1 === 0 ? percent.toFixed(0) : percent.toFixed(0);
    levelsText.textContent = `${window._t['progress']} - ${formatted}%`;
    levelsBar.style.width = `${formatted}%`;

    levelAdd.onclick = async () => await updateStatsJSON('levels', true, levels);
    levelMinus.onclick = async () => await updateStatsJSON('levels', false, levels);
    winAdd.onclick = async () => await updateStatsJSON('wins', true, wins);
    winMinus.onclick = async () => await updateStatsJSON('wins', false, wins);
}

initFeaturedFortnite();