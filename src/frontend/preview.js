const { SEVERITIES, audienceFor } = require('../engine');

const outcomes = {
  blocked: (audience, action) => [
    `cannot ${action}.`, `${audience} cannot ${action} on their own; they must ask for help or give up.`,
  ],
  workaround: (audience, action, workaround) => [
    `can ${action} only by ${workaround}.`,
    `${audience} must keep ${workaround} each time they need to ${action}.`,
  ],
  minor: (audience, action) => [
    `can ${action}, but with minor inconvenience.`,
    `${audience} face the same inconvenience each time they ${action}.`,
  ],
  improvement: (audience, action) => [
    `can ${action} without a barrier; the change is an improvement only.`,
    `${audience} can already ${action} independently; the change addresses the reported observation.`,
  ],
};

const symptomObservations = {
  'not-announced': target => `The screen reader does not announce ${target}.`,
  'unclear-name': target => `${sentenceSubject(target)} has no clear accessible name.`,
  'cannot-reach': target => `The reported navigation method does not reach ${target}.`,
  'cannot-activate': target => `The reported input method does not activate ${target}.`,
  focus: target => `Focus is lost or moves unexpectedly when interacting with ${target}.`,
  contrast: target => `${sentenceSubject(target)} is hard to see in the reported view.`,
  timing: target => `A time limit or automatic change affects the interaction with ${target}.`,
  other: () => '', // No specific symptom to turn into a factual sentence.
};

const phrase = value => value.trim().replace(/\s+/g, ' ').replace(/[.?!]+$/, '');
const referredElement = value => !value ? 'the affected element' : /^(?:the|a|an|this|that|my|our)\s/i.test(value) ? value : `the ${value}`;
const sentenceSubject = value => value.charAt(0).toUpperCase()+value.slice(1);

function makePreview(analysis, criterionId, severityValue) {
  const criterion = analysis.candidates.find(row => row.id === criterionId);
  const severity = SEVERITIES.find(row => row.value === severityValue);
  if (analysis.undetermined || !criterion || !severity) return null;
  const { symptom, completion, action, workaround, element, barrier, assistive, assistiveOther, inputMethod, os, browser, device } = analysis.answers;
  const technology = assistive === 'Other' ? assistiveOther : assistive === 'Keyboard only' ? 'None' : assistive;
  const method = inputMethod || (assistive === 'Keyboard only' ? 'keyboard input' : '');
  const audience = audienceFor(analysis.answers);
  const [claim, impact] = outcomes[completion](audience, phrase(action), phrase(workaround));
  const target = referredElement(phrase(element));
  // The criterion is only a candidate, so never turn its rationale into a
  // confirmed technical cause. Improvement observations do not imply a block.
  const observed = phrase(barrier);
  const cause = observed
    ? `${completion === 'improvement' ? 'Observation:' : 'This is because'} ${target} ${observed}.`
    : symptomObservations[symptom]?.(target);
  const problem = [`${audience} ${claim}`, cause, `${completion === 'improvement' ? 'Expected benefit' : 'Impact if not fixed'}: ${impact}`].filter(Boolean).join('\n');
  return { problem, fix: criterion.fix, severity, severityReason: analysis.severityReason, criterion, verify: criterion.verify,
    environment: [['Assistive technology', technology], ['Input method', method], ['OS', os], ['Browser/App', browser], ['Device', device]] };
}
module.exports = { makePreview };
