const singleBlank = document.querySelector('#singleBlank');
const order = document.querySelector('#order');
const toggle = document.querySelector('input');
const button = document.querySelector('button');
const settings = await chrome.storage.local.get({ enabled: true, order: 'title', singleBlank: true });
toggle.checked = settings.enabled;
singleBlank.checked = settings.singleBlank;
singleBlank.disabled = false;
singleBlank.onchange = () => chrome.storage.local.set({ singleBlank: singleBlank.checked });
order.value = settings.order;
order.disabled = false;
order.onchange = () => {
    details.open = false;
    return chrome.storage.local.set({ order: order.value });
};
toggle.disabled = false;
toggle.onchange = () => chrome.storage.local.set({ enabled: toggle.checked });
button.onclick = async () => {
    button.disabled = true;
    try {
        const { id } = await chrome.windows.getCurrent();
        const ok = await chrome.runtime.sendMessage({ action: 'organize', windowId: id });
        details.open = false;
        await refresh().catch(scanFailed);
        button.textContent = ok ? '已整理当前窗口' : '整理中断，点击重试';
    } catch {
        button.textContent = '整理中断，点击重试';
    } finally {
        button.disabled = false;
    }
};

import { scan, merge } from './duplicates.js';

const details = document.querySelector('details');
const summary = document.querySelector('summary');
const items = document.querySelector('#items');
const confirm = document.querySelector('#merge');
const result = document.querySelector('#result');
const windowId = (await chrome.windows.getCurrent()).id;
const selected = new Map();
let plans = [];
let revision = 0;
details.ontoggle = () => {
    if (details.open) refresh().catch(scanFailed);
};

function updateCount() {
    const count = [...selected.values()].filter(box => box.checked).length;
    confirm.disabled = !count;
    confirm.textContent = count ? `确认合并，关闭 ${count} 个标签` : '请选择要关闭的标签';
}

async function refresh() {
    confirm.disabled = true;
    items.replaceChildren();
    selected.clear();
    const request = ++revision;
    const next = await scan(chrome, windowId);
    if (revision !== request) return;
    plans = next;
    const count = plans.reduce((sum, p) => sum + p.close.length, 0);
    summary.textContent = count ? `合并重复标签 · 可关闭 ${count} 个` : '没有可合并的重复标签';
    for (const { url, keep, close } of plans) {
        const card = document.createElement('article');
        const address = document.createElement('small');
        address.textContent = url;
        const title = document.createElement('b');
        title.textContent = `保留 #${keep.index + 1} · ${keep.title || '无标题'}`;
        card.append(title, address);
        for (const tab of close) {
            const row = document.createElement('label');
            const box = document.createElement('input');
            box.type = 'checkbox';
            box.checked = true;
            box.onchange = updateCount;
            selected.set(tab.id, box);
            row.append(box, `关闭 #${tab.index + 1} · ${tab.title || '无标题'}`);
            card.append(row);
        }
        items.append(card);
    }
    confirm.hidden = !count;
    updateCount();
}

confirm.onclick = async () => {
    confirm.disabled = true;
    for (const box of selected.values()) box.disabled = true;
    const chosen = plans.map(p => ({ ...p, close: p.close.filter(t => selected.get(t.id).checked) }));
    try {
        const count = await merge(chrome, windowId, chosen);
        result.textContent = `已关闭 ${count} 个标签，状态变化的标签已跳过。`;
    } catch {
        result.textContent = '未能完成合并，请核对剩余标签。';
    }
    details.open = false;
    await refresh().catch(scanFailed);
};

function scanFailed() {
    summary.textContent = '检查失败，请重新打开插件';
    confirm.hidden = true;
}
await refresh().catch(scanFailed);
