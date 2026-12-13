const [kind, token] = location.hash.slice(1).split(/=(.*)/);
const message = document.getElementById('status');
const reports = document.getElementById('reports');
const endpoint = 'https://stalcraft-trade-calc-auction.dypvmain.workers.dev/report';
let currentReport;
let viewingArchive = false;
const archiveButton = document.getElementById('report-investor-archive');
function showArchiveView() {
    viewingArchive = !viewingArchive;
    archiveButton.setAttribute('aria-pressed', String(viewingArchive));
    archiveButton.textContent = viewingArchive ? 'Активные инвесторы' : 'Архив';
    if (currentReport) renderInvestors(currentReport.investors, selectedDay(currentReport.timeZone));
}
bindArchiveTransition(archiveButton, document.getElementById('report-investor-content'), () => viewingArchive, showArchiveView);
const selectedDay = createReportDatePicker(() => {
    if (tradeCharts.has('day-plot')) tradeCharts.get('day-plot').zoom = 1;
    if (currentReport) renderReport(currentReport);
});

function renderInvestors(investors, day) {
    const notice = document.getElementById('report-investors-message');
    const list = document.getElementById('report-investor-rows');
    const available = Array.isArray(investors);
    const displayed = available ? investors.filter(investor => investor.archived === viewingArchive) : [];
    const active = available ? investors.filter(investor => !investor.archived) : [];
    const hasCapital = available && active.every(investor => Number.isFinite(investor.balances?.capital));
    document.getElementById('report-investor-capital-total').textContent = hasCapital
        ? priceFormat.format(active.reduce((sum, investor) => sum + investor.balances.capital, 0)) + ' ₽' : '—';
    const open = new Set([...list.querySelectorAll('details[open]')].map(details => details.dataset.investor));
    archiveButton.hidden = !available;
    document.getElementById('report-investor-title').textContent = viewingArchive ? 'Архив инвесторов' : 'Прибыль инвесторов';
    notice.hidden = displayed.length > 0;
    notice.textContent = !available ? 'В этом отчёте пока нет индивидуальных начислений. Запросите обновление у владельца.'
        : viewingArchive ? 'Архив пока пуст.' : 'Активных инвесторов пока нет.';
    list.hidden = !displayed.length;
    const money = value => Number.isFinite(value) ? priceFormat.format(value) + ' ₽' : '—';
    const percent = new Intl.NumberFormat('ru-RU', {maximumFractionDigits: 2});
    list.replaceChildren(...displayed.map((investor, index) => {
        const card = document.createElement('article');
        card.className = 'investor-card';
        card.innerHTML = `
            <h3></h3>
            <dl class="investor-balances">
                <div><dt>Текущий вклад</dt><dd></dd></div>
                <div><dt>За выбранный день</dt><dd></dd></div>
                <div><dt>Начислено всего</dt><dd></dd></div>
                <div><dt>Выплачено всего</dt><dd></dd></div>
                <div><dt>Добавлено ко вкладу</dt><dd></dd></div>
                <div><dt>Процент прибыли</dt><dd></dd></div>
            </dl>
            <p class="investor-card-setting report-reinvest-status"></p>
            <details><summary>История начислений по дням</summary>
                <p class="investor-note" hidden>Начислений по датам пока нет.</p>
                <div class="table-container"><table>
                    <thead><tr><th>Дата</th><th>Начислено</th></tr></thead><tbody></tbody>
                </table></div>
            </details>`;
        card.querySelector('h3').textContent = investor.name;
        const balances = investor.balances;
        const values = [money(balances?.capital), money(investor.days?.[day] ?? 0), money(balances?.accrued ?? investor.total), money(balances?.paid),
            money(balances?.reinvested), Number.isFinite(balances?.rateBps) ? percent.format(balances.rateBps / 100) + '%' : '—'];
        card.querySelectorAll('dd').forEach((cell, i) => { cell.textContent = values[i]; });
        const status = card.querySelector('.report-reinvest-status');
        status.textContent = typeof balances?.reinvest !== 'boolean' ? 'Реинвестирование: данные появятся после обновления отчёта'
            : balances.reinvest ? '✓ Реинвестирование включено' : '○ Реинвестирование выключено';
        if (typeof balances?.reinvest === 'boolean') status.dataset.reinvest = String(balances.reinvest);
        const details = card.querySelector('details');
        details.dataset.investor = JSON.stringify([investor.name, investor.archived, index]);
        details.open = open.has(details.dataset.investor);
        const days = Object.entries(investor.days ?? {}).sort(([a], [b]) => b.localeCompare(a));
        details.querySelector('p').hidden = days.length > 0;
        details.querySelector('.table-container').hidden = !days.length;
        for (const [date, amount] of days) {
            const row = details.querySelector('tbody').insertRow();
            row.insertCell().textContent = date.split('-').reverse().join('.');
            row.insertCell().textContent = money(amount);
        }
        return card;
    }));
}

function renderReport(data) {
    const points = data.rows.filter(row => Number.isFinite(row[0])).map(([time,name,profit,investors]) =>
        ({time, name: String(name), profit: Number(profit), investors: Number(investors)}));
    const day = selectedDay(data.timeZone);
    const daily = points.filter(point => reportDayKey(point.time, data.timeZone) === day);
    const profit = daily.reduce((sum,p) => sum + p.profit, 0);
    const investors = daily.reduce((sum,p) => sum + p.investors, 0);
    document.getElementById('count').textContent = daily.length;
    document.getElementById('profit').textContent = priceFormat.format(profit) + ' ₽';
    const hasBreakdown = Array.isArray(data.investors);
    const activeIncome = hasBreakdown ? data.investors.reduce((sum, investor) =>
        sum + (investor.archived ? 0 : (investor.days?.[day] ?? 0)), 0) : investors;
    document.getElementById('daily-investors-label').textContent = hasBreakdown ? 'Активным инвесторам' : 'Инвесторам';
    renderSplit(profit, activeIncome, investors);
    renderInvestors(data.investors, day);
    reports.hidden = false;
    updateTradeChart('day-plot', daily, data.timeZone);
    updateTradeChart('profit-plot', points, data.timeZone);
    message.textContent = (kind === 'copy' ? 'Снимок' : 'Онлайн') + ' · Только просмотр · ' + fullDate.format(data.updated);
}

async function refreshReport() {
    try {
        let data;
        if (kind === 'copy') {
            const bytes = Uint8Array.from(atob(token), c => c.charCodeAt(0));
            const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
            data = await new Response(stream).json();
        } else {
            if (kind !== 'live' || !/^[a-f0-9]{64}$/.test(token)) throw Error();
            const response = await fetch(endpoint, {headers: {Authorization: 'Bearer ' + token},
                cache: 'no-store', signal: AbortSignal.timeout(12000)});
            if (!response.ok) throw Error();
            data = await response.json();
        }
        renderReport(data);
        currentReport = data;
    } catch {
        currentReport = null;
        reports.hidden = true;
        message.textContent = 'Отчёт недоступен. Проверьте соединение или запросите новую ссылку.';
    }
    if (kind === 'live') setTimeout(refreshReport, 30000);
}
refreshReport();
