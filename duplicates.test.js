import test from 'node:test';
import assert from 'node:assert/strict';
import { scan, merge } from './extension/duplicates.js';

function fixture(...options) {
    const rows = options.map((extra, i) => ({
        id: i + 1, groupId: -1, url: 'https://example.net/a?q=1#x', windowId: 7, ...extra
    }));
    const removed = [];
    const api = {
        tabGroups: { query: () => [{ id: 1, title: '↳ example.net' }, { id: 2, title: '自定义' }] },
        tabs: {
            query: ({windowId}) => rows.filter(t => t.windowId === windowId && !removed.includes(t.id)),
            remove: ids => removed.push(...ids)
        }
    };
    return { rows, removed, preview: () => scan(api, 7), run: plans => merge(api, 7, plans) };
}

test('完整网址相同才合并，保留最近访问页', async () => {
    const f = fixture({}, {lastAccessed: 500}, {groupId: 1}, {windowId: 8},
        {url: 'https://example.net/a?q=2#x'}, {url: 'https://example.net/a?q=1#y'},
        {url: 'http://example.net/a?q=1#x'}, {url:'chrome://settings'}, {url:'chrome://settings'});
    const plans = await f.preview();
    assert.deepEqual(f.removed, []);
    assert.equal(await f.run(plans), 2);
    assert.deepEqual(f.removed, [1,3]);
    assert.deepEqual(await f.preview(), []);
});

test('保留受保护标签并排除加载中及隐身页', async () => {
    const f = fixture({}, {active:true}, {pinned:true}, {audible:true}, {groupId:2},
        {splitViewId:0}, {status:'loading'}, {incognito:true}, {pendingUrl:'https://example.com'});
    await f.run(await f.preview());
    assert.deepEqual(f.removed, [1]);
});

test('跳过取消勾选、新增、跳转和刚固定的标签', async () => {
    const f = fixture({active:true}, {}, {}, {}, {});
    const plans = await f.preview();
    plans[0].close.shift();
    f.rows[2] = {...f.rows[2], url:'https://example.com'};
    f.rows[3].pinned = true;
    f.rows.push({...f.rows[4], id:6});
    await f.run(plans);
    assert.deepEqual(f.removed, [5]);
});

test('保留页消失后跳过整组', async () => {
    const f = fixture({active:true}, {}, {});
    const plans = await f.preview();
    f.rows.shift();
    assert.equal(await f.run(plans), 0);
    assert.deepEqual(f.removed, []);
});
