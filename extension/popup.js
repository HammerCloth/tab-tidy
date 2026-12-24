import { scan, merge } from './duplicates.js';
import { messages, resolveLanguage } from './language.js';

const language = document.querySelector('#language');
const labels = new Map();
let strings;

function label(element, render) {
    labels.set(element, render);
    element.textContent = render(strings);
}

function translate() {
    const locale = resolveLanguage(language.value, chrome.i18n.getUILanguage());
    document.documentElement.lang = locale;
    strings = messages[locale];
    for (const node of document.querySelectorAll('[data-text]')) {
        node.textContent = strings[node.dataset.text];
    }
    for (const [element, render] of labels) element.textContent = render(strings);
}

const singleBlank = document.querySelector('#singleBlank');
const order = document.querySelector('#order');
const toggle = document.querySelector('input');
const button = document.querySelector('#organize');
const settings = await chrome.storage.local.get({ enabled: true, order: 'title', singleBlank: true, language: 'auto' });
language.value = settings.language;
translate();
language.disabled = false;
language.onchange = () => {
    translate();
    return chrome.storage.local.set({ language: language.value });
};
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
button.disabled = false;
button.onclick = async () => {
    button.disabled = true;
    try {
        const { id } = await chrome.windows.getCurrent();
        const ok = await chrome.runtime.sendMessage({ action: 'organize', windowId: id });
        details.open = false;
        await refresh().catch(scanFailed);
        label(button, t => ok ? t.done : t.retry);
    } catch {
        label(button, t => t.retry);
    } finally {
        button.disabled = false;
    }
};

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
    label(confirm, t => count ? t.confirm(count) : t.choose);
}

async function refresh() {
    confirm.disabled = true;
    for (const element of labels.keys()) {
        if (items.contains(element)) labels.delete(element);
    }
    items.replaceChildren();
    selected.clear();
    const request = ++revision;
    const next = await scan(chrome, windowId);
    if (revision !== request) return;
    plans = next;
    const count = plans.reduce((sum, p) => sum + p.close.length, 0);
    label(summary, t => count ? t.duplicates(count) : t.empty);
    for (const { url, keep, close } of plans) {
        const card = document.createElement('article');
        const address = document.createElement('small');
        address.textContent = url;
        const title = document.createElement('b');
        label(title, t => `${t.keep} #${keep.index + 1} · ${keep.title || t.untitled}`);
        card.append(title, address);
        for (const tab of close) {
            const row = document.createElement('label');
            const box = document.createElement('input');
            box.type = 'checkbox';
            box.checked = true;
            box.onchange = updateCount;
            selected.set(tab.id, box);
            const caption = document.createElement('span');
            label(caption, t => `${t.close} #${tab.index + 1} · ${tab.title || t.untitled}`);
            row.append(box, caption);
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
        label(result, t => t.closed(count));
    } catch {
        label(result, t => t.failed);
    }
    details.open = false;
    await refresh().catch(scanFailed);
};

function scanFailed() {
    label(summary, t => t.scanFailed);
    confirm.hidden = true;
}
await refresh().catch(scanFailed);
