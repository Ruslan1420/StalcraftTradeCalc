const investorStorageKey = 'stalcraft_investors';
// Однократно убираем оставшийся тестовый профиль из архива, сохраняя историю сделок.
function cleanupArchivedTestInvestor() {
    const cleanupKey = 'stalcraft_archive_test_cleanup_v1';
    if (siteStorage.read(cleanupKey)) return;
    const profiles = siteStorage.read(investorStorageKey, []);
    const matches = profiles.filter(profile => profile.archived && profile.name === 'Тест');
    if (matches.length === 1 && !siteStorage.write(investorStorageKey, profiles.filter(profile => profile.id !== matches[0].id))) return;
    siteStorage.write(cleanupKey, true);
}

const investorPercent = new Intl.NumberFormat('ru-RU', {maximumFractionDigits: 2});

function calculateInvestorSplit(profit, accounts) {
    const active = accounts.filter(account => !account.archived && account.capital > 0);
    if (!active.length) return null;
    const totalCapital = active.reduce((sum, account) => sum + BigInt(account.capital), 0n);
    const denominator = totalCapital * 10000n;
    const gain = BigInt(Math.max(0, Math.round(profit)));
    const portions = active.map(({id, name, capital, rateBps, reinvest}) => {
        const weight = BigInt(capital) * BigInt(rateBps);
        const exact = gain * weight;
        return {weight, remainder: exact % denominator,
            payment: {investorId: id, name, capital, rateBps, reinvest, amount: Number(exact / denominator)}};
    });
    const combinedWeight = portions.reduce((sum, portion) => sum + portion.weight, 0n);
    const investorAmount = Number((gain * combinedWeight + denominator / 2n) / denominator);
    const allocated = portions.reduce((sum, portion) => sum + portion.payment.amount, 0);
    // Распределяем остаток в целых рублях по наибольшим дробным частям.
    const ranked = portions.slice().sort((a, b) => a.remainder === b.remainder ? 0 : a.remainder > b.remainder ? -1 : 1);
    for (let i = 0; i < investorAmount - allocated; i++) ranked[i].payment.amount++;
    return {
        ownerAmount: Math.round(profit) - investorAmount,
        investorAmount,
        investorRateBps: Number((combinedWeight + totalCapital / 2n) / totalCapital),
        payments: portions.map(portion => portion.payment)
    };
}

function getInvestorAccounts(profiles, deals) {
    const accounts = new Map(profiles.map(profile => [profile.id, {
        ...profile, capital: profile.contribution, reinvested: 0, total: 0, history: []
    }]));
    for (const deal of deals) {
        for (const payment of deal.investorSplit?.payments ?? []) {
            const account = accounts.get(payment.investorId);
            if (!account || !payment.amount) continue;
            account.history.push({deal, payment});
            account.total += payment.amount;
            if (payment.reinvest) {
                account.reinvested += payment.amount;
                account.capital += payment.amount;
            }
        }
    }
    return [...accounts.values()];
}

