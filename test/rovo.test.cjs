const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { createRequire } = require('node:module');
const { test } = require('node:test');
const { compileFunction } = require('node:vm');
const { analyze } = require('../src/engine');

const issues = {
  '10007': { id: '10007', key: 'TEST-7', fields: { summary: 'Save button has no accessible name',
    description: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Action: save the form' }] }] } } },
  'TEST-8': { id: '10008', key: 'TEST-8', fields: { summary: 'Another report', description: null } },
};
issues['TEST-7'] = issues['10007'];
const rovo = (jira, answers = {}) => ({ ...answers, context: { jira } });
const panel = (key, payload = {}) => ({ call: { functionKey: 'loadDraft', payload }, context: { extension: { issue: { key } } } });

test('the Forge manifest links the panel and both Rovo actions to public entry exports', async () => {
  const validation = await require('@forge/manifest').validate(false);
  assert.equal(validation.success, true, JSON.stringify(validation.errors));
  const { modules } = validation.manifestObject.yamlContent;
  const [agent] = modules['rovo:agent'] || [];
  assert.equal(agent?.key, 'a11y-coach-agent');
  assert.equal(agent.name, 'A11y Issue Coach');
  assert.equal(modules['jira:issuePanel'][0].title, agent.name);
  assert.match(agent.prompt, /Never print raw JSON/);
  const entry = readFileSync(require.resolve('../src/index.js'), 'utf8');
  const reexports = /^export\s*\{([^}]+)\}\s*from ['"]\.\/resolvers['"];?\s*$/.exec(entry)?.[1].split(',').map(name => name.trim());
  const handlers = fixture();
  for (const [name, verb] of [['analyzeIssue', 'GET'], ['saveDraft', 'UPDATE']]) {
    const action = modules.action.find(action => action.function === name);
    assert.equal(action?.actionVerb, verb);
    assert.ok(agent.actions.includes(action.key));
    for (const input of Object.values(action.inputs || {})) {
      assert.equal(input.type, 'string');
      assert.equal(input.required, name === 'saveDraft');
    }
    assert.ok(!Object.keys(action.inputs || {}).some(key => /issue|context|confirm|criteria|severity/i.test(key)));
  }
  for (const name of ['handler', 'analyzeIssue', 'saveDraft']) {
    assert.ok(modules.function.some(module => module.handler === `index.${name}`));
    assert.ok(reexports?.includes(name));
    assert.equal(typeof handlers[name], 'function');
  }
});

function fixture() {
  const jira = [], storage = [], db = new Map();
  const controls = { status: 200, issue: undefined };
  const file = require.resolve('../src/resolvers/index.js');
  const load = createRequire(file);
  const dependencies = {
    '@forge/api': {
      route: (strings, ...values) => ({ routed: String.raw(strings, ...values) }),
      asUser: () => ({ requestJira: async ({ routed }, options) => {
        jira.push([options.method, routed]);
        const match = /^\/rest\/api\/3\/issue\/([^/?]+)\?fields=summary,description$/.exec(routed);
        return { status: controls.status, json: async () => controls.issue ?? issues[match?.[1]] };
      } }),
      asApp: () => assert.fail('Jira must only be accessed asUser'),
    },
    '@forge/kvs': { kvs: {
      get: async (key) => { storage.push(['get', key]); return db.get(key); },
      set: async (key, value) => { storage.push(['set', key]); db.set(key, value); },
    } },
  };
  const exports = {};
  compileFunction(readFileSync(file, 'utf8'), ['require', 'exports'], { filename: file })(id => {
    if (Object.hasOwn(dependencies, id)) return dependencies[id];
    assert.ok(id === '@forge/resolver' || id.startsWith('.'), `Unexpected dependency: ${id}`);
    return load(id);
  }, exports);
  return { ...exports, jira, storage, db, controls };
}

test('analyzeIssue uses the current Rovo issue and returns the real engine analysis without writing', async () => {
  const { analyzeIssue, jira, storage } = fixture();
  assert.equal(typeof analyzeIssue, 'function');
  const result = await analyzeIssue(rovo({ issueId: 10007 }, { issueId: '10008', issueKey: 'TEST-8' }));
  assert.deepEqual(result, { issue: 'TEST-7', ...analyze({ summary: issues['10007'].fields.summary, description: 'Action: save the form' }) });
  assert.deepEqual(jira, [['GET', '/rest/api/3/issue/10007?fields=summary,description']]);
  assert.ok(storage.every(([op]) => op === 'get'));
});

test('flat partial Rovo answers merge into a canonical draft visible only on the current panel issue', async () => {
  const { handler, saveDraft, analyzeIssue, jira, db } = fixture();
  assert.equal(typeof saveDraft, 'function');
  assert.equal((await saveDraft(rovo({ issueId: '10007' }, {
    action: ' save the form ', issueKey: 'TEST-8', confirmed: 'true', severity: '4',
  }))).ok, true);
  assert.equal((await saveDraft(rovo({ issueKey: 'TEST-7' }, { draftJson: JSON.stringify({ assistive: 'NVDA', completion: 'blocked' }) }))).ok, true);
  const answers = { action: 'save the form', assistive: 'NVDA', completion: 'blocked' };
  assert.deepEqual(await handler(panel('TEST-7')), { issue: 'TEST-7', draft: { answers } });
  assert.deepEqual(await handler(panel('TEST-8', { issueKey: 'TEST-7' })), { issue: 'TEST-8', draft: null });
  assert.deepEqual([...db.keys()], ['m2-rovo-draft:issue:TEST-7']);
  assert.equal((await analyzeIssue(rovo({ issueId: '10007' }))).severity, 1);
  assert.ok(jira.every(([method]) => method === 'GET'));
});

test('missing context, Jira denial and a mismatched response never grant draft access', async () => {
  const { handler, saveDraft, analyzeIssue, jira, storage, controls } = fixture();
  assert.match((await analyzeIssue({ issueKey: 'TEST-7' })).error, /current Jira issue/i);
  assert.match((await saveDraft({ issueId: '10007', action: 'save' })).error, /current Jira issue/i);
  assert.equal(jira.length, 0);
  controls.status = 403;
  assert.match((await handler(panel('TEST-7'))).error, /403/);
  assert.match((await saveDraft(rovo({ issueId: '10007' }, { action: 'save' }))).error, /403/);
  controls.status = 200;
  controls.issue = issues['TEST-8'];
  assert.match((await saveDraft(rovo({ issueId: '10007' }, { action: 'save' }))).error, /invalid report/i);
  assert.deepEqual(storage, []);
});

test('invalid or empty draft answers do not make any Jira or KVS calls', async () => {
  const { saveDraft, jira, storage } = fixture();
  for (const [answers, message] of [
    [{ completion: 'guessed', action: 'save' }, /invalid completion/i],
    [{ symptom: 'unknown' }, /invalid symptom/i],
    [{ barrier: { text: 'no name' } }, /invalid barrier/i],
    [{ action: 'x'.repeat(1001) }, /invalid action/i],
    [{ action: '   ', confirmed: 'true' }, /at least one/i],
  ]) {
    assert.match((await saveDraft(rovo({ issueId: '10007' }, answers))).error, message);
  }
  assert.deepEqual(jira, []);
  assert.deepEqual(storage, []);
});

test('a reused canonical key does not expose a draft from the previous issue ID', async () => {
  const { handler, saveDraft, controls } = fixture();
  assert.equal((await saveDraft(rovo({ issueId: '10007' }, { action: 'save' }))).ok, true);
  controls.issue = { ...issues['10007'], id: '10009' };
  assert.deepEqual(await handler(panel('TEST-7')), { issue: 'TEST-7', draft: null });
});
