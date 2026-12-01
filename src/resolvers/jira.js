const { isDeepStrictEqual } = require('node:util');

function adfToText(node) {
  if (typeof node === 'string') return node;
  if (!node || typeof node !== 'object') return '';
  if (node.type === 'text') return typeof node.text === 'string' ? node.text : '';
  if (node.type === 'hardBreak') return '\n';
  if (['mention', 'emoji', 'status'].includes(node.type)) {
    const label = node.attrs?.text ?? node.attrs?.shortName;
    return typeof label === 'string' ? label : '';
  }
  if (node.type === 'inlineCard') return typeof node.attrs?.url === 'string' ? node.attrs.url : '';
  const inline = ['paragraph', 'heading', 'codeBlock'].includes(node.type);
  return Array.isArray(node.content) ? node.content.map(adfToText).join(inline ? '' : '\n') : '';
}

const numericId = (value) => typeof value === 'string' && /^[1-9]\d{0,29}$/.test(value);
const issueKey = (value) => typeof value === 'string' && /^[A-Z][A-Z0-9_]*-[1-9]\d*$/.test(value);

function currentIssue(context) {
  const key = context?.extension?.issue?.key;
  if (!issueKey(key)) {
    throw new Error('The current Jira issue is unavailable. Open the issue panel and try again.');
  }
  return key;
}

const storeKey = (id) => `m1-comment:issue:${id}`;
const jsonHeaders = { Accept: 'application/json' };
const readOptions = { method: 'GET', headers: jsonHeaders };

async function readIssueReport(requestJira, route, issue) {
  const response = await requestJira(route`/rest/api/3/issue/${issue}?fields=summary,description`, readOptions);
  if (response.status !== 200) return { error: `Could not read the current Jira issue (HTTP ${response.status}).` };
  const data = await response.json();
  const matchesContext = numericId(issue) ? data?.id === issue : data?.key === issue;
  if (!matchesContext || !numericId(data?.id) || !issueKey(data.key) || typeof data.fields?.summary !== 'string') {
    return { error: 'Jira returned an invalid report for the current issue.' };
  }
  return { id: data.id, issue: data.key, summary: data.fields.summary, description: adfToText(data.fields.description) };
}
const commentMarker = { key: 'a11y-issue-coach.m1', value: { version: 1 } };
const definitiveRejection = new Set([400, 401, 403, 404, 413, 415, 422, 429]);

const text = (value) => ({ type: 'text', text: value });
const paragraph = (value) => ({ type: 'paragraph', content: [text(value)] });
const lines = (value) => value.split(/\r\n?|\n/).filter((line) => line.trim()).map(paragraph);
const heading = (title) => ({ type: 'heading', attrs: { level: 3 }, content: [text(title)] });
const environmentFields = [
  ['Input method', 'inputMethod'], ['OS', 'os'], ['Browser/App', 'browser'], ['Device', 'device'],
];

function buildComment({ problem, fix, severity, suggestion, criteria, answers }) {
  const assistive = answers.assistive === 'Other' ? answers.assistiveOther || 'Other' : answers.assistive;
  const environment = [['Assistive technology', assistive], ...environmentFields.map(([name, key]) => [name, answers[key]])];
  const sections = [
    ['Problem', lines(problem)],
    ['Fix', lines(fix)],
    ['Severity', [paragraph(severity), ...(suggestion ? [paragraph(suggestion)] : [])]],
    ['WCAG', criteria.map(({ id, name, level, url }) => ({
      type: 'paragraph',
      content: [{ ...text(`${id} ${name} (${level})`), marks: [{ type: 'link', attrs: { href: url } }] }],
    }))],
    ['Environment', environment.filter(([, value]) => value).map(([label, value]) => paragraph(`${label}: ${value}`))],
    ['How to verify', criteria.flatMap(({ id, verify }) => lines(`${id}: ${verify}`))],
  ];
  return { type: 'doc', version: 1, content: sections.flatMap(([title, content]) => [heading(title), ...content]) };
}

const failure = (error, extra = {}) => ({ ok: false, error, ...extra });
const uncertainPost = 'Could not confirm whether the comment was added. Check the Jira issue before taking further action. Automatic reposting is blocked.';

function duplicate(prior) {
  if (numericId(prior?.commentId)) {
    return failure(`A comment was already added for this issue (ID ${prior.commentId}). No new comment was posted.`,
      { duplicate: true, commentId: prior.commentId });
  }
  return failure('A comment attempt for this issue is in progress or unconfirmed. Check Jira before taking further action; no new comment was posted.',
    { duplicate: true });
}

