const {test}=require('node:test');
const assert=require('node:assert/strict');
const {stageAnswer,hasPendingAnswers}=require('../src/frontend/pending-answers');

test('staging text is separate from applied answers and reverting clears the pending change',()=>{
 const applied={action:'save',element:'button'};
 const pending={};
 stageAnswer(pending,applied,'action','');
 stageAnswer(pending,applied,'element','icon');
 assert.deepEqual(applied,{action:'save',element:'button'});
 assert.deepEqual(pending,{action:'',element:'icon'});
 assert.equal(hasPendingAnswers(pending),true);
 stageAnswer(pending,applied,'action','save');
 stageAnswer(pending,applied,'element','button');
 assert.equal(hasPendingAnswers(pending),false);
});
