import { isNewTab } from './newtab.js';

export async function scan(api, windowId) {
    const groups = await api.tabGroups.query({ windowId });
    const auto = new Set(groups.filter(g => g.title?.startsWith('↳ ')).map(g => g.id));
    const buckets = new Map();
    for (const tab of await api.tabs.query({ windowId })) {
        if (tab.incognito || tab.pendingUrl || tab.status === 'loading' ||
            (!isNewTab(tab.url) && !/^https?:\/\//.test(tab.url)) || !Number.isInteger(tab.id)) continue;
        if (!buckets.has(tab.url)) buckets.set(tab.url, []);
        buckets.get(tab.url).push(tab);
    }
    const plans = [];
    for (const [url, tabs] of buckets) {
        if (tabs.length < 2) continue;
        const protectedTabs = tabs.filter(t => t.active || t.pinned || t.audible ||
            (t.splitViewId ?? -1) >= 0 || (t.groupId !== -1 && !auto.has(t.groupId)));
        const keep = protectedTabs[0] ?? tabs.reduce((best, t) =>
            (t.lastAccessed ?? 0) > (best.lastAccessed ?? 0) ? t : best);
        const close = tabs.filter(t => t !== keep && !protectedTabs.includes(t));
        if (close.length) plans.push({ url, keep, close });
    }
    return plans;
}

export async function merge(api, windowId, selected) {
    // 只关闭预览中已选中、且复查后仍有同一保留页的标签。
    const current = new Map((await scan(api, windowId)).map(plan => [plan.url, plan]));
    const ids = [];
    for (const { url, keep, close } of selected) {
        const fresh = current.get(url);
        if (fresh?.keep.id !== keep.id) continue;
        const allowed = new Set(fresh.close.map(t => t.id));
        for (const tab of close) if (allowed.has(tab.id)) ids.push(tab.id);
    }
    if (!ids.length) return 0;
    await api.tabs.remove(ids);
    const remaining = new Set((await api.tabs.query({ windowId })).map(t => t.id));
    return ids.filter(id => !remaining.has(id)).length;
}
