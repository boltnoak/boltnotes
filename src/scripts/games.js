const FILE = "Games/games.json";
const CAMPAIGNS_FILE = "Games/campaigns.json";
const ACHIEVEMENTS_FILE = "Games/achievements.json";
const NOTES_FILE = "Games/notes.json";

let deleteMode = false;
let gameToDelete = null;

const coverCache = new Map();
function applyCachedCover(game) {
    const c = coverCache.get(game.name);
    if (!c) return false;
    game._cachedCover = c.cover;
    game._cachedHero = c.hero;
    game._cachedLogo = c.logo;
    return true;
}
function disposeCards(container) {
    container?.querySelectorAll('.game').forEach(c => {
        gameCardObserver.unobserve(c);
        c.gameData = null;
    });
}

function enableWheelScroll(selector) {
    const panel = document.querySelector(selector);
    if (!panel) return;

    const storageKey = `scrollPos:${selector}`;
    const cards = () => [...panel.querySelectorAll('.game')];
    const padTop = () => parseFloat(getComputedStyle(panel).paddingTop) || 0;

    const posOf = (card) =>
        card.getBoundingClientRect().top - panel.getBoundingClientRect().top
        + panel.scrollTop - panel.clientTop - padTop();

    const closestIndex = (list) => {
        let best = 0, bestDist = Infinity;
        list.forEach((c, i) => {
            const d = Math.abs(posOf(c) - panel.scrollTop);
            if (d < bestDist) { bestDist = d; best = i; }
        });
        return best;
    };

    const saveCurrent = () => {
        const list = cards();
        if (list.length) localStorage.setItem(storageKey, list[closestIndex(list)].dataset.id);
    };

    if (!panel._wheelBound) {
        panel._wheelBound = true;
        let locked = false;

        panel.addEventListener('wheel', (e) => {
            e.preventDefault();
            if (locked) return;

            const list = cards();
            if (!list.length) return;

            const next = Math.min(list.length - 1,
                         Math.max(0, closestIndex(list) + (e.deltaY > 0 ? 1 : -1)));

            panel.scrollTo({ top: posOf(list[next]), behavior: 'smooth' });

            locked = true;
            setTimeout(() => { locked = false; }, 250);

            clearTimeout(panel._saveTimeout);
            panel._saveTimeout = setTimeout(saveCurrent, 400);
        }, { passive: false });
    }

    const restore = () => {
        if (!panel.offsetParent) return false;
        const savedId = localStorage.getItem(storageKey);
        const target = savedId && panel.querySelector(`.game[data-id="${CSS.escape(savedId)}"]`);
        panel.scrollTo({ top: target ? posOf(target) : 0, behavior: 'instant' });
        return true;
    }

    requestAnimationFrame(restore);

    if (!panel._visObserver) {
        let lastH = panel.clientHeight;
        panel._visObserver = new ResizeObserver(() => {
            const h = panel.clientHeight;
            if (lastH === 0 && h > 0) restore();
            lastH = h;
        });
        panel._visObserver.observe(panel);
    }
}

function parseBRDate(dateStr) {
    if (!dateStr || typeof dateStr !== 'string') return null;
    
    const parts = dateStr.split('/');
    if (parts.length !== 3) return null;
    
    const day = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1;
    const year = parseInt(parts[2], 10);
    
    return new Date(year, month, day);
}

let renderIdGames = 0;
let renderIdAchie = 0;

const gameRating = g => Number(g.rating) || 0;
const GAME_SORTERS = {
    "date-recent": (a, b) => b._completeMs - a._completeMs,
    "date-old":    (a, b) => a._completeMs - b._completeMs,
    "rating-high": (a, b) => gameRating(b) - gameRating(a),
    "rating-low":  (a, b) => gameRating(a) - gameRating(b),
};

let gamesView = null;
let achieView = null;

function reorderView(view, container) {
    if (!view?.ready || !container) return false;

    const sort = document.querySelector(".sortingOptions-trigger")?.dataset.value || "date-recent";
    const sorter = GAME_SORTERS[sort];

    const completed = [...view.completed];
    const backlog = [...view.backlog];
    if (sorter) completed.sort(sorter);
    if (sorter && sort.startsWith("rating")) backlog.sort(sorter);

    const frag = document.createDocumentFragment();
    for (const g of [...backlog, ...completed]) {
        const card = view.cards.get(g.name);
        if (card) frag.appendChild(card);
    }
    container.appendChild(frag);
    return true;
}

const gameCardObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach(async (entry) => {
        if (!entry.isIntersecting) return;

        const card = entry.target;
        observer.unobserve(card);

        const game = card.gameData;

        try {
            if (!game._cachedCover && !applyCachedCover(game)) {
                const { cover, hero, logo } = await ensureCover({
                    appid: game.appid, name: game.name,
                    cover: game.cover, hero: game.hero, logo: game.logo
                });
                coverCache.set(game.name, { cover, hero, logo });
                applyCachedCover(game);
            }
        } catch (e) {
            console.error("Erro ao carregar capa:", game.name, e);
            return;
        }

        const img = card.querySelector('.game-cover');
        if (!card.isConnected || !img || !game._cachedCover) return;

        const preloader = new Image();
        preloader.onload = () => {
            img.src = preloader.src;
            img.animate([{ opacity: 0 }, { opacity: 1 }], {
                duration: 400,
                easing: 'ease-in-out'
            });
        };
        preloader.src = game._cachedCover;
    });
}, {
    rootMargin: "200px"
});

async function loadGames() {
    const myRenderId = ++renderIdGames;
    gamesView = null;

    const [dbGames, stats] = await Promise.all([loadGamesDB(), loadStatus()]);
    if (myRenderId !== renderIdGames) return;

    const playingNow = document.querySelector(".playingNow-panel");
    const toPlayDiv = document.querySelector(".toPlay-panel");
    const list = document.getElementById("view-campaigns");
    if (!playingNow || !toPlayDiv) return;
    disposeCards(playingNow); disposeCards(toPlayDiv); disposeCards(list);

    const sort = document.querySelector(".sortingOptions-trigger")?.dataset.value || "date-recent";
    const listaStats = Array.isArray(stats) ? stats : (stats.games || []);

    const dbByAppid = new Map();
    const dbByName = new Map();
    for (const g of (Array.isArray(dbGames) ? dbGames : [])) {
        if (g.appid != null) dbByAppid.set(String(g.appid), g);
        if (g.name) dbByName.set(g.name.toLowerCase(), g);
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const playing = [], toPlay = [], backlog = [], completed = [];

    for (const local of listaStats) {
        const db = (local.appid != null && dbByAppid.get(String(local.appid)))
                || (local.name && dbByName.get(local.name.toLowerCase()))
                || {};
        const game = { ...db, ...local };
        const status = (game.status || "").toLowerCase().trim();

        game._status = status;
        game.isPreOrder = false;

        if (status === "jogando") playing.push(game);
        else if (status === "ajogar") toPlay.push(game);
        else if (status === "zerado") {
            game._completeMs = parseBRDate(game.completeDate)?.getTime() || 0;
            completed.push(game);
        } else {
            if (!(game.storyProgress > 0)) {
                const rd = parseBRDate(game.releaseDate);
                game.isPreOrder = !!rd && rd > today;
            }
            backlog.push(game);
        }
    }

    completed.sort((a, b) => a._completeMs - b._completeMs);
    completed.forEach((g, i) => g._completedIndex = i + 1);

    const backlogBase = [...backlog];
    const sorter = GAME_SORTERS[sort];
    if (sorter) completed.sort(sorter);
    if (sorter && sort.startsWith("rating")) backlog.sort(sorter);

    const makeCards = (items, isPlaying) =>
        Promise.all(items.map(g => createGameCard(g, isPlaying, g._completedIndex)));

    const fadeIn = cards => requestAnimationFrame(() => {
        cards.forEach((card, i) => setTimeout(() => {
            if (myRenderId === renderIdGames) card.classList.add("fade-in");
        }, Math.min(i, 15) * 40));
    });

    const [playingCards, toPlayCards] = await Promise.all([
        makeCards(playing, true),
        makeCards(toPlay, false)
    ]);
    if (myRenderId !== renderIdGames) return;

    playingNow.replaceChildren(...playingCards);
    if (!playingCards.length) {
        const el = document.createElement("p");
        el.className = 'gamepanel-no-games';
        await applyLocale();
        el.textContent = window._t["playing-now-nogames"] || 'Nenhum jogo em andamento';
        playingNow.append(el);
    }

    toPlayDiv.replaceChildren(...toPlayCards);
    if (!toPlayCards.some(c => !c.classList.contains("no-campaign"))) {
        const el = document.createElement("p");
        el.className = 'gamepanel-no-games';
        el.textContent = `${window._t['to-play-nogames']}`;
        toPlayDiv.append(el);
    }

    fadeIn(playingCards);
    fadeIn(toPlayCards);

    const others = [...backlog, ...completed];
    const BATCH = 30;

    list?.replaceChildren();

    if (list) for (let i = 0; i < others.length; i += BATCH) {
        const cards = await makeCards(others.slice(i, i + BATCH), false);
        if (myRenderId !== renderIdGames) return;

        if (i === 0) list.replaceChildren(...cards);
        else list.append(...cards);

        fadeIn(cards);
    }

    gamesView = {
        ready: true,
        backlog: backlogBase,
        completed,
        cards: new Map(Array.from(list?.children ?? [], c => [c.dataset.id, c]))
    };

    applyLocale();
    enableWheelScroll(".playingNow-panel");

    if (!others.length) {
        const el = document.createElement("p");
        el.className = "gamepanel-no-games";
        await applyLocale();
        el.textContent = `${window._t['nogames']}`;
        list.appendChild(el);
    }
}
async function createGameCard(game, isPlaying = false, completedIndex = null) {
    const div = document.createElement("div");
    div.className = "game";
    const img = document.createElement("img");
    img.className = "game-cover";

    if (game.isPreOrder === true) div.classList.add("pre-order");
    if (game.hasCampaign === false) div.classList.add("no-campaign");

    const gameInfo = document.createElement("div");
    gameInfo.className = "game-info";
    const title = document.createElement("p");
    title.className = "game-title";
    const statusDiv = document.createElement('div');
    statusDiv.className = 'status-div';
    const tag = document.createElement("span");
    tag.className = "status";
    const ratingSpan = document.createElement("span");
    ratingSpan.className = "rating";
    const tagFill = document.createElement("span");
    tagFill.className = "status-fill";
    tagFill.style.width = "100%";

    gameInfo.appendChild(title);

    const status = (game.status || "").toLowerCase().trim();
    const rating = game.rating;

    const underlineOpacity = '70%,transparent';

    const ratingLevels = [
        { test: r => r == 10, i18n: 'excellent', color: 'yellow',      line: 'yellow-light' },
        { test: r => r >= 8,  i18n: 'great',     color: 'green-light', line: 'green-light'  },
        { test: r => r > 7,   i18n: 'very-good',  color: 'blue',        line: 'blue-light'   },
        { test: r => r > 6,   i18n: 'good',       color: 'blue',        line: 'blue-light'   },
        { test: r => r > 4,   i18n: 'average',    color: 'orange',      line: 'orange-light' },
        { test: r => r > 2,   i18n: 'bad',        color: 'red',         line: 'red-light'    },
        { test: r => r >= 0,  i18n: 'awful',      color: 'red',         line: 'red-light'    },
    ];

    if (rating == "null") {
        ratingSpan.setAttribute('data-i18n', 'no-rating');
        ratingSpan.style.color = 'var(--text-dark-gray)';
        ratingSpan.style.textDecoration = 'none';
    } else {
        const level = ratingLevels.find(l => l.test(rating));
        if (level) {
            ratingSpan.setAttribute('data-i18n', level.i18n);
            ratingSpan.style.color = `var(--${level.color})`;
            ratingSpan.style.textDecorationColor =
            `color-mix(in srgb, var(--${level.line}) ${underlineOpacity})`;
        }
    }

    tag.classList.add(status);
    div.classList.add(status);

    title.textContent = game.name;
    div.dataset.id = game.name;

    const statusText = document.createElement("span");
    statusText.className = "status-text";
    if (status === 'zerado') {
        const index = document.createElement("span");
        index.className = "sort-number";
        index.textContent = `#${completedIndex}`;
        title.prepend(index);

        statusText.textContent = await formatDate(game.completeDate, 'default') || "";
        gameInfo.appendChild(ratingSpan);
        gameInfo.appendChild(statusDiv);
    }

    if (status != 'ajogar') {
        statusDiv.appendChild(statusText);
        statusDiv.appendChild(tag);
    }
    tag.appendChild(tagFill);
    div.appendChild(img);
    div.appendChild(gameInfo);

    div.addEventListener('click', () => {
        if (deleteMode) {
            askDeleteConfirmation(game, div);
            return;
        }
        openGamePopup(div);
    });

    applyLocale();

    div.gameData = game;
    div.addEventListener('mouseenter', () => {
        const hero = game._cachedHero;
        if (hero && !game._heroPreloaded) {
            game._heroPreloaded = true;
            new Image().src = hero.replace(/\\/g, '/');
        }
    });
    if (applyCachedCover(game)) {
        img.src = game._cachedCover;
    } else {
        gameCardObserver.observe(div);
    }

    return div;
}

let cachedGamesDB = null;
let cachedCampaignStatus = null;
let cachedAchieStatus = null;
let cachedNotes = null;

async function loadGamesDB() {
    if (cachedGamesDB) {
        return cachedGamesDB;
    }
    try {
        const content = await loadJson(FILE);
        cachedGamesDB = Array.isArray(content.games) ? content.games : (Array.isArray(content) ? content : []);
        return cachedGamesDB;
    } catch (e) {
        console.error("Erro ao ler games.json:", e);
        return {};
    }
}

async function loadStatus() {
    if (cachedCampaignStatus) {
        return cachedCampaignStatus;
    }
    try {
        const content = await loadJson(`Games/campaigns.json`);
        cachedCampaignStatus = content || {};
        return cachedCampaignStatus;
    } catch (e) {
        console.error("Erro ao ler campaigns.json:", e);
        return {};
    }
}

let refreshTimer;
window.addEventListener('message', (e) => {
    if (e.data?.type !== 'data-saved' || !String(e.data.file).startsWith('Games/')) return;
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => {
        cachedGamesDB = cachedCampaignStatus = cachedAchieStatus = cachedNotes = null;
        loadGames();
        loadGamesAchie();
    }, 300);
});

async function loadGamesAchie() {
    renderIdAchie++;
    achieView = null;
    const myRenderId = renderIdAchie;

    const [dbGames, stats] = await Promise.all([
        loadGamesDB(),
        loadStatusAchie()
    ]);

    if (myRenderId !== renderIdAchie) return;

    const platinandoNow = document.querySelector(".platinandoNow-panel");
    const toPlatinarDiv = document.querySelector(".toPlatinar-panel");
    const list = document.getElementById("view-achievements");
    disposeCards(platinandoNow); disposeCards(toPlatinarDiv); disposeCards(list);

    if (!platinandoNow || !toPlatinarDiv || !list) return;

    platinandoNow.innerHTML = "";
    toPlatinarDiv.innerHTML = "";
    list.innerHTML = "";

    const listaStats = Array.isArray(stats) ? stats : (stats.games || []);

    const dbByAppid = new Map();
    const dbByName = new Map();

    for (const g of dbGames) {
        if (g.appid != null) dbByAppid.set(String(g.appid), g);
        if (g.name) dbByName.set(g.name.toLowerCase(), g);
    }

    const games = listaStats.map(localGame => {
        const byAppid = localGame.appid != null ? dbByAppid.get(String(localGame.appid)) : null;
        const byName = localGame.name ? dbByName.get(localGame.name.toLowerCase()) : null;
        const gameNoDB = byAppid || byName || {};

        const combinedGame = { ...gameNoDB, ...localGame };

        const status = (combinedGame.achieStatus || "").toLowerCase().trim();

        combinedGame.isPreOrder = false;
        combinedGame._achieStatus = status;
        combinedGame._completeMs = parseBRDate(combinedGame.completeDate)?.getTime?.() || 0;

        return combinedGame;
    });

    const sort = document.querySelector(".sortingOptions-trigger")?.dataset.value || "date-recent";

    const platinando = [];
    const toPlatinar = [];
    const backlog = [];
    const completed = [];

    for (const g of games) {
        if (g._achieStatus === "platinando") platinando.push(g);
        else if (g._achieStatus === "aplatinar") toPlatinar.push(g);
        else if (g._achieStatus === "platinado") completed.push(g);
        else backlog.push(g);
    }

    const achiePercent = (g) => {
        const total = Number(g.totalAchievements) || 0;
        const unlocked = Number(g.unlockedAchievements) || 0;
        return total > 0 ? unlocked / total : 0;
    };

    toPlatinar.sort((a, b) => achiePercent(b) - achiePercent(a));

    const backlogBase = [...backlog];

    completed.sort((a, b) => a._completeMs - b._completeMs);
    completed.forEach((g, i) => g._completedIndex = i + 1);

    const sorter = GAME_SORTERS[sort];
    if (sorter) completed.sort(sorter);

    const toPlatinarCards = await Promise.all(toPlatinar.map(game => createGameAchieCard(game)));
    const toPlatinarFragment = document.createDocumentFragment();

    for (const card of toPlatinarCards) toPlatinarFragment.appendChild(card);
    toPlatinarDiv.appendChild(toPlatinarFragment);

    if (toPlatinarDiv.childElementCount === 0) {
        const el = document.createElement("p");
        el.className = "gamepanel-no-games";
        await applyLocale();
        el.textContent = `${window._t['to-platinum-nogames']}`;
        toPlatinarDiv.appendChild(el);
    }

    const others = [...backlog, ...completed];

    async function renderInBatches(items, container, isPlatinando) {
        if (items.length === 0 && isPlatinando) {
            const el = document.createElement("p");
            el.className = "gamepanel-no-games";
            await applyLocale();
            el.textContent = window._t?.['platinum-now-nogames'] || "Nenhum jogo em andamento";
            container.appendChild(el);
            return;
        }

        const BATCH_SIZE = 5;

        for (let i = 0; i < items.length; i += BATCH_SIZE) {
            if (myRenderId !== renderIdAchie) return;
            const batch = items.slice(i, i + BATCH_SIZE);
            
            const cards = await Promise.all(batch.map(game => createGameAchieCard(game, game._completedIndex)));

            if (myRenderId !== renderIdAchie) return;

            const fragment = document.createDocumentFragment();
            for (const card of cards) fragment.appendChild(card);
            
            container.appendChild(fragment);

            requestAnimationFrame(() => {
                cards.forEach((card, index) => {
                    setTimeout(() => {
                        if (myRenderId === renderIdAchie) {
                            card.classList.add("fade-in");
                        }
                    }, index * 40); 
                });
            });

            if (i + BATCH_SIZE < items.length) {
                await new Promise(resolve => setTimeout(resolve, 0));
            }
        }
    }

    await renderInBatches(platinando, platinandoNow, true);

    if (myRenderId === renderIdAchie) {
        await renderInBatches(others, list, false);
    }
    toPlatinarCards.forEach((card, index) => {
        setTimeout(() => {
            if (myRenderId === renderIdAchie) card.classList.add("fade-in");
        }, Math.min(index, 15) * 40);
    });

    achieView = {
        ready: true,
        backlog: backlogBase,
        completed,
        cards: new Map([...(list?.children ?? [])].map(c => [c.dataset.id, c]))
    };

    enableWheelScroll('.platinandoNow-panel');

    if (!others.length) {
        const el = document.createElement("p");
        el.className = "gamepanel-no-games";
        await applyLocale();
        el.textContent = `${window._t['nogames']}`;
        list.appendChild(el);
    }
}
async function createGameAchieCard(game, completedIndex = null) {
    const div = document.createElement("div");
    div.className = "game";
    div.dataset.id = game.name;

    const img = document.createElement("img");
    img.className = "game-cover";

    if (game.isPreOrder === true) {
        div.classList.add("pre-order");
    }
    if (game.hasAchievements === false) {
        div.classList.add("no-achie");
    }
    
    const gameInfo = document.createElement("div");
    gameInfo.className = "game-info";

    const title = document.createElement("p");
    title.className = "game-title";

    const statusDiv = document.createElement('div');
    statusDiv.className = 'status-div';

    const status = (game.achieStatus || "").toLowerCase().trim();

    const tag = document.createElement("span");
    tag.className = "status";

    if (status === "aplatinar") {
        const statusText = document.createElement("span");
        // const statusTitle = document.createElement("span");
        // statusTitle.className = "status-text-title";
        statusText.className = "status-text";
        // statusTitle.setAttribute('data-i18n', 'aplatinar');
        statusText.textContent = `${game.unlockedAchievements || 0}/${game.totalAchievements}`;
        statusDiv.appendChild(statusText);
        // statusText.appendChild(statusTitle);
        statusDiv.appendChild(tag);
        div.classList.add('aplatinar');
    }

    const tagFill = document.createElement("span");
    tagFill.className = "status-fill";
    const percentage = game.totalAchievements > 0 
        ? Math.round((game.unlockedAchievements / game.totalAchievements) * 100) 
        : 0;

    tagFill.style.width = percentage + "%";

    gameInfo.appendChild(title);
    gameInfo.appendChild(statusDiv);

    if (status === "platinando") tag.classList.add("platinando");
    else if (status === "platinado") tag.classList.add("platinado");
    else if (status === "aplatinar") tag.classList.add("aplatinar");

    if (status === "platinando") {
        const statusText = document.createElement("span");
        statusText.className = "platinando-text";
        statusText.textContent = `${game.totalAchievements > 0 ? Math.round((game.unlockedAchievements / game.totalAchievements) * 100) : 0}%`;
        statusDiv.appendChild(statusText);
        statusDiv.appendChild(tag);
        div.classList.add('platinando');
    }

    title.textContent = game.name;

    const index = document.createElement("span");
    index.className = "sort-number";
    index.textContent = `#${completedIndex}`;
    title.prepend(index);

    const completedDateFormated = await formatDate(game.completeDate, 'default');
    if (status === "platinado") {
        const statusText = document.createElement("span");
        statusText.className = "status-text";
        statusText.textContent = completedDateFormated || "";
        statusDiv.appendChild(statusText);
        statusDiv.appendChild(tag);
        div.classList.add('platinado');
    }

    tag.appendChild(tagFill);
    div.appendChild(img);
    div.appendChild(gameInfo);

    div.addEventListener('click', () => openGamePopup(div));

    div.gameData = game;
    if (applyCachedCover(game)) {
        img.src = game._cachedCover;
    } else {
        gameCardObserver.observe(div);
    }

    return div;
}

