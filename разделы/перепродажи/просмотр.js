const [kind, token] = location.hash.slice(1).split(/=(.*)/);
const message = document.getElementById('status');
const reports = document.getElementById('reports');
const endpoint = 'https://stalcraft-trade-calc-auction.dypvmain.workers.dev/report';
let currentReport;
let viewingArchive = false;
const archiveButton = document.getElementById('report-investor-archive');
archiveButton.onclick = () => {
    viewingArchive = !viewingArchive;
    archiveButton.setAttribute('aria-pressed', String(viewingArchive));
    archiveButton.textContent = viewingArchive ? 'Активные инвесторы' : 'Архив';
    if (currentReport) renderInvestors(currentReport.investors, selectedDay(currentReport.timeZone));
};
const selectedDay = createReportDatePicker(() => {
    if (tradeCharts.has('day-plot')) tradeCharts.get('day-plot').zoom = 1;
    if (currentReport) renderReport(currentReport);
});

function renderInvestors(investors, day) {
    const notice = document.getElementById('report-investors-message');
    const table = document.getElementById('report-investor-table');
    const body = document.getElementById('report-investor-rows');
    const available = Array.isArray(investors);
    const displayed = available ? investors.filter(investor => investor.archived === viewingArchive) : [];
    archiveButton.hidden = !available;
    document.getElementById('report-investor-title').textContent = viewingArchive ? 'Архив инвесторов' : 'Прибыль инвесторов';
    notice.hidden = displayed.length > 0;
    notice.textContent = !available ? 'В этом отчёте пока нет индивидуальных начислений. Запросите обновление у владельца.'
        : viewingArchive ? 'Архив пока пуст.' : 'Активных инвесторов пока нет.';
    table.hidden = !notice.hidden;
    body.replaceChildren(...displayed.map(investor => {
        const row = document.createElement('tr');
        const values = [investor.name, priceFormat.format(investor.days?.[day] ?? 0) + ' ₽', priceFormat.format(investor.total) + ' ₽'];
        for (const value of values) row.insertCell().textContent = value;
        return row;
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
