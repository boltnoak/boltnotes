let system = null;

const btn = document.getElementById('linux-btn');
const options = document.getElementById('linux-options');
btn.addEventListener('click', () => {
    const isHidden = getComputedStyle(options).display === 'none';
    options.style.display = isHidden ? 'flex' : 'none';
    btn.classList.toggle('open');
});

const userAgent = navigator.userAgent;
if (/android/i.test(userAgent)) system = "Android";
if (/iPad|iPhone|iPod/.test(userAgent)) system = "iOS";
if (/Win/i.test(userAgent)) system = "Windows";
if (/Mac/i.test(userAgent)) system = "macOS";
if (/Linux/i.test(userAgent)) system = "Linux";

console.log(system)

// system = 'Android'

document.querySelectorAll('.download-btn').forEach(e => {
    e.style.display = 'none';
    if (e.dataset.system === system) e.style.display = 'flex';
})