async function loadNotes() {
    if (cachedNotes) {
        return cachedNotes;
    }
    try {
        const content = await loadJson(NOTES_FILE);
        cachedNotes = (typeof content === 'object' && content !== null) ? content : {};
        return cachedNotes;
    } catch (e) {
        console.error("Erro ao ler notes.json:", e);
        return {};
    }
}
async function loadStatusAchie() {
    if (cachedAchieStatus) {
        return cachedAchieStatus;
    }
    try {
        const content = await loadJson(ACHIEVEMENTS_FILE);
        cachedAchieStatus = (typeof content === 'object' && content !== null) ? content : {};
        return cachedAchieStatus;
    } catch (e) {
        console.error("Erro ao ler achievements.json:", e);
        return {};
    }
}

const viewGridBtn = document.getElementById("view-grid");
const viewListBtn = document.getElementById("view-list");
const achievementsBtn = document.querySelector('.mode-btn[data-mode="achievements"]');
const campaignBtn = document.querySelector('.mode-btn[data-mode="campaigns"]');
const chartsBtn = document.querySelector('.mode-btn[data-mode="charts"]');
const viewGames = document.getElementById("view-campaigns");
const viewAchie = document.getElementById("view-achievements");
const viewChartsBtn = document.getElementById("view-charts");

const sortRatingHigh = document.querySelector('.sortingOptions-select li[data-value="rating-high"]');
const sortRatingLow = document.querySelector('.sortingOptions-select li[data-value="rating-low"]');
const sortRecent = document.querySelector('.sortingOptions-select li[data-value="date-recent"]');
const sortOld = document.querySelector('.sortingOptions-select li[data-value="date-old"]');

const platinandoNowSection = document.querySelector('.platinandoNowSection');
const playingNowSection = document.querySelector('.playingNowSection');
const toPlaySection = document.querySelector('.toPlaySection');
const toPlatinarSection = document.querySelector('.toPlatinarSection');

let currentViewMode = 'grid';

function toggleViewMode(mode) {
    currentViewMode = mode;
    const isGrid = mode === 'grid';

    viewGridBtn?.classList.toggle('active', !isGrid);
    viewListBtn?.classList.toggle('active', isGrid);

    const activeBtn = document.querySelector('.mode-btn.active');
    if (!activeBtn) return;

    const currentMode = activeBtn.dataset.mode;
    const activeView = document.getElementById(`view-${currentMode}`);

    if (activeView) {
        activeView.classList.remove('grid', 'list');
        activeView.classList.add(mode);
    }

    if (currentMode === 'campaigns') {
        if (sortRatingHigh) sortRatingHigh.style.display = 'block';
        if (sortRatingLow) sortRatingLow.style.display = 'block';
        viewAchie.style.display = 'none';
        viewGames.style.display = 'grid';
        document.querySelector('.view-bar').style.display = 'flex';

        platinandoNowSection.style.display = 'none';
        toPlatinarSection.style.display = 'none';
        playingNowSection.style.display = 'flex';
        toPlaySection.style.display = 'flex';
    } else if (currentMode === 'achievements') {
        if (sortRatingHigh) sortRatingHigh.style.display = 'none';
        if (sortRatingLow) sortRatingLow.style.display = 'none';
        if (sortRecent) sortRecent.style.display = 'block';
        if (sortOld) sortOld.style.display = 'block';
        viewGames.style.display = 'none';
        viewAchie.style.display = 'grid';
        document.querySelector('.view-bar').style.display = 'flex';

        playingNowSection.style.display = 'none';
        toPlaySection.style.display = 'none';
        platinandoNowSection.style.display = 'flex';
        toPlatinarSection.style.display = 'flex';
    } else if (currentMode === 'charts') {
        document.querySelector('.view-bar').style.display = 'none';
        renderChart();
    }
}
function switchMainView(targetView) {
    document.querySelectorAll('.mode-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.mode === targetView);
    });
    document.querySelectorAll('.main-view').forEach(view => {
        const isActive = view.id === `view-${targetView}`;

        view.classList.toggle('active', isActive);

        const defaultDisplay = view.id === 'view-charts' ? 'flex' : 'grid';

        view.style.display = isActive ? defaultDisplay : 'none';
        view.style.visibility = isActive ? 'visible' : 'hidden';
        view.style.height = isActive ? 'fit-content' : '0';
    });

    toggleViewMode(currentViewMode);
}

if (viewGridBtn) viewGridBtn.addEventListener("click", () => toggleViewMode('list'));
if (viewListBtn) viewListBtn.addEventListener("click", () => toggleViewMode('grid'));
if (viewChartsBtn) viewChartsBtn.addEventListener("click", () => toggleViewMode('list'));

function switchMode(el) {
    const mode = el.dataset.mode;
    switchMainView(mode)
}

loadGames();
loadGamesAchie();

if (document.querySelector(".sortingOptions-trigger")) document.querySelector(".sortingOptions-trigger").addEventListener("change", () => {
    const isCampaigns = document.querySelector('.mode-btn[data-mode="campaigns"]').classList.contains('active');
    if (isCampaigns) {
        if (!reorderView(gamesView, document.getElementById("view-campaigns"))) loadGames();
    } else {
        if (!reorderView(achieView, document.getElementById("view-achievements"))) loadGamesAchie();
    }
});

document.addEventListener('DOMContentLoaded', () => {
    const container = document.querySelector('.sorting-options');
    const trigger = document.querySelector('.sortingOptions-trigger');
    const options = document.querySelectorAll('.sortingOptions-select li');

    if (trigger && container) trigger.addEventListener('click', (e) => {
        e.stopPropagation();
        container.classList.toggle('open');
        trigger.classList.toggle('open');
    });

    options.forEach(option => {
        option.addEventListener('click', function(e) {
            e.stopPropagation(); 
            
            const val = this.getAttribute('data-value');
            const text = this.textContent;

            const i18nKey = this.getAttribute('data-i18n');
            trigger.textContent = text;
            if (i18nKey) {
                trigger.setAttribute('data-i18n', i18nKey);
            }

            trigger.dataset.value = val;
            trigger.dispatchEvent(new Event('change'));

            options.forEach(li => li.classList.remove('selected'));
            this.classList.add('selected');

            container?.classList.toggle('open');
            trigger.classList.toggle('open');
        });
    });

    document.addEventListener('click', () => {
        if (container && container.classList.contains('open')) {
            container.classList.remove('open');
            trigger.classList.toggle('open');
        }
    });
});

