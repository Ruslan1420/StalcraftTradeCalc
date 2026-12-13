function initDeals() {
    cleanupArchivedTestInvestor();
    transferArchivedLenya();
    const itemNameInput = document.getElementById('item-name');
    const buyPriceInput = document.getElementById('buy-price');
    const sellPriceInput = document.getElementById('sell-price');
    const resellTaxCheckbox = document.getElementById('resell-tax');
    const investorCheckbox = document.getElementById('deal-investors');
    const addButton = document.getElementById('add-deal');
    const clearButton = document.getElementById('clear-history');
    
    const dealsList = document.getElementById('deals-list');
    const emptyState = document.getElementById('empty-state');
    
    const dealCost = document.getElementById('deal-cost');
    const dealRevenue = document.getElementById('deal-revenue');
    const dealProfit = document.getElementById('deal-profit');
    const dealCount = document.getElementById('deal-count');
    
    const investors = initInvestors(() => {
        updateDealInfo();
        updateReport(deals, selectedDay());
        sharing.publish();
    });
    const draftFields = [itemNameInput, buyPriceInput, sellPriceInput, resellTaxCheckbox, investorCheckbox];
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
    const sharing = initSharing();
    const selectedDay = createReportDatePicker(() => {
        if (tradeCharts.has('day-plot')) tradeCharts.get('day-plot').zoom = 1;
        updateReport(deals, selectedDay());
    });
    function loadDeals() {
        deals = siteStorage.read('stalcraft_resells', []);
        refreshDeals();
    }

    function refreshDeals() {
        investors.refresh(deals);
        renderDeals();
        updateStats(deals, selectedDay());
        updateDealInfo();
    }
    
    function saveDeals(next) {
        if (!siteStorage.write('stalcraft_resells', next)) {
            alert('Не удалось сохранить изменения. Проверьте настройки хранилища браузера.');
            return false;
        }
        deals = next;
        sharing.publish();
        refreshDeals();
        return true;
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
        
        if (!Number.isSafeInteger(buyPrice) || !Number.isSafeInteger(sellPrice) || buyPrice <= 0 || sellPrice <= 0) {
            alert('Укажите допустимые целые цены больше нуля.');
            return;
        }

        const latest = siteStorage.read('stalcraft_resells', []);
        investors.refresh(latest);
        const split = investorCheckbox.checked ? investors.split(calculateProfit(buyPrice, sellPrice, useTax)) : null;
        if (investorCheckbox.checked && !split) {
            alert('Добавьте или восстановите инвестора с положительным вкладом во вкладке «Инвесторы».');
            return;
        }
        let id = Date.now();
        while (latest.some(deal => deal.id === id)) id++;
        const newDeal = {
            id,
            createdAt: new Date().toISOString(),
            name: name,
            buyPrice: buyPrice,
            sellPrice: sellPrice,
            useTax: useTax
        };
        if (split) newDeal.investorSplit = split;
        if (!saveDeals([newDeal, ...latest])) return;

        itemNameInput.value = '';
        buyPriceInput.value = '0';
        sellPriceInput.value = '0';
        saveDraft();
        
        updateDealInfo();
        showNotification('Сделка добавлена!');
    }
    
    window.deleteDeal = function(id) {
        const latest = siteStorage.read('stalcraft_resells', []);
        const deal = latest.find(entry => entry.id === id);
        if (!deal) return;
        if (deal.investorSplit?.investorAmount > 0 &&
            !confirm('Удалить сделку? Связанные начисления будут удалены из истории и вкладов инвесторов.')) return;
        if (saveDeals(latest.filter(entry => entry.id !== id))) showNotification('Сделка удалена');
    };
    
    function clearAllDeals() {
        if (deals.length === 0) return;
        if (confirm('Удалить всю историю сделок вместе со связанными начислениями инвесторам?') && saveDeals([])) {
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
            const split = deal.investorSplit;
            const ownerProfit = split?.ownerAmount ?? Math.round(profit);
            
            html += `<tr>
                <td>${dealDate(deal)?.toLocaleDateString("ru-RU") ?? "Без даты"}</td>
                <td>${String(deal.name).replace(/&/g, '&amp;').replace(/</g, '&lt;')}</td>
                <td>${formatMoney(deal.buyPrice)}</td>
                <td>${formatMoney(deal.sellPrice)}</td>
                <td>${deal.useTax ? 'Да' : 'Нет'}</td>
                <td class="${profitClass}">${formatMoney(profit, true)}</td>
                <td>${formatMoney(ownerProfit, true)}</td>
                <td>${split ? formatMoney(split.investorAmount, true) : '—'}</td>
                <td><button aria-label="Удалить сделку" class="delete-btn" onclick="deleteDeal(${Number(deal.id)})">×</button></td>
            </tr>`;
        });
        
        dealsList.innerHTML = html;
    }
    
    function scheduleReport() {
        const now = new Date();
        const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
        setTimeout(() => { updateReport(deals, selectedDay()); scheduleReport(); }, next - now + 50);
    }
    scheduleReport();
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) updateReport(deals, selectedDay());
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
        investors.renderPreview(investorCheckbox.checked, profit);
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
    investorCheckbox.addEventListener('change', updateDealInfo);
    window.addEventListener('storage', event => {
        if (event.key === null || event.key === 'stalcraft_resells' || event.key === investorStorageKey) loadDeals();
    });

    loadDeals();
}
