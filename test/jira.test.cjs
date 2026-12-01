const assert = require('node:assert/strict');
const { test } = require('node:test');

const context = { extension: { issue: { key: 'TEST-7' } } };
const issuePath = '/rest/api/3/issue/TEST-7';
const text = (text) => ({ type: 'text', text });
const paragraph = (...content) => ({ type: 'paragraph', content });
const doc = (...content) => ({ type: 'doc', version: 1, content });
const reply = (status, data) => ({ status, json: async () => data });

const criterion = { id: '4.1.2', name: 'Name, Role, Value', level: 'A', url: 'https://www.w3.org/WAI/WCAG22/Understanding/name-role-value.html', verify: 'Check the announced name.' };
const answers = { symptom: 'not-announced', action: 'Save', assistive: 'NVDA', assistiveOther: 'Old selection', os: 'Windows' };
const payload = { confirmed: true, answers, criteriaIds: ['4.1.2'], severity: 2, problem: 'Cannot find Save.', fix: 'Give the button a name.' };
const report = reply(200, { id: '10007', key: 'TEST-7', fields: { summary: 'A report', description: null } });

function fixture(calls, steps, store = new Map()) {
  const { createResolvers } = require('../src/resolvers/jira');
  return createResolvers({
    requestJira: async (path, options) => {
      const request = [options.method, path, options.body && JSON.parse(options.body)];
      calls.push(request);
      const step = steps.shift();
      return typeof step === 'function' ? step(request) : step;
    },
    analyze: (input) => {
      assert.equal(input.summary, 'A report');
      assert.equal(input.description, '');
      assert.deepEqual(input.answers, answers);
      return { answers, candidates: [criterion], undetermined: false };
    },
    severities: [{ value: 2, label: '2 Moderate — completed only with significant difficulty or a workaround' }],
    store: {
      get: async (key) => store.get(key),
      set: async (key, value, options) => {
        if (options?.keyPolicy === 'FAIL_IF_EXISTS' && store.has(key)) {
          throw Object.assign(new Error('already set'), { code: 'KEY_CONFLICT' });
        }
        store.set(key, value);
      },
      delete: async (key) => { store.delete(key); },
    },
  });
}

test('ADF report conversion preserves paragraphs, list items, inline text and hard breaks', () => {
  const { adfToText } = require('../src/resolvers/jira');
  const description = doc(
    paragraph(text('안 '), { type: 'text', text: '읽혀요', marks: [{ type: 'strong' }] }),
    { type: 'bulletList', content: [
      { type: 'listItem', content: [paragraph(text('First'))] },
      { type: 'listItem', content: [paragraph(text('Second'), { type: 'hardBreak' }, text('line'))] },
    ] },
  );
  assert.equal(adfToText(description), '안 읽혀요\nFirst\nSecond\nline');
  assert.equal(adfToText(null), '');
  assert.equal(adfToText('Old plain-text description'), 'Old plain-text description');
});

test('loads only the current context issue and returns the plain-text report', async () => {
  const calls = [];
  const { loadReport } = fixture(calls, [reply(200, {
    id: '10007', key: 'TEST-7', fields: { summary: 'A report', description: doc(paragraph(text('Details'))) },
  })]);
  assert.deepEqual(await loadReport({ context, payload: { issue: 'OTHER-8' } }), {
    issue: 'TEST-7', summary: 'A report', description: 'Details',
  });
  assert.deepEqual(calls, [['GET', `${issuePath}?fields=summary,description`, undefined]]);
});

test('missing issue context or Jira denial returns an error without leaking the response', async () => {
  const calls = [];
  const { loadReport } = fixture(calls, [reply(403, { message: 'private data' })]);
  assert.match((await loadReport({ payload: { issue: 'TEST-7' } })).error, /issue/i);
  assert.equal(calls.length, 0);
  assert.match((await loadReport({ context })).error, /403/);
});

function postingSteps({ labelStatus = 204, alterBody = false, labels = ['existing', 'a11y', 'a11y-sev-2'] } = {}) {
  let posted;
  return [report, ([, , sent]) => {
    posted = sent.body;
    return reply(201, { id: '901', body: doc() });
  }, reply(labelStatus), () => reply(200, { id: '901', body: alterBody ? doc(paragraph(text('Different'))) : posted }),
  reply(200, { id: '10007', fields: { labels } })];
}

const add = (handlers, body = payload) => handlers.addComment({ context, payload: body });