function initInvestors(onChange) {
    const list = document.getElementById('investor-list');
    const empty = document.getElementById('investors-empty');
    const form = document.getElementById('investor-form');
    const status = document.getElementById('investor-status');
    const add = document.getElementById('investor-add');
    const archive = document.getElementById('investor-archive');
    const activeNote = document.getElementById('investor-active-note');
    const archiveNote = document.getElementById('investor-archive-note');
    const name = document.getElementById('investor-name');
    const contribution = document.getElementById('investor-contribution');
    const rate = document.getElementById('investor-rate');
    const reinvest = document.getElementById('investor-reinvest');
    const preview = document.getElementById('deal-investor-split');
    const message = document.getElementById('deal-investor-message');
    const amounts = document.getElementById('deal-investor-amounts');
    const people = document.getElementById('deal-investor-people');
    const percent = bps => `${investorPercent.format(bps / 100)}%`;
    let accounts = [], deals = [], editing = null;
    let viewingArchive = false, changingArchive = false;

    function edit(account = null) {
        editing = account?.id ?? null;
        form.hidden = false;
        add.setAttribute('aria-expanded', 'true');
        document.getElementById('investor-form-title').textContent = account ? 'Редактировать инвестора' : 'Новый инвестор';
        name.value = account?.name ?? '';
        contribution.value = account?.contribution ?? '';
        rate.value = (account?.rateBps ?? 3000) / 100;
        reinvest.checked = account?.reinvest ?? false;
        status.textContent = '';
        name.focus();
    }

    function closeForm(focusTarget = add) {
        editing = null;
        form.hidden = true;
        add.setAttribute('aria-expanded', 'false');
        focusTarget.focus();
    }

    function updateProfile(profile, isNew = false) {
        const saved = siteStorage.read(investorStorageKey, []);
        const next = isNew ? [...saved, profile] : saved.map(current =>
            current.id === profile.id ? {...current, ...profile} : current);
        if (!siteStorage.write(investorStorageKey, next)) {
            status.textContent = 'Не удалось сохранить данные. Проверьте настройки хранилища браузера.';
            return false;
        }
        refresh(deals);
        onChange();
        status.textContent = 'Настройки инвестора сохранены.';
        return true;
    }

    function render() {
        const open = new Set([...list.querySelectorAll('details[open]')].map(entry => entry.dataset.investor));
        const displayed = accounts.filter(account => Boolean(account.archived) === viewingArchive);
        empty.hidden = displayed.length > 0;
        empty.textContent = viewingArchive ? 'Архив пока пуст.' : 'Активных инвесторов пока нет.';
        list.replaceChildren(...displayed.map(account => {
            const card = document.createElement('article');
            card.className = 'history-section investor-card';
            card.innerHTML = `
                <div class="history-header">
                    <h3></h3>
                    <div class="investor-header-actions">
                        <button type="button" class="clear-btn investor-edit">Редактировать</button>
                        <button type="button" class="clear-btn investor-archive-action"></button>
                        <button type="button" class="delete-btn investor-delete" hidden>Удалить</button>
                    </div>
                </div>
                <dl class="investor-balances">
                    <div><dt>Текущий вклад</dt><dd></dd></div>
                    <div><dt>Начислено всего</dt><dd></dd></div>
                    <div><dt>Добавлено ко вкладу</dt><dd></dd></div>
                    <div><dt>Процент прибыли</dt><dd></dd></div>
                </dl>
                <div class="investor-card-setting"><label class="checkbox"><input type="checkbox"> Реинвестировать прибыль</label></div>
                <details><summary>История начислений</summary>
                    <p class="investor-note">Начислений пока нет.</p>
                    <div class="table-container" hidden><table>
                        <thead><tr><th>Дата</th><th>Сделка</th><th>Вклад на дату сделки</th><th>Процент</th><th>Начислено</th><th>Зачисление</th></tr></thead>
                        <tbody></tbody>
                    </table></div>
                </details>`;
            card.querySelector('h3').textContent = account.name;
            const editButton = card.querySelector('.investor-edit');
            editButton.hidden = viewingArchive;
            editButton.onclick = () => edit(account);
            const archiveAction = card.querySelector('.investor-archive-action');
            const moveToArchive = !account.archived;
            archiveAction.textContent = moveToArchive ? 'В архив' : 'Восстановить';
            archiveAction.onclick = () => {
                if (!updateProfile({id: account.id, archived: moveToArchive})) return;
                if (editing === account.id) closeForm(archive);
                else archive.focus();
                status.textContent = moveToArchive ? 'Инвестор перемещён в архив.' : 'Инвестор возвращён в активный список.';
            };
            const deleteButton = card.querySelector('.investor-delete');
            deleteButton.hidden = !viewingArchive;
            deleteButton.onclick = () => {
                if (!confirm(`Удалить инвестора «${account.name}» из архива? История сделок и ранее распределённые суммы сохранятся.`)) return;
                const profiles = siteStorage.read(investorStorageKey, []);
                if (!profiles.some(profile => profile.id === account.id && profile.archived)) return;
                if (!siteStorage.write(investorStorageKey, profiles.filter(profile => profile.id !== account.id))) {
                    status.textContent = 'Не удалось удалить инвестора. Проверьте настройки хранилища браузера.';
                    return;
                }
                refresh(deals);
                onChange();
                archive.focus();
                status.textContent = 'Инвестор удалён из архива.';
            };
            [account.capital, account.total, account.reinvested, account.rateBps].forEach((value, i) => {
                card.querySelectorAll('dd')[i].textContent = i === 3 ? percent(value) : formatMoney(value);
            });
            const toggle = card.querySelector('input');
            if (viewingArchive) toggle.disabled = true;
            toggle.checked = account.reinvest;
            toggle.onchange = () => {
                if (!updateProfile({id: account.id, reinvest: toggle.checked})) toggle.checked = account.reinvest;
                else list.querySelectorAll('.investor-card-setting input')[displayed.indexOf(account)]?.focus();
            };
            const details = card.querySelector('details');
            details.dataset.investor = account.id;
            details.open = open.has(account.id);
            details.querySelector('.investor-note').hidden = account.history.length > 0;
            details.querySelector('.table-container').hidden = !account.history.length;
            const body = details.querySelector('tbody');
            for (const {deal, payment} of account.history) {
                const values = [dealDate(deal)?.toLocaleString('ru-RU') ?? 'Без даты', deal.name,
                    formatMoney(payment.capital), percent(payment.rateBps), formatMoney(payment.amount, true),
                    payment.reinvest ? 'Во вклад' : 'Отдельно от вклада'];
                const row = body.insertRow();
                for (const value of values) row.insertCell().textContent = value;
            }
            return card;
        }));
    }

    function refresh(currentDeals) {
        deals = currentDeals;
        accounts = getInvestorAccounts(siteStorage.read(investorStorageKey, []), deals);
        render();
    }

    function renderPreview(enabled, profit) {
        preview.hidden = !enabled;
        if (!enabled) return;
        const split = calculateInvestorSplit(profit, accounts);
        amounts.hidden = !split;
        people.hidden = !split || profit <= 0;
        message.textContent = !split ? 'Добавьте или восстановите инвестора с положительным вкладом во вкладке «Инвесторы».'
            : profit < 0 ? 'Убыток учитывается в вашем результате. У инвесторов начислений нет.' : '';
        if (!split) return;
        document.getElementById('deal-my-share').textContent = profit < 0 ? 'Мой результат'
            : `Мне · ${percent(10000 - split.investorRateBps)}`;
        document.getElementById('deal-pool-share').textContent = profit < 0 ? 'Инвесторам'
            : `Инвесторам · ${percent(split.investorRateBps)}`;
        document.getElementById('deal-my-amount').textContent = formatMoney(split.ownerAmount);
        document.getElementById('deal-pool-amount').textContent = formatMoney(split.investorAmount);
        people.replaceChildren(...split.payments.map(payment => {
            const row = document.createElement('li');
            const person = document.createElement('span');
            const amount = document.createElement('strong');
            person.textContent = payment.name;
            amount.textContent = formatMoney(payment.amount);
            row.append(person, amount);
            return row;
        }));
    }

    add.onclick = () => edit();
    function showArchiveView() {
        viewingArchive = !viewingArchive;
        archive.setAttribute('aria-pressed', String(viewingArchive));
        add.hidden = viewingArchive;
        activeNote.hidden = viewingArchive;
        archiveNote.hidden = !viewingArchive;
        closeForm(archive);
        status.textContent = '';
        render();
    }

    function animateArchiveView(keyframes, duration) {
        return [list, empty, activeNote, archiveNote]
            .filter(element => !element.hidden)
            .map(element => element.animate(keyframes, {duration, easing: 'ease-out', fill: 'both'}));
    }

    archive.onclick = async () => {
        if (changingArchive) return;
        if (matchMedia('(prefers-reduced-motion: reduce)').matches || !list.animate) {
            showArchiveView();
            return;
        }
        changingArchive = list.inert = true;
        const direction = viewingArchive ? -1 : 1;
        const centered = {opacity: 1, transform: 'translateX(0)'};
        const outgoing = animateArchiveView([centered, {
            opacity: 0, transform: `translateX(${-16 * direction}px)`
        }], 140);
        let incoming = [];
        try {
            await Promise.all(outgoing.map(animation => animation.finished));
            showArchiveView();
            outgoing.forEach(animation => animation.cancel());
            incoming = animateArchiveView([{
                opacity: 0, transform: `translateX(${20 * direction}px)`
            }, centered], 240);
            await Promise.all(incoming.map(animation => animation.finished));
        } finally {
            for (const animation of [...outgoing, ...incoming]) animation.cancel();
            changingArchive = list.inert = false;
        }
    };
    document.getElementById('investor-cancel').onclick = () => closeForm();
    form.onsubmit = event => {
        event.preventDefault();
        if (!name.value.trim()) {
            status.textContent = 'Введите имя инвестора.';
            name.focus();
            return;
        }
        if (updateProfile({
            id: editing ?? crypto.randomUUID(), name: name.value.trim(), contribution: contribution.valueAsNumber,
            rateBps: Math.round(rate.valueAsNumber * 100), reinvest: reinvest.checked
        }, editing === null)) closeForm();
    };
    return {refresh, renderPreview, split: profit => calculateInvestorSplit(profit, accounts)};
}
