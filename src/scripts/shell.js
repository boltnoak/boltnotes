let cachedFortniteChapters = '';

function bindSidebarEvents() {
    document.querySelectorAll('header .sidebar-btn[data-nav]').forEach(btn => {
        btn.onclick = (e) => {
            e.preventDefault();
            navigateShell(btn.dataset.nav);
        }
    });
}
bindSidebarEvents()

const content = document.getElementById('content');
const frames = new Map();
const firstName = (content.getAttribute('src') || '').split('/').pop().split('.')[0].split('?')[0];
frames.set(firstName, content);
content.classList.add('content-frame');
let currentFrame = content;

window.addEventListener('message', (e) => {
    if (e.data?.type !== 'data-saved') return;
    frames.forEach(f => { if (f.contentWindow !== e.source) f.contentWindow?.postMessage(e.data, '*'); });
});

function navigateShell(page) {
    const filename = page.split('/').pop().split('.')[0].split('?')[0];

    document.querySelectorAll('.sidebar-btn[data-page]').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.page === filename);
    });

    let frame = frames.get(filename);
    // if (frame === currentFrame && !page.includes('?')) return;

    if (!frame) {
        frame = content.cloneNode(false);
        frame.removeAttribute('id');
        frame.classList.add('fade-out');
        frame.style.display = 'none';
        frame.addEventListener('load', () => frame.classList.remove('fade-out'), { once: true });
        content.parentNode.appendChild(frame);
        frames.set(filename, frame);
        frame.src = page;
        frame.dataset.page = page;
    } else if (page.includes('?') && frame.dataset.page !== page) {
        frame.dataset.page = page;
        frame.src = page;
    } else if (frame === currentFrame) {
        frame.contentWindow?.location.reload();
    }

    if (frame === currentFrame) return;

    const old = currentFrame;
    old.classList.add('fade-out');
    setTimeout(() => {
        old.style.display = 'none';
        old.classList.remove('fade-out');
        frame.style.display = '';
        void frame.offsetWidth;
        currentFrame = frame;
    }, 250);
}

const menuMax = document.getElementById('menuMax');
function updateMaxIcon(isMax) {
    menuMax.classList.toggle('maximized', isMax);
    menuMax.setAttribute('aria-label', isMax ? 'Restaurar' : 'Maximizar');
}
updateMaxIcon(window.windowControls.isMaximized());
window.windowControls.onMaximizedChange(updateMaxIcon);