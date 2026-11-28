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
