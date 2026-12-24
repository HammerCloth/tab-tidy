import { isNewTab } from './newtab.js';

const collator = new Intl.Collator('zh-CN', { numeric: true, sensitivity: 'base' });

function compareTitle(a, b) {
    const left = a.title?.trim() || '';
    const right = b.title?.trim() || '';
    return Number(!left) - Number(!right) || collator.compare(left, right);
}

// 只在同组内移动，分屏边界两侧独立排序。
async function sortRange(api, tabs, start, end) {
    let first = start;
    for (let stop = start; stop <= end; stop++) {
        if (stop < end && (tabs[stop].splitViewId ?? -1) < 0) continue;
        const ordered = tabs.slice(first, stop).sort((a, b) =>
            Number(isNewTab(a.url)) - Number(isNewTab(b.url)) || compareTitle(a, b));
        for (const tab of ordered) {
            if (tabs[first] !== tab) {
                await api.tabs.move([tab.id], { index: first });
                tabs.splice(tabs.indexOf(tab, first), 1);
                tabs.splice(first, 0, tab);
            }
            first++;
        }
        first = stop + 1;
    }
}

export async function sortWindow(api, windowId, mode) {
    if (mode === 'off') return;
    const tabs = (await api.tabs.query({ windowId })).sort((a, b) => a.index - b.index);
    if (tabs.some(t => t.incognito)) return;
    const sizes = new Map();
    const recent = new Map();
    const leading = new Map();
    for (const t of tabs) {
        if (t.groupId === -1) continue;
        sizes.set(t.groupId, (sizes.get(t.groupId) ?? 0) + 1);
        if (mode === 'title' && (!leading.has(t.groupId) || compareTitle(t, leading.get(t.groupId)) < 0)) {
            leading.set(t.groupId, t);
        }
        const time = t.active ? Number.MAX_SAFE_INTEGER : (t.lastAccessed ?? 0);
        recent.set(t.groupId, Math.max(time, recent.get(t.groupId) ?? 0));
    }
    if (mode === 'title' || mode === 'size' || mode === 'recent') {
        let index = tabs.filter(t => t.pinned).length;
        // 从左到右整体前移，避免插入另一个组的中间。排序值相同维持原顺序。
        const rank = mode === 'recent' ? recent : sizes;
        const ordered = [...sizes].sort(([a], [b]) => mode === 'title'
            ? compareTitle(leading.get(a), leading.get(b))
            : rank.get(b) - rank.get(a));
        for (const [id, size] of ordered) {
            if (tabs[index]?.groupId !== id) {
                await api.tabGroups.move(id, { index });
                const start = tabs.findIndex(t => t.groupId === id);
                tabs.splice(index, 0, ...tabs.splice(start, size));
            }
            if (mode === 'title') await sortRange(api, tabs, index, index + size);
            index += size;
        }
        if (mode === 'title') await sortRange(api, tabs, index, tabs.length);
    }
    const blank = tabs.filter(t => t.groupId === -1 && !t.pinned && !t.pendingUrl &&
        (t.splitViewId ?? -1) < 0 && isNewTab(t.url));
    if (blank.some((t, i) => t !== tabs[tabs.length - blank.length + i])) {
        await api.tabs.move(blank.map(t => t.id), { index: -1 });
    }
}
