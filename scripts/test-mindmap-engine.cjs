// Focused regression coverage for the pure Mind Map engine helpers.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

const filename = path.resolve(__dirname, '../src/components/mindmapEngine.ts');
const compiled = ts.transpileModule(
  require('node:fs').readFileSync(filename, 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }
).outputText;
const engineModule = new Module(filename, module);
engineModule.filename = filename;
engineModule.paths = Module._nodeModulePaths(path.dirname(filename));
const originalRequire = engineModule.require.bind(engineModule);
engineModule.require = (id) => id === '../editor/blocks'
  ? { makeId: (prefix = 'id') => prefix + '-test' }
  : originalRequire(id);
engineModule._compile(compiled, filename);
const {
  getVisibleNodeIds,
  getDescendantNodeIds,
  canReparentMindMapNode,
  computeAutoLayout,
  optimizeMindMapLayout,
  toggleMindMapGroupCollapsed,
  createTemplateDoc,
} = engineModule.exports;

function node(id, parentId, x = 0, y = 0, extra = {}) {
  return {
    id, parentId, title: id, shape: 'rounded',
    fillColor: '#334155', textColor: '#FFFFFF', x, y, ...extra,
  };
}
function fixture() {
  return [
    node('root', null),
    node('branch-a', 'root'),
    node('a-child', 'branch-a'),
    node('a-grandchild', 'a-child'),
    node('branch-b', 'root'),
    node('b-child', 'branch-b'),
  ];
}

test('visible topics respect collapsed ancestors', () => {
  const nodes = fixture();
  nodes[1].collapsed = true;
  assert.deepEqual(
    [...getVisibleNodeIds(nodes)].sort(),
    ['branch-a', 'branch-b', 'b-child', 'root'].sort()
  );
});

test('descendant traversal is complete and cycle-safe', () => {
  const nodes = fixture();
  assert.deepEqual(
    [...getDescendantNodeIds(nodes, 'branch-a')].sort(),
    ['a-child', 'a-grandchild'].sort()
  );
  nodes[2].parentId = 'a-grandchild';
  assert.equal(getDescendantNodeIds(nodes, 'a-child').size, 1);
});

test('reparent validation prevents roots, self-parenting and cycles', () => {
  const nodes = fixture();
  assert.equal(canReparentMindMapNode(nodes, 'root', 'branch-a'), false);
  assert.equal(canReparentMindMapNode(nodes, 'branch-a', 'branch-a'), false);
  assert.equal(canReparentMindMapNode(nodes, 'branch-a', 'a-grandchild'), false);
  assert.equal(canReparentMindMapNode(nodes, 'a-child', 'branch-b'), true);
  assert.equal(canReparentMindMapNode(nodes, 'a-child', 'missing'), false);
});

test('all supported layouts produce finite coordinates without dropping topics', () => {
  const nodes = fixture();
  const layouts = [
    'radial', 'orbit', 'spiral', 'balanced',
    'tree_right', 'org_down', 'timeline', 'fishbone', 'manual',
    'tree_left', 'org_right', 'grid', 'concentric',
  ];
  for (const layout of layouts) {
    const result = computeAutoLayout(nodes, layout);
    assert.equal(result.length, nodes.length, layout + ' topic count');
    for (const item of result) {
      assert.ok(Number.isFinite(item.x), layout + ' x coordinate for ' + item.id);
      assert.ok(Number.isFinite(item.y), layout + ' y coordinate for ' + item.id);
    }
  }
});

test('layout optimization preserves all topics and finite positions', () => {
  const result = optimizeMindMapLayout(fixture(), 'radial');
  assert.equal(result.length, fixture().length);
  for (const item of result) {
    assert.ok(Number.isFinite(item.x));
    assert.ok(Number.isFinite(item.y));
  }
});

test('group collapse hides members and expansion restores their prior states', () => {
  const nodes = fixture().map((item) => ({ ...item }));
  nodes[1].groupId = 'group-a';
  nodes[2].groupId = 'group-a';
  nodes[2].collapsed = true;
  const groups = [{ id: 'group-a', name: 'Grupo A', color: '#4F46E5' }];
  const collapsed = toggleMindMapGroupCollapsed(nodes, groups, 'group-a');
  assert.equal(collapsed.groups[0].collapsed, true);
  assert.equal(collapsed.nodes.find((item) => item.id === 'branch-a').collapsed, true);
  assert.equal(collapsed.nodes.find((item) => item.id === 'a-child').collapsed, true);
  assert.equal(collapsed.nodes.find((item) => item.id === 'a-grandchild').collapsed, undefined);
  const expanded = toggleMindMapGroupCollapsed(collapsed.nodes, collapsed.groups, 'group-a');
  assert.equal(expanded.groups[0].collapsed, false);
  assert.equal(expanded.nodes.find((item) => item.id === 'branch-a').collapsed, false);
  assert.equal(expanded.nodes.find((item) => item.id === 'a-child').collapsed, true);
});

test('group collapse is a no-op for missing groups and empty groups', () => {
  const nodes = fixture();
  const groups = [{ id: 'empty', name: 'Vazio', color: '#000000' }];
  assert.equal(toggleMindMapGroupCollapsed(nodes, groups, 'missing').nodes, nodes);
  assert.equal(toggleMindMapGroupCollapsed(nodes, groups, 'empty').groups, groups);
});


test('blank template starts with no nodes and uses a white paper theme', () => {
  const doc = createTemplateDoc('blank');
  assert.equal(doc.nodes.length, 0);
  assert.equal(doc.theme, 'paper');
  assert.equal(doc.layout, 'manual');
});
