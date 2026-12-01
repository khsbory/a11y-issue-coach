const test = require('node:test');
const assert = require('node:assert/strict');
const { reconcile, updateStatus } = require('../src/frontend/panel-state');

test('every unchanged check changes the status text and reports retained choices',()=>{
  const review={criterion:'4.1.2',severity:1,approved:true,cleared:[]};
  const first=updateStatus(review,true,'Suggestions updated.');
  assert.equal(first,'Suggestions checked. No changes; your 3 choices are kept.');
  const second=updateStatus(review,true,first);
  assert.equal(second,'Suggestions rechecked. No changes; your 3 choices are kept.');
  assert.equal(updateStatus(review,true,second),first);
  assert.equal(updateStatus({criterion:'',severity:0,approved:false,cleared:[]},true,''),'Suggestions checked. No changes.');
});

test('changed suggestions report only actual clearances and still change on repeat',()=>{
  const review={criterion:'',severity:1,approved:false,cleared:['WCAG criterion','posting approval']};
  const first=updateStatus(review,false,'');
  assert.equal(first,'Suggestions updated. Review again: WCAG criterion, posting approval cleared.');
  assert.equal(updateStatus(review,false,first),'Suggestions refreshed. Review again: WCAG criterion, posting approval cleared.');
});
const crit = {id:'4.1.2',why:'name',fix:'fix'};
const analysis = {candidates:[crit],severity:1,severityReason:'blocked',undetermined:false};
const preview = {problem:'p',fix:'f',environment:[['OS','Mac']]};
const old = {criterion:crit.id,severity:1,approved:true};
test('identical review keeps criterion, severity and approval',()=>{
  assert.deepEqual(reconcile(old,analysis,analysis,preview,preview),{...old,cleared:[]});
});
test('environment changes invalidate approval only',()=>{
  assert.deepEqual(reconcile(old,analysis,analysis,preview,{...preview,environment:[['OS','Windows']]}),{...old,approved:false,cleared:['posting approval']});
});
test('changed selected criterion clears it but not independent severity',()=>{
  assert.deepEqual(reconcile(old,analysis,{...analysis,candidates:[{...crit,fix:'different'}]},preview,preview),{criterion:'',severity:1,approved:false,cleared:['WCAG criterion','posting approval']});
});
test('changed severity rationale clears severity and approval only',()=>{
  assert.deepEqual(reconcile(old,analysis,{...analysis,severityReason:'different'},preview,preview),{criterion:crit.id,severity:0,approved:false,cleared:['severity','posting approval']});
});
