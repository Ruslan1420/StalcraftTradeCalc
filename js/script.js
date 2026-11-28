// script.js - ПОЛНАЯ РАБОЧАЯ ВЕРСИЯ

document.addEventListener('DOMContentLoaded', function() {
    console.log('Stalcraft Trade Tools loaded');
    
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
    const reportButtons = document.querySelectorAll('.report-nav button');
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
            try { localStorage.setItem('stalcraft_mode', button.dataset.mode); } catch {}
        });
    }
    let mode;
    try { mode = localStorage.getItem('stalcraft_mode'); } catch {}
    activate([...modeBtns].some(button => button.dataset.mode === mode) ? mode : 'catalyst');

    // ===== КАЛЬКУЛЯТОР КАТАЛИЗАТОРОВ =====
    
    const CRAFT = {
        SUGAR: { SLATS: 10, PLASMA: 1, DUST: 100, OUTPUT: 30 },
        CATALYST: { SUGAR: 15, DUST: 100, OUTPUT: 20 },
        ENERGY_PER_CRAFT: 1200
    };
    
    // Элементы калькулятора
    const slastInput = document.getElementById('input-slast');
    const dustInput = document.getElementById('input-dust');
    const plasmaInput = document.getElementById('input-plasma');
    const sugarInput = document.getElementById('input-sugar');
    
    const priceSlastInput = document.getElementById('price-slast');
    const priceDustInput = document.getElementById('price-dust');
    const pricePlasmaInput = document.getElementById('price-plasma');
    const priceEnergyInput = document.getElementById('price-energy');
    const priceCatalystInput = document.getElementById('price-catalyst');
    const priceSugarInput = document.getElementById('price-sugar');
    const useTaxCheckbox = document.getElementById('use-tax');
    
    const resultOutput = document.getElementById('result-output');
    const resultCost = document.getElementById('result-cost');
    const resultRevenue = document.getElementById('result-revenue');
    const resultProfit = document.getElementById('result-profit');
    
    // ===== ЭЛЕМЕНТЫ ТРЕКЕРА =====
    const itemNameInput = document.getElementById('item-name');
    const buyPriceInput = document.getElementById('buy-price');
    const sellPriceInput = document.getElementById('sell-price');
    const resellTaxCheckbox = document.getElementById('resell-tax');
    const addButton = document.getElementById('add-deal');
    const clearButton = document.getElementById('clear-history');
    
    const totalSpentEl = document.getElementById('total-spent');
    const totalRevenueEl = document.getElementById('total-revenue');
    const totalProfitEl = document.getElementById('total-profit');
    const dealsCountEl = document.getElementById('deals-count');
    
    const dealsList = document.getElementById('deals-list');
    const emptyState = document.getElementById('empty-state');
    
    const dealCost = document.getElementById('deal-cost');
    const dealRevenue = document.getElementById('deal-revenue');
    const dealProfit = document.getElementById('deal-profit');
    const dealCount = document.getElementById('deal-count');
    
    const draftFields = [itemNameInput, buyPriceInput, sellPriceInput, resellTaxCheckbox];
    function saveDraft() {
        const draft = Object.fromEntries(draftFields.map(field =>
            [field.id, field.type === 'checkbox' ? field.checked : field.value]));
        try { localStorage.setItem('stalcraft_deal_draft', JSON.stringify(draft)); } catch {}
    }
    try {
        const draft = JSON.parse(localStorage.getItem('stalcraft_deal_draft')) || {};
        for (const field of draftFields) {
            if (field.id in draft) field[field.type === 'checkbox' ? 'checked' : 'value'] = draft[field.id];
        }
    } catch {}
    for (const field of draftFields) field.addEventListener('input', saveDraft);
    let deals = [];
    
    // ===== ОБЩАЯ ФУНКЦИЯ ДЛЯ ПОЛУЧЕНИЯ ЧИСЛА =====
    function getNumber(value) {
        if (!value) return 0;
        const num = parseInt(value.toString().replace(/\D/g, ''));
        return isNaN(num) ? 0 : num;
    }
    
    // ===== ФУНКЦИИ КАЛЬКУЛЯТОРА =====
    
    function calculateResourcesFromSugar(sugarAmount) {
        const sugar = sugarAmount || 0;
        const catalystCrafts = Math.floor(sugar / CRAFT.CATALYST.SUGAR);
        const neededSugar = catalystCrafts * CRAFT.CATALYST.SUGAR;
        const neededDustForCatalyst = catalystCrafts * CRAFT.CATALYST.DUST;
        
        const sugarCrafts = Math.ceil(neededSugar / CRAFT.SUGAR.OUTPUT);
        const neededSlatsForSugar = sugarCrafts * CRAFT.SUGAR.SLATS;
        const neededPlasmaForSugar = sugarCrafts * CRAFT.SUGAR.PLASMA;
        const neededDustForSugar = sugarCrafts * CRAFT.SUGAR.DUST;
        
        return {
            sugar: neededSugar,
            slast: neededSlatsForSugar,
            plasma: neededPlasmaForSugar,
            dust: neededDustForSugar + neededDustForCatalyst,
            catalystCrafts: catalystCrafts
        };
    }
    
    function calculateSugarFromResources(slast, dust, plasma) {
        const sugarFromSlats = Math.floor(slast / CRAFT.SUGAR.SLATS);
        const sugarFromPlasma = Math.floor(plasma / CRAFT.SUGAR.PLASMA);
        const sugarFromDust = Math.floor(dust / CRAFT.SUGAR.DUST);
        
        const maxSugarCrafts = Math.min(sugarFromSlats, sugarFromPlasma, sugarFromDust);
        const sugarProduced = maxSugarCrafts * CRAFT.SUGAR.OUTPUT;
        
        return {
            sugar: sugarProduced,
            usedSlats: maxSugarCrafts * CRAFT.SUGAR.SLATS,
            usedPlasma: maxSugarCrafts * CRAFT.SUGAR.PLASMA,
            usedDust: maxSugarCrafts * CRAFT.SUGAR.DUST
        };
    }
    
    function calculateCatalyst() {
        const slast = getNumber(slastInput?.value);
        const dust = getNumber(dustInput?.value);
        const plasma = getNumber(plasmaInput?.value);
        const sugar = getNumber(sugarInput?.value);
        
        const priceSlast = getNumber(priceSlastInput?.value) || 7800;
        const priceDust = getNumber(priceDustInput?.value) || 275;
        const pricePlasma = getNumber(pricePlasmaInput?.value) || 1500;
        const priceEnergy = parseFloat(priceEnergyInput?.value) || 1.2;
        const priceCatalyst = getNumber(priceCatalystInput?.value) || 4135;
        const useTax = useTaxCheckbox?.checked || false;
        
        const costOneSugarCraft = (
            CRAFT.SUGAR.SLATS * priceSlast + 
            CRAFT.SUGAR.PLASMA * pricePlasma + 
            CRAFT.SUGAR.DUST * priceDust + 
            CRAFT.ENERGY_PER_CRAFT * priceEnergy
        ) / CRAFT.SUGAR.OUTPUT;
        
        if (priceSugarInput) priceSugarInput.value = Math.round(costOneSugarCraft);
        
        let catalystsProduced = 0;
        let totalCost = 0;
        
        if (sugar > 0) {
            const catalystCrafts = Math.floor(sugar / CRAFT.CATALYST.SUGAR);
            const neededSugar = catalystCrafts * CRAFT.CATALYST.SUGAR;
            const neededDustForCatalyst = catalystCrafts * CRAFT.CATALYST.DUST;
            const sugarCrafts = Math.ceil(neededSugar / CRAFT.SUGAR.OUTPUT);
            
            catalystsProduced = catalystCrafts * CRAFT.CATALYST.OUTPUT;
            
            const totalEnergyUsed = (sugarCrafts + catalystCrafts) * CRAFT.ENERGY_PER_CRAFT;
            const totalEnergyCost = totalEnergyUsed * priceEnergy;
            
            totalCost = (
                sugarCrafts * CRAFT.SUGAR.SLATS * priceSlast +
                sugarCrafts * CRAFT.SUGAR.PLASMA * pricePlasma +
                (sugarCrafts * CRAFT.SUGAR.DUST + neededDustForCatalyst) * priceDust +
                totalEnergyCost
            );
        } else {
            const sugarFromSlats = Math.floor(slast / CRAFT.SUGAR.SLATS);
            const sugarFromPlasma = Math.floor(plasma / CRAFT.SUGAR.PLASMA);
            const sugarFromDust = Math.floor(dust / CRAFT.SUGAR.DUST);
            const maxSugarCrafts = Math.min(sugarFromSlats, sugarFromPlasma, sugarFromDust);
            const sugarProduced = maxSugarCrafts * CRAFT.SUGAR.OUTPUT;
            const remainingDust = dust - (maxSugarCrafts * CRAFT.SUGAR.DUST);
            
            const catalystFromSugar = Math.floor(sugarProduced / CRAFT.CATALYST.SUGAR);
            const catalystFromDust = Math.floor(remainingDust / CRAFT.CATALYST.DUST);
            const maxCatalystCrafts = Math.min(catalystFromSugar, catalystFromDust);
            
            catalystsProduced = maxCatalystCrafts * CRAFT.CATALYST.OUTPUT;
            
            const totalEnergyUsed = (maxSugarCrafts + maxCatalystCrafts) * CRAFT.ENERGY_PER_CRAFT;
            const totalEnergyCost = totalEnergyUsed * priceEnergy;
            
            totalCost = (
                maxSugarCrafts * CRAFT.SUGAR.SLATS * priceSlast +
                maxSugarCrafts * CRAFT.SUGAR.PLASMA * pricePlasma +
                (maxSugarCrafts * CRAFT.SUGAR.DUST + maxCatalystCrafts * CRAFT.CATALYST.DUST) * priceDust +
                totalEnergyCost
            );
        }
        
        let revenue = catalystsProduced * priceCatalyst;
        if (useTax) revenue = revenue * 0.95;
        const profit = revenue - totalCost;
        
        if (resultOutput) resultOutput.textContent = catalystsProduced.toLocaleString('ru-RU');
        if (resultCost) resultCost.textContent = formatMoney(totalCost);
        if (resultRevenue) resultRevenue.textContent = formatMoney(revenue);
        if (resultProfit) {
            resultProfit.textContent = formatMoney(profit);
            resultProfit.style.color = profit >= 0 ? '#88d9af' : '#ff9691';
        }
        
        saveCalculatorData();
    }
    
    function saveCalculatorData() {
        try {
            const data = {
                slast: slastInput?.value,
                dust: dustInput?.value,
                plasma: plasmaInput?.value,
                sugar: sugarInput?.value,
                priceSlast: priceSlastInput?.value,
                priceDust: priceDustInput?.value,
                pricePlasma: pricePlasmaInput?.value,
                priceEnergy: priceEnergyInput?.value,
                priceCatalyst: priceCatalystInput?.value,
                useTax: useTaxCheckbox?.checked,
            };
            localStorage.setItem('stalcraft_calculator', JSON.stringify(data));
        } catch (error) {
            console.error('Ошибка сохранения:', error);
        }
    }
    
    function loadCalculatorData() {
        try {
            const saved = localStorage.getItem('stalcraft_calculator');
            if (saved) {
                const data = JSON.parse(saved);
                if (data.slast != null) slastInput.value = data.slast;
                if (data.dust != null) dustInput.value = data.dust;
                if (data.plasma != null) plasmaInput.value = data.plasma;
                if (data.sugar != null) sugarInput.value = data.sugar;
                if (data.priceSlast != null) priceSlastInput.value = data.priceSlast;
                if (data.priceDust != null) priceDustInput.value = data.priceDust;
                if (data.pricePlasma != null) pricePlasmaInput.value = data.pricePlasma;
                if (data.priceEnergy != null) priceEnergyInput.value = data.priceEnergy;
                if (data.priceCatalyst != null) priceCatalystInput.value = data.priceCatalyst;
                if (data.useTax !== undefined) useTaxCheckbox.checked = data.useTax;
                
                setTimeout(calculateCatalyst, 100);
            }
        } catch (error) {
            console.error('Ошибка загрузки:', error);
        }
    }
    
    // ===== ТРЕКЕР ПЕРЕПРОДАЖ =====
    
    function loadDeals() {
        try {
            const saved = localStorage.getItem('stalcraft_resells');
            if (saved) {
                deals = JSON.parse(saved);
            } else {
                deals = [];
                saveDeals();
            }
        } catch (error) {
            console.error('Ошибка загрузки:', error);
            deals = [];
        }
        
        renderDeals();
        updateStats(); // ← ЭТОТ ВЫЗОВ УЖЕ ДОЛЖЕН БЫТЬ, ПРОВЕРЬТЕ
    }
    
    function saveDeals() {
        try {
            localStorage.setItem('stalcraft_resells', JSON.stringify(deals));
        } catch (error) {
            console.error('Ошибка сохранения:', error);
        }
    }
    
    function calculateProfit(buyPrice, sellPrice, useTax) {
        let revenue = sellPrice;
        if (useTax) revenue = sellPrice * 0.95;
        return revenue - buyPrice;
    }
    
    function addDeal() {
        const name = itemNameInput?.value.trim();
        const buyPrice = getNumber(buyPriceInput?.value);
        const sellPrice = getNumber(sellPriceInput?.value);
        const useTax = resellTaxCheckbox?.checked || false;
        
        if (!name) {
            alert('Введите название предмета!');
            return;
        }
        
        if (buyPrice <= 0 || sellPrice <= 0) {
            alert('Цены должны быть больше 0!');
            return;
        }
        
        const newDeal = {
            id: Date.now(),
            createdAt: new Date().toISOString(),
            name: name,
            buyPrice: buyPrice,
            sellPrice: sellPrice,
            useTax: useTax
        };
        
        deals.unshift(newDeal);
        saveDeals();
        
        itemNameInput.value = '';
        buyPriceInput.value = '0';
        sellPriceInput.value = '0';
        saveDraft();
        
        renderDeals();
        updateStats();
        updateDealInfo();
        showNotification('Сделка добавлена!');
    }
    
    window.deleteDeal = function(id) {
        deals = deals.filter(deal => deal.id !== id);
        saveDeals();
        renderDeals();
        updateStats();
        showNotification('Сделка удалена');
    };
    
    function clearAllDeals() {
        if (deals.length === 0) return;
        if (confirm('Вы уверены? Вся история будет удалена!')) {
            deals = [];
            saveDeals();
            renderDeals();
            updateStats();
            showNotification('История очищена');
        }
    }
    
    function renderDeals() {
        if (!dealsList || !emptyState) return;
        
        if (deals.length === 0) {
            dealsList.innerHTML = '';
            emptyState.style.display = 'block';
            return;
        }
        
        emptyState.style.display = 'none';
        let html = '';
        
        deals.forEach(deal => {
            const profit = calculateProfit(deal.buyPrice, deal.sellPrice, deal.useTax);
            const profitClass = profit >= 0 ? 'profit-positive' : 'profit-negative';
            
            html += `<tr>
                <td>${dealDate(deal)?.toLocaleDateString("ru-RU") ?? "Без даты"}</td>
                <td>${String(deal.name).replace(/&/g, '&amp;').replace(/</g, '&lt;')}</td>
                <td>${formatMoney(deal.buyPrice)}</td>
                <td>${formatMoney(deal.sellPrice)}</td>
                <td>${deal.useTax ? 'Да' : 'Нет'}</td>
                <td class="${profitClass}">${formatMoney(profit, true)}</td>
                <td><button aria-label="Удалить сделку" class="delete-btn" onclick="deleteDeal(${Number(deal.id)})">×</button></td>
            </tr>`;
        });
        
        dealsList.innerHTML = html;
    }
    
    // Старые пользовательские записи получили идентификатор через Date.now().
    function dealDate(deal) {
        const timestamp = deal.createdAt ?? (Number.isSafeInteger(deal.id) && deal.id >= 1e12 ? deal.id : NaN);
        const date = new Date(timestamp);
        return Number.isFinite(date.getTime()) ? date : null;
    }

    function midnight(date) {
        return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
    }

    function updateReport() {
        const now = new Date();
        const today = midnight(now);
        const days = new Map();
        let opening = 0;
        let unknown = 0;
        const sales = [];
        for (const deal of deals) {
            const date = dealDate(deal);
            const profit = calculateProfit(deal.buyPrice, deal.sellPrice, deal.useTax);
            if (!date) {
                opening += profit;
                unknown++;
                continue;
            }
            const day = midnight(date);
            days.set(day, (days.get(day) ?? 0) + profit);
            if (day === today) sales.push({date, price: deal.sellPrice});
        }
        document.getElementById('report-date').textContent = now.toLocaleDateString('ru-RU', {day:'numeric', month:'long'});
        document.getElementById('daily-count').textContent = sales.length;
        drawDailyPrices(sales);
        const daily = document.getElementById('daily-profit');
        daily.textContent = formatMoney(days.get(today) ?? 0, true);
        daily.className = (days.get(today) ?? 0) >= 0 ? 'profit-positive' : 'profit-negative';
        document.getElementById('legacy-note').textContent = unknown
            ? `Сделок без даты: ${unknown}. Их прибыль включена в начальный остаток: ${formatMoney(opening)}.` : '';
        drawChart(days, opening, today);
    }

    function drawDailyPrices(sales) {
        const plot = document.getElementById('day-plot');
        if (!sales.length) {
            plot.textContent = 'Здесь появятся цены сегодняшних продаж.';
            return;
        }
        sales.sort((a, b) => a.date - b.date);
        const first = sales[0].date.getTime();
        const last = sales[sales.length - 1].date.getTime();
        const max = sales.reduce((highest, sale) => Math.max(highest, sale.price), 1);
        const tick = value => value.toLocaleString('ru-RU', {notation: 'compact', maximumFractionDigits: 1});
        const time = date => date.toLocaleTimeString('ru-RU', {hour: '2-digit', minute: '2-digit'});
        const marks = sales.map(({date, price}) => {
            const x = first === last ? 248 : 76 + 332 * (date - first) / (last - first);
            const y = 142 - 112 * price / max;
            return `<circle cx="${x}" cy="${y}" r="4" fill="#f2bf63"><title>${time(date)} · ${formatMoney(price)}</title></circle>`;
        });
        const grid = [0, 0.5, 1].map(fraction => {
            const y = 142 - 112 * fraction;
            return `<path d="M72 ${y}H412" stroke="#48504e"/><text x="63" y="${y+5}" text-anchor="end">${tick(fraction * max)}</text>`;
        });
        const times = first === last
            ? `<text x="248" y="168" text-anchor="middle">${time(sales[0].date)}</text>`
            : `<text x="76" y="168">${time(sales[0].date)}</text><text x="408" y="168" text-anchor="end">${time(sales[sales.length-1].date)}</text>`;
        plot.innerHTML = `<svg viewBox="0 0 430 194" role="img" aria-label="Цены продаж в рублях по местному времени">
            <text x="12" y="15">Цена, ₽</text>${grid.join('')}${marks.join('')}${times}
            <text x="408" y="190" text-anchor="end">Время</text></svg>`;
    }

    function drawChart(days, opening, today) {
        const plot = document.getElementById('profit-plot');
        if (!days.size) {
            plot.textContent = 'График появится после первой сделки с датой.';
            return;
        }
        const dates = [...days.keys()].sort((a, b) => a - b);
        const first = dates[0];
        const last = Math.max(today, dates[dates.length - 1]);
        let balance = opening;
        let low = Math.min(0, opening);
        let high = Math.max(0, opening);
        const points = dates.map(day => {
            balance += days.get(day);
            low = Math.min(low, balance);
            high = Math.max(high, balance);
            return [day, balance];
        });
        const x = day => first === last ? 310 : 12 + 596 * (day - first) / (last - first);
        const y = value => high === low ? 76 : 139 - 125 * (value - low) / (high - low);
        let path = `M${x(first)} ${y(opening)}`;
        for (const [day, amount] of points) path += ` H${x(day)} V${y(amount)}`;
        path += ` H${x(last)}`;
        const label = day => new Date(day).toLocaleDateString('ru-RU');
        plot.innerHTML = `<div class="chart-range">Максимум · ${formatMoney(high)}</div>
            <svg viewBox="0 0 620 152" role="img" aria-label="Накопленная прибыль по дням. Итог ${formatMoney(balance)}">
            <path d="M0 ${y(0)} H620" stroke="#78857e" stroke-dasharray="4 5"/>
            <path d="${path}" fill="none" stroke="#f2bf63" stroke-width="3"/>
            <circle cx="${x(last)}" cy="${y(balance)}" r="5" fill="#f2bf63"/></svg>
            <div class="chart-range">Минимум · ${formatMoney(low)}</div>
            <div class="chart-dates"><span>${label(first)}</span><span>${last === first ? '' : label(last)}</span></div>`;
    }

    function scheduleReport() {
        const now = new Date();
        const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
        setTimeout(() => { updateReport(); scheduleReport(); }, next - now + 50);
    }
    scheduleReport();
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) updateReport();
    });

    function updateStats() {
        updateReport();
        if (!totalSpentEl || !totalRevenueEl || !totalProfitEl || !dealsCountEl) return;
        
        let totalSpent = 0;
        let totalRevenue = 0;
        
        deals.forEach(deal => {
            totalSpent += deal.buyPrice;
            let revenue = deal.sellPrice;
            if (deal.useTax) revenue = deal.sellPrice * 0.95;
            totalRevenue += revenue;
        });
        
        const totalProfit = totalRevenue - totalSpent;
        
        // Обновляем верхнюю статистику
        totalSpentEl.textContent = formatMoney(totalSpent);
        totalRevenueEl.textContent = formatMoney(totalRevenue);
        totalProfitEl.textContent = formatMoney(totalProfit, true);
        dealsCountEl.textContent = deals.length;
        totalProfitEl.style.color = totalProfit >= 0 ? '#88d9af' : '#ff9691';
        
        // Обновляем итоговую строку внизу таблицы
        const totalSpentFooter = document.getElementById('total-spent-footer');
        const totalRevenueFooter = document.getElementById('total-revenue-footer');
        const totalProfitFooter = document.getElementById('total-profit-footer');
        
        if (totalSpentFooter) totalSpentFooter.textContent = formatMoney(totalSpent);
        if (totalRevenueFooter) totalRevenueFooter.textContent = formatMoney(totalRevenue);
        if (totalProfitFooter) {
            totalProfitFooter.textContent = formatMoney(totalProfit, true);
            totalProfitFooter.className = totalProfit >= 0 ? 'profit-positive' : 'profit-negative';
        }
    }
    
    // ===== ФУНКЦИИ ДЛЯ ОКОШЕК ТЕКУЩЕЙ СДЕЛКИ =====
    function updateDealInfo() {
        const buy = getNumber(buyPriceInput?.value);
        const sell = getNumber(sellPriceInput?.value);
        const tax = resellTaxCheckbox?.checked || false;
        
        let revenue = sell;
        if (tax) revenue = sell * 0.95;
        const profit = revenue - buy;
        
        if (dealCost) dealCost.textContent = formatMoney(buy);
        if (dealRevenue) dealRevenue.textContent = formatMoney(revenue);
        if (dealProfit) {
            dealProfit.textContent = formatMoney(profit, true);
            dealProfit.style.color = profit >= 0 ? '#88d9af' : '#ff9691';
        }
        if (dealCount) dealCount.textContent = '1';
    }
    
    // ===== ОБЩИЕ ФУНКЦИИ =====
    
    function formatMoney(amount, showSign = false) {
        if (isNaN(amount)) return '0 ₽';
        
        const rounded = Math.round(amount);
        const withSpaces = rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
        
        if (showSign && amount > 0) {
            return '+' + withSpaces + ' ₽';
        }
        
        return withSpaces + ' ₽';
    }
    
    function showNotification(text) {
        console.log('🔔', text);
        
        const notification = document.createElement('div');
        notification.style.cssText = `
            position: fixed;
            bottom: 20px;
            right: 20px;
            background: var(--primary);
            color: var(--dark);
            padding: 12px 24px;
            border-radius: var(--radius-sm);
            font-family: var(--font-body);
            font-weight: 600;
            z-index: 1000;
            animation: slideIn 0.3s ease;
        `;
        notification.textContent = text;
        document.body.appendChild(notification);
        
        setTimeout(() => {
            notification.remove();
        }, 2000);
    }
    
    // Анимации
    const style = document.createElement('style');
    style.textContent = `
        @keyframes slideIn {
            from { transform: translateX(100%); opacity: 0; }
            to { transform: translateX(0); opacity: 1; }
        }
    `;
    document.head.appendChild(style);
    
    // ===== ОБРАБОТЧИКИ КАЛЬКУЛЯТОРА =====
    
    const calcInputs = [
        slastInput, dustInput, plasmaInput, sugarInput,
        priceSlastInput, priceDustInput, pricePlasmaInput,
        priceCatalystInput, priceEnergyInput, useTaxCheckbox
    ];
    
    calcInputs.forEach(input => {
        if (!input) return;
        
        if (input.type === 'checkbox') {
            input.addEventListener('change', () => {
                calculateCatalyst();
                saveCalculatorData();
            });
        } else {
            input.addEventListener('input', () => {
                calculateCatalyst();
                saveCalculatorData();
            });
        }
    });
    
    // ===== ОБРАБОТЧИКИ ТРЕКЕРА =====
    
    if (buyPriceInput) {
        buyPriceInput.addEventListener('input', function() {
            updateDealInfo();
        });
    }
    
    if (sellPriceInput) {
        sellPriceInput.addEventListener('input', function() {
            updateDealInfo();
        });
    }
    
    if (resellTaxCheckbox) {
        resellTaxCheckbox.addEventListener('change', function() {
            updateDealInfo();
        });
    }
    
    if (addButton) addButton.addEventListener('click', addDeal);
    if (clearButton) clearButton.addEventListener('click', clearAllDeals);
    
    // ===== УБИРАЕМ 0 ПРИ ВВОДЕ =====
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
    
    // ===== ОБРАБОТЧИКИ ДЛЯ РЕСУРСОВ =====
    
    if (sugarInput) {
        sugarInput.addEventListener('input', function() {
            const sugarAmount = getNumber(this.value);
            if (sugarAmount > 0) {
                const resources = calculateResourcesFromSugar(sugarAmount);
                if (slastInput) slastInput.value = resources.slast;
                if (plasmaInput) plasmaInput.value = resources.plasma;
                if (dustInput) dustInput.value = resources.dust;
            }
            calculateCatalyst();
        });
    }
    
    if (slastInput) {
        slastInput.addEventListener('input', function() {
            const slast = getNumber(this.value);
            if (plasmaInput) plasmaInput.value = Math.floor(slast / 10);
            if (dustInput) dustInput.value = Math.floor(slast * 30);
            
            const dust = getNumber(dustInput?.value);
            const plasma = getNumber(plasmaInput?.value);
            
            const sugarData = calculateSugarFromResources(slast, dust, plasma);
            if (sugarInput) sugarInput.value = sugarData.sugar;
            
            calculateCatalyst();
        });
    }
    
    if (dustInput) {
        dustInput.addEventListener('input', function() {
            const dust = getNumber(this.value);
            if (slastInput) slastInput.value = Math.floor(dust / 30);
            if (plasmaInput) plasmaInput.value = Math.floor(dust / 300);
            
            const slast = getNumber(slastInput?.value);
            const plasma = getNumber(plasmaInput?.value);
            
            const sugarData = calculateSugarFromResources(slast, dust, plasma);
            if (sugarInput) sugarInput.value = sugarData.sugar;
            
            calculateCatalyst();
        });
    }
    
    if (plasmaInput) {
        plasmaInput.addEventListener('input', function() {
            const plasma = getNumber(this.value);
            if (slastInput) slastInput.value = plasma * 10;
            if (dustInput) dustInput.value = plasma * 300;
            
            const slast = getNumber(slastInput?.value);
            const dust = getNumber(dustInput?.value);
            
            const sugarData = calculateSugarFromResources(slast, dust, plasma);
            if (sugarInput) sugarInput.value = sugarData.sugar;
            
            calculateCatalyst();
        });
    }
    
    // ===== ИНИЦИАЛИЗАЦИЯ =====
    loadCalculatorData();
    loadDeals();
    calculateCatalyst();
    updateStats();
    updateDealInfo();
    setupZeroClearing();

    // ===== ОБНОВЛЕНИЕ ИТОГОВ ПРИ ЗАГРУЗКЕ =====
window.addEventListener('load', function() {
    setTimeout(function() {
        if (deals && deals.length > 0) {
            updateStats();
        }
    }, 100);
});
    
});
