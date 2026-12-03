const assert = require('node:assert/strict');
const test = require('node:test');
const { readdirSync } = require('node:fs');
const { join } = require('node:path');
const { makePreview } = require('../src/frontend/preview');

const enginePath = '../src/engine';

test('a detected symptom without a task stays undetermined', () => {
  const { analyze } = require(enginePath);
  const result = analyze({ summary: '버튼이 안 읽혀요' });
  assert.equal(result.answers.symptom, 'not-announced');
  assert.deepEqual(result.evidence, ['안 읽혀']);
  assert.ok(result.needed.includes('action'));
  assert.deepEqual(result.candidates, []);
  assert.equal(result.severity, 'undetermined');
  assert.equal(result.undetermined, true);
});

test('severity requires an explicit completion answer even when the report has a candidate and a claimed blocker', () => {
  const { analyze } = require(enginePath);
  const result = analyze({ summary: 'Keyboard trap', description: 'I cannot complete the task.',
    answers: { action: 'finish checkout', inputMethod: 'keyboard' } });
  assert.deepEqual(result.candidates.map(({ id }) => id), ['2.1.2', '2.1.1']);
  assert.ok(result.needed.includes('completion'));
  assert.equal(result.severity, 'undetermined');
  assert.equal(result.undetermined, true);
});

test('the completion answer determines severity rather than the report narrative or WCAG level', () => {
  const { analyze, COMPLETIONS } = require(enginePath);
  assert.deepEqual(COMPLETIONS.map(({ value }) => value), ['blocked', 'workaround', 'minor', 'improvement']);
  for (const [index, { value: completion }] of COMPLETIONS.entries()) {
    const result = analyze({ summary: 'Keyboard trap', description: 'I cannot complete the task.',
      answers: { action: 'finish checkout', inputMethod: 'keyboard', completion, workaround: 'using the mobile app' } });
    assert.equal(result.severity, index + 1);
    assert.equal(result.undetermined, false);
    assert.ok(result.severityReason);
  }
});

test('a workaround answer needs the actual method', () => {
  const { analyze } = require(enginePath);
  const result = analyze({ summary: 'Cannot activate', answers: {
    action: 'save', assistive: 'NVDA', completion: 'workaround', workaround: '   ',
  } });
  assert.ok(result.needed.includes('workaround'));
  assert.equal(result.undetermined, true);
  assert.equal(result.severity, 'undetermined');
});

test('None or unnamed Other cannot supply the affected audience', () => {
  const { analyze } = require(enginePath);
  for (const assistive of ['None', 'Other', '']) {
    const input = { summary: 'Cannot activate', answers: { action: 'save', assistive, completion: 'blocked' } };
    const unknown = analyze(input);
    assert.ok(unknown.needed.includes('inputMethod'));
    assert.equal(unknown.undetermined, true);
    assert.equal(unknown.severity, 'undetermined');
    const known = analyze({ ...input, answers: { ...input.answers, inputMethod: 'voice input' } });
    assert.ok(!known.needed.includes('inputMethod'));
    assert.equal(known.undetermined, false);
  }
});

const fixtures = readdirSync(join(__dirname, 'golden')).filter(name => name.endsWith('.json')).sort();
test('the 20 golden tickets include five added English and five added Korean reports and all four outcomes', () => {
  assert.equal(fixtures.length, 20);
  const added = fixtures.slice(10);
  assert.equal(added.filter(name => name.includes('-en-')).length, 5);
  assert.equal(added.filter(name => name.includes('-ko-')).length, 5);
  assert.deepEqual(new Set(added.map(name => require(`./golden/${name}`).input.answers.completion)),
    new Set(['blocked', 'workaround', 'minor', 'improvement']));
});
for (const fixture of fixtures) {
  const { input, expected, problem } = require(`./golden/${fixture}`);
  test(`golden: ${fixture}`, () => {
    const { analyze } = require(enginePath);
    const result = analyze(input);
    assert.deepEqual({
      ids: result.candidates.map(candidate => candidate.id),
      severity: result.severity,
      undetermined: result.undetermined,
    }, expected);
    for (const candidate of result.candidates) {
      assert.ok(candidate.why && candidate.fix && candidate.verify);
      assert.doesNotMatch(`${candidate.fix} ${candidate.verify}`, /\{\w+\}/);
    }
    assert.ok(result.severityReason);
    const preview = makePreview(result, expected.ids[0], expected.severity);
    if (expected.undetermined) {
      assert.equal(preview, null);
    } else {
      assert.deepEqual(preview.problem.split('\n'), problem);
      assert.doesNotMatch(preview.problem, /\b(?:may|still)\b|not provided/i);
      assert.equal(preview.severityReason, result.severityReason);
    }
  });
}

test('generic keyboard and focus words alone do not indicate a barrier', () => {
  const { analyze } = require(enginePath);
  const result = analyze({ description: 'Tab moves focus to the button. Keyboard: USB. A tablet is available.', answers: { action: 'submit' } });
  assert.equal(result.answers.symptom, '');
  assert.deepEqual(result.evidence, []);
  assert.equal(result.undetermined, true);
});

