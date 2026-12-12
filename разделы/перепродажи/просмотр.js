const [kind, token] = location.hash.slice(1).split(/=(.*)/);
const message = document.getElementById('status');
const reports = document.getElementById('reports');
const endpoint = 'https://stalcraft-trade-calc-auction.dypvmain.workers.dev/report';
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
        const points = data.rows.filter(row => Number.isFinite(row[0])).map(([time,name,profit,investors]) =>
            ({time, name: String(name), profit: Number(profit), investors: Number(investors)}));
        const day = new Date().toDateString();
        const today = points.filter(p => new Date(p.time).toDateString() === day);
        const profit = today.reduce((sum,p) => sum + p.profit, 0);
        const investors = today.reduce((sum,p) => sum + p.investors, 0);
        document.getElementById('date').textContent = new Date().toLocaleDateString('ru-RU');
        document.getElementById('count').textContent = today.length;
        document.getElementById('profit').textContent = priceFormat.format(profit) + ' ₽';
        renderSplit(profit, investors);
        reports.hidden = false;
        updateTradeChart('day-plot', today);
        updateTradeChart('profit-plot', points);
        message.textContent = (kind === 'copy' ? 'Снимок' : 'Онлайн') + ' · Только просмотр · ' + fullDate.format(data.updated);
    } catch {
        reports.hidden = true;
        message.textContent = 'Отчёт недоступен. Проверьте соединение или запросите новую ссылку.';
    }
    if (kind === 'live') setTimeout(refreshReport, 30000);
}
refreshReport();
