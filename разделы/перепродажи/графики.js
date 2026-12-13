const tradeCharts = new Map();
const priceFormat = new Intl.NumberFormat('ru-RU', {maximumFractionDigits: 2});
const fullDate = new Intl.DateTimeFormat('ru-RU', {dateStyle: 'short', timeStyle: 'medium'});
const clamp = (v, min, max) => Math.min(Math.max(v, min), max);
const plotTop = 24;

function profitSign(profit) {
    if (profit > 0) return 'positive';
    if (profit < 0) return 'negative';
    return 'neutral';
}

function axisStep(range, count) {
    const raw = range / count;
    const magnitude = 10 ** Math.floor(Math.log10(raw));
    return ([1, 2, 5, 10].find(n => n * magnitude >= raw) || 10) * magnitude;
}

function updateTradeChart(id, sales, timeZone) {
    if (!tradeCharts.has(id)) tradeCharts.set(id, new TradeChart(id));
    const chart = tradeCharts.get(id);
    chart.timeZone = timeZone;
    chart.dateFormat = timeZone ? new Intl.DateTimeFormat('ru-RU', {dateStyle: 'short', timeStyle:'medium', timeZone}) : fullDate;
    chart.update(sales.map(sale => ({...sale, value: sale.profit})));
}

class TradeChart {
    constructor(id, priceHistory = false) {
        this.root = document.getElementById(id);
        this.priceHistory = priceHistory;
        this.calendarDays = id === 'profit-plot' && !priceHistory;
        this.root.innerHTML = `<div class="plot-controls">
            <button type="button" data-action="out" aria-label="Отдалить график">−</button>
            <output>1×</output><button type="button" data-action="in" aria-label="Приблизить график">+</button>
            <button type="button" data-action="reset">Весь график</button></div>
            <div class="plot-scroll"><div class="plot-stage"><svg role="group" aria-label="График сделок"></svg>
            <div class="plot-tip" role="tooltip" hidden><strong></strong><time></time><b></b><span></span></div></div></div>
            <p class="plot-empty"></p>`;
        this.scroll = this.root.querySelector('.plot-scroll');
        if (this.calendarDays) {
            this.scroll.tabIndex = 0;
            this.scroll.setAttribute('aria-label', 'Горизонтальная прокрутка общего графика');
        }
        this.stage = this.root.querySelector('.plot-stage');
        this.svg = this.stage.querySelector('svg');
        this.tip = this.stage.querySelector('.plot-tip');
        this.controls = this.root.querySelector('.plot-controls');
        this.empty = this.root.querySelector('.plot-empty');
        this.zoom = 1;
        this.points = [];
        this.controls.onclick = event => {
            const action = event.target.dataset.action;
            if (action === 'reset') this.setZoom(1);
            if (action === 'out') this.setZoom(this.zoom / 2);
            if (action === 'in') this.setZoom(this.zoom * 2);
        };
        this.svg.addEventListener('wheel', event => {
            if (!event.deltaY || (this.calendarDays && (event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)))) return;
            event.preventDefault();
            const position = this.position(event);
            this.setZoom(this.zoom * (event.deltaY < 0 ? 2 : 0.5), position.x, position.y);
        }, {passive: false});
        this.svg.onpointerdown = event => {
            if (event.button !== 0) return;
            this.drag = {x: event.clientX, y: event.clientY, cx: this.cx, cy: this.cy};
            this.showPoint(event.target);
            if (this.zoom > 1) this.svg.setPointerCapture(event.pointerId);
        };
        this.svg.onpointermove = event => {
            if (!this.drag || this.zoom === 1) return this.showPoint(event.target);
            const dx = event.clientX - this.drag.x, dy = event.clientY - this.drag.y;
            if (Math.abs(dx) + Math.abs(dy) < 3) return;
            this.cx = this.drag.cx - dx / this.w * this.xSpan / this.zoom;
            this.cy = this.drag.cy + dy / this.h * this.ySpan / this.zoom;
            this.draw();
        };
        this.svg.onpointerup = this.svg.onpointercancel = () => { this.drag = null; };
        this.svg.onpointerleave = this.svg.onfocusout = () => { this.tip.hidden = true; };
        this.svg.onfocusin = event => this.showPoint(event.target);
        this.resize = new ResizeObserver(() => this.draw());
        this.resize.observe(this.stage);
    }

    update(sales, emptyMessage) {
        this.points = sales.slice().reverse().sort((a, b) => a.time - b.time);
        const present = this.points.length > 0;
        this.scroll.hidden = this.controls.hidden = !present;
        this.empty.hidden = present;
        this.tip.hidden = true;
        if (!present) {
            this.zoom = 1;
            this.stage.style.minWidth = '';
            this.empty.textContent = emptyMessage ?? (this.root.id === 'day-plot'
                ? 'За выбранный день сделок нет.'
                : 'График появится после первой сделки с датой.');
            return;
        }
        let low = 0, high = 0;
        for (const point of this.points) {
            low = Math.min(low, point.value);
            high = Math.max(high, point.value);
        }
        const first = this.points[0].time, last = this.points[this.points.length - 1].time;
        const pad = Math.max(1000,(last - first) * 0.025);
        this.xMin = first - pad;
        this.xSpan = last - first + pad * 2;
        if (this.calendarDays) {
            this.xMin = reportDayStart(reportDayKey(first, this.timeZone), this.timeZone);
            const end = reportDayStart(nextReportDay(reportDayKey(last, this.timeZone)), this.timeZone);
            this.xSpan = end - this.xMin;
        }
        const margin = Math.max(1,(high-low)*0.05);
        this.yMin = this.priceHistory ? 0 : low - margin;
        this.ySpan = high + margin - this.yMin;
        if (this.zoom === 1) this.center();
        this.draw();
    }

    center() {
        this.cx = this.xMin + this.xSpan / 2;
        this.cy = this.yMin + this.ySpan / 2;
    }

    position(event) {
        const rect = this.svg.getBoundingClientRect();
        return {x: clamp((event.clientX-rect.left-this.left)/this.w,0,1),
                y: clamp(1-(event.clientY-rect.top-plotTop)/this.h,0,1)};
    }

    setZoom(level, x = 0.5, y = 0.5) {
        const old = this.zoom;
        this.zoom = clamp(level, 1, 1024);
        this.cx += (x-0.5)*this.xSpan*(1/old-1/this.zoom);
        this.cy += (y-0.5)*this.ySpan*(1/old-1/this.zoom);
        if (this.zoom === 1) this.center();
        this.draw();
        if (this.calendarDays && this.zoom === 1) this.scroll.scrollLeft = 0;
    }

    showPoint(target) {
        const index = target.getAttribute('data-point');
        if (index === null) { this.tip.hidden = true; return; }
        const p = this.points[Number(index)];
        const amount = this.tip.querySelector('b');
        this.tip.querySelector('strong').textContent = p.name;
        this.tip.querySelector('time').textContent = (this.dateFormat ?? fullDate).format(p.time);
        const sign = profitSign(p.value);
        const labels = {positive: 'Прибыль', negative: 'Убыток', neutral: 'Результат'};
        const label = this.priceHistory ? 'Цена продажи' : labels[sign];
        amount.textContent = `${label} · ${priceFormat.format(Math.abs(p.value))} ₽`;
        amount.className = this.priceHistory ? '' : `profit-${sign}`;
        const details = this.tip.querySelector('span');
        const split = p.investors == null ? '' :
            `Инвесторам · ${priceFormat.format(p.investors)} ₽\nТрейдеру · ${priceFormat.format(p.profit - p.investors)} ₽`;
        details.textContent = p.details ?? split;
        details.hidden = !details.textContent;
        this.tip.hidden = false;
        const visibleLeft = this.calendarDays ? this.scroll.scrollLeft : 0;
        const visibleRight = this.calendarDays ? visibleLeft + this.scroll.clientWidth : this.stage.clientWidth;
        this.tip.style.left = clamp(Number(target.getAttribute('cx'))+10,visibleLeft,Math.max(visibleLeft,visibleRight-this.tip.offsetWidth))+'px';
        this.tip.style.top = clamp(Number(target.getAttribute('cy'))-this.tip.offsetHeight-8,0,this.stage.clientHeight-this.tip.offsetHeight)+'px';
    }

    draw() {
        if (!this.points.length) return;
        const dx = this.xSpan / this.zoom, dy = this.ySpan / this.zoom;
        if (this.calendarDays) {
            // Оставляем достаточно места для подписи каждого календарного дня.
            this.stage.style.minWidth = `${Math.ceil(dx / reportDayMilliseconds) * 96 + 136}px`;
            this.root.classList.toggle('plot-zoomed', this.zoom > 1);
        }
        const width = this.stage.clientWidth;
        const height = this.stage.clientHeight;
        const bottom = height - 41;
        if (!width || bottom <= plotTop) return;
        this.tip.hidden = true;
        this.cx = clamp(this.cx,this.xMin+dx/2,this.xMin+this.xSpan-dx/2);
        this.cy = clamp(this.cy,this.yMin+dy/2,this.yMin+this.ySpan-dy/2);
        const x0 = this.cx-dx/2, y0 = this.cy-dy/2;
        const step = axisStep(dy,5);
        const ticksFormat = new Intl.NumberFormat('ru-RU', {
            maximumFractionDigits: Math.min(10, Math.max(0, -Math.floor(Math.log10(step))))
        });
        const label = v => ticksFormat.format(Math.abs(v)<step*1e-7 ? 0 : v);
        this.left = Math.max(45,Math.max(label(y0).length,label(y0+dy).length)*8+12);
        this.w = Math.max(1,width-this.left-16);
        this.h = bottom - plotTop;
        const X = t => this.left+(t-x0)/dx*this.w;
        const Y = v => bottom-(v-y0)/dy*this.h;
        this.svg.setAttribute('viewBox',`0 0 ${width} ${height}`);
        const output = [`<text x="4" y="15">${this.priceHistory ? 'Цена продажи, ₽' : 'Прибыль и убыток, ₽'}</text>`];
        for (let i=Math.ceil(y0/step); i<=Math.floor((y0+dy)/step); i++) {
            const value=i*step, y=Y(value);
            output.push(`<path class="plot-grid" d="M${this.left} ${y}h${this.w}"/><text x="${this.left-6}" y="${y+4}" text-anchor="end">${label(value)}</text>`);
        }
        if (this.calendarDays && (this.zoom === 1 || dx >= reportDayMilliseconds)) {
            const dateFormat = new Intl.DateTimeFormat('ru-RU', {day:'2-digit', month:'2-digit', year:'2-digit', timeZone: this.timeZone});
            for (let day = reportDayKey(x0, this.timeZone); ; day = nextReportDay(day)) {
                const time = reportDayStart(day, this.timeZone);
                if (time > x0 + dx) break;
                if (time < x0 || reportDayKey(time, this.timeZone) !== day) continue;
                const x = X(time);
                const anchor = x - this.left < 38 ? 'start' : width - x < 50 ? 'end' : 'middle';
                output.push(`<path class="plot-grid" data-day="${day}" d="M${x} ${plotTop}V${bottom+4}"/><text x="${x}" y="${bottom+19}" text-anchor="${anchor}">${dateFormat.format(time)}</text>`);
            }
        } else {
            const ticks = Math.max(1,Math.min(6,Math.floor(this.w / 106)));
            const dateOptions = dx>=86400000*ticks ? {day:'2-digit',month:'2-digit',year:'2-digit'} : {hour:'2-digit',minute:'2-digit',second:'2-digit',...(dx<ticks*1000 ? {fractionalSecondDigits:3} : {})};
            const timeFormat = new Intl.DateTimeFormat('ru-RU', {...dateOptions, timeZone: this.timeZone});
            for(let i=0;i<=ticks;i++) {
                const x=this.left+this.w*i/ticks;
                output.push(`<path class="plot-grid" d="M${x} ${plotTop}V${bottom+4}"/><text x="${x}" y="${bottom+19}" text-anchor="${i===0?'start':i===ticks?'end':'middle'}">${timeFormat.format(x0+dx*i/ticks)}</text>`);
            }
        }
        const clip = this.root.id+'-clip';
        output.push(`<path class="plot-axis" d="M${this.left} ${plotTop}V${bottom}"/><text x="${width-16}" y="${height-3}" text-anchor="end">Время</text>
            <defs><clipPath id="${clip}"><rect x="${this.left}" y="${plotTop}" width="${this.w}" height="${this.h}"/></clipPath></defs><g clip-path="url(#${clip})">`);
        if (y0 <= 0 && y0 + dy >= 0) {
            output.push(`<path class="plot-axis plot-zero" d="M${this.left} ${Y(0)}h${this.w}"/>`);
        }
        const segments = {positive: [], negative: [], neutral: []};
        const addSegment = (profit, x1, y1, x2, y2) => {
            segments[profitSign(profit)].push(`M${x1} ${y1}L${x2} ${y2}`);
        };
        for (let i = 1; i < this.points.length; i++) {
            const previous = this.points[i - 1], current = this.points[i];
            const x1 = X(previous.time), y1 = Y(previous.value);
            const x2 = X(current.time), y2 = Y(current.value);
            if (previous.value * current.value < 0) {
                const zeroX = x1 + (x2 - x1) * previous.value / (previous.value - current.value);
                addSegment(previous.value, x1, y1, zeroX, Y(0));
                addSegment(current.value, zeroX, Y(0), x2, y2);
            } else {
                addSegment(previous.value || current.value, x1, y1, x2, y2);
            }
        }
        for (const [sign, path] of Object.entries(segments)) {
            if (path.length) output.push(`<path class="plot-series" data-result="${sign}" d="${path.join(' ')}"/>`);
        }
        this.points.forEach((p,i)=>{
            if(p.time<x0 || p.time>x0+dx || p.value<y0 || p.value>y0+dy) return;
            output.push(`<circle tabindex="0" data-point="${i}" data-result="${profitSign(p.value)}" cx="${X(p.time)}" cy="${Y(p.value)}" r="4"/>`);
        });
        this.svg.innerHTML=output.join('')+'</g>';
        this.controls.querySelector('output').textContent=this.zoom+'×';
        this.controls.querySelector('[data-action="out"]').disabled=this.zoom===1;
        this.controls.querySelector('[data-action="in"]').disabled=this.zoom===1024;
    }
}

function renderSplit(profit, investors, totalInvestorIncome = investors) {
    document.getElementById('daily-investors').textContent = priceFormat.format(investors) + ' ₽';
    const owner = document.getElementById('daily-owner');
    owner.textContent = priceFormat.format(profit - totalInvestorIncome) + ' ₽';
    owner.className = profit >= totalInvestorIncome ? 'profit-positive' : 'profit-negative';
}
