async function applyTheme() {
    try {
        const { theme } = await getConfig();
        const href = `themes/${theme}.css`;

        const addLink = (doc) => {
            if (!doc?.head) return;
            doc.getElementById('theme-link')?.remove();
            const link = doc.createElement('link');
            link.id = 'theme-link';
            link.rel = 'stylesheet';
            link.href = href;
            doc.head.appendChild(link);
        };

        addLink(document);

        const frame = document.querySelectorAll('.content-frame');
        frame.forEach(e => {
            addLink(e.contentDocument);
            e.addEventListener('load', () => addLink(e.contentDocument));
        })
    } catch (error) {
        console.error("Failed to load theme: ", error);
    }
}
applyTheme();