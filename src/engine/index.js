const { criteria: catalog } = require('../data/wcag22.json');
const data = require('../data/rules.json');

const options = rows => Object.freeze(rows.map(row => Object.freeze(row)));
const SYMPTOMS = options(data.symptoms.map(({ value, label }) => ({ value, label })));
const ASSISTIVE = options(data.assistive.map(label => ({ value: label, label })));
const SEVERITIES = options(data.severities.map(({ value, label }) => ({ value, label })));
const SEVERITY_NOTE = data.severityNote;
const completionRows = [
  { value: 'blocked', label: 'No, not at all', severity: 1, reason: 'The affected users cannot complete the task.' },
  { value: 'workaround', label: 'Yes, but only with a workaround or sighted help', severity: 2, reason: 'The affected users can complete the task only with a workaround or sighted help.' },
  { value: 'minor', label: 'Yes, with minor inconvenience', severity: 3, reason: 'The affected users can complete the task with minor inconvenience.' },
  { value: 'improvement', label: 'Not a barrier; improvement only', severity: 4, reason: 'The reported behavior does not block the task; the change is an improvement only.' },
];
const COMPLETIONS = options(completionRows.map(({ value, label }) => ({ value, label })));
const criteria = new Map(catalog.map(criterion => [criterion.id, criterion]));

// Free-form text is not a reliable source of task or device details. Prefill
// those from explicit field labels, and otherwise leave them for the reporter.
const fields = {
  symptom: ['symptom', '증상'],
  action: ['action', 'task', 'what were you trying to do?', '하려던 작업', '목적 행동'],
  element: ['element', 'which element?', '요소', '대상 요소'],
  assistive: ['assistive technology', 'assistive', 'at', '보조 기술', '보조기술'],
  assistiveOther: ['assistive technology (other)', 'assistive other', '기타 보조 기술'],
  os: ['os', 'operating system', '운영체제'],
  browser: ['browser/app', 'browser', 'app', '브라우저', '앱'],
  device: ['device', '기기', '장치'],
};
const keys = Object.keys(fields);
const fieldByLabel = new Map(keys.flatMap(key => fields[key].map(label => [label, key])));

const text = value => typeof value === 'string' ? value.trim() : '';
const normalized = value => value.normalize('NFC').toLowerCase();
const optionValue = (value, list) => list.find(option =>
  normalized(option.value) === normalized(value) || normalized(option.label) === normalized(value))?.value || '';
const escapeRegex = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function audienceFor({ assistive, assistiveOther, inputMethod }) {
  // Keep the M1 "Keyboard only" answer valid, but describe it as an input
  // method rather than presenting it as assistive technology.
  const technology = assistive === 'Other' ? assistiveOther : assistive;
  if (technology && technology !== 'None' && technology !== 'Keyboard only') return `${technology} users`;
  const method = inputMethod || (assistive === 'Keyboard only' ? 'keyboard input' : '');
  if (/^keyboard(?:[- ]only| input)?$/i.test(method)) return 'Keyboard-only users';
  return method ? `Users of ${method}` : '';
}

function keywordMatchers(keywords) {
  return keywords.map(keyword => {
    const phrase = escapeRegex(keyword).replace(/ /g, '[\\t ]+');
    // Korean stems can have attached endings (e.g. 안 읽혀요). English
    // matches must be bounded so that a token is not found inside another word.
    return /[가-힣]/u.test(keyword)
      ? new RegExp(phrase, 'iu')
      : new RegExp(`(?:^|[^\\p{L}\\p{N}_])(${phrase})(?![\\p{L}\\p{N}_])`, 'iu');
  });
}

const rules = data.rules.map(rule => ({ ...rule, matchers: keywordMatchers(rule.keywords) }));

function matches(matchers, sources) {
  return [...new Set(matchers.flatMap(matcher => sources.flatMap(source => {
    const match = matcher.exec(source);
    return match ? [match[1] || match[0]] : [];
  })))];
}

function parseReport(report) {
  const labeled = {};
  const narrative = [];
  for (const line of report.split(/\r?\n/)) {
    const pair = /^\s*([^:：]+)[:：]\s*(.*)$/.exec(line);
    const key = pair && fieldByLabel.get(normalized(pair[1].trim()));
    if (!key) narrative.push(line);
    else if (!labeled[key]) labeled[key] = pair[2].trim();
  }
  return { labeled, narrative: narrative.join('\n').normalize('NFC') };
}

function analyze({ summary, description, answers: supplied } = {}) {
  const { labeled, narrative } = parseReport([text(summary), text(description)].join('\n'));
  const answers = Object.fromEntries(keys.map(key => [key, text(supplied?.[key]) || labeled[key] || '']));
  // These are reporter answers, not guesses from symptom keywords or prose.
  answers.completion = optionValue(text(supplied?.completion), COMPLETIONS);
  for (const key of ['workaround', 'inputMethod', 'barrier']) answers[key] = text(supplied?.[key]);
  // Keep the select value valid while preserving explicitly reported unlisted AT.
  const assistive = optionValue(answers.assistive, ASSISTIVE);
  if (answers.assistive && !assistive) {
    answers.assistiveOther ||= answers.assistive;
    answers.assistive = 'Other';
  } else {
    answers.assistive = assistive;
  }

  const sources = [narrative, answers.symptom.normalize('NFC'), answers.element.normalize('NFC')];
  const ranked = rules.map((rule, order) => {
    const evidence = matches(rule.matchers, sources);
    return { rule, evidence, order, score: Math.max(0, ...evidence.map(phrase => phrase.length)) };
  }).sort((a, b) => b.score - a.score || a.order - b.order);
  const detected = ranked.find(entry => entry.score);
  answers.symptom = optionValue(supplied?.symptom ? text(supplied.symptom) : answers.symptom, SYMPTOMS)
    || optionValue(labeled.symptom || '', SYMPTOMS)
    || detected?.rule.symptoms[0] || '';

  const audience = audienceFor(answers);
  const needed = keys.filter(key => !answers[key]
    && (key !== 'assistiveOther' || answers.assistive === 'Other')
    && (key !== 'assistive' || !audience));
  if (!answers.completion) needed.push('completion');
  if (answers.completion === 'workaround' && !answers.workaround) needed.push('workaround');
  if (!audience) needed.push('inputMethod');
  const matching = ranked.filter(({ rule, score }) => rule.symptoms.includes(answers.symptom) && (score || rule.fallback));
  const evidence = [...new Set(matching.flatMap(entry => entry.evidence))];
  if (!answers.symptom || !answers.action || !matching.length) {
    return {
      answers, needed, candidates: [], severity: 'undetermined', undetermined: true, evidence,
      severityReason: !answers.symptom || !answers.action
        ? 'A symptom and an intended action are needed before suggesting criteria or severity.'
        : 'No rule maps the available evidence to a candidate criterion.',
    };
  }

  const element = answers.element || 'the affected element';
  const render = template => template.replace(/\{element\}/g, () => element);
  const candidates = matching.slice(0, 3).map(({ rule }) => {
    const { id, name, level, url } = criteria.get(rule.id);
    return { id, name, level, url, why: rule.why, fix: render(rule.fix), verify: render(rule.verify) };
  });
  // WCAG candidates can remain useful while the effect on the task is unknown.
  const completion = completionRows.find(row => row.value === answers.completion);
  const missingReason = !completion ? 'Answer whether the person can still complete the task.'
    : needed.includes('workaround') ? 'Describe the workaround or sighted help used to complete the task.'
    : !audience ? 'Identify the assistive technology or input method used.' : '';
  const severity = missingReason ? 'undetermined' : completion.severity;
  return { answers, needed, candidates, severity, severityReason: missingReason || completion.reason,
    undetermined: Boolean(missingReason), evidence };
}

module.exports = { analyze, audienceFor, COMPLETIONS, SYMPTOMS, ASSISTIVE, SEVERITIES, SEVERITY_NOTE };
