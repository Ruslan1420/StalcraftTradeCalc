const dayFormatters = new Map();

function reportDayKey(timestamp = Date.now(), timeZone) {
    if (!dayFormatters.has(timeZone)) {
        dayFormatters.set(timeZone, new Intl.DateTimeFormat('sv-SE', {
            year: 'numeric', month: '2-digit', day: '2-digit', timeZone
        }));
    }
    return dayFormatters.get(timeZone).format(timestamp);
}

function createReportDatePicker(onChange) {
    const input = document.getElementById('report-day-input');
    let selected = '';
    input.addEventListener('change', () => {
        selected = input.value;
        onChange();
    });
    document.getElementById('report-today').onclick = () => {
        selected = '';
        onChange();
    };
    return timeZone => {
        const today = reportDayKey(Date.now(), timeZone);
        input.max = today;
        if (selected > today) selected = '';
        input.value = selected || today;
        return input.value;
    };
}

const reportDayMilliseconds = 86400000;
const dayStarts = new Map();

function reportDayStart(day, timeZone) {
    const key = `${timeZone ?? ''}:${day}`;
    if (!dayStarts.has(key)) {
        const utc = Date.parse(day + 'T00:00:00Z');
        // Ищем начало календарного дня с учётом часового пояса и смены смещения.
        let low = utc - 2 * reportDayMilliseconds;
        let high = utc + 2 * reportDayMilliseconds;
        while (high - low > 1) {
            const middle = Math.floor((low + high) / 2);
            if (reportDayKey(middle, timeZone) < day) low = middle;
            else high = middle;
        }
        dayStarts.set(key, high);
    }
    return dayStarts.get(key);
}

function nextReportDay(day) {
    return new Date(Date.parse(day + 'T00:00:00Z') + reportDayMilliseconds).toISOString().slice(0, 10);
}
