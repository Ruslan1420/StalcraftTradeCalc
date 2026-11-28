function initDeals() {
    const itemNameInput = document.getElementById('item-name');
    const buyPriceInput = document.getElementById('buy-price');
    const sellPriceInput = document.getElementById('sell-price');
    const resellTaxCheckbox = document.getElementById('resell-tax');
    const addButton = document.getElementById('add-deal');
    const clearButton = document.getElementById('clear-history');
    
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
        siteStorage.write('stalcraft_deal_draft', draft);
    }
    try {
        const draft = siteStorage.read('stalcraft_deal_draft', {});
        for (const field of draftFields) {
            if (field.id in draft) field[field.type === 'checkbox' ? 'checked' : 'value'] = draft[field.id];
        }
    } catch {}
    for (const field of draftFields) field.addEventListener('input', saveDraft);
    let deals = [];
    function loadDeals() {
        try {
            const saved = siteStorage.read('stalcraft_resells');
            if (saved) {
                deals = saved;
            } else {
                deals = [];
                saveDeals();
            }
        } catch (error) {
            console.error('Ошибка загрузки:', error);
            deals = [];
        }
        
        renderDeals();
        updateStats(deals);
    }
    
    function saveDeals() {
        try {
            siteStorage.write('stalcraft_resells', deals);
        } catch (error) {
            console.error('Ошибка сохранения:', error);
        }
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
        updateStats(deals);
        updateDealInfo();
        showNotification('Сделка добавлена!');
    }
    
    window.deleteDeal = function(id) {
        deals = deals.filter(deal => deal.id !== id);
        saveDeals();
        renderDeals();
        updateStats(deals);
        showNotification('Сделка удалена');
    };
    
    function clearAllDeals() {
        if (deals.length === 0) return;
        if (confirm('Вы уверены? Вся история будет удалена!')) {
            deals = [];
            saveDeals();
            renderDeals();
            updateStats(deals);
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
    
    function scheduleReport() {
        const now = new Date();
        const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
        setTimeout(() => { updateReport(deals); scheduleReport(); }, next - now + 50);
    }
    scheduleReport();
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) updateReport(deals);
    });

    function updateDealInfo() {
        const buy = getNumber(buyPriceInput?.value);
        const sell = getNumber(sellPriceInput?.value);
        const tax = resellTaxCheckbox?.checked || false;
        
        const revenue = saleRevenue(sell, tax);
        const profit = revenue - buy;
        
        if (dealCost) dealCost.textContent = formatMoney(buy);
        if (dealRevenue) dealRevenue.textContent = formatMoney(revenue);
        if (dealProfit) {
            dealProfit.textContent = formatMoney(profit, true);
            dealProfit.style.color = profit >= 0 ? '#88d9af' : '#ff9691';
        }
        if (dealCount) dealCount.textContent = '1';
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

    loadDeals();
    updateDealInfo();
}
