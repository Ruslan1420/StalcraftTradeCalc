function bindArchiveTransition(button, content, isArchive, switchView) {
    let changing = false;
    button.onclick = async () => {
        if (changing) return;
        if (matchMedia('(prefers-reduced-motion: reduce)').matches || !content.animate) {
            switchView();
            return;
        }
        changing = content.inert = true;
        const direction = isArchive() ? -1 : 1;
        const centered = {opacity: 1, transform: 'translateX(0)'};
        const options = duration => ({duration, easing: 'ease-out', fill: 'both'});
        let outgoing, incoming;
        try {
            outgoing = content.animate([centered, {
                opacity: 0, transform: `translateX(${-16 * direction}px)`
            }], options(140));
            await outgoing.finished;
            switchView();
            outgoing.cancel();
            incoming = content.animate([{
                opacity: 0, transform: `translateX(${20 * direction}px)`
            }, centered], options(240));
            await incoming.finished;
        } finally {
            outgoing?.cancel();
            incoming?.cancel();
            changing = content.inert = false;
        }
    };
}
