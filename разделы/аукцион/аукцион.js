const auctionQualities = ['Обычный', 'Необычный', 'Особый', 'Редкий', 'Исключительный', 'Легендарный'];
const auctionCatalogUrl = new URL('каталог-ru.json.gz?v=1', document.currentScript.src);
const auctionDemo = {
    '40vn': {
        lots: [
            {amount: 5, startPrice: 70000, currentPrice: 75000, buyoutPrice: 85000, endTime: '2026-11-29T07:26:49Z'},
            {amount: 2, startPrice: 25000, buyoutPrice: 29000, endTime: '2026-11-30T19:23:09Z'},
            {amount: 15, startPrice: 160000, currentPrice: 175000, buyoutPrice: 215000, endTime: '2026-11-30T19:20:37Z'}
        ],
        history: [
            {amount: 1, price: 11000, time: '2026-11-28T19:36:24Z'},
            {amount: 4, price: 46000, time: '2026-11-28T18:57:17Z'},
            {amount: 2, price: 26000, time: '2026-11-28T18:03:11Z'}
        ]
    },
    jkq7: {
        lots: [
            {amount: 1, startPrice: 240000, buyoutPrice: 300000, endTime: '2026-11-29T14:23:00Z', additional: {qlt: 0, ptn: 0}},
            {amount: 1, startPrice: 550000, currentPrice: 600000, buyoutPrice: 720000, endTime: '2026-11-29T15:42:00Z', additional: {qlt: 3, ptn: 7}},
            {amount: 1, startPrice: 1500000, currentPrice: 1800000, buyoutPrice: 2300000, endTime: '2026-11-30T17:20:00Z', additional: {qlt: 5, ptn: 15}}
        ],
        history: [
            {amount: 1, price: 680000, time: '2026-11-28T18:00:00Z', additional: {qlt: 3, ptn: 7}},
            {amount: 1, price: 260000, time: '2026-11-28T17:12:00Z', additional: {qlt: 0, ptn: 0}},
            {amount: 1, price: 2000000, time: '2026-11-28T15:38:00Z', additional: {qlt: 5, ptn: 15}},
            {amount: 1, price: 610000, time: '2026-11-28T14:25:00Z', additional: {qlt: 3, ptn: 5}}
        ]
    }
};

function auctionQualityNumber(value, max) {
    if (typeof value === 'string' && /^\d+$/.test(value)) value = Number(value);
    return Number.isInteger(value) && value >= 0 && value <= max ? value : null;
}

function auctionDetails(record) {
    const quality = auctionQualityNumber(record.additional?.qlt, auctionQualities.length - 1);
    const upgrade = auctionQualityNumber(record.additional?.ptn, 15);
    const label = quality === null ? 'Качество не указано' : auctionQualities[quality];
    return upgrade === null ? `${label} · Заточка не указана` : `${label} · Заточка +${upgrade}`;
}

function auctionSort(rows, selected) {
    const [field, order] = selected.split(':');
    return rows.slice().sort((a, b) => {
        const left = a[field], right = b[field];
        const hasLeft = Number.isFinite(left) && left > 0;
        const hasRight = Number.isFinite(right) && right > 0;
        if (!hasLeft || !hasRight) return Number(hasRight) - Number(hasLeft);
        return (left - right) * (order === 'asc' ? 1 : -1);
    });
}

