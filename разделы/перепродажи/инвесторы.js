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
    for (const account of accounts.values()) {
        account.paid = account.dividendsPaid ?? 0;
        account.payable = Math.max(0, account.total - account.reinvested + (account.dividendAdjustment ?? 0) - account.paid);
        account.accrued = account.payable + (account.reinvest ? account.reinvested : 0);
    }
    return [...accounts.values()];
}

function transferDividendBalance(profiles, deals, sourceId, targetId) {
    const accounts = getInvestorAccounts(profiles, deals);
    const source = accounts.find(account => account.id === sourceId && account.archived);
    const target = accounts.find(account => account.id === targetId && !account.archived);
    if (!source || !target || !source.payable) return null;
    const amount = source.payable;
    return {
        amount,
        profiles: profiles.map(profile => {
            if (profile.id === sourceId) return {...profile, dividendAdjustment: (profile.dividendAdjustment ?? 0) - amount};
            if (profile.id === targetId) return {...profile, dividendAdjustment: (profile.dividendAdjustment ?? 0) + amount};
            return profile;
        })
    };
}

// Переносим невыплаченные начисления двух конкретных записей, созданных владельцем.
function transferArchivedLenya() {
    const key = 'stalcraft_lenya_dividend_transfer_v1';
    if (siteStorage.read(key)) return;
    const profiles = siteStorage.read(investorStorageKey, []);
    const normalize = name => name.trim().toLowerCase().replaceAll('ё', 'е');
    const archived = profiles.filter(profile => profile.archived && /^леня(?:\s|$)/.test(normalize(profile.name)));
    const exact = archived.filter(profile => normalize(profile.name) === 'леня 13.12.2026');
    const sources = exact.length ? exact : archived;
    const targets = profiles.filter(profile => !profile.archived && normalize(profile.name) === 'леня 13.12.2026 (начиная с утра)');
    if (sources.length !== 1 || targets.length !== 1) return;
    const transfer = transferDividendBalance(profiles, siteStorage.read('stalcraft_resells', []), sources[0].id, targets[0].id);
    if (!transfer || siteStorage.write(investorStorageKey, transfer.profiles)) siteStorage.write(key, true);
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
    let viewingArchive = false;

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
        const currentCapital = accounts.filter(account => !account.archived).reduce((sum, account) => sum + account.capital, 0);
        document.getElementById('investor-capital-total').textContent = formatMoney(currentCapital);
        const displayed = accounts.filter(account => Boolean(account.archived) === viewingArchive);
        empty.hidden = displayed.length > 0;
        empty.textContent = viewingArchive ? 'Архив пока пуст.' : 'Активных инвесторов пока нет.';
        list.replaceChildren(...displayed.map(account => {
            const card = document.createElement('article');
            card.className = 'investor-card';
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
                    <div><dt>Выплачено всего</dt><dd></dd></div>
                    <div><dt>Добавлено ко вкладу</dt><dd></dd></div>
                    <div><dt>Процент прибыли</dt><dd></dd></div>
                </dl>
                <div class="investor-card-setting investor-dividend-actions">
                    <label class="checkbox"><input type="checkbox"> Реинвестировать прибыль</label>
                    <button type="button" class="add-btn investor-payout" hidden>Выплатить дивиденды</button>
                </div>
                <div class="investor-dividend-transfer" hidden>
                    <label>Перенести начисления <select aria-label="Инвестор для переноса начислений"><option value="">Выберите активного инвестора</option></select></label>
                    <button type="button" class="clear-btn" disabled>Перенести</button>
                </div>
                <p class="investor-note investor-transfer-note" hidden></p>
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
            [account.capital, account.accrued, account.paid, account.reinvested, account.rateBps].forEach((value, i) => {
                card.querySelectorAll('dd')[i].textContent = i === 4 ? percent(value) : formatMoney(value);
            });
            const payout = card.querySelector('.investor-payout');
            payout.hidden = Boolean(account.reinvest);
            payout.disabled = account.payable <= 0;
            payout.onclick = () => {
                const profiles = siteStorage.read(investorStorageKey, []);
                const latestDeals = siteStorage.read('stalcraft_resells', []);
                const current = getInvestorAccounts(profiles, latestDeals).find(entry => entry.id === account.id);
                if (!current || current.reinvest || !current.payable) { refresh(latestDeals); return; }
                const amount = current.payable;
                if (!confirm(`Отметить выплату дивидендов «${current.name}» на сумму ${formatMoney(amount)}?`)) return;
                // Повторно читаем данные после подтверждения, чтобы не учесть выплату дважды.
                const saved = siteStorage.read(investorStorageKey, []);
                const latest = getInvestorAccounts(saved, siteStorage.read('stalcraft_resells', []))
                    .find(entry => entry.id === current.id);
                if (!latest || latest.reinvest || latest.payable !== amount) {
                    refresh(siteStorage.read('stalcraft_resells', []));
                    status.textContent = 'Сумма начислений изменилась. Проверьте её и повторите выплату.';
                    return;
                }
                if (!siteStorage.write(investorStorageKey, saved.map(profile => profile.id === current.id
                    ? {...profile, dividendsPaid: latest.paid + amount} : profile))) {
                    status.textContent = 'Не удалось сохранить выплату.';
                    return;
                }
                refresh(siteStorage.read('stalcraft_resells', []));
                onChange();
                status.textContent = `Выплачено ${formatMoney(amount)} · ${current.name}.`;
            };
            const transferPanel = card.querySelector('.investor-dividend-transfer');
            const activeAccounts = accounts.filter(entry => !entry.archived);
            transferPanel.hidden = !account.archived || !account.payable || !activeAccounts.length;
            const targetSelect = transferPanel.querySelector('select');
            const transferButton = transferPanel.querySelector('button');
            for (const target of transferPanel.hidden ? [] : activeAccounts) {
                const option = document.createElement('option');
                option.value = target.id;
                option.textContent = target.name;
                targetSelect.append(option);
            }
            targetSelect.onchange = () => { transferButton.disabled = !targetSelect.value; };
            transferButton.onclick = () => {
                const targetId = targetSelect.value;
                const target = activeAccounts.find(entry => entry.id === targetId);
                if (!target || !confirm(`Перенести невыплаченные ${formatMoney(account.payable)} от «${account.name}» к «${target.name}»?`)) return;
                const profiles = siteStorage.read(investorStorageKey, []);
                const latestDeals = siteStorage.read('stalcraft_resells', []);
                const transfer = transferDividendBalance(profiles, latestDeals, account.id, targetId);
                if (!transfer || transfer.amount !== account.payable) {
                    refresh(latestDeals);
                    status.textContent = 'Начисления изменились. Проверьте сумму переноса.';
                    return;
                }
                if (!siteStorage.write(investorStorageKey, transfer.profiles)) {
                    status.textContent = 'Не удалось сохранить перенос начислений.';
                    return;
                }
                refresh(latestDeals);
                onChange();
                status.textContent = `Перенесено ${formatMoney(transfer.amount)} · ${target.name}.`;
            };
            const transferNote = card.querySelector('.investor-transfer-note');
            const adjustment = account.dividendAdjustment ?? 0;
            transferNote.hidden = !adjustment;
            transferNote.textContent = adjustment > 0 ? `Перенесено из архива: ${formatMoney(adjustment)}`
                : `Передано другому инвестору: ${formatMoney(-adjustment)}`;
            const toggle = card.querySelector('input[type="checkbox"]');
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

    bindArchiveTransition(archive, document.getElementById('investor-archive-content'), () => viewingArchive, showArchiveView);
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
