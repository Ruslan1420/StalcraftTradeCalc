const siteStorage = {
    read(key, fallback = null) {
        try {
            const raw = localStorage.getItem(key);
            if (raw === null) return fallback;
            return key === 'stalcraft_mode' ? raw : JSON.parse(raw);
        } catch (error) {
            console.warn('Не удалось прочитать данные', key, error);
            return fallback;
        }
    },
    write(key, value) {
        try {
            localStorage.setItem(key, key === 'stalcraft_mode' ? value : JSON.stringify(value));
            return true;
        } catch (error) {
            console.warn('Не удалось сохранить данные', key, error);
            return false;
        }
    }
};
