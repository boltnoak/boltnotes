function translatePlaces(place, t) {

    place.querySelectorAll('[data-i18n]').forEach(el => {
        const key = el.dataset.i18n;
        if (t[key]) el.textContent = t[key];
    })
    place.querySelectorAll('[data-i18n-tooltip]').forEach(el => {
        const key = el.dataset.i18nTooltip;
        if (t[key]) el.dataset.tooltip = t[key];
    })
    place.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
        const key = el.dataset.i18nPlaceholder;
        if (t[key]) el.setAttribute('placeholder', t[key]);
    })
}

async function applyLocale() {
    if (window.electronAPI) {
        const t = await window.parent.electronAPI.get_i18n();
        window._t = t;
        translatePlaces(document, t);
    }
    if (window.parent.electronAPI) document.querySelectorAll('iframe').forEach(async (el) => {
        const t = await window.parent.electronAPI.get_i18n();
        window._t = t;
        const apply = () => translatePlaces(el.contentDocument, t);
        if (el.contentDocument?.readyState === 'complete') apply();
        el.addEventListener('load', apply);
    })
    const home = document.querySelector('iframe[src="pages/index.html"]');
    home?.contentWindow.reloadFortnite?.();
    const fortnite = document.querySelector('iframe[src="pages/fortnite.html"]');
    fortnite?.contentWindow.reloadFortnite?.();
}
// applyLocale();