test('posts confirmed ADF, adds only labels, and returns independent readback evidence', async () => {
  const calls = [];
  const result = await add(fixture(calls, postingSteps()), { ...payload, issue: 'OTHER-1' });
  assert.equal(result.ok, true, result.error);
  assert.equal(result.commentId, '901');
  assert.deepEqual(result.labels, ['existing', 'a11y', 'a11y-sev-2']);
  const posted = calls[1][2].body;
  assert.equal(posted.version, 1);
  assert.deepEqual(posted.content.filter((node) => node.type === 'heading').map((node) => node.content[0].text),
    ['Problem', 'Fix', 'Severity', 'WCAG', 'Environment', 'How to verify']);
  const { adfToText } = require('../src/resolvers/jira');
  for (const speech of [payload.problem, payload.fix, '2 Moderate', '4.1.2', 'NVDA', 'Windows', criterion.verify]) {
    assert.ok(adfToText(posted).includes(speech));
  }
  assert.ok(!adfToText(posted).includes('Old selection'));
  assert.deepEqual(calls.map(([method, path]) => [method, path]), [
    ['GET', `${issuePath}?fields=summary,description`], ['POST', `${issuePath}/comment`], ['PUT', issuePath],
    ['GET', `${issuePath}/comment/901`], ['GET', `${issuePath}?fields=labels`],
  ]);
  assert.deepEqual(calls[2][2], { update: { labels: [{ add: 'a11y' }, { add: 'a11y-sev-2' }] } });
  assert.deepEqual(result.verification, {
    postStatus: 201, labelsUpdateStatus: 204, commentGetStatus: 200, labelsGetStatus: 200,
    commentMatches: true, labelsMatch: true, body: posted,
  });
});

test('requires explicit confirmation before any Jira request', async () => {
  const calls = [];
  const result = await add(fixture(calls, []), { ...payload, confirmed: 'true' });
  assert.equal(result.ok, false);
  assert.match(result.error, /confirm/i);
  assert.deepEqual(calls, []);
});

test('rejects criteria not offered by the server engine without writing', async () => {
  const calls = [];
  const result = await add(fixture(calls, [report]), { ...payload, criteriaIds: ['1.1.1'] });
  assert.equal(result.ok, false);
  assert.match(result.error, /criteria/i);
  assert.ok(calls.every(([method]) => method === 'GET'));
});

test('mismatched readback does not report success even after a 201 and 204', async () => {
  const result = await add(fixture([], postingSteps({ alterBody: true, labels: ['a11y'] })));
  assert.equal(result.ok, false);
  assert.equal(result.commentId, '901');
  assert.equal(result.verification.commentMatches, false);
  assert.equal(result.verification.labelsMatch, false);
});

test('partial label failure never reposts, including from a separate resolver instance', async () => {
  const calls = [];
  const store = new Map();
  const first = await add(fixture(calls, postingSteps({ labelStatus: 403, labels: ['existing'] }), store));
  assert.equal(first.ok, false);
  assert.equal(first.commentId, '901');
  assert.equal(first.verification.labelsUpdateStatus, 403);
  assert.equal(first.verification.commentMatches, true);
  const next = fixture(calls, [report, report], store);
  assert.equal((await next.loadReport({ context })).priorCommentId, '901');
  const duplicate = await add(next);
  assert.equal(duplicate.duplicate, true);
  assert.equal(duplicate.commentId, '901');
  assert.equal(calls.filter(([method]) => method === 'POST').length, 1);
  assert.equal(calls.filter(([method]) => method === 'PUT').length, 1);
});

test('concurrent invocations share a single atomic reservation', async () => {
  const calls = [];
  const store = new Map();
  const winnerSteps = postingSteps();
  const post = winnerSteps[1];
  let markStarted, releasePost;
  const started = new Promise((resolve) => { markStarted = resolve; });
  const hold = new Promise((resolve) => { releasePost = resolve; });
  winnerSteps[1] = async (request) => { markStarted(); await hold; return post(request); };
  const handlers = fixture(calls, winnerSteps, store);
  assert.equal(typeof handlers.addComment, 'function');
  const winner = add(handlers);
  await started;
  try {
    const result = await add(fixture(calls, [report], store));
    assert.equal(result.duplicate, true);
    assert.equal(result.commentId, undefined);
  } finally {
    releasePost();
  }
  assert.equal((await winner).ok, true);
  assert.equal(calls.filter(([method]) => method === 'POST').length, 1);
});

