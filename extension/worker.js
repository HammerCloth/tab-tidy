import { pruneNewTabs } from './newtab.js';
import { sortWindow } from './sorting.js';
import { organize } from './groups.js';

let queue = Promise.resolve();
function run(windowId, manual = false) {
    const job = queue.then(async () => {
        const { enabled, order, singleBlank } = await chrome.storage.local.get({
            enabled: true, order: 'title', singleBlank: true
        });
        if (!manual && !enabled) return;
        const windows = await chrome.windows.getAll({ windowTypes: ['normal'] });
        for (const win of windows) {
            if (win.incognito || (windowId != null && win.id !== windowId)) continue;
            try {
                await organize(chrome, win.id);
                if (singleBlank) await pruneNewTabs(chrome, win.id);
                await sortWindow(chrome, win.id, order);
            } catch (error) {
                if (manual) throw error;
                console.warn('窗口整理中断', win.id, error);
            }
        }
    });
    queue = job.catch(error => console.warn('整理失败', error));
    return job;
}

const timers = new Map();
function schedule(id) {
    clearTimeout(timers.get(id));
    timers.set(id, setTimeout(() => {
        timers.delete(id);
        run(id);
    }, 450));
}
chrome.runtime.onInstalled.addListener(async ({ reason, previousVersion }) => {
    if (reason === 'update' && previousVersion === '1.2.0') {
        const { order } = await chrome.storage.local.get('order');
        if (order === 'recent') await chrome.storage.local.set({ order: 'title' });
    }
    await run();
});
chrome.runtime.onStartup.addListener(() => run());
chrome.tabs.onActivated.addListener(info => schedule(info.windowId));
chrome.tabs.onRemoved.addListener((_, info) => {
    if (!info.isWindowClosing) schedule(info.windowId);
});
chrome.tabs.onDetached.addListener((_, info) => schedule(info.oldWindowId));
chrome.tabs.onCreated.addListener(tab => schedule(tab.windowId));
chrome.tabs.onAttached.addListener((_, info) => schedule(info.newWindowId));
chrome.tabs.onUpdated.addListener((_, change, tab) => {
    if ('title' in change || change.url || change.status === 'complete' || change.pinned === false) schedule(tab.windowId);
});
chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && (changes.enabled?.newValue || changes.order || changes.singleBlank?.newValue)) run();
});
chrome.runtime.onMessage.addListener((msg, _, reply) => {
    if (msg.action !== 'organize' || !Number.isInteger(msg.windowId)) return;
    run(msg.windowId, true).then(() => reply(true), () => reply(false));
    return true;
});
