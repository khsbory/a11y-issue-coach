const {test}=require('node:test');
const assert=require('node:assert/strict');
const {rovoAvailable,readRovoDraft}=require('../src/frontend/availability');
test('Rovo disabled and failures leave manual panel independent',async()=>{
 for(const rovo of [{isEnabled:async()=>false},{isEnabled:async()=>{throw Error('unavailable');}},{}]) assert.equal(await rovoAvailable(rovo),false);
 assert.equal(await readRovoDraft(false,async()=>assert.fail('no draft call'),'ABC-1'),null);
});
test('requires a positive availability and matching draft issue',async()=>{
 assert.equal(await rovoAvailable({isEnabled:async()=>true}),true);
 assert.equal(await readRovoDraft(true,async()=>({issue:'ABC-2',draft:{answers:{action:'save'}}}),'ABC-1'),null);
 assert.deepEqual(await readRovoDraft(true,async()=>({issue:'ABC-1',draft:{answers:{action:'save'}}}),'ABC-1'),{action:'save'});
});