if (document.getElementById('steamdb-btn')) document.getElementById('steamdb-btn').addEventListener('click', () => {
    event.preventDefault(); 

    const gameNameInput = document.getElementById('gameName');
    const name = gameNameInput ? gameNameInput.value.trim() : '';

    if (!name) {
        alert('Por favor, digite o nome do jogo primeiro para pesquisar no SteamDB.');
        return;
    }

    const searchName = name.trim().replace(/ /g, '+');

    const searchBtn = document.getElementById('steamdb-btn');

    const url = `https://steamdb.info/search/?a=all&q=${searchName}`;

    window.electronAPI.openLink(url);
});

let addGameHasCampaignTag = true;
let addGameHasAchieTag = true;

if (document.getElementById('addGameBtn')) document.getElementById('addGameBtn').addEventListener('click', async () => {
    const nameInput = document.getElementById('gameName').value.trim();
    const appIdInput = document.getElementById('gameAppId').value.trim();

    if (!nameInput) {
        alert('Name undefined');
        return;
    }

    const newGame = {
        name: nameInput,
        appid: appIdInput ? parseInt(appIdInput) : null,
        releaseDate: "",
        developer: "",
        publisher: ""
    };

    const addBtn = document.getElementById('addGameBtn');
    addBtn.style.pointerEvents = 'none';
    addBtn.style.opacity = '0.25';

    if (newGame.appid) {
        const steamData = await window.electronAPI.getSteamData(newGame.appid);
        if (steamData) {
            newGame.releaseDate = steamData.releaseDate;
            newGame.developer = steamData.developer;
            newGame.publisher = steamData.publisher;
        }
    }

    const response = await addGame(newGame, addGameHasCampaignTag);

    if (response.success) {
        window.location.reload();
    } else {
        alert('Erro ao salvar o jogo: ' + response.error);
    }

    addBtn.style.pointerEvents = 'auto';
    addBtn.style.opacity = '1';
});

if (document.getElementById('addCustomGameBtn')) document.getElementById('addCustomGameBtn').addEventListener('click', async () => {
    const nameInput = document.getElementById('customGameName').value.trim();
    const releaseDateInput = document.getElementById('gameReleaseDate').value;
    const releaseDateInputEl = document.getElementById('gameReleaseDate');
    const developerInput = document.getElementById('gameDeveloper').value.trim();
    const publisherInput = document.getElementById('gamePublisher').value.trim();
    const achieTotalInput = document.getElementById('gameAchievementsTotal').value.trim();
    const achieTotalValue = Number(achieTotalInput);
    const coverInput = document.getElementById('gameCover').value.trim();
    const heroInput = document.getElementById('gameHero').value.trim();

    if (!nameInput) {
        alert('Name undefined');
        return;
    }
    if (!releaseDateInput) {
        alert('Release date undefined');
        return;
    }
    // if (releaseDateInput.validity.badInput) {
    //     alert('Incomplete release date');
    //     return;
    // }

    let formatedDate = '';
    if (releaseDateInput) {
        const dataObj = new Date(releaseDateInput + 'T00:00:00');
        formatedDate = new Intl.DateTimeFormat('pt-BR', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric'
        }).format(dataObj);
    }

    const newGame = {
        name: nameInput,
        releaseDate: formatedDate || "",
        developer: developerInput || "",
        publisher: publisherInput || "",
        cover: coverInput || "",
        hero: heroInput || "",
        custom: true,
    };

    const addBtn = document.getElementById('addCustomGameBtn');
    addBtn.style.pointerEvents = 'none';
    addBtn.style.opacity = '0.25';

    const response = await addGame(newGame, addGameHasCampaignTag, addGameHasAchieTag, achieTotalValue);

    if (response.success) {
        window.location.reload();
    } else {
        alert('Erro ao salvar o jogo: ' + response.error);
    }

    addBtn.style.pointerEvents = 'auto';
    addBtn.style.opacity = '1';
});

if (document.getElementById('reload-btn')) document.getElementById('reload-btn').addEventListener('click', () => {
    loadGames();
    loadGamesAchie();
});

const addGamePopup = document.getElementById('addGame-popup');
const addGameOpenBtn = document.querySelector('.addGameOpen');

if (addGameOpenBtn) addGameOpenBtn.addEventListener('click', () => addGamePopup.style.display = 'flex');

function updateStatus(element, statusClass, text) {
    element.textContent = text;
    element.classList.remove('ajogar', 'jogando', 'zerado');
    if (statusClass) {
        element.classList.add(statusClass);
        element.setAttribute('data-i18n', statusClass);
    }
}

function updateAchie(element, statusClass, text) {
    element.textContent = text;
    element.classList.remove('platinado', 'platinando', 'aplatinar');
    if (statusClass) {
        element.classList.add(statusClass);
        element.setAttribute('data-i18n', statusClass);
    }
}
async function changeAchieProgress(el, isAdd = true) {
    const title = el.dataset.id;
    const stats = await loadStatusAchie();

    const findName = title;
    const gameFind = stats.find(jogo => jogo.name === findName);

    const game = gameFind;
    const gameName = document.querySelector('.game-popup-div').dataset.name;
    const achieCount = document.querySelector('.achie-info-title-numbers-unlocked');
    const achieBarFill = document.querySelector('.achie-bar-fill');
    const achiePercentage = document.querySelector('.achie-percentage');
    const statusText = document.querySelector('.achie-status-tag span');
    const gameDivBarFill = document.querySelector(`.game.platinando[data-id="${title}"] .status-fill`);
    const gameDivText = document.querySelector(`.game.platinando[data-id="${title}"] .platinando-text`);
    const gameBarFill = document.querySelector(`.game.aplatinar[data-id="${title}"] .status-fill`);
    const gameText = document.querySelector(`.game.aplatinar[data-id="${title}"] .status-text`);

    const total = game.totalAchievements;

    if (isAdd) {
        if (game.unlockedAchievements < total) {
            game.unlockedAchievements++;
        } else return
    } else {
        if (game.unlockedAchievements > 0) {
            game.unlockedAchievements--;
        } else return
    }

    const unlocked = game.unlockedAchievements;
    const percentage = total > 0 ? Math.round((unlocked / total) * 100) : 0;

    achieCount.textContent = unlocked;
    achieBarFill.style.width = `${percentage}%`;
    achiePercentage.textContent = `${percentage}%`;
    if (gameDivText) gameDivText.textContent = `${percentage}%`;
    if (gameDivBarFill) gameDivBarFill.style.width = `${percentage}%`;
    if (gameBarFill) gameBarFill.style.width = `${percentage}%`;
    if (gameText) gameText.textContent = `${unlocked}/${total}`;

    document.querySelector('.achie-bar').classList.toggle('complete', percentage === 100);
    document.querySelector('.achie-percentage').classList.toggle('complete', percentage === 100);
    if (percentage === 100) document.querySelector('.option-platinado').click()

    if (gameFind) {
        await saveJson(ACHIEVEMENTS_FILE, stats);
        console.log(`Status de ${game} atualizado com sucesso!`);
        return true;
    } else {
        console.warn("Jogo não encontrado na lista.");
        return false;
    }

}

function checkTextOverflow() {
    const devText = document.querySelector('.dev-name');
    const devTitleDiv = devText?.closest('.game-popup-title');

    const pubText = document.querySelector('.pub-name');
    const pubTitleDiv = pubText?.closest('.game-popup-title');

    function calculate() {
        document.fonts.ready.then(() => {
            if (devText && devTitleDiv) {
                const overflowDistance = devText.scrollWidth - devTitleDiv.clientWidth;
                if (overflowDistance > 0) {
                    devText.style.setProperty('--scroll-distance', `-${overflowDistance}px`);
                    devText.classList.remove('no-scroll');
                } else {
                    devText.classList.add('no-scroll');
                }
            }

            if (pubText && pubTitleDiv) {
                const overflowDistance = pubText.scrollWidth - pubTitleDiv.clientWidth;
                if (overflowDistance > 0) {
                    pubText.style.setProperty('--scroll-distance', `-${overflowDistance}px`);
                    pubText.classList.remove('no-scroll');
                } else {
                    pubText.classList.add('no-scroll');
                }
            }
        });
    }

    setTimeout(calculate, 50);

    if (devTitleDiv) {
        const observer = new ResizeObserver(() => calculate());
        observer.observe(devTitleDiv);
    }
}

const noteText = document.querySelector('.game-note');
function updatePlaceholder() {
    const noteText = document.querySelector('.game-note');
    const isEmpty = noteText.textContent.trim() === "";
    noteText.classList.toggle("is-empty", isEmpty);
}

noteText.addEventListener("input", updatePlaceholder);

const typeCampaignMark = document.querySelector('.type-mark-campaign');
typeCampaignMark.addEventListener('click', async () => {
    const popup = document.querySelector('.game-popup-div');
    const name = popup.dataset.name;
    const isCurrentlyActive = typeCampaignMark.classList.contains('active');
    const newState = !isCurrentlyActive;

    try {
        await updateCampaignJSON(name, newState);
        typeCampaignMark.classList.toggle('active', newState);
    } catch (error) {
        console.error("Erro ao atualizar o status da campanha:", error);
    }
});
const typeAchieMark = document.querySelector('.type-mark-achie');
typeAchieMark.addEventListener('click', async () => {
    const popup = document.querySelector('.game-popup-div');
    if (!popup.classList.contains('custom')) return;

    const name = popup.dataset.name;
    const isCurrentlyActive = typeAchieMark.classList.contains('active');
    const newState = !isCurrentlyActive;
    const statusDiv = document.querySelector('.game-status-div');

    try {
        await updateHasAchieJSON(name, newState);
        typeAchieMark.classList.toggle('active', newState);
    } catch (error) {
        console.error("Erro ao atualizar o status da campanha:", error);
        return;
    }
    statusDiv.style.display = statusDiv.style.display === 'none' ? 'flex' : 'none';
});