function createResolvers({ requestJira, route = String.raw, store, analyze, severities }) {
  const writeOptions = (method, value) => ({
    method, headers: { ...jsonHeaders, 'Content-Type': 'application/json' }, body: JSON.stringify(value),
  });
  async function readReport(request) {
    return readIssueReport(requestJira, route, currentIssue(request?.context));
  }

  async function loadReport(request) {
    try {
      currentIssue(request?.context);
    } catch (error) {
      return { error: error.message };
    }
    try {
      const report = await readReport(request);
      if (report.error) return report;
      const { id, ...reportText } = report;
      const prior = await store.get(storeKey(id));
      return numericId(prior?.commentId) ? { ...reportText, priorCommentId: prior.commentId } : reportText;
    } catch {
      return { error: 'Could not load the current Jira report. Try reopening the panel.' };
    }
  }

  async function finishPosting({ issue, issueId, commentId, body, labels, postStatus, recorded }) {
    const verification = { postStatus, labelsUpdateStatus: null, commentGetStatus: null, labelsGetStatus: null,
      commentMatches: false, labelsMatch: false };
    let currentLabels;
    try {
      const update = await requestJira(route`/rest/api/3/issue/${issue}`, writeOptions('PUT', {
        update: { labels: labels.map((add) => ({ add })) },
      }));
      verification.labelsUpdateStatus = update.status;
    } catch {
      // A lost response is not proof that the label change did not take effect.
    }
    await Promise.all([
      (async () => {
        try {
          const response = await requestJira(route`/rest/api/3/issue/${issue}/comment/${commentId}`, readOptions);
          verification.commentGetStatus = response.status;
          if (response.status !== 200) return;
          const comment = await response.json();
          if (comment?.id !== commentId) return;
          verification.body = comment.body;
          verification.commentMatches = isDeepStrictEqual(comment.body, body);
        } catch {
          // Keep incomplete evidence separate from a verified success.
        }
      })(),
      (async () => {
        try {
          const response = await requestJira(route`/rest/api/3/issue/${issue}?fields=labels`, readOptions);
          verification.labelsGetStatus = response.status;
          if (response.status !== 200) return;
          const data = await response.json();
          if (data?.id !== issueId || !Array.isArray(data.fields?.labels)) return;
          currentLabels = data.fields.labels;
          verification.labelsMatch = labels.every((label) => currentLabels.includes(label));
        } catch {
          // The comment has already been posted, so never surface this as a retryable POST.
        }
      })(),
    ]);
    const evidence = { commentId, verification, ...(currentLabels ? { labels: currentLabels } : {}) };
    if (!verification.commentMatches || !verification.labelsMatch) {
      return failure(`Comment ${commentId} was added, but its body or labels could not be verified. Check Jira; do not repost.`, evidence);
    }
    if (!recorded) return failure(`Comment ${commentId} and its labels were verified, but the duplicate record could not be saved. Do not repost.`, evidence);
    return { ok: true, ...evidence };
  }

  async function addComment(request) {
    const payload = request?.payload;
    if (payload?.confirmed !== true) return failure('Confirm the preview before adding a comment.');
    const { criteriaIds, severity, problem, fix, answers } = payload;
    const validEdit = (value) => typeof value === 'string' && value.trim() && value.length <= 8000;
    if (!validEdit(problem) || !validEdit(fix)) return failure('Enter a Problem and Fix of at most 8,000 characters each.');
    if (!Array.isArray(criteriaIds) || criteriaIds.length < 1 || criteriaIds.length > 3 ||
        !criteriaIds.every((id) => typeof id === 'string') || new Set(criteriaIds).size !== criteriaIds.length) {
      return failure('Select one to three distinct WCAG criteria.');
    }
    const severityLabel = severities.find((option) => option.value === severity)?.label;
    if (!severityLabel) return failure('Select a severity from 1 to 4.');
    if (!answers || typeof answers !== 'object' || Array.isArray(answers)) return failure('Complete the report answers before posting.');
    try {
      currentIssue(request?.context);
    } catch (error) {
      return failure(error.message);
    }

    let report, key, body;
    try {
      report = await readReport(request);
      if (report.error) return failure(report.error);
      key = storeKey(report.id);
      const prior = await store.get(key);
      if (prior) return duplicate(prior);
      const analysis = analyze({ summary: report.summary, description: report.description, answers });
      if (analysis.undetermined) return failure(analysis.severityReason || 'Complete the missing report answers before posting.');
      const criteria = criteriaIds.map((id) => analysis.candidates.find((candidate) => candidate.id === id));
      if (criteria.some((candidate) => !candidate)) return failure('Select only WCAG criteria suggested for this report.');
      const suggestion = analysis.severityReason && (analysis.severity === severity
        ? `Suggestion reason: ${analysis.severityReason}`
        : `Engine suggested severity ${analysis.severity}; reviewer selected ${severity}. Suggestion reason: ${analysis.severityReason}`);
      body = buildComment({ problem, fix, severity: severityLabel, suggestion, criteria, answers: analysis.answers });
    } catch {
      return failure('Could not prepare the Jira comment or check for duplicates. No comment was posted.');
    }

    try {
      // Create-if-absent across invocations. Keep unresolved reservations rather than
      // expiring them while Jira might already have committed a comment.
      await store.set(key, { pending: true }, { keyPolicy: 'FAIL_IF_EXISTS' });
    } catch (error) {
      if (error?.code === 'KEY_CONFLICT' || error?.code === 'CONDITIONAL_CHECK_FAILED') {
        return duplicate(await store.get(key).catch(() => undefined));
      }
      return failure('Could not reserve the Jira comment safely. No comment was posted by this attempt.');
    }

    const { issue, id: issueId } = report;
    let response, commentId;
    try {
      response = await requestJira(route`/rest/api/3/issue/${issue}/comment`, writeOptions('POST', {
        body, properties: [commentMarker],
      }));
      if (definitiveRejection.has(response.status)) {
        await store.delete(key);
        return failure(`Jira rejected the comment (HTTP ${response.status}).`, { verification: { postStatus: response.status } });
      }
      if (response.status === 201) commentId = (await response.json())?.id;
    } catch {
      // A rejected request promise or malformed receipt does not prove that POST never committed.
    }
    if (!numericId(commentId)) return failure(uncertainPost, { verification: { postStatus: response?.status ?? null } });

    let recorded = false;
    try {
      await store.set(key, { commentId });
      recorded = true;
    } catch {
      // The original pending reservation remains in place.
    }
    return finishPosting({ issue, issueId, commentId, body, labels: ['a11y', `a11y-sev-${severity}`],
      postStatus: response.status, recorded });
  }

  return { loadReport, addComment };
}

module.exports = { adfToText, createResolvers, currentIssue, issueKey, numericId, readIssueReport };
