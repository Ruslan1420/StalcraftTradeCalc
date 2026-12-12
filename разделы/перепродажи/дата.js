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
