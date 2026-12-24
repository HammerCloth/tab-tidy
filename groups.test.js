import test from 'node:test';
import assert from 'node:assert/strict';
import { domain, organize } from './extension/groups.js';

test('主域名、公共后缀、托管站点与本地地址', () => {
    for (const [host, expected] of Object.entries({
        'gitlab.example.net': 'example.net', 'grafana.example.net': 'example.net',
        'dev.example.co.uk': 'example.co.uk', 'shop.example.com.cn': 'example.com.cn',
        'foo.github.io': 'foo.github.io', 'localhost:3000': 'localhost', '127.0.0.1': '127.0.0.1'
    })) assert.equal(domain('https://' + host + '/a?q=1'), expected);
    assert.equal(domain('chrome://settings'), '');
    assert.equal(domain('file:///a'), '');
});

function fixture() {
    const rows = [], groups = [], actions = [];
    function add(host, extra = {}) {
        rows.push({ id: rows.length + 1, url: 'https://' + host, groupId: -1, ...extra });
    }
    const api = {
        tabs: {
            query: ({windowId}) => { assert.equal(windowId, 9); return rows; },
            group: opts => {
                actions.push(opts);
                const id = opts.groupId ?? groups.push({ id: groups.length + 1 });
                for (const tabId of opts.tabIds) rows[tabId - 1].groupId = id;
                return id;
            },
            ungroup: ids => ids.forEach(id => rows[id - 1].groupId = -1)
        },
        tabGroups: {
            query: () => groups,
            update: (id, props) => Object.assign(groups[id - 1], props)
        }
    };
    return { add, actions, groups, rows, run: () => organize(api, 9) };
}

test('单页进入 Other，第二个标签建组，后续加入，重复整理无操作', async () => {
    const f = fixture();
    f.add('gitlab.example.net');
    await f.run();
    assert.equal(f.groups[0].title, '↳ Other');
    f.add('grafana.example.net');
    await f.run();
    assert.equal(f.groups[1].title, '↳ example.net');
    f.add('www.example.net');
    await f.run();
    await f.run();
    assert.deepEqual(f.actions, [
        {createProperties:{windowId:9},tabIds:[1]},
        {createProperties:{windowId:9},tabIds:[1,2]},
        {groupId:2,tabIds:[3]}
    ]);
});

test('跳过手动组、固定、隐身、分屏及导航中的页面', async () => {
    const f = fixture();
    for (const extra of [{}, {groupId:55}, {pinned:true}, {incognito:true}, {splitViewId:1}, {pendingUrl:'https://example.org'}]) f.add('example.net', extra);
    await f.run();
    assert.deepEqual(f.actions, [{createProperties:{windowId:9},tabIds:[1]}]);
    assert.equal(f.groups[0].title, '↳ Other');
    assert.equal(f.rows[1].groupId, 55);
});

test('跨站后转入对应组，去掉前缀后保留手动组', async () => {
    const f = fixture();
    for (const host of ['example.net','a.example.net','example.org','b.example.org']) f.add(host);
    await f.run();
    f.rows[0].url = 'https://example.org';
    await f.run();
    assert.equal(f.rows[0].groupId, 2);
    f.groups[1].title = '我的资料';
    f.rows[0].url = 'https://example.net';
    await f.run();
    assert.equal(f.rows[0].groupId, 2);
});

test('自动组中的空白新标签移出组，手动组保持不变', async () => {
    const f = fixture();
    f.add('example.net');
    f.add('a.example.net');
    await f.run();
    f.rows[0].url = 'chrome://newtab/';
    f.add('', {url:'chrome://newtab/', groupId:22});
    await f.run();
    assert.equal(f.rows[0].groupId, -1);
    assert.equal(f.rows[2].groupId, 22);
});

test('不同单页共用 Other，同站满两个独立建组，关闭后回到原 Other', async () => {
    const f = fixture();
    f.add('gitlab.example.net');
    f.add('example.org');
    f.add('github.com');
    await f.run();
    assert.deepEqual(f.rows.map(t => t.groupId), [1,1,1]);
    assert.equal(f.groups[0].title, '↳ Other');
    f.add('grafana.example.net');
    await f.run();
    assert.deepEqual(f.rows.map(t => t.groupId), [2,1,1,2]);
    f.rows.pop();
    await f.run();
    assert.deepEqual(f.rows.map(t => t.groupId), [1,1,1]);
    const count = f.actions.length;
    await f.run();
    assert.equal(f.actions.length, count);
});

test('手动 Other 不接管，空白页和设置页不收进 Other', async () => {
    const f = fixture();
    f.groups.push({id:1, title:'Other'});
    f.add('example.org', {groupId:1});
    f.add('example.org');
    f.add('', {url:'chrome://newtab/'});
    f.add('', {url:'chrome://settings/'});
    await f.run();
    assert.deepEqual(f.rows.map(t => t.groupId), [1,2,-1,-1]);
    assert.equal(f.groups[1].title,'↳ Other');
});