async function openGamePopup(el) {
    const title = el.dataset.id;
    const name = el.dataset.id.replace(/[^a-z0-9]/gi, "_").toLowerCase();

    const popup = document.querySelector('.game-popup-div');
    popup.setAttribute('data-name', title);

    const banner = document.querySelector('.game-banner');
    const logo = document.querySelector('.game-logo');
    const gameName = document.querySelector('.game-popup-gamename');
    const devText = document.querySelector('.dev-name');
    const pubText = document.querySelector('.pub-name');
    const releaseDateTitle = document.querySelector('.game-releaseDate-title');
    const releaseDateText = document.querySelector('.game-releaseDate-text');

    const statusText = document.querySelector('.campaign-status-tag span');
    const achieStatusText = document.querySelector('.achie-status-tag span');
    const achieCountDiv = document.querySelector('.achie-info-title-numbers-div');
    const achieCount = document.querySelector('.achie-info-title-numbers');
    const achieCountU = document.querySelector('.achie-info-title-numbers-unlocked');
    const achiePercentage = document.querySelector('.achie-percentage');
    const achieBarFill = document.querySelector('.achie-bar-fill');
    const achieTitle = document.querySelector('.achie-info-title');
    const achieInfo = document.querySelector('.achie-info');
    const achieInfoDiv = document.querySelector('.game-status-div');
    const achieBtns = document.querySelector('.achie-add-minus');
    const achieAddBtn = document.getElementById('achie-add');
    const achieMinusBtn = document.getElementById('achie-minus');
    const completeDateText = document.querySelector('.game-popup-completeDate');
    const achieDateText = document.querySelector('.achie-popup-completeDate');
    const achieDiv = document.querySelector('.game-achievements');
    const campaignText = document.querySelector('.campaign-info-title-text');
    const noteTittleDiv = document.querySelector('.game-note-title-div');
    const note = document.querySelector('.game-note');

    const campaignDiv = document.querySelector('.game-campaign-div');
    const achieStatusDiv = document.querySelector('.gameinfo-achie-div');
    const campaignChange = document.querySelector('.campaign-status-change');

    const ratingText = document.querySelector('.game-popup-rating');
    const ratingDiv = document.querySelector('.game-rating-div');
    const ratingTitle = document.querySelector('.game-rating-title-text');

    const noteDiv = document.querySelector('.game-note-div');
    const noteText = document.querySelector('.game-note');
    const noteEditBtn = document.getElementById('editNote');
    const mainBG = document.querySelector('.game-maincontent');
    
    noteEditBtn.setAttribute('data-id', title);
    achieAddBtn.setAttribute('data-id', title);
    achieMinusBtn.setAttribute('data-id', title);

    ratingTitle.setAttribute('data-i18n', 'rating');

    pubText.style.animation = '';
    devText.style.animation = '';
    achieStatusText.style.display = 'flex';

    let jogoEncontrado = null;
    let gameStatusFound = null;
    let fullGame = null;
    let gameNoteFound = null;

    try {
        const games = await loadStatusAchie();
        const notes = await loadNotes() || {};
        const gamesDB = await loadGamesDB();
        const gamesCamp = await loadStatus();

        jogoEncontrado = games.find(g => g.name === title) || {};
        fullGame = gamesDB.find(g => g.name === title) || {};
        gameStatusFound = gamesCamp.find(g => g.name === title) || {};
        gameNoteFound = notes[title];
    } catch (erro) {
        console.error("Erro ao carregar o JSON:", erro);
        jogoEncontrado = {};
        fullGame = {};
        gameStatusFound = {};
        gameNoteFound = {};
    }

    const achieGame = jogoEncontrado;
    const gameCampaign = gameStatusFound;
    const gamesDB = fullGame;
    const gameNote = gameNoteFound;

    popup.classList.toggle('custom', gamesDB.custom || false);

    if (gameName) gameName.textContent = gamesDB.name;

    logo.alt = el.dataset.id;
    await applyLocale();
    devText.textContent = gamesDB.developer || window._t['not-found'];
    pubText.textContent = gamesDB.publisher || window._t['not-found'];
    releaseDateText.textContent = await formatDate(gamesDB.releaseDate, 'wide') || window._t['not-found'];

    if (releaseDateTitle) {
        const observer = new MutationObserver(() => {
            if (/:\s*$/.test(releaseDateTitle.textContent)) {
                releaseDateTitle.textContent = releaseDateTitle.textContent.replace(/:\s*$/, '');
            }
        });
        observer.observe(releaseDateTitle, { childList: true, characterData: true, subtree: true });
        if (/:\s*$/.test(releaseDateTitle.textContent)) {
            releaseDateTitle.textContent = releaseDateTitle.textContent.replace(/:\s*$/, '');
        }
    }
    if (ratingTitle) {
        const observer = new MutationObserver(() => {
            if (/:\s*$/.test(ratingTitle.textContent)) {
                ratingTitle.textContent = ratingTitle.textContent.replace(/:\s*$/, '');
            }
        });
        observer.observe(ratingTitle, { childList: true, characterData: true, subtree: true });
        if (/:\s*$/.test(ratingTitle.textContent)) {
            ratingTitle.textContent = ratingTitle.textContent.replace(/:\s*$/, '');
        }
    }

    statusText.style.display = gameCampaign.hasCampaign ? 'flex' : 'none';

    completeDateText.textContent = gameCampaign.completeDate || "";
    achieDateText.textContent = achieGame.completeDate || "";
    noteText.innerHTML = gameNote?.note || "";
    updatePlaceholder();

    if (gameCampaign.rating >= 0) {
        ratingTitle.style.display = 'flex';
        ratingText.removeAttribute('data-i18n', 'no-rating');
        ratingText.textContent = Number(gameCampaign.rating).toFixed(1);
    }
    if (gameCampaign.rating == "null") {
        ratingTitle.style.display = 'none';
        ratingText.setAttribute('data-i18n', 'no-rating');
        applyLocale();
    }
    ratingText.classList.toggle('no-rating', gameCampaign.rating == "null");

    const ratingTextDiv = document.querySelector('.game-rating-title');
    const ratingUnderlineOpacity = '70%,transparent';
    if (gameCampaign.rating == "null") {
        ratingText.style.color = 'var(--text-gray)';
        ratingTextDiv.style.setProperty('--shadow-color', 'var(--text-gray)');
    }
    if (gameCampaign.rating >= 0) {
        ratingText.style.color = 'var(--red)';
        ratingTextDiv.style.setProperty('--shadow-color', 'var(--red)');
        ratingText.style.textDecorationColor = `color-mix(in srgb, var(--red-light) ${ratingUnderlineOpacity})`;
    }
    if (gameCampaign.rating > 2) {
        ratingText.style.textDecorationColor = `color-mix(in srgb, var(--red-light) ${ratingUnderlineOpacity})`;
    }
    if (gameCampaign.rating > 4) {
        ratingText.style.color = 'var(--orange)';
        ratingTextDiv.style.setProperty('--shadow-color', 'var(--orange)');
        ratingText.style.textDecorationColor = `color-mix(in srgb, var(--orange-light) ${ratingUnderlineOpacity})`;
    }
    if (gameCampaign.rating > 6) {
        ratingText.style.color = 'var(--blue-light)';
        ratingTextDiv.style.setProperty('--shadow-color', 'var(--blue)');
        ratingText.style.textDecorationColor = `color-mix(in srgb, var(--blue-light) ${ratingUnderlineOpacity})`;
    }
    if (gameCampaign.rating > 7) {
        ratingText.style.textDecorationColor = `color-mix(in srgb, var(--blue-light) ${ratingUnderlineOpacity})`;
    }
    if (gameCampaign.rating >= 8) {
        ratingText.style.color = 'var(--green-light)';
        ratingTextDiv.style.setProperty('--shadow-color', 'var(--green-light)');
        ratingText.style.textDecorationColor = `color-mix(in srgb, var(--green-light) ${ratingUnderlineOpacity})`;
    }
    if (gameCampaign.rating == 10) {
        ratingText.style.color = 'var(--yellow)';
        ratingTextDiv.style.setProperty('--shadow-color', 'var(--yellow)');
        ratingText.style.textDecorationColor = `color-mix(in srgb, var(--yellow-light) ${ratingUnderlineOpacity})`;
    }

    const total = achieGame.totalAchievements || 0;
    const unlocked = achieGame.unlockedAchievements || 0;
    achieCount.textContent = `${total} /`;
    achieCountU.textContent = unlocked;
    const achieStatus = jogoEncontrado.achieStatus.toLowerCase();
    achieCountU.contentEditable = achieStatus !== 'platinado' ? 'true' : 'false';
    const percentage = total > 0 ? Math.round((unlocked / total) * 100) : 0;

    achieBarFill.style.width = `${percentage}%`;
    achiePercentage.textContent = `${percentage}%`;
    document.querySelector('.achie-bar').classList.toggle('complete', achieGame.achieStatus === 'platinado');
    document.querySelector('.achie-percentage').classList.toggle('complete', achieGame.achieStatus === 'platinado');

    const hasAchie = achieGame.hasAchievements;
    const hasCampaign = gameCampaign.hasCampaign;
    typeCampaignMark.classList.toggle('active', hasCampaign);

    achieTitle.style.display = hasAchie ? 'flex' : 'none';
    achieInfoDiv.style.display = hasAchie ? 'flex' : 'none';
    achieStatusText.style.display = hasAchie ? 'flex' : 'none';
    achieBtns.style.display = hasAchie ? 'flex' : 'none';
    achieDiv.style.display = hasAchie ? 'flex' : 'none';
    campaignChange.classList.toggle('noAchie', !hasAchie);
    typeAchieMark.classList.toggle('active', hasAchie);

    updateStatus(statusText, gameCampaign.status, gameCampaign.status);
    campaignText.setAttribute('data-i18n', gameCampaign.status);
    campaignDiv.style.display = gameCampaign.status == 'zerado' ? 'flex' : 'none';
    ratingDiv.style.display = gameCampaign.status == 'zerado' ? 'flex' : 'none';
    applyLocale();

    updateAchie(achieStatusText, achieGame.achieStatus, 'À Platinar');
    achieStatusDiv.style.display = achieGame.achieStatus == 'platinado' ? 'flex' : 'none';

    if (jogoEncontrado && jogoEncontrado.achieStatus) {
        updateAchie(achieStatusText, achieStatus, achieStatus);
    } else {
        achieStatusText.style.display = 'none';
    }

    achieBtns.style.display = achieStatus != 'platinado' ? 'flex' : 'none';

    popup.style.display = 'flex';
    checkTextOverflow();

    const g = el.gameData;
    if (g?._cachedCover) banner.src = g._cachedCover;
    if (g?._cachedHero)  mainBG.style.setProperty('--bg-image', `url("${g._cachedHero.replace(/\\/g,'/')}")`);
}