test('a stale native issue panel cannot duplicate a comment posted in another panel session', async () => {
  const calls = [], store = new Map();
  const panelContext = {extension: {...context.extension, type: 'jira:issuePanel'}};
  const winner = fixture(calls, postingSteps(), store);
  const other = fixture(calls, [report, report, report], store);
  const {createPanel} = require('../src/resolvers/panel');
  const refresh = () => createPanel(other.loadReport)({context: panelContext});
  assert.equal((await refresh()).report.priorCommentId, undefined);
  assert.equal((await winner.addComment({context: panelContext, payload})).ok, true);
  const duplicate = await other.addComment({context: panelContext, payload});
  assert.equal(duplicate.duplicate, true);
  assert.equal(duplicate.commentId, '901');
  assert.equal((await refresh()).report.priorCommentId, '901');
  assert.deepEqual(calls.filter(([method]) => method !== 'GET').map(([method]) => method), ['POST', 'PUT']);
});

test('an ambiguous transport error keeps the reservation and refuses automatic repost', async () => {
  const calls = [];
  const store = new Map();
  const result = await add(fixture(calls, [report, () => { throw new Error('Lost POST response'); }], store));
  assert.equal(result.ok, false);
  assert.match(result.error, /check.*Jira/i);
  const retry = await add(fixture(calls, [report], store));
  assert.equal(retry.duplicate, true);
  assert.equal(calls.filter(([method]) => method === 'POST').length, 1);
});

test('a definite Jira POST rejection releases the reservation for a later attempt', async () => {
  const calls = [];
  const store = new Map();
  const denied = await add(fixture(calls, [report, reply(403)], store));
  assert.equal(denied.ok, false);
  assert.match(denied.error, /403/);
  assert.ok((await add(fixture(calls, postingSteps(), store))).ok);
});

test('the Forge entry registers the handlers and sends all Jira requests asUser through route', async () => {
  const { readFileSync } = require('node:fs');
  const { compileFunction } = require('node:vm');
  const entry = require.resolve('../src/resolvers/index.js');
  const exports = {};
  const steps = postingSteps({ labels: ['existing', 'a11y', 'a11y-sev-3'] });
  const golden = require('./golden/02-ko-icon-name.json');
  steps[0] = reply(200, { id: '10007', key: 'TEST-7', fields: {
    summary: golden.input.summary, description: golden.input.description,
  } });
  const calls = [];
  const kv = new Map();
  const define = {
    '@forge/api': {
      route: (strings, ...values) => ({ routed: String.raw(strings, ...values) }),
      asUser: () => ({ requestJira: async (path, options) => {
        assert.equal(typeof path.routed, 'string');
        const call = [options.method, path.routed, options.body && JSON.parse(options.body)];
        calls.push(call);
        const step = steps.shift();
        return typeof step === 'function' ? step(call) : step;
      } }),
      asApp: () => assert.fail('An app identity must never reach Jira'),
    },
    '@forge/kvs': { kvs: kv },
    '@forge/resolver': require('@forge/resolver'),
    '../engine': require('../src/engine'),
    './jira': require('../src/resolvers/jira'),
    './rovo': require('../src/resolvers/rovo'),
    './panel': require('../src/resolvers/panel'),
  };
  compileFunction(readFileSync(entry, 'utf8'), ['require', 'exports'], { filename: entry })((id) => {
    assert.ok(Object.hasOwn(define, id), `Unexpected dependency: ${id}`);
    return define[id];
  }, exports);
  const invoke = (functionKey, args = {}) => exports.handler({ call: { functionKey, payload: args }, context });
  const result = await invoke('addComment', { ...payload, severity: 3, answers: golden.input.answers });
  assert.equal(result.ok, true, result.error);
  assert.match(require('../src/resolvers/jira').adfToText(result.verification.body), /check whether its purpose, role, and applicable state can be identified/);
  const { severity, severityReason } = require('../src/engine').analyze(golden.input);
  const severityHeading = result.verification.body.content.findIndex(node => node.type === 'heading' && node.content[0].text === 'Severity');
  assert.match(result.verification.body.content[severityHeading + 1].content[0].text, /^3 /);
  assert.equal(result.verification.body.content[severityHeading + 2].content[0].text,
    `Engine suggested severity ${severity}; reviewer selected 3. Suggestion reason: ${severityReason}`);
  steps.push(report);
  assert.equal((await invoke('loadReport')).priorCommentId, '901');
  assert.deepEqual(calls.map(([method]) => method), ['GET', 'POST', 'PUT', 'GET', 'GET', 'GET']);
});
