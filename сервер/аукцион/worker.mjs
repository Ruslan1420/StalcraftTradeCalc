const pageSize = 200;
const upstream = 'https://eapi.stalzone.com/RU/auction/';

function errorResponse(message, status) {
    return Response.json({error: message}, {status});
}

function withCors(response, origin) {
    const headers = new Headers(response.headers);
    headers.set('Vary', 'Origin');
    if (origin) headers.set('Access-Control-Allow-Origin', origin);
    return new Response(response.body, {status: response.status, headers});
}

function number(value) {
    return Number.isFinite(value) && value >= 0 ? value : null;
}

function date(value) {
    return typeof value === 'string' && Number.isFinite(Date.parse(value)) ? value : null;
}

function recordForClient(record, tab) {
    const additional = {qlt: record.additional?.qlt ?? null, ptn: record.additional?.ptn ?? null};
    if (tab === 'history') {
        return {amount: number(record.amount), price: number(record.price), time: date(record.time), additional};
    }
    return {amount: number(record.amount), startPrice: number(record.startPrice),
        currentPrice: number(record.currentPrice), buyoutPrice: number(record.buyoutPrice),
        endTime: date(record.endTime), additional};
}

async function lookup(request, env, ctx, item, tab, offset) {
    const storage = caches.default;
    const key = new URL(`/auction/${item}/${tab}?offset=${offset}`, request.url).href;
    const cached = await storage.match(key);
    if (cached) return cached;

    const ip = request.headers.get('CF-Connecting-IP') || 'local';
    if (env.AUCTION_LIMIT && !(await env.AUCTION_LIMIT.limit({key: ip})).success) {
        return errorResponse('Слишком много запросов. Попробуй снова через минуту.', 429);
    }
    if (!env.EXBO_CLIENT_ID || !env.EXBO_CLIENT_SECRET) {
        return errorResponse('Сервер аукциона ещё не настроен.', 503);
    }

    const cooldownKey = new URL('/__exbo_limit', request.url).href;
    if (await storage.match(cooldownKey)) return errorResponse('Достигнут лимит EXBO. Попробуй позже.', 429);

    const url = new URL(`${item}/${tab}`, upstream);
    url.search = new URLSearchParams({limit: pageSize, offset, additional: 'true'}).toString();
    let response;
    try {
        response = await fetch(url, {
            headers: {'Client-Id': env.EXBO_CLIENT_ID, 'Client-Secret': env.EXBO_CLIENT_SECRET, Accept: 'application/json'},
            signal: AbortSignal.timeout(12000),
            redirect: 'manual'
        });
    } catch {
        return errorResponse('EXBO не ответила. Попробуй ещё раз чуть позже.', 502);
    }
    if (response.status === 400 || response.status === 404) {
        return errorResponse('EXBO не отдаёт данные аукциона для этого предмета.', 404);
    }
    if (response.status === 429) {
        const retryAfter = Number(response.headers.get('Retry-After'));
        const seconds = Math.min(900, Math.max(60, Number.isFinite(retryAfter) ? retryAfter : 60));
        ctx.waitUntil(storage.put(cooldownKey, new Response('', {headers: {'Cache-Control': `public, max-age=${seconds}`}})));
        return errorResponse('Достигнут лимит EXBO. Попробуй позже.', 429);
    }
    if (!response.ok) return errorResponse('EXBO не приняла запрос. Попробуй позже.', 502);

    try {
        const payload = await response.json();
        const incoming = tab === 'lots' ? payload.lots : payload.prices;
        if (!Array.isArray(incoming)) return errorResponse('EXBO вернула неизвестный формат данных.', 502);
        const records = incoming.slice(0, pageSize).filter(record => record && typeof record === 'object')
            .map(record => recordForClient(record, tab));
        const result = Response.json({
            records,
            total: Number.isSafeInteger(payload.total) && payload.total >= 0 ? payload.total : offset + records.length,
            fetchedAt: new Date().toISOString()
        }, {headers: {'Cache-Control': `public, max-age=${tab === 'lots' ? 120 : 300}`}});
        ctx.waitUntil(storage.put(key, result.clone()));
        return result;
    } catch {
        return errorResponse('EXBO вернула неизвестный формат данных.', 502);
    }
}

export default {
    async fetch(request, env, ctx) {
        const origin = request.headers.get('Origin');
        const allowed = new Set((env.ALLOWED_ORIGINS || '').split(',').map(entry => entry.trim()));
        if (origin && !allowed.has(origin)) return errorResponse('Доступ для этого сайта не настроен.', 403);
        const url = new URL(request.url);
        if (url.pathname === '/report') return withCors(await handleReport(request, env), origin);
        const match = /^\/auction\/([A-Za-z0-9_-]{1,16})\/(lots|history)$/.exec(url.pathname);
        const rawOffset = url.searchParams.get('offset') ?? '0';
        if (!match || request.method !== 'GET') return withCors(errorResponse('Маршрут не найден.', 404), origin);
        if (!/^\d{1,9}$/.test(rawOffset)) {
            return withCors(errorResponse('Недопустимое смещение страницы.', 400), origin);
        }
        return withCors(await lookup(request, env, ctx, match[1], match[2], Number(rawOffset)), origin);
    }
};