const UNLOCKED_SEL = '.achie-info-title-numbers-unlocked';
let saveTimer = null;

async function saveUnlockedAchievements(final = false) {
    const el = document.querySelector(UNLOCKED_SEL);
    if (!el) return false;

    const gameName = document.querySelector('.game-popup-div').dataset.name;
    const stats = await loadStatusAchie();
    const game = stats.find(g => g.name === gameName);
    if (!game) return false;

    const total = game.totalAchievements || 0;
    const typed = parseInt(el.textContent.replace(/\D/g, ''), 10);
    const value = Number.isNaN(typed)
        ? (game.unlockedAchievements || 0)
        : Math.min(Math.max(typed, 0), total);

    if (final) el.textContent = value;

    if (value === game.unlockedAchievements) return true;
    game.unlockedAchievements = value;

    const percentage = total > 0 ? Math.round((value / total) * 100) : 0;
    const fill = document.querySelector('.achie-bar-fill');
    const pct = document.querySelector('.achie-percentage');
    const color = percentage === 100 ? 'var(--yellow)' : 'var(--blue)';
    fill.style.width = `${percentage}%`;
    fill.style.backgroundColor = color;
    pct.textContent = `${percentage}%`;
    pct.style.color = color;

    try {
        await saveJson(ACHIEVEMENTS_FILE, stats);
        loadGamesAchie();
        return true;
    } catch (e) {
        console.error('Erro ao salvar conquistas:', e);
        return false;
    }
}

document.addEventListener('input', (e) => {
    if (!e.target.closest?.(UNLOCKED_SEL)) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => saveUnlockedAchievements(false), 250);
});
document.addEventListener('focusout', (e) => {
    if (!e.target.closest?.(UNLOCKED_SEL)) return;
    clearTimeout(saveTimer);
    saveUnlockedAchievements(true);
});
document.addEventListener('keydown', (e) => {
    const el = e.target.closest?.(UNLOCKED_SEL);
    if (el && e.key === 'Enter') {
        e.preventDefault();
        el.blur();
    }
});
document.addEventListener('beforeinput', (e) => {
    if (!e.target.closest?.(UNLOCKED_SEL)) return;
    if (e.inputType === 'insertParagraph' || e.inputType === 'insertLineBreak') e.preventDefault();
    if (e.data && /\D/.test(e.data)) e.preventDefault();
});
document.addEventListener('focusin', (e) => {
    const el = e.target.closest?.(UNLOCKED_SEL);
    if (!el) return;
    const range = document.createRange();
    range.selectNodeContents(el);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
});

const closeGamePopup = document.querySelector('.game-popup-div');
closeGamePopup.addEventListener('click', (e) => {
    if (e.target === gamePopup) {}
});
const closeGameRatingPopup = document.querySelector('.rating-change-div');
const gameRatingPopup = document.querySelector('.rating-change');
closeGameRatingPopup.addEventListener('click', (e) => {
  if (e.target != gameRatingPopup) {
    closeGameRatingPopup.style.display = 'none';
  }
});

const gamePopupDiv = document.querySelector('.game-popup-div');
const gamePopup = document.querySelector('.game-popup');
gamePopupDiv.addEventListener('click', (e) => {
    if (e.target === gamePopupDiv) {
        gamePopup.classList.add('is-closing');

        const text = document.querySelector('.game-note');
        const editBtn = document.getElementById('editNote');

        text.contentEditable = "false";
        editBtn.className = 'button fa-solid fa-pen';
        
        gamePopup.addEventListener('animationend', () => {
            gamePopupDiv.style.display = 'none';
            gamePopup.classList.remove('is-closing');
        }, { once: true });
    }
});

const statusBtn = document.querySelector('.campaign-status-tag');
const achieBtn = document.querySelector('.achie-status-tag span');

async function updateStatusJSON(game, statusClass) {
    const [data, stats] = await Promise.all([
        loadJson(CAMPAIGNS_FILE),
        loadStatus()
    ]);

    const listaStats = Array.isArray(stats) ? stats : (stats.games || []);

    const nomeDoJogoProcurado = game;
    const novoStatus = statusClass;

    const jogoEncontrado = listaStats.find(jogo => jogo.name === nomeDoJogoProcurado);

    if (jogoEncontrado) {
        jogoEncontrado.status = statusClass;

        if (statusClass === "zerado") {
            const dateNow = new Date();
            jogoEncontrado.completeDate = dateNow.toLocaleDateString('pt-BR');
        } else {
            delete jogoEncontrado.completeDate; 
        }
        
        await saveJson(CAMPAIGNS_FILE, listaStats);
        console.log(`Status de ${game} atualizado com sucesso!`);
        return true;
    } else {
        console.warn("Jogo não encontrado na lista.");
        return false;
    }
}

async function updateCampaignJSON(game, statusClass) {
    const stats = await loadStatus();
    const listStats = Array.isArray(stats) ? stats : (stats.games || []);

    const gameName = game;
    const novoStatus = statusClass;

    const gameFound = listStats.find(g => g.name === gameName);

    if (gameFound) {
        gameFound.hasCampaign = statusClass;
        
        await saveJson(CAMPAIGNS_FILE, listStats);
        console.log(`Status de ${game} atualizado com sucesso!`);
        return true;
    } else {
        console.warn("Jogo não encontrado na lista.");
        return false;
    }
}
async function updateHasAchieJSON(game, statusClass) {
    const stats = await loadStatusAchie();

    const gameName = game;
    const gameFound = stats.find(g => g.name === gameName);

    if (gameFound) {
        gameFound.hasAchievements = statusClass;
        
        await saveJson(ACHIEVEMENTS_FILE, stats);
        console.log(`Status de ${game} atualizado com sucesso!`);
        return true;
    } else {
        console.warn("Jogo não encontrado na lista.");
        return false;
    }
}

async function updateAchieJSON(game, statusClass) {
    const stats = await loadStatusAchie();

    const listStats = Array.isArray(stats) ? stats : (stats.games || []);
    const nomeDoJogoProcurado = game;
    const gameFoundAchie = listStats.find(jogo => jogo.name === nomeDoJogoProcurado);

    if (gameFoundAchie) {
        gameFoundAchie.achieStatus = statusClass;

        if (statusClass === "platinado") {
            const dateNow = new Date();
            gameFoundAchie.completeDate = dateNow.toLocaleDateString('pt-BR');
            gameFoundAchie.unlockedAchievements = gameFoundAchie.totalAchievements;
        }
        else if (statusClass != "platinado" && document.querySelector('.achie-percentage').textContent === "100%") {
            document.querySelector('.achie-bar').classList.remove('complete');
            document.querySelector('.achie-percentage').classList.remove('complete');
        }
        
        await saveJson(ACHIEVEMENTS_FILE, listStats);
        console.log(`Status de ${game} atualizado com sucesso!`);
        return true;
    } else {
        console.warn("Jogo não encontrado na lista.");
        return false;
    }
}

const options = document.querySelector('.campaign-status-change');
const optionAjogar = document.querySelector('.option-ajogar');
const optionJogando = document.querySelector('.option-jogando');
const optionZerado = document.querySelector('.option-zerado');

statusBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    if (options.style.display === 'none') {
        options.style.display = 'flex';
        optionsAchie.style.display = 'none';
    } else {
        options.style.display = 'none';
    }
});

document.addEventListener('click', (event) => {
    if (!options.contains(event.target) && event.target !== statusBtn) {
        options.style.display = 'none';
    }
});

