import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { messages, resolveLanguage } from './extension/language.js';

const read = file => readFileSync(new URL('./extension/' + file, import.meta.url), 'utf8');

test('自动选择中英文，手动设置优先，其他语言回退英文', () => {
    for (const code of ['zh', 'zh-CN', 'zh_HK', 'zh-TW']) {
        assert.equal(resolveLanguage('auto', code), 'zh-CN');
    }
    assert.equal(resolveLanguage('auto', 'fr-FR'), 'en');
    assert.equal(resolveLanguage('en', 'zh-CN'), 'en');
    assert.equal(resolveLanguage('zh-CN', 'en-US'), 'zh-CN');
});

test('弹窗静态与动态文案均有中英文，英文单复数正确', () => {
    assert.deepEqual(Object.keys(messages.en).sort(), Object.keys(messages['zh-CN']).sort());
    for (const t of Object.values(messages)) {
        for (const [, key] of read('popup.html').matchAll(/data-text="(\w+)"/g)) {
            assert.ok(t[key]?.trim(), key);
        }
        for (const key of ['confirm', 'duplicates', 'closed']) {
            assert.match(t[key](3), /3/);
        }
    }
    assert.equal(messages.en.confirm(1), 'Close 1 selected tab');
    assert.equal(messages.en.confirm(2), 'Close 2 selected tabs');
});

test('扩展名称、描述及工具栏提示均指向有效语言资源', () => {
    const manifest = JSON.parse(read('manifest.json'));
    assert.equal(manifest.default_locale, 'en');
    for (const locale of ['en','zh_CN','zh_TW']) {
        const catalog = JSON.parse(read('_locales/' + locale + '/messages.json'));
        for (const field of [manifest.name, manifest.description, manifest.action.default_title]) {
            const [, key] = field.match(/^__MSG_(\w+)__$/);
            assert.ok(catalog[key].message.length > 0);
        }
    }
});
