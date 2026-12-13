function initSharing() {
    const endpoint = document.getElementById('auction-mode').dataset.api + '/report';
    const status = document.getElementById('share-status');
    const field = document.getElementById('share-url');
    const live = document.getElementById('share-live');
    const stop = document.getElementById('share-stop');
    const key = 'stalcraft_report_writer';
    const secret = () => siteStorage.read(key);
    function snapshot() {
        const deals = siteStorage.read('stalcraft_resells', []);
        const rows = deals.map(deal => [
            dealDate(deal)?.getTime() ?? null, deal.name,
            Math.round(calculateProfit(deal.buyPrice, deal.sellPrice, deal.useTax) * 100) / 100,
            deal.investorSplit?.investorAmount ?? 0
        ]);
        const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
        const investors = getInvestorAccounts(siteStorage.read(investorStorageKey, []), deals)
            .map(account => {
                const days = {};
                for (const {deal, payment} of account.history) {
                    const date = dealDate(deal);
                    if (!date) continue;
                    const day = reportDayKey(date, timeZone);
                    days[day] = (days[day] ?? 0) + payment.amount;
                }
                return {name: account.name, archived: Boolean(account.archived), total: account.total, days,
                    balances: {capital: account.capital, reinvested: account.reinvested,
                        rateBps: account.rateBps, reinvest: Boolean(account.reinvest),
                        accrued: account.accrued, paid: account.paid}};
            });
        return {rows, investors, timeZone};
    }
    function display(fragment, message) {
        field.value = new URL('report.html#' + fragment, location.href).href;
        field.hidden = false;
        field.select();
        status.textContent = message + ' Скопируйте ссылку ниже.';
    }
    function controls() {
        live.textContent = secret() ? 'Обновить и показать ссылку' : 'Включить онлайн-доступ';
        stop.hidden = !secret();
    }
    document.getElementById('share-copy').onclick = async () => {
        try {
            const data = JSON.stringify({updated: Date.now(), ...snapshot()});
            const stream = new Blob([data]).stream().pipeThrough(new CompressionStream('gzip'));
            const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
            if (bytes.length > 20000) throw Error();
            display('copy=' + btoa(String.fromCharCode(...bytes)), 'Снимок без автообновления. Отозвать его нельзя.');
        } catch { status.textContent = 'Для этой истории используйте онлайн-доступ.'; }
    };
    let queue = Promise.resolve();
    function sync(remove = false) {
        const writer = secret();
        if (!writer) return;
        queue = queue.then(async () => {
            if (secret() !== writer) return;
            status.textContent = 'Синхронизация…';
            try {
                const response = await fetch(endpoint, {
                    method: remove ? 'DELETE' : 'PUT',
                    headers: {Authorization: 'Bearer ' + writer, 'Content-Type': 'application/json'},
                    body: remove ? undefined : JSON.stringify(snapshot()),
                    signal: AbortSignal.timeout(15000)
                });
                if (!response.ok) throw Error();
                const result = await response.json();
                if (remove) {
                    siteStorage.write(key, null);
                    field.hidden = true;
                    status.textContent = 'Ссылка отозвана.';
                } else {
                    display('live=' + result.reader, 'Онлайн-отчёт обновлён.');
                }
            } catch {
                status.textContent = 'Сервер не подтвердил операцию. Проверьте подключение Worker и повторите попытку.';
            }
            controls();
        });
    }
    live.onclick = () => {
        if (!secret()) {
            const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), n => n.toString(16).padStart(2,'0')).join('');
            if (!siteStorage.write(key, token)) { status.textContent = 'Не удалось сохранить ключ.'; return; }
        }
        controls();
        sync();
    };
    stop.onclick = () => sync(true);
    controls();
    window.addEventListener('online', () => sync());
    if (secret()) sync();
    return {publish: () => sync()};
}
