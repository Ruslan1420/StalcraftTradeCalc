function saleRevenue(sellPrice, useTax) {
    return useTax ? sellPrice * 0.95 : sellPrice;
}

function calculateProfit(buyPrice, sellPrice, useTax) {
    return saleRevenue(sellPrice, useTax) - buyPrice;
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

function updateReport(deals) {
    const now = new Date();
    const today = midnight(now);
    let dailyProfit = 0;
    let investorTotal = 0;
    const dated = [];
    let unknown = 0;
    const sales = [];
    for (const deal of deals) {
        const date = dealDate(deal);
        if (!date) {
            unknown++;
            continue;
        }
        const profit = calculateProfit(deal.buyPrice, deal.sellPrice, deal.useTax);
        const day = midnight(date);
        const investors = deal.investorSplit?.investorAmount ?? 0;
        const point = {time: date.getTime(), name: deal.name, profit, investors};
        dated.push(point);
        if (day === today) {
            dailyProfit += profit;
            investorTotal += investors;
            sales.push(point);
        }
    }
    document.getElementById('report-date').textContent = now.toLocaleDateString('ru-RU', {day:'numeric', month:'long'});
    document.getElementById('daily-count').textContent = sales.length;
    renderSplit(dailyProfit, investorTotal);
    updateTradeChart('day-plot', sales);
    const daily = document.getElementById('daily-profit');
    daily.textContent = formatMoney(dailyProfit, true);
    daily.className = (dailyProfit) >= 0 ? 'profit-positive' : 'profit-negative';
    document.getElementById('legacy-note').textContent = unknown
        ? `Сделок без даты: ${unknown}. Они учтены в общей статистике.` : '';
    updateTradeChart('profit-plot', dated);
}

function updateStats(deals) {
    updateReport(deals);
    const totalSpentEl = document.getElementById('total-spent');
    const totalRevenueEl = document.getElementById('total-revenue');
    const totalProfitEl = document.getElementById('total-profit');
    const dealsCountEl = document.getElementById('deals-count');

    if (!totalSpentEl || !totalRevenueEl || !totalProfitEl || !dealsCountEl) return;

    let totalSpent = 0;
    let totalRevenue = 0;

    deals.forEach(deal => {
        totalSpent += deal.buyPrice;
        totalRevenue += saleRevenue(deal.sellPrice, deal.useTax);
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