function initAuction() {
    const root = document.getElementById('auction-mode');
    const search = root.querySelector('#auction-search');
    const suggestions = root.querySelector('#auction-suggestions');
    const source = root.querySelector('#auction-source');
    const qualities = root.querySelector('#auction-qualities');
    const status = root.querySelector('#auction-status');
    const historyRange = root.querySelector('#auction-history-range');
    const lotResults = root.querySelector('#auction-lot-results');
    const rows = root.querySelector('#auction-rows');
    const sort = root.querySelector('#auction-sort');
    const refresh = root.querySelector('#auction-refresh');
    const more = root.querySelector('#auction-more');
    const tabs = root.querySelectorAll('nav.report-nav button');
    const graph = new TradeChart('auction-plot', true);
    const api = root.dataset.api.trim();
    const normalize = value => value.trim().toLocaleLowerCase('ru-RU').replaceAll('ё', 'е');
    const money = value => Number.isFinite(value) && value > 0 ? `${priceFormat.format(value)} ₽` : '—';
    const date = value => Number.isFinite(Date.parse(value)) ? fullDate.format(new Date(value)) : '—';
    let catalog = [], catalogLoading, item, matches = [], highlight = -1, quality = null, view = 'lots';
    let selection;

    source.hidden = Boolean(api);

    async function loadCatalog() {
        if (!catalogLoading) {
            catalogLoading = (async () => {
                try {
                    const response = await fetch(auctionCatalogUrl);
                    if (!response.ok) throw new Error('catalog');
                    const bytes = await response.arrayBuffer();
                    // Some servers apply HTTP compression themselves.
                    const packed = new Uint8Array(bytes)[0] === 31;
                    const body = packed ? new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')) : bytes;
                    const entries = await new Response(body).json();
                    catalog = entries.map(([id, name, artifact]) => ({id, name, artifact, search: normalize(name)}));
                } catch {
                    catalog = [
                        {id: '40vn', name: 'Аммиак', search: 'аммиак', artifact: false},
                        {id: 'jkq7', name: 'Магма', search: 'магма', artifact: true}
                    ];
                    root.querySelector('#auction-catalog-status').hidden = false;
                }
            })();
        }
        await catalogLoading;
    }

    function closeSuggestions() {
        suggestions.hidden = true;
        search.setAttribute('aria-expanded', 'false');
        search.removeAttribute('aria-activedescendant');
        highlight = -1;
    }

    function markSuggestion(index) {
        highlight = index;
        for (const [i, option] of Array.from(suggestions.children).entries()) {
            option.setAttribute('aria-selected', String(i === index));
        }
        const active = suggestions.children[index];
        search.setAttribute('aria-activedescendant', active.id);
        active.scrollIntoView({block: 'nearest'});
    }

    function showSuggestions() {
        const query = normalize(search.value);
        if (!query) {
            closeSuggestions();
            return;
        }
        const prefix = [], rest = [];
        for (const entry of catalog) {
            if (entry.search.startsWith(query) || entry.id === query) prefix.push(entry);
            else if (entry.search.includes(query)) rest.push(entry);
        }
        matches = [...prefix, ...rest].slice(0, 9);
        const repeatedNames = new Set(matches.filter((entry, i) => matches.some((other, j) => j !== i && other.name === entry.name)).map(entry => entry.name));
        suggestions.replaceChildren(...matches.map((entry, i) => {
            const option = document.createElement('li');
            option.id = `auction-option-${i}`;
            option.setAttribute('role', 'option');
            option.setAttribute('aria-selected', 'false');
            option.textContent = entry.name;
            if (entry.artifact || repeatedNames.has(entry.name)) {
                const details = document.createElement('small');
                details.textContent = repeatedNames.has(entry.name) ? entry.id : 'Артефакт';
                option.append(details);
            }
            option.onmousedown = event => event.preventDefault();
            option.onclick = () => selectItem(entry);
            return option;
        }));
        highlight = -1;
        search.removeAttribute('aria-activedescendant');
        suggestions.hidden = matches.length === 0;
        search.setAttribute('aria-expanded', String(matches.length > 0));
        if (!matches.length && !item) status.textContent = 'Предметы не найдены.';
    }

    function updateQualityButtons() {
        for (const button of qualities.querySelectorAll('button')) {
            button.setAttribute('aria-pressed', String(button.dataset.quality === (quality === null ? '' : String(quality))));
        }
    }

    function selectItem(entry) {
        selection?.controller.abort();
        selection = {controller: new AbortController(), data: {}};
        item = entry;
        quality = null;
        search.value = entry.name;
        closeSuggestions();
        qualities.hidden = !entry.artifact;
        updateQualityButtons();
        graph.zoom = 1;
        load(view);
    }

    function lotRow(record) {
        const row = document.createElement('tr');
        const name = row.insertCell();
        name.textContent = item.name;
        if (item.artifact) {
            const detail = document.createElement('small');
            detail.className = 'auction-item-details';
            detail.textContent = auctionDetails(record);
            name.append(detail);
        }
        const amount = Number.isFinite(record.amount) && record.amount > 0 ? record.amount : null;
        for (const value of [amount ?? '—', money(record.startPrice), money(record.currentPrice),
            money(record.buyoutPrice), money(amount ? record.buyoutPrice / amount : null), date(record.endTime)]) {
            row.insertCell().textContent = value;
        }
        return row;
    }

    function render() {
        const data = selection?.data[view];
        const records = data?.records ?? [];
        const visible = quality === null ? records : records.filter(record =>
            auctionQualityNumber(record.additional?.qlt, auctionQualities.length - 1) === quality);
        more.hidden = !data?.hasMore;
        more.disabled = Boolean(data?.loading);
        refresh.hidden = !api || !item;
        refresh.disabled = Boolean(data?.loading);
        lotResults.hidden = view !== 'lots' || !visible.length;
        if (view === 'lots') rows.replaceChildren(...auctionSort(visible, sort.value).map(lotRow));
        if (view === 'history') {
            const points = visible.filter(record => Number.isFinite(record.price) && record.price >= 0 && Number.isFinite(Date.parse(record.time)))
                .map(record => ({name: item.name, time: Date.parse(record.time), value: record.price,
                    details: item.artifact ? auctionDetails(record) : ''}));
            graph.update(points, '');
            historyRange.hidden = !points.length;
            if (points.length) {
                let earliest = points[0].time, latest = earliest;
                for (const {time} of points) {
                    earliest = Math.min(earliest, time);
                    latest = Math.max(latest, time);
                }
                historyRange.textContent = earliest === latest
                    ? `На графике · ${fullDate.format(earliest)}`
                    : `Период на графике · ${fullDate.format(earliest)} — ${fullDate.format(latest)}`;
            }
        }
        if (!item) status.textContent = 'Найди предмет по названию.';
        else if (data?.loading) status.textContent = 'Загружаю данные аукциона…';
        else if (data?.error) status.textContent = data.error;
        else if (!api && !Object.hasOwn(auctionDemo, item.id)) status.textContent = 'Для этого предмета нужны данные живого API.';
        else if (!visible.length) {
            const knownQuality = records.some(record => auctionQualityNumber(record.additional?.qlt, auctionQualities.length - 1) !== null);
            status.textContent = quality !== null && records.length && !knownQuality ? 'EXBO не указала качество в полученных записях.'
                : quality !== null ? 'Для выбранного качества записей нет.'
                : view === 'lots' ? 'Активных лотов нет.' : 'Продаж пока нет.';
        } else {
            const count = data.total > records.length ? `${records.length} из ${data.total}` : String(records.length);
            status.textContent = `${item.name} · Записей: ${count}${api && data.fetchedAt ? ` · Проверено ${date(data.fetchedAt)}` : ''}`;
        }
    }

    async function load(tab, append = false) {
        if (!selection) return;
        const activeSelection = selection;
        const data = activeSelection.data[tab] ??= {records: [], total: 0, offset: 0};
        if (data.loading || (!append && data.ready)) {
            render();
            return;
        }
        data.loading = true;
        data.error = '';
        render();
        try {
            let page;
            if (api) {
                const endpoint = `${api.replace(/\/$/, '')}/auction/${encodeURIComponent(item.id)}/${tab}?offset=${data.offset}`;
                const response = await fetch(endpoint, {signal: activeSelection.controller.signal});
                const payload = await response.json();
                if (!response.ok) throw new Error(payload.error || 'Ошибка подключения к аукциону.');
                page = payload;
            } else {
                const records = Object.hasOwn(auctionDemo, item.id) ? auctionDemo[item.id][tab] : [];
                page = {records, total: records.length};
            }
            if (!Array.isArray(page.records)) throw new Error('Аукцион вернул ответ в неизвестном формате.');
            const signature = JSON.stringify(page.records);
            if (append && data.pageSignatures.has(signature)) {
                data.hasMore = false;
                data.error = tab === 'history'
                    ? 'EXBO вернула ту же страницу истории. На графике остались доступные сделки.'
                    : 'EXBO вернула повторную страницу. Показаны уже загруженные записи.';
                return;
            }
            data.records.push(...page.records);
            (data.pageSignatures ??= new Set()).add(signature);
            data.total = Number.isFinite(page.total) ? page.total : data.records.length;
            data.offset += page.records.length;
            data.hasMore = Boolean(api) && page.records.length > 0 && data.offset < data.total;
            data.fetchedAt = page.fetchedAt;
            data.ready = true;
        } catch (error) {
            if (error.name !== 'AbortError') data.error = error instanceof TypeError
                ? 'Сервер аукциона недоступен. Попробуй выбрать предмет ещё раз.'
                : error.message;
        } finally {
            data.loading = false;
            if (selection === activeSelection && tab === view) render();
        }
    }

    search.addEventListener('input', async () => {
        if (!item || search.value !== item.name) {
            selection?.controller.abort();
            selection = item = null;
            qualities.hidden = true;
            render();
        }
        await loadCatalog();
        if (document.activeElement === search) showSuggestions();
    });
    search.addEventListener('focus', async () => {
        await loadCatalog();
        if (!item && document.activeElement === search) showSuggestions();
    });
    search.addEventListener('blur', closeSuggestions);
    search.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
            closeSuggestions();
            return;
        }
        if (suggestions.hidden) return;
        if (event.key === 'Enter') {
            event.preventDefault();
            selectItem(matches[Math.max(0, highlight)]);
        } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            const next = event.key === 'ArrowDown' ? highlight + 1 : (highlight < 0 ? matches.length - 1 : highlight - 1);
            markSuggestion((next + matches.length) % matches.length);
        }
    });
    for (const button of tabs) {
        button.onclick = () => {
            for (const tab of tabs) {
                document.getElementById(tab.getAttribute('aria-controls')).hidden = tab !== button;
                tab.setAttribute('aria-pressed', String(tab === button));
            }
            view = button.getAttribute('aria-controls').slice('auction-'.length);
            render();
            load(view);
        };
    }
    qualities.addEventListener('click', event => {
        const button = event.target.closest('button[data-quality]');
        if (!button) return;
        quality = button.dataset.quality === '' ? null : Number(button.dataset.quality);
        updateQualityButtons();
        graph.zoom = 1;
        render();
    });
    sort.addEventListener('change', render);
    refresh.addEventListener('click', () => {
        delete selection.data[view];
        load(view);
    });
    more.addEventListener('click', () => load(view, true));
    render();
}
