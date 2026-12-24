import { isNewTab } from './newtab.js';
import { parse } from './tldts.js';

export function domain(url) {
    try {
        const { protocol, hostname } = new URL(url);
        if (!['https:', 'http:'].includes(protocol)) return '';
        const host = hostname.replace(/\.$/, '');
        const info = parse(host, { allowPrivateDomains: true });
        return (info.isIcann || info.isPrivate) && info.domain || host;
    } catch {
        return '';
    }
}

const colors = ['blue', 'red', 'yellow', 'green', 'pink', 'purple', 'cyan', 'orange'];
const prefix = '↳ ';
const other = 'Other';

export async function organize(api, windowId) {
    const groups = await api.tabGroups.query({ windowId });
    const tabs = await api.tabs.query({ windowId });
    const managed = new Map(groups.filter(g => g.title?.startsWith(prefix))
        .map(g => [g.id, g.title.slice(prefix.length)]));
    const sites = new Map();
    const detach = [];
    for (const tab of tabs) {
        if (tab.pinned || tab.incognito || tab.pendingUrl || (tab.splitViewId ?? -1) >= 0) continue;
        const key = domain(tab.url);
        if (!key) {
            if (managed.has(tab.groupId) && isNewTab(tab.url)) detach.push(tab.id);
            continue;
        }
        if (tab.groupId !== -1 && !managed.has(tab.groupId)) continue;
        if (!sites.has(key)) sites.set(key, []);
        sites.get(key).push(tab);
    }

    // 先统计整个窗口，再决定去向。仅复用迁移后仍有成员的组。
    const destinations = new Map();
    const pending = new Map();
    for (const [host, members] of sites) {
        const key = members.length === 1 ? other : host;
        for (const tab of members) {
            if (managed.get(tab.groupId) === key && !destinations.has(key)) {
                destinations.set(key, tab.groupId);
            }
            if (destinations.get(key) === tab.groupId) continue;
            if (tab.groupId !== -1) detach.push(tab.id);
            if (!pending.has(key)) pending.set(key, []);
            pending.get(key).push(tab.id);
        }
    }
    if (detach.length) await api.tabs.ungroup(detach);
    for (const [key, tabIds] of pending) {
        if (destinations.has(key)) {
            await api.tabs.group({ groupId: destinations.get(key), tabIds });
        } else {
            const id = await api.tabs.group({ createProperties: { windowId }, tabIds });
            const hash = [...key].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 0);
            await api.tabGroups.update(id, { title: prefix + key, color: key === other ? 'grey' : colors[hash % colors.length] });
        }
    }
}
