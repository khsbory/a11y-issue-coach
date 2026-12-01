const { currentIssue, issueKey, numericId, readIssueReport } = require('./jira');
const { COMPLETIONS, SYMPTOMS } = require('../engine');

const draftKey = (issue) => `m2-rovo-draft:issue:${issue}`;
const fields = ['symptom', 'action', 'element', 'assistive', 'os', 'browser',
  'completion', 'workaround', 'inputMethod', 'barrier', 'device'];
const enums = { symptom: SYMPTOMS, completion: COMPLETIONS };

function draftAnswers(source) {
  const answers = {};
  for (const key of fields) {
    const value = source?.[key];
    if (value === undefined || value === null || value === '') continue;
    if (typeof value !== 'string' || value.length > 1000) throw new Error(`Invalid ${key} answer.`);
    const trimmed = enums[key] ? value.trim().toLowerCase().replace(/\s+/g, '-') : value.trim();
    if (!trimmed) continue;
    if (enums[key] && !enums[key].some(({ value: option }) => option === trimmed)) {
      throw new Error(`Invalid ${key} answer.`);
    }
    answers[key] = trimmed;
  }
  return answers;
}

function rovoIssue(payload) {
  // Forge supplies Jira context separately from the agent's named action inputs.
  // Never accept a target issue from a conversation answer.
  const jira = payload?.context?.jira;
  const id = Number.isSafeInteger(jira?.issueId) ? String(jira.issueId) : jira?.issueId;
  if (numericId(id)) return id;
  if (issueKey(jira?.issueKey)) return jira.issueKey;
  return null;
}

function createRovoHandlers({ requestJira, route, store, analyze, log = () => {} }) {
  const noContext = { error: 'No current Jira issue context. Open the issue in Jira and try again.' };
  const read = (issue) => readIssueReport(requestJira, route, issue);

  async function readDraft(report) {
    const saved = await store.get(draftKey(report.issue));
    // The storage key uses Jira's canonical issue key; the stable ID prevents
    // reusing an old draft if the key ever refers to a different issue.
    return saved?.issueId === report.id ? { answers: draftAnswers(saved.answers) } : null;
  }

  async function analyzeIssue(payload) {
    log('rovo-analyze: invoked');
    const issue = rovoIssue(payload);
    if (!issue) return noContext;
    try {
      const report = await read(issue);
      if (report.error) return report;
      const draft = await readDraft(report);
      return { issue: report.issue, ...analyze({ summary: report.summary, description: report.description, answers: draft?.answers }) };
    } catch {
      return { error: 'Could not analyze the current Jira issue. Check that it is open and accessible.' };
    }
  }

  async function saveDraft(payload) {
    log('rovo-save: invoked');
    const issue = rovoIssue(payload);
    const known = ['context', 'draftJson', 'draftjson', 'answers', 'inputs', 'parameters', 'input', 'payload', 'orgId', 'contextToken', ...fields];
    const keys = Object.keys(payload ?? {});
    const jira = payload?.context?.jira;
    log(`rovo-save: envelope keys=${keys.filter(key => known.includes(key)).join(',')} other=${keys.filter(key => !known.includes(key)).length} draftJsonType=${typeof payload?.draftJson} jiraId=${numericId(String(jira?.issueId))} jiraKey=${issueKey(jira?.issueKey)}`);
    if (!issue) { log('rovo-save: no issue context'); return noContext; }
    let patch;
    try {
      const encoded = payload.answers ?? payload.draftJson ?? payload.draftjson;
      const input = encoded === undefined ? payload : (typeof encoded === 'string' && encoded.length <= 12000 ? JSON.parse(encoded) : null);
      if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Invalid draft data.');
      patch = draftAnswers(input);
    } catch (error) {
      log('rovo-save: invalid answers');
      return { error: error instanceof SyntaxError ? 'Invalid draft JSON.' : error.message };
    }
    if (!Object.keys(patch).length) {
      log('rovo-save: no recognized answers');
      return { error: 'Provide at least one reported answer to save a draft.' };
    }
    let stage = 'jira-read';
    try {
      const report = await read(issue);
      if (report.error) {
        log(`rovo-save: jira rejected (${report.error.match(/HTTP \d{3}/)?.[0] ?? 'invalid issue response'})`);
        return report;
      }
      stage = 'kvs-read';
      const draft = await readDraft(report);
      const answers = { ...draft?.answers, ...patch };
      stage = 'kvs-write';
      await store.set(draftKey(report.issue), { issueId: report.id, answers });
      log('rovo-save: draft stored');
      return { ok: true, issue: report.issue };
    } catch (error) {
      const code = error?.code;
      log(`rovo-save: failed stage=${stage} code=${typeof code === 'string' && /^[A-Z_]{2,60}$/.test(code) ? code : 'unknown'}`);
      return { error: 'Could not save the Rovo draft for the current Jira issue.' };
    }
  }

  async function loadDraft(request) {
    try {
      const report = await read(currentIssue(request?.context));
      if (report.error) return { ...report, draft: null };
      return { issue: report.issue, draft: await readDraft(report) };
    } catch {
      return { draft: null, error: 'Could not load the Rovo draft for the current Jira issue.' };
    }
  }

  return { analyzeIssue, saveDraft, loadDraft };
}

module.exports = { createRovoHandlers };
