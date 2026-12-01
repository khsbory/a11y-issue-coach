const {test}=require('node:test');
const assert=require('node:assert/strict');
const {makePreview}=require('../src/frontend/preview');
const {analyze}=require('../src/engine');
const input={summary:'The save icon button has no accessible name',answers:{symptom:'unclear-name',action:'save the form',element:'the Save icon button',assistive:'VoiceOver (macOS)',completion:'workaround',workaround:'asking a sighted colleague to identify the button',barrier:"has no accessible name, so the screen reader announces only 'button'"}};
const analysis=analyze(input);
test('preview waits for both human choices',()=>{
 const id=analysis.candidates[0].id;
 assert.equal(makePreview(analysis,id,null),null);
 assert.equal(makePreview(analysis,'not-suggested',1),null);
});
test('the Problem separates the completion claim, observed cause, and task impact',()=>{
 const p=makePreview(analysis,analysis.candidates[0].id,1);
 assert.equal(p.problem,[
  'VoiceOver (macOS) users can save the form only by asking a sighted colleague to identify the button.',
  "This is because the Save icon button has no accessible name, so the screen reader announces only 'button'.",
  'Impact if not fixed: Without a fix, VoiceOver (macOS) users must keep asking a sighted colleague to identify the button each time they need to save the form.',
 ].join('\n'));
 assert.match(p.fix,/name/i);
 assert.ok(p.verify);
});
test('confirmed severity can override the suggestion without rewriting the facts or suggestion reason',()=>{
 const p=makePreview(analysis,analysis.candidates[0].id,1);
 assert.equal(p.severity.value,1);
 assert.equal(analysis.severity,2);
 assert.equal(p.severityReason,analysis.severityReason);
 assert.match(p.problem,/can save the form only by/);
});
test('an undetermined completion answer cannot produce a preview even with a WCAG candidate and severity selection',()=>{
 const unknown=analyze({...input,answers:{...input.answers,completion:'unsure'}});
 assert.equal(makePreview(unknown,analysis.candidates[0].id,1),null);
});
test('a WCAG match is not a confirmed cause when no barrier details were supplied',()=>{
 const withoutCause=analyze({...input,answers:{...input.answers,barrier:''}});
 const p=makePreview(withoutCause,withoutCause.candidates[0].id,2);
 assert.equal(p.problem.split('\n')[1],'The Save icon button has no clear accessible name.');
});
test('a missing cause uses the reported symptom, not a placeholder or a guessed technical explanation',()=>{
 const result=analyze({...input,answers:{...input.answers,symptom:'not-announced',completion:'blocked',element:'Save icon button',barrier:''}});
 const p=makePreview(result,result.candidates[0].id,1);
 assert.deepEqual(p.problem.split('\n'),[
  'VoiceOver (macOS) users cannot save the form.',
  'The screen reader does not announce the Save icon button.',
  'Impact if not fixed: Without a fix, VoiceOver (macOS) users cannot save the form on their own; they must ask for help or give up.',
 ]);
});