optionAjogar.addEventListener('click', async () => {
    const game = document.querySelector('.game-popup-div').dataset.name;
    const statusText = document.querySelector('.campaign-status-tag span');
    const campaignText = document.querySelector('.campaign-info-title-text');
    const campaignDiv = document.querySelector('.game-campaign-div');
    const ratingDiv = document.querySelector('.game-rating-div');

    options.style.display = 'none';
    campaignText.classList.add('ajogar');
    campaignText.classList.remove('jogando');
    campaignText.classList.remove('zerado');
    campaignDiv.style.display = 'none';
    ratingDiv.style.display = 'none';

    document.querySelector('.achie-bar').classList.remove('complete');
    document.querySelector('.achie-percentage').classList.remove('complete');

    await updateStatusJSON(game, "ajogar");
    updateStatus(statusText, "ajogar", "À Jogar");
    await loadGames();
})
optionJogando.addEventListener('click', async () => {
    const game = document.querySelector('.game-popup-div').dataset.name;
    const statusText = document.querySelector('.campaign-status-tag span');
    const campaignText = document.querySelector('.campaign-info-title-text');
    const campaignDiv = document.querySelector('.game-campaign-div');
    const ratingDiv = document.querySelector('.game-rating-div');

    options.style.display = 'none';
    campaignText.classList.remove('ajogar');
    campaignText.classList.add('jogando');
    campaignText.classList.remove('zerado');
    campaignDiv.style.display = 'none';
    ratingDiv.style.display = 'none';

    document.querySelector('.achie-bar').classList.remove('complete');
    document.querySelector('.achie-percentage').classList.remove('complete');
    
    await updateStatusJSON(game, "jogando")
    updateStatus(statusText, "jogando", "Jogando")
    await loadGames();
})
optionZerado.addEventListener('click', async () => {
    const game = document.querySelector('.game-popup-div').dataset.name;
    const statusText = document.querySelector('.campaign-status-tag span');
    const campaignText = document.querySelector('.campaign-info-title-text');
    const campaignDiv = document.querySelector('.game-campaign-div');
    const ratingDiv = document.querySelector('.game-rating-div');

    options.style.display = 'none';
    campaignText.setAttribute('data-i18n', 'zerado');
    campaignDiv.style.display = 'flex';
    ratingDiv.style.display = 'flex';

    await updateStatusJSON(game, "zerado")
    updateStatus(statusText, "zerado", "Zerado")

    const completeDateText = document.querySelector('.game-popup-completeDate');
    if (completeDateText) {
        completeDateText.textContent = new Date().toLocaleDateString('pt-BR');
    }

    applyLocale();
    await loadGames();
})

const optionsAchie = document.querySelector('.achie-status-change');
const optionAplatinar = document.querySelector('.option-aplatinar');
const optionPlatinando = document.querySelector('.option-platinando');
const optionPlatinado = document.querySelector('.option-platinado');

achieBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    if (optionsAchie.style.display === 'none') {
        optionsAchie.style.display = 'flex';
        options.style.display = 'none';
    } else {
        optionsAchie.style.display = 'none';
    }
});

document.addEventListener('click', (event) => {
    if (!optionsAchie.contains(event.target) && event.target !== achieBtn) {
        optionsAchie.style.display = 'none';
    }
});

optionAplatinar.addEventListener('click', async () => {
    const game = document.querySelector('.game-popup-div').dataset.name;
    const statusText = document.querySelector('.achie-status-tag span');
    const achieBtns = document.querySelector('.achie-add-minus');
    const numberU = document.querySelector('.achie-info-title-numbers-unlocked');
    const fillBar = document.querySelector('.achie-bar-fill');
    const achieBar = document.querySelector('.achie-bar-fill');
    const percentage = document.querySelector('.achie-percentage');
    const achieStatusDiv = document.querySelector('.gameinfo-achie-div');

    optionsAchie.style.display = 'none';
    achieBtns.style.display = 'flex';
    numberU.contentEditable = 'true';

    achieBar.classList.remove('complete');
    fillBar.classList.remove('complete');

    achieStatusDiv.style.display = 'none';
    
    await updateAchieJSON(game, "aplatinar")
    updateAchie(statusText, "aplatinar", "À Platinar")
    await loadGames();
    await loadGamesAchie();
})
optionPlatinando.addEventListener('click', async () => {
    const game = document.querySelector('.game-popup-div').dataset.name;
    const statusText = document.querySelector('.achie-status-tag span');
    const achieBtns = document.querySelector('.achie-add-minus');
    const numberU = document.querySelector('.achie-info-title-numbers-unlocked');
    const fillBar = document.querySelector('.achie-bar-fill');
    const achieBar = document.querySelector('.achie-bar-fill');
    const percentage = document.querySelector('.achie-percentage');
    const achieStatusDiv = document.querySelector('.gameinfo-achie-div');

    optionsAchie.style.display = 'none';
    achieBtns.style.display = 'flex';
    numberU.contentEditable = 'true';
    
    achieBar.classList.remove('complete');
    fillBar.classList.remove('complete');

    achieStatusDiv.style.display = 'none';
    
    await updateAchieJSON(game, "platinando")
    updateAchie(statusText, "platinando", "Platinando")
    await loadGames();
    await loadGamesAchie();
})
optionPlatinado.addEventListener('click', async () => {
    const game = document.querySelector('.game-popup-div').dataset.name;
    const statusText = document.querySelector('.achie-status-tag span');
    const achieBtns = document.querySelector('.achie-add-minus');
    const achieStatusDiv = document.querySelector('.gameinfo-achie-div');
    const fillBar = document.querySelector('.achie-bar-fill');
    const achieBar = document.querySelector('.achie-bar-fill');
    const percentage = document.querySelector('.achie-percentage');
    const number = document.querySelector('.achie-info-title-numbers');
    const numberU = document.querySelector('.achie-info-title-numbers-unlocked');
    const numberText = number.textContent.replace(' /', '');

    optionsAchie.style.display = 'none';
    achieBtns.style.display = 'none';

    fillBar.style.width = '100%';
    percentage.textContent = '100%';
    achieBar.classList.add('complete');
    fillBar.classList.add('complete');
    numberU.textContent = numberText;
    numberU.contentEditable = 'false';
    achieStatusDiv.style.display = 'flex';
    await updateAchieJSON(game, "platinado")
    updateAchie(statusText, "platinado", "Platinado");

    const completeDateText = document.querySelector('.achie-popup-completeDate');
    if (completeDateText) {
        completeDateText.textContent = new Date().toLocaleDateString('pt-BR');
    }

    await loadGames();
    await loadGamesAchie();
})

const addGamePopupDiv = document.querySelector('.add-game-form');
if (addGamePopup) addGamePopup.addEventListener('click', (e) => {
    if (e.target === addGamePopup) {
        addGamePopupDiv.classList.add('is-closing');
        
        addGamePopupDiv.addEventListener('animationend', () => {
            addGamePopup.style.display = 'none';
            addGamePopupDiv.classList.remove('is-closing');
        }, { once: true });
    }
});

const ratingBtn = document.querySelector('.game-rating-div');
const optionsRating = document.querySelector('.rating-change-div');
ratingBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    if (optionsRating.style.display === 'none') {
        optionsRating.style.display = 'flex';
        options.style.display = 'none';
        optionsAchie.style.display = 'none';
    } else {
        optionsRating.style.display = 'none';
    }
});

document.addEventListener('click', (event) => {
    if (!optionsRating.contains(event.target) && event.target !== ratingBtn) {
        optionsRating.style.display = 'none';
    }
});

async function changeRatingBtn(el) {
    const game = document.querySelector('.game-popup-div').dataset.name;
    const rating = el.dataset.value;
    const text = document.querySelector('.game-popup-rating');

    await changeRatingJSON(game, rating);
    changeRating(text, Number(rating).toFixed(1));
    await loadGames();
    await loadGamesAchie();
}

async function changeRatingJSON(game, ratingEl) {
    const [data, stats] = await Promise.all([
        loadJson(CAMPAIGNS_FILE),
        loadStatus()
    ]);

    const listaStats = Array.isArray(stats) ? stats : (stats.games || []);

    const nomeDoJogoProcurado = game;
    const selectedRating = ratingEl;

    const jogoEncontrado = listaStats.find(jogo => jogo.name === nomeDoJogoProcurado);

    if (jogoEncontrado) {
        jogoEncontrado.rating = selectedRating;
        
        await saveJson(CAMPAIGNS_FILE, listaStats);
        console.log(`Status de ${game} atualizado com sucesso!`);
        return true;
    } else {
        console.warn("Jogo não encontrado na lista.");
        return false;
    }
}
function changeRating(element, text) {
    const textTitle = document.querySelector('.game-rating-title-text');
    if (text <= "null") {
        textTitle.style.display = 'none';
        element.setAttribute('data-i18n', 'no-rating');
        element.classList.add('no-rating');
        applyLocale();
    }
    if (text >= 0) {
        textTitle.style.display = 'flex';
        element.textContent = text;
        element.removeAttribute('data-i18n', 'no-rating');
        element.classList.remove('no-rating');
    }
}

noteText.addEventListener('keydown', function(event) {
    if (event.key === 'Enter') {
        event.preventDefault();
    }
});

function getCleanNote(el) {
  if (el.textContent.trim() === "" && !el.querySelector("img, video, iframe")) {
    return "";
  }
  return el.innerHTML;
}

async function updateNotesJSON(game) {
    const notes = await loadNotes();
    const isEmpty = noteText.textContent.trim() === "";

    const updatedNote = isEmpty
        ? ""
        : noteText.innerHTML
            .replace(/<div><br><\/div>/g, '<br>')
            .replace(/<div>/g, '<br>')
            .replace(/<\/div>/g, '');

    if (!notes[game]) {
        notes[game] = { note: "" };
    }

    const dataToSave = { ...notes };
    dataToSave[game].note = updatedNote;

    try {
        await saveJson(NOTES_FILE, dataToSave);
        console.log(`Nota de ${game} atualizada com sucesso!`);
        return true;
    } catch (erro) {
        console.error("Erro ao salvar o arquivo de notas:", erro);
        return false;
    }
}
const noteEditBtn = document.getElementById('editNote');