// Ключ чтения определяет отдельный отчёт. Запись требует его прообраз SHA-256.
async function handleReport(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, {headers: {
        'Access-Control-Allow-Methods': 'GET, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type'
    }});
    const token = /^Bearer ([a-f0-9]{64})$/.exec(request.headers.get('Authorization') || '')?.[1];
    if (!token) return new Response(null, {status: 401});
    if (!['GET','PUT','DELETE'].includes(request.method)) return new Response(null, {status: 405});
    const limit = await env.AUCTION_LIMIT.limit({key: 'reports:' + request.headers.get('CF-Connecting-IP')});
    if (!limit.success) return new Response(null, {status: 429});
    let reader = token;
    if (request.method !== 'GET') {
        const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
        reader = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2,'0')).join('');
    }
    const stub = env.REPORTS.get(env.REPORTS.idFromName(reader));
    const result = await stub.fetch(request);
    if (request.method === 'PUT' && result.ok) return Response.json({reader});
    return result;
}

export class InvestorReport {
    constructor(state) { this.storage = state.storage; }

    async fetch(request) {
        if (request.method === 'GET') {
            const report = await this.storage.get('report');
            return Response.json(report ?? null, {status: report ? 200 : 404, headers: {'Cache-Control':'no-store'}});
        }
        if (request.method === 'DELETE') {
            await this.storage.put('report', null);
            return Response.json({revoked: true});
        }
        if (Number(request.headers.get('content-length')) > 110000) return new Response(null, {status:413});
        const body = await request.text();
        if (new TextEncoder().encode(body).length > 110000) return new Response(null, {status:413});
        let payload;
        try { payload = JSON.parse(body); } catch { return new Response(null, {status:400}); }
        const rows = Array.isArray(payload) ? payload : payload?.rows;
        if (!Array.isArray(rows) || !rows.every(row => Array.isArray(row) && row.length === 4 &&
            (row[0] === null || Number.isSafeInteger(row[0])) && typeof row[1] === 'string' &&
            Number.isFinite(row[2]) && Number.isSafeInteger(row[3]))) return new Response(null, {status:400});
        const report = {rows, updated: Date.now()};
        if (!Array.isArray(payload)) {
            const {investors, timeZone} = payload;
            const nonNegative = amount => Number.isSafeInteger(amount) && amount >= 0;
            if (typeof timeZone !== 'string' || timeZone.length > 100 ||
                !Array.isArray(investors) || !investors.every(investor =>
                    investor && typeof investor.name === 'string' && investor.name.length <= 80 &&
                    typeof investor.archived === 'boolean' && nonNegative(investor.total) &&
                    (investor.balances === undefined || (investor.balances &&
                        nonNegative(investor.balances.capital) && nonNegative(investor.balances.reinvested) &&
                        nonNegative(investor.balances.rateBps) && investor.balances.rateBps <= 10000 &&
                        typeof investor.balances.reinvest === 'boolean' &&
                        (investor.balances.accrued === undefined || nonNegative(investor.balances.accrued)) &&
                        (investor.balances.paid === undefined || nonNegative(investor.balances.paid)))) &&
                    investor.days && typeof investor.days === 'object' && !Array.isArray(investor.days) &&
                    Object.entries(investor.days).every(([day, amount]) => /^\d{4}-\d{2}-\d{2}$/.test(day) && nonNegative(amount)))) {
                return new Response(null, {status:400});
            }
            try { new Intl.DateTimeFormat('ru-RU', {timeZone}); } catch { return new Response(null, {status:400}); }
            report.timeZone = timeZone;
            report.investors = investors.map(({name, archived, total, days, balances}) => ({
                name, archived, total, days, ...(balances === undefined ? {} : {balances: {
                    capital: balances.capital, reinvested: balances.reinvested,
                    rateBps: balances.rateBps, reinvest: balances.reinvest,
                    ...(balances.accrued === undefined ? {} : {accrued: balances.accrued}),
                    ...(balances.paid === undefined ? {} : {paid: balances.paid})
                }})
            }));
        }
        const saved = await this.storage.transaction(async txn => {
            if (await txn.get('report') === null) return false;
            await txn.put('report', report);
            return true;
        });
        return new Response(null, {status: saved ? 204 : 410});
    }
}
