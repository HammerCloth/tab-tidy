import test from 'node:test';
import assert from 'node:assert/strict';
import { isNewTab } from './extension/newtab.js';

test('只识别 Chrome 新标签页，排除应用弹窗、扩展页和相似网址', () => {
    for (const url of ['chrome://newtab/', 'chrome://newtab', 'chrome://new-tab-page/']) {
        assert.equal(isNewTab(url), true);
    }
    for (const url of ['about:blank', 'chrome://newtab/a', 'chrome://settings/',
        'chrome-extension://abc/newtab.html', 'https://example.com/newtab', undefined]) {
        assert.equal(isNewTab(url), false);
    }
});

import { sortWindow } from './extension/sorting.js';
import { scan, merge } from './extension/duplicates.js';

function fixture() {
    let rows = [-1,-1,3,3,-1,2,2,2,-1,4,4,-1].map((groupId,id) => ({
        id, groupId, pinned:id===0, active:id===8,
        url:[0,1,8].includes(id) ? 'chrome://newtab/' : 'https://example.com/'+id
    }));
    const moves = [];
    function move(match, index) {
        const moved = rows.filter(match);
        rows = rows.filter(t => !match(t));
        rows.splice(index === -1 ? rows.length : index,0,...moved);
        moves.push(moved.map(t=>t.id));
    }
    const api = {
        tabs: {
            query: ({windowId}) => {
                assert.equal(windowId, 7);
                return rows.map((t,index)=>({...t,index}));
            },
            move: (ids,{index}) => move(t=>ids.includes(t.id),index),
            remove: ids => { rows = rows.filter(t => !ids.includes(t.id)); }
        },
        tabGroups: {
            query: () => [],
            move: (id,{index}) => move(t=>t.groupId===id,index)
        }
    };
    return { api, moves, ids:()=>rows.map(t=>t.id) };
}

test('大组在前，同样大小保留顺序，固定页不动，新标签靠右，重复排序不再移动', async () => {
    const f = fixture();
    await sortWindow(f.api,7,'size');
    assert.deepEqual(f.ids(), [0,5,6,7,2,3,9,10,4,11,1,8]);
    const count = f.moves.length;
    await sortWindow(f.api,7,'size');
    assert.equal(f.moves.length,count);
});

test('关闭排序或仅移动空白页', async () => {
    const f = fixture();
    await sortWindow(f.api,7,'off');
    assert.deepEqual(f.moves,[]);
    await sortWindow(f.api,7,'blank');
    assert.deepEqual(f.ids(), [0,2,3,4,5,6,7,9,10,11,1,8]);
});

test('新标签需要确认才合并，保留固定和活动页', async () => {
    const f = fixture();
    const plans = await scan(f.api,7);
    assert.equal(f.ids().length,12);
    assert.equal(await merge(f.api,7,plans),1);
    assert.deepEqual(f.ids(), [0,2,3,4,5,6,7,8,9,10,11]);
});

import { pruneNewTabs } from './extension/newtab.js';

test('组按最近访问排序，活动组优先，组内顺序保持不变', async () => {
    const f = fixture();
    const query = f.api.tabs.query;
    f.api.tabs.query = opts => query(opts).map(t => ({
        ...t, active:t.id===10, lastAccessed:t.id===3 ? 500 : 10
    }));
    await sortWindow(f.api,7,'recent');
    assert.deepEqual(f.ids(), [0,9,10,2,3,5,6,7,4,11,1,8]);
});

function blankApi(...options) {
    const rows = options.map((extra,id) => ({
        id, groupId:-1, status:'complete', url:'chrome://newtab/', ...extra
    }));
    const removed = [];
    const tabs = {query:()=>rows, remove:ids=>removed.push(...ids)};
    return {tabs,removed,rows};
}

test('自动只留活动空白页，不动固定、手动组、加载中、跳转中及普通网页', async () => {
    const api = blankApi({}, {active:true}, {lastAccessed:99}, {pinned:true}, {groupId:1},
        {status:'loading'}, {pendingUrl:'https://example.com'}, {url:'about:blank'},
        {url:'https://example.com'}, {url:'https://example.com'}, {splitViewId:0}, {incognito:true});
    await pruneNewTabs(api,7);
    assert.deepEqual(api.removed,[0,2]);
});

test('空白页均在后台时保留最近访问的一个', async () => {
    const api = blankApi({lastAccessed:100}, {lastAccessed:200}, {});
    await pruneNewTabs(api,7);
    assert.deepEqual(api.removed,[0,2]);
});

test('复查时发现空白页已跳转则取消关闭', async () => {
    const api = blankApi({active:true}, {});
    let scans = 0;
    api.tabs.query = () => {
        if (++scans === 2) api.rows[1].url = 'https://example.org';
        return api.rows;
    };
    await pruneNewTabs(api,7);
    assert.deepEqual(api.removed,[]);
});

test('标题排序按组内最小标题排组，组内和散页自然排序，固定与空白页保留', async () => {
    const f = fixture();
    const query = f.api.tabs.query;
    const titles = ['','', 'Z', 'B', '张三', 'Issue 10', 'issue 2', 'Issue 2', '', 'A2', 'A1', '李四'];
    f.api.tabs.query = opts => query(opts).map(t => ({...t,title:titles[t.id]}));
    await sortWindow(f.api,7,'title');
    assert.deepEqual(f.ids(),[0,10,9,3,2,6,7,5,11,4,1,8]);
    const count = f.moves.length;
    await sortWindow(f.api,7,'title');
    assert.equal(f.moves.length,count);
});

test('标题变化触发重排，分屏不拆开，无标题放最后', async () => {
    const f = fixture();
    const query = f.api.tabs.query;
    const titles = {2:'Z',3:'A',5:'C',6:'B',9:'D',10:'E'};
    f.api.tabs.query = opts => query(opts).map(t => ({
        ...t,title:titles[t.id],splitViewId:t.groupId===3 ? 42 : -1
    }));
    await sortWindow(f.api,7,'title');
    assert.deepEqual(f.ids().slice(1,6),[2,3,6,5,7]);
    titles[10] = '0';
    await sortWindow(f.api,7,'title');
    assert.deepEqual(f.ids().slice(1,5),[10,9,2,3]);
});