async function toggleNoteEdit(el) {
    const name = el.dataset.id;
    const text = document.querySelector('.game-note');
    const isEditable = text.contentEditable === "true";

    if (!isEditable) {
        text.contentEditable = "true";
        noteEditBtn.className = 'button fa-solid fa-floppy-disk';
    } else {
        text.contentEditable = "false";
        noteEditBtn.className = 'button fa-solid fa-pen';
        await updateNotesJSON(name); 
    }
}



function gerarCoresInterpoladas(corInicial, corFinal, passos) {
    if (passos <= 1) return [corInicial];

    const extrairRGB = (str) => str.match(/\d+/g).map(Number);
    const rgb1 = extrairRGB(corInicial);
    const rgb2 = extrairRGB(corFinal);

    const resultado = [];
    for (let i = 0; i < passos; i++) {
        const fator = i / (passos - 1);
        const r = Math.round(rgb1[0] + fator * (rgb2[0] - rgb1[0]));
        const g = Math.round(rgb1[1] + fator * (rgb2[1] - rgb1[1]));
        const b = Math.round(rgb1[2] + fator * (rgb2[2] - rgb1[2]));
        resultado.push(`rgb(${r}, ${g}, ${b})`);
    }
    return resultado;
}
async function getFinishedStats() {
  const campaigns = await loadJson('Games/campaigns.json');
  if (!Array.isArray(campaigns)) return {};

  const counts = {};
  for (const game of campaigns) {
    if (String(game.status ?? '').toLowerCase() !== 'zerado' || !game.completeDate) continue;

    const year = String(game.completeDate).split('/').pop().trim();
    if (!year) continue;
    counts[year] = (counts[year] || 0) + 1;
  }

  return Object.fromEntries(
    Object.entries(counts).sort(([a], [b]) => a.localeCompare(b))
  );
}
async function renderChart() {
    const stats = await getFinishedStats();
    const anos = Object.keys(stats);
    const valores = Object.values(stats);
    const total = valores.reduce((a, b) => a + b, 0);

    const t = window._t || {}; 

    const labelZerados = t['completed-text'] || 'Zer';
    const labelJogo = t['game-text'] || 'jogo';
    const labelJogos = t['game-text'] + 's' || 'jogos';

    const getCssVar = (varName) => 
        getComputedStyle(document.documentElement).getPropertyValue(varName).trim();

    const bgApp = getCssVar('--bg') || '#050505';
    const bgTooltip = getCssVar('--tab-active') || 'rgba(25, 25, 25, 0.75)';
    const textColor = getCssVar('--text') || '#ffffff';
    const textGray = getCssVar('--text-gray') || '#969696';
    const textDarkGray = getCssVar('--text-dark-gray') || '#505050';
    const borderColor = getCssVar('--bg') || '#050505';

    const cores = anos.map((_, index) => {
    const varCor = getCssVar(`--chart-${index + 1}`);
        return varCor || getCssVar('--text'); 
    });

    const ctx = document.getElementById('zerados-chart').getContext('2d');
    
    new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: anos,
            datasets: [{
                data: valores,
                backgroundColor: cores,
                borderColor: 'transparent',
                borderWidth: 0,
                hoverOffset: 20,
                radius: '65%',
                spanGaps: true
            }]
        },
        options: {
            cutout: '88%',
            responsive: true,
            maintainAspectRatio: false,
            animation: {
                animateRotate: true,
                animateScale: true,
                duration: 400,
                easing: 'easeOutQuart'
            },
            plugins: {
                legend: { 
                    display: true,
                    position: 'bottom',
                    labels: {
                        color: textColor,
                        font: {
                            family: 'Montserrat',
                            size: 13,
                            weight: '600'
                        },
                        padding: 16,
                        usePointStyle: true,
                        pointStyle: 'circle'
                    }
                },
                tooltip: {
                    caretSize: 0,
                    caretPadding: 10,
                    backgroundColor: bgTooltip,
                    titleColor: textColor,
                    titleFont: { family: 'Montserrat', size: 18, weight: '800' },
                    bodyColor: textGray,
                    bodyFont: { family: 'Montserrat', size: 13, weight: '600' },
                    padding: 10,
                    cornerRadius: 8,
                    displayColors: true,
                    boxPadding: 2,
                    callbacks: {
                        label: (ctx) => {
                            const percent = ((ctx.raw / total) * 100).toFixed(1);
                            const palavraJogo = ctx.raw > 1 ? labelJogos : labelJogo;
                            // return ` ${ctx.raw} ${palavraJogo}`;
                            return ` ${ctx.raw} ${palavraJogo} (${percent}%)`;
                        }
                    }
                }
            }
        },
        plugins: [{
            id: 'centerText',
            beforeDraw(chart) {
                const { ctx, chartArea: { width, height, top, left } } = chart;
                ctx.save();
                
                ctx.font = '800 7vh Montserrat';
                ctx.fillStyle = textColor;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(total, left + width / 2, top + height / 2 - 8);

                ctx.font = '600 2.6vh Montserrat';
                ctx.fillStyle = textGray;
                ctx.fillText(labelZerados, left + width / 2, top + height / 2 + 18);

                ctx.restore();
            }
        }]
    });
}

const deleteModeBtn = document.getElementById('delete-games');
const gamesGrid = document.getElementById('view-campaigns');

if (deleteModeBtn) deleteModeBtn.addEventListener('click', () => {
    deleteMode = !deleteMode;
    deleteModeBtn.classList.toggle('active', deleteMode);
    document.body.classList.toggle('delete-mode-active', deleteMode);
});
function askDeleteConfirmation(game, cardEl) {
    gameToDelete = game;
    
    const confirmPopup = document.getElementById('delete-confirm-popup');
    const gameNameEl = document.getElementById('delete-confirm-name');
    
    gameNameEl.textContent = game.name;
    confirmPopup.style.display = 'flex';
}

async function deleteGame(gameName) {
  try {
    const name = String(gameName);

    const gamesData = await loadJson('Games/games.json');
    if (Array.isArray(gamesData.games)) {
      gamesData.games = gamesData.games.filter((g) => g.name !== name);
      await saveJson('Games/games.json', gamesData);
    }

    for (const file of ['Games/campaigns.json', 'Games/achievements.json']) {
      const list = await loadJson(file);
      if (Array.isArray(list)) {
        await saveJson(file, list.filter((g) => g.name !== name));
      }
    }

    const notes = await loadJson('Games/notes.json');
    if (notes && typeof notes === 'object' && !Array.isArray(notes) && name in notes) {
      delete notes[name];
      await saveJson('Games/notes.json', notes);
    }

    return { success: true };
  } catch (error) {
    console.error('Erro ao deletar jogo:', error);
    return { success: false, error: error.message };
  }
}
if (document.getElementById('delete-confirm-yes')) document.getElementById('delete-confirm-yes').addEventListener('click', async () => {
    if (!gameToDelete) return;
    
    await deleteGame(gameToDelete.name);
    
    document.getElementById('delete-confirm-popup').style.display = 'none';
    gameToDelete = null;
    deleteMode = false;
    deleteModeBtn.classList.remove('active');
    document.body.classList.remove('delete-mode-active');
    
    cachedCampaignStatus = null;
    cachedAchieStatus = null;
    cachedNotes = null;
    await loadGames();
    await loadGamesAchie();
});

if (document.getElementById('delete-confirm-cancel')) document.getElementById('delete-confirm-cancel').addEventListener('click', () => {
    const deletePopupDiv = document.getElementById('delete-confirm-popup');
    const deletePopup = document.querySelector('.confirm-popup-content');
    gameToDelete = null;

    if (deletePopupDiv) {
        deletePopup.classList.add('is-closing');
        
        deletePopup.addEventListener('animationend', () => {
            deletePopupDiv.style.display = 'none';
            deletePopup.classList.remove('is-closing');
        }, { once: true });
    }
});

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && deleteMode) {
        deleteMode = false;
        deleteModeBtn.classList.remove('active');
        document.body.classList.remove('delete-mode-active');
    }
});

const addGameHasCampaignBtn = document.querySelectorAll('.addGame-type.type-mark-campaign');
addGameHasCampaignBtn.forEach((el) => {
    el.addEventListener('click', () => {
        addGameHasCampaignTag = !addGameHasCampaignTag;
        console.log(addGameHasCampaignTag)
        addGameHasCampaignBtn.forEach((e) => e.classList.toggle('active'));
    })
});
const addGameHasAchieBtn = document.querySelectorAll('.addGame-type.type-mark-achievements');
addGameHasAchieBtn.forEach((el) => {
    el.addEventListener('click', () => {
        addGameHasAchieTag = !addGameHasAchieTag;
        console.log(addGameHasAchieTag)
        addGameHasAchieBtn.forEach((e) => e.classList.toggle('active'));
        const totalAchieInput = document.getElementById('gameAchievementsTotal');
        totalAchieInput.style.display = addGameHasAchieTag ? 'flex' : 'none';
    })
});

const addGameSwitches = document.querySelectorAll('.add-game-form-mode');
const addGameTabs = document.querySelectorAll('.add-game-form-div');

addGameSwitches.forEach((el) => {
    el.addEventListener('click', () => {
        const code = el.dataset.code;
        addGamePopupDiv.dataset.mode = code;

        const addGameTab = document.querySelector(`.add-game-form-div[data-code="${code}"]`);
        addGameTabs.forEach((e) => e.classList.remove('active'));

        addGameTab.classList.add('active');
        addGameSwitches.forEach((e) => e.classList.remove('active'));
        el.classList.add('active');
    })
})