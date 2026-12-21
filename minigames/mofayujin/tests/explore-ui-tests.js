// 探险界面交互契约回归：重设计曾把节点从 button 降级成纯 div，导致「可进入」点不动。
import { exploration } from '../src/ui/emberExplore.js';
import { createExpedition, getNodeChoices, chooseNode } from '../src/systems/expedition/index.js';

const ui = { assetUrl: () => '' };
const hero = { name: '探索者', level: 1, hp: 100, maxHp: 100 };

function collect(node, predicate, out = []) {
  if (node && typeof node === 'object') {
    if (node.attrs && predicate(node)) out.push(node);
    for (const child of node.children || []) collect(child, predicate, out);
  }
  return out;
}

export function runExploreUiTests() {
  const results = [];
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  const equal = (actual, expected, message) =>
    assert(JSON.stringify(actual) === JSON.stringify(expected), `${message}：${JSON.stringify(actual)} != ${JSON.stringify(expected)}`);
  function test(name, execute) {
    try { execute(); results.push({ name, ok: true }); }
    catch (error) { results.push({ name, ok: false, error: error instanceof Error ? error.message : String(error) }); }
  }

  const expedition = createExpedition('explore-ui-contract', hero);
  const view = {
    screen: 'playing', busy: false, paused: false, speed: 1,
    expedition,
    run: { phase: 'map', core: { hp: 100, maxHp: 100 }, cargo: { materials: {} }, towers: [], depth: 1 },
    battleStatus: {}, estimate: {}, service: {}, catalog: { balance: { enemies: [] } }
  };
  const tree = exploration(ui, view);
  const tokensOf = node => String(node.attrs.class || '').trim().split(/\s+/);
  const isRouteNode = node => {
    const tokens = tokensOf(node);
    return tokens.includes('em-route-node') && !tokens.includes('is-shortcut');
  };
  const routeNodes = collect(tree, isRouteNode);
  const ready = routeNodes.filter(node => tokensOf(node).includes('is-ready'));
  const future = routeNodes.filter(node => tokensOf(node).includes('is-future'));
  const choices = getNodeChoices(expedition);
  const nodeId = node => String(node.attrs['data-ui-id'] || '').slice('node-'.length);

  test('路线节点渲染为 button 且保留 data-ui-id', () => {
    assert(routeNodes.length > 0, '应渲染路线节点');
    for (const node of routeNodes) {
      equal(node.tag, 'button', '节点必须是 button（事件分发只认 BUTTON）');
      assert(String(node.attrs['data-ui-id'] || '').startsWith('node-'), '节点应有 data-ui-id');
    }
  });

  test('「可进入」节点绑定 node 命令且未禁用', () => {
    assert(ready.length > 0, '应有可进入节点');
    for (const node of ready) {
      const id = nodeId(node);
      equal(node.attrs.command, { type: 'node', payload: { id } }, `节点 ${id} 的命令`);
      equal(node.attrs.disabled, false, `节点 ${id} 应可点击`);
    }
  });

  test('未解锁节点禁用且不绑命令', () => {
    assert(future.length > 0, '应有未解锁节点');
    for (const node of future) {
      equal(node.attrs.disabled, true, '未解锁节点禁用');
      assert(!node.attrs.command || !node.attrs.command.type, '未解锁节点不绑命令');
    }
  });

  test('命令 id 能被规则层 chooseNode 接受', () => {
    for (const node of ready) {
      const id = nodeId(node);
      assert(choices.some(choice => choice.id === id), `节点 ${id} 应在 getNodeChoices 中`);
      const result = chooseNode(createExpedition('explore-ui-contract', hero), id, 1);
      equal(result.ok, true, `chooseNode(${id}) 应成功：${result.error || ''}`);
    }
  });

  return { passed: results.filter(item => item.ok).length, total: results.length, results };
}