test('explicit answers win and unrelated symptoms cannot inject candidates', () => {
  const { analyze } = require(enginePath);
  const result = analyze({ summary: 'Low contrast', answers: { symptom: 'cannot-activate', action: 'save' } });
  assert.equal(result.answers.symptom, 'cannot-activate');
  assert.deepEqual(result.candidates.map(({ id }) => id), ['2.1.1']);
});

test('explicit report fields prefill without inventing missing values', () => {
  const { analyze } = require(enginePath);
  const input = Object.freeze({
    description: 'Action: save the form\nElement: Save icon\nOS: Windows 11\nBrowser/App: Firefox\nAssistive technology: NVDA',
    answers: Object.freeze({ os: 'Windows 10', symptom: 'Wrong or unclear name' }),
  });
  const result = analyze(input);
  assert.deepEqual(result.answers, { symptom: 'unclear-name', action: 'save the form', element: 'Save icon', assistive: 'NVDA', assistiveOther: '', os: 'Windows 10', browser: 'Firefox', device: '', completion: '', workaround: '', inputMethod: '', barrier: '' });
  assert.deepEqual(result.needed, ['device', 'completion']);
  assert.deepEqual(analyze(input), result);
});

test('Other is a valid answer, but no mapped evidence means no recommendation', () => {
  const { analyze } = require(enginePath);
  const result = analyze({ answers: { symptom: 'other', action: 'open account', assistive: 'Other' } });
  assert.deepEqual(result.candidates, []);
  assert.equal(result.severity, 'undetermined');
  assert.equal(result.undetermined, true);
  assert.ok(result.needed.includes('assistiveOther'));
  assert.ok(!result.needed.includes('symptom'));
});

test('a failed workaround is not evidence that the task can be completed', () => {
  const { analyze } = require(enginePath);
  const { severity } = analyze({ summary: 'Keyboard trap', description: 'I can’t complete the task with a workaround.', answers: { action: 'submit' } });
  assert.equal(severity, 'undetermined');
});

test('mere Korean comparison wording does not imply low contrast', () => {
  const { analyze } = require(enginePath);
  const result = analyze({ summary: '전년 대비 실적', answers: { action: 'review results' } });
  assert.equal(result.undetermined, true);
  assert.deepEqual(result.evidence, []);
});

test('choice lists and consultant-scale wording come from engine exports', () => {
  const { SYMPTOMS, ASSISTIVE, SEVERITIES, SEVERITY_NOTE } = require(enginePath);
  assert.deepEqual(SYMPTOMS.map(({ value }) => value), ['not-announced', 'unclear-name', 'cannot-reach', 'cannot-activate', 'focus', 'contrast', 'timing', 'other']);
  assert.ok(ASSISTIVE.some(({ value, label }) => value === 'VoiceOver (macOS)' && label === value));
  assert.deepEqual(SEVERITIES.map(({ value, label }) => [value, label]), [
    [1, '1 Critical — the task cannot be completed'],
    [2, '2 Moderate — completed only with significant difficulty or a workaround'],
    [3, '3 Minor — inconvenient but the task can be completed'],
    [4, '4 Advisory — best-practice improvement'],
  ]);
  assert.equal(SEVERITY_NOTE, "Severity uses this consultant's 4-level scale; WCAG itself defines A/AA/AAA levels, not severity.");
});

test('the WCAG catalog carries the W3C source and license notice', () => {
  const { source, license } = require('../src/data/wcag22.json');
  assert.deepEqual(source, {
    title: 'Web Content Accessibility Guidelines (WCAG) 2.2',
    url: 'https://www.w3.org/TR/2024/REC-WCAG22-20241212/',
    status: 'W3C Recommendation, 12 December 2024',
    copyright: 'Copyright © 2020-2024 World Wide Web Consortium. W3C® liability, trademark and document use rules apply.',
  });
  assert.equal(license.name, 'W3C Document License (2023 version)');
  assert.equal(license.url, 'https://www.w3.org/copyright/document-license-2023/');
  assert.ok(license.notice.includes(`${source.title} (${source.url})`));
});

test('the WCAG catalog contains all 55 current A/AA criteria with no Parsing entry', () => {
  const { criteria: catalog } = require('../src/data/wcag22.json');
  assert.equal(catalog.length, 55);
  assert.equal(new Set(catalog.map(({ id }) => id)).size, 55);
  assert.ok(!catalog.some(({ id }) => id === '4.1.1'));
  for (const { id, name, level, description, url } of catalog) {
    assert.match(id, /^\d+\.\d+\.\d+$/);
    assert.ok(name && description && !description.includes('\n'));
    assert.match(level, /^(A|AA)$/);
    assert.match(url, /^https:\/\/www\.w3\.org\/WAI\/WCAG22\/Understanding\/[a-z0-9-]+\.html$/);
  }
});
