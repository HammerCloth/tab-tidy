// 仅识别浏览器原生新标签页，about:blank 可能是应用弹窗。
export function isNewTab(url) {
    return /^chrome:\/\/(?:newtab|new-tab-page)\/?$/.test(url);
}

function extras(tabs) {
    const blank = tabs.filter(t => isNewTab(t.url) && !t.pendingUrl && !t.incognito &&
        t.status === 'complete' && t.groupId === -1 && !t.pinned && !t.audible &&
        (t.splitViewId ?? -1) < 0 && Number.isInteger(t.id));
    if (blank.length < 2) return [];
    const keep = blank.find(t => t.active) ?? blank.reduce((a, b) =>
        (a.lastAccessed ?? 0) >= (b.lastAccessed ?? 0) ? a : b);
    return blank.filter(t => t !== keep).map(t => t.id);
}

export async function pruneNewTabs(api, windowId) {
    const candidates = new Set(extras(await api.tabs.query({ windowId })));
    if (!candidates.size) return;
    const ids = extras(await api.tabs.query({ windowId })).filter(id => candidates.has(id));
    if (ids.length) await api.tabs.remove(ids);
}
