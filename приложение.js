function getNumber(value) {
    if (!value) return 0;
    const num = parseInt(value.toString().replace(/\D/g, ''));
    return isNaN(num) ? 0 : num;
}

function formatMoney(amount, showSign = false) {
    if (isNaN(amount)) return '0 ₽';

    const rounded = Math.round(amount);
    const withSpaces = rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");

    if (showSign && amount > 0) {
        return '+' + withSpaces + ' ₽';
    }

    return withSpaces + ' ₽';
}

function setupZeroClearing() {
    const numberInputs = [
        document.getElementById('buy-price'),
        document.getElementById('sell-price'),
        document.getElementById('price-catalyst'),
        document.getElementById('price-slast'),
        document.getElementById('price-dust'),
        document.getElementById('price-plasma'),
        document.getElementById('price-energy'),
        document.getElementById('input-slast'),
        document.getElementById('input-dust'),
        document.getElementById('input-plasma'),
        document.getElementById('input-sugar')
    ];

    numberInputs.forEach(input => {
        if (!input) return;

        input.addEventListener('focus', function() {
            if (this.value == 0 || this.value === '0') {
                this.value = '';
            }
        });

        input.addEventListener('blur', function() {
            if (this.value === '') {
                this.value = '0';
            }
        });
    });
}

document.addEventListener('DOMContentLoaded', () => {
    // ===== ПЕРЕКЛЮЧЕНИЕ РЕЖИМОВ =====
    const layout = document.querySelector('.app-container');
    const menu = document.getElementById('sections-menu');
    const menuToggle = document.getElementById('menu-toggle');
    function setMenu(open) {
        layout.classList.toggle('menu-closed', !open);
        menu.inert = !open;
        menuToggle.setAttribute('aria-expanded', String(open));
        menuToggle.title = open ? 'Свернуть меню' : 'Открыть меню';
        menuToggle.setAttribute('aria-label', menuToggle.title);
    }
    const narrowScreen = window.matchMedia('(max-width: 1000px)');
    setMenu(!narrowScreen.matches);
    menuToggle.addEventListener('click', () => setMenu(menuToggle.getAttribute('aria-expanded') !== 'true'));
    const reportButtons = document.querySelectorAll('#resell-mode .report-nav button');
    for (const button of reportButtons) {
        button.addEventListener('click', () => {
            for (const item of reportButtons) {
                const selected = item === button;
                document.getElementById(item.getAttribute('aria-controls')).hidden = !selected;
                item.setAttribute('aria-pressed', String(selected));
            }
        });
    }
    const modeBtns = document.querySelectorAll('.mode-btn');
    function activate(mode) {
        for (const button of modeBtns) {
            const active = button.dataset.mode === mode;
            button.classList.toggle('active', active);
            button.setAttribute('aria-pressed', String(active));
            document.getElementById(button.dataset.mode + '-mode').classList.toggle('active', active);
        }
    }
    for (const button of modeBtns) {
        button.addEventListener('click', () => {
            activate(button.dataset.mode);
            if (narrowScreen.matches) setMenu(false);
            siteStorage.write('stalcraft_mode', button.dataset.mode);
        });
    }
    const mode = siteStorage.read('stalcraft_mode');
    activate([...modeBtns].some(button => button.dataset.mode === mode) ? mode : 'catalyst');

    initCalculator();
    initDeals();
    initAuction();
    setupZeroClearing();
});
