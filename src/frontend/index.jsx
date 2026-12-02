import React, {useEffect,useRef,useState} from 'react';
import ForgeReconciler,{Box,Button,Heading,Label,RadioGroup,SectionMessage,Text,TextArea,Textfield,xcss} from '@forge/react';
import {invoke,rovo,router} from '@forge/bridge';
import {reconcile,updateStatus} from './panel-state';
import {rovoAvailable,readRovoDraft} from './availability';
import {stageAnswer,hasPendingAnswers} from './pending-answers';

const names={action:'What were you trying to do?',element:'Which element?',assistiveOther:'Other assistive technology',os:'OS',browser:'Browser/App',device:'Device',inputMethod:'Input method (if no assistive technology)',workaround:'How did you complete the task? (e.g. asking for sighted help)',barrier:'What did the element do, or what cause did you verify? (e.g. has no accessible name)'};
const approval=[{label:'Not approved',value:'pending'},{label:'I approve this comment and its two labels',value:'approve'}];
const fromEvent=e=>typeof e==='string'?e:e?.target?.value??'';
const twoLines=xcss({minHeight:'3em'});
const fourLines=xcss({minHeight:'6em'});
const rows=[['Assistive technology','assistive'],['Input method','inputMethod'],['OS','os'],['Browser/App','browser'],['Device','device']];
const Line=({children,long=false})=><Box xcss={long?fourLines:twoLines}><Text>{children}</Text></Box>;
function Pick({name,label,options,value,disabled,change}){
 // Forge prefixes Heading/Label IDs but passes RadioGroup's aria-labelledby
 // through unchanged. Use a navigable heading rather than a broken IDREF.
 return <><Heading as="h3">{label}</Heading><RadioGroup name={`a11y-${name}`} options={options} value={value??''} isDisabled={disabled} onChange={e=>change(fromEvent(e))}/></>;
}
const emptyReview={criterion:'',severity:0,approved:false};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
async function request(answers,review){
 const data=await invoke('panelState',{answers,criterion:review?.criterion,severity:review?.severity});
 if(!data?.analysis)throw new Error(data?.error||'Could not load the current issue.');
 return data;
}
function App(){
 const [data,setData]=useState(null);
 const [review,setReview]=useState(emptyReview);
 const [radios,setRadios]=useState({});
 const [status,setStatus]=useState('Loading the current issue…');
 const [enabled,setEnabled]=useState(false);
 const [draftNote,setDraftNote]=useState('');
 const [busy,setBusy]=useState(false);
 const [locked,setLocked]=useState(false);
 const [postedId,setPostedId]=useState(null);
 const [loadError,setLoadError]=useState('');
 const [revision,setRevision]=useState(0);
 const [previewRevision,setPreviewRevision]=useState(0);
 const working=useRef(false);
 const pending=useRef({});
 const edits=useRef({});
 const reviewedEdits=useRef(null);
 const approvalEdited=useRef(false);
 useEffect(()=>{
   let active=true;
   request().then(next=>{
     if(!active)return;
     const id=next.report.priorCommentId;
     setData(next);setPostedId(id??null);setLocked(Boolean(id));
     setStatus(id?`Comment already added. Comment ID: ${id}. No duplicate will be posted.`:'Review and approve before posting.');
   },error=>{if(active){setLoadError(error.message);setStatus(error.message);}});
   rovoAvailable(rovo).then(flag=>{if(active)setEnabled(flag);});
   return ()=>{active=false;};
 },[]);
 const begin=()=>{working.current=true;setBusy(true);};
 const end=()=>{working.current=false;setBusy(false);};
 if(!data)return <><Line long>{status}</Line><Heading as="h2">Original report</Heading>{loadError&&<SectionMessage appearance="error" title="Report unavailable"/>}</>;
 const {report,analysis:result,options,note}=data;
 const preview=review.criterion&&review.severity?data.preview:null;
 const answers=result.answers;
 const frozen=busy||locked;
 const selected=key=>radios[key]??answers[key];
 const stage=(key,value)=>{if(!working.current&&!locked)stageAnswer(pending.current,answers,key,value);};
 const update=(key,value)=>{if(working.current||locked)return;stage(key,value);setRadios(old=>({...old,[key]:value}));};
 const slots=Array.from({length:3},(_,i)=>result.undetermined?null:result.candidates[i]);
 const candidates=slots.map((c,i)=>({value:c?.id??`empty-${i}`,label:c?.id??`Slot ${i+1}: no candidate`,isDisabled:!c}));
 const severities=options.severity.map(x=>({...x,value:String(x.value)}));
 const previewText=()=>({problem:edits.current.problem??preview?.problem??'',fix:edits.current.fix??preview?.fix??''});
 const ready=Boolean(preview);
 const canPost=!frozen&&ready&&review.approved;
 function acceptPrior(next){
   const id=next.report.priorCommentId;
   if(!id)return false;
   setLocked(true);setPostedId(id);setReview(emptyReview);
   setStatus(`Comment already added. Comment ID: ${id}. No duplicate will be posted.`);
   return true;
 }
 async function refresh(fromDraft=false){
   if(locked||working.current)return;
   begin();
   try{
     let draft;
     if(fromDraft){
       draft=await readRovoDraft(enabled,invoke,report.issue);
       if(!draft){setStatus('No Rovo draft for this issue.');return;}
     }
     const staged=pending.current;
     const next=await request({...answers,...draft,...staged},review);
     if(acceptPrior(next))return;
     const nextReview=reconcile(review,result,next.analysis,preview,next.preview);
     if(approvalEdited.current&&!nextReview.cleared.includes('posting approval'))nextReview.cleared.push('posting approval');
     approvalEdited.current=false;
     const unchanged=!nextReview.cleared.length&&same(result,next.analysis);
     const keepEdits=preview&&nextReview.criterion&&nextReview.severity&&next.preview&&preview.problem===next.preview.problem&&preview.fix===next.preview.fix;
     if(!keepEdits){edits.current={};setPreviewRevision(v=>v+1);}
     pending.current={};setRadios({});
     if(draft||hasPendingAnswers(staged))setRevision(v=>v+1);
     setReview(nextReview);setData(next);
     if(fromDraft){
       setDraftNote('Draft from Rovo — review before use');
       setStatus('Draft from Rovo — review before use.'+(nextReview.cleared.length?` Review again: ${nextReview.cleared.join(', ')} cleared.`:''));
     }else setStatus(previous=>updateStatus(nextReview,unchanged,previous));
   }catch(error){setStatus(error.message||'Could not update suggestions.');}
   finally{end();}
 }
 async function choose(key,value){
   if(locked||working.current||review[key]===value)return;
   const nextReview={...review,[key]:value,approved:false};
   if(!nextReview.criterion||!nextReview.severity){setReview(nextReview);return;}
   begin();
   try{
     const next=await request(answers,nextReview);
     if(acceptPrior(next))return;
     if(!next.preview){setStatus('Preview unavailable. Update suggestions and try again.');return;}
     if(!preview||preview.problem!==next.preview.problem||preview.fix!==next.preview.fix){edits.current={};setPreviewRevision(v=>v+1);}
     setData(next);setReview(nextReview);
   }catch(error){setStatus(error.message||'Could not prepare preview.');}
   finally{end();}
 }
 function approve(value){
   if(frozen||working.current||!ready)return;
   const text=previewText();
   if(value==='approve'&&(hasPendingAnswers(pending.current)||!text.problem.trim()||!text.fix.trim())){
     setStatus(hasPendingAnswers(pending.current)?'Select Update suggestions before approving your changed answers.':'Enter both Problem and Fix before approving.');
     return;
   }
   reviewedEdits.current=value==='approve'?text:null;
   approvalEdited.current=false;
   setReview(old=>({...old,approved:value==='approve'}));
 }
 const needed=(key,disabled=false)=><Text>{disabled?'Not applicable':result.needed.includes(key)?'Needed':'\u00a0'}</Text>;
 const field=(key,disabled=false)=><React.Fragment key={`${key}-${revision}`}>
   <Label labelFor={`m1-${key}`}>{names[key]}</Label>
   <Textfield id={`m1-${key}`} name={key} defaultValue={answers[key]??''} isDisabled={frozen||disabled} maxLength={500} onChange={e=>stage(key,fromEvent(e))} onBlur={e=>stage(key,fromEvent(e))}/>
   {needed(key,disabled)}
 </React.Fragment>;
 function stageEdit(key,value){
   if(frozen||working.current||previewText()[key]===value)return;
   edits.current[key]=value;
   if(review.approved){
     approvalEdited.current=true;reviewedEdits.current=null;
     setReview(old=>({...old,approved:false}));
   }
 }
 const edit=(key,label)=><>
   <Label labelFor={`m1-${key}`}>{label}</Label>
   <TextArea key={`${key}-${previewRevision}`} id={`m1-${key}`} name={key} defaultValue={previewText()[key]} isDisabled={frozen||!preview} resize="none" minimumRows={4} maxLength={8000} onChange={e=>stageEdit(key,fromEvent(e))} onBlur={e=>stageEdit(key,fromEvent(e))}/>
 </>;
 async function submit(){
   if(!canPost||working.current)return;
   const text=previewText();
   if(hasPendingAnswers(pending.current)||!same(text,reviewedEdits.current)){
     setReview(old=>({...old,approved:false}));
     setStatus(hasPendingAnswers(pending.current)?'Select Update suggestions before posting your changed answers.':'Review and approve the edited comment before posting.');
     return;
   }
   begin();
   try{
     const receipt=await invoke('addComment',{answers,criteriaIds:[review.criterion],severity:review.severity,...text,confirmed:true});
     if(receipt.commentId)setPostedId(receipt.commentId);
     if(receipt.ok||receipt.duplicate||receipt.commentId||receipt.verification?.postStatus===null)setLocked(true);
     setStatus(receipt.ok?`Comment ${receipt.commentId} added.`:receipt.error||'Could not verify posting. Check Jira before retrying.');
   }catch{setLocked(true);setStatus('Posting result unknown. Check Jira before taking further action. Do not repost.');}
   finally{setReview(old=>({...old,approved:false}));end();}
 }
 return <>
   <Line long>{status}</Line>
   <Heading as="h2">Original report</Heading>
   <Text>{`${report.issue}: ${report.summary}`}</Text>
   {report.description?report.description.split(/\r?\n/).map((line,i)=>line&&<Text key={i}>{line}</Text>):<Text>No description provided.</Text>}
   <Heading as="h2">Missing information</Heading>
   {enabled&&<>
     <Button isDisabled={frozen} onClick={async()=>{try{await rovo.open({type:'forge',agentName:'A11y Issue Coach',agentKey:'a11y-coach-agent'});}catch{setStatus('Could not open Rovo. Continue with the manual form.');}}}>Ask Rovo to interview the reporter</Button>
     <Button isDisabled={frozen} onClick={()=>refresh(true)}>Refresh Rovo draft</Button>
     <Line>{draftNote||'Only a person can confirm and post.'}</Line>
   </>}
   <Pick name="symptom" label="Symptom" options={options.symptom} value={selected('symptom')} disabled={frozen} change={v=>update('symptom',v)}/>
   {needed('symptom')}{field('action')}{field('element')}
   <Pick name="completion" label="Can the person still complete the task?" options={options.completion} value={selected('completion')} disabled={frozen} change={v=>update('completion',v)}/>
   {needed('completion')}{field('workaround',selected('completion')!=='workaround')}{field('barrier')}
   <Pick name="assistive" label="Assistive technology" options={options.assistive} value={selected('assistive')} disabled={frozen} change={v=>update('assistive',v)}/>
   {needed('assistive')}{field('assistiveOther',selected('assistive')!=='Other')}{field('inputMethod')}{field('os')}{field('browser')}{field('device')}
   <Button isDisabled={frozen} onClick={()=>refresh()}>Update suggestions</Button>
   <Heading as="h2">Suggested criteria</Heading>
   <Line>{result.undetermined?`Undetermined. ${result.severityReason}`:`Suggested severity: ${options.severity.find(x=>x.value===result.severity)?.label}. ${result.severityReason}`}</Line>
   {slots.map((c,i)=><Box key={i}><Line>{c?`${c.id} ${c.name} (${c.level})`:`Candidate ${i+1}: none`}</Line><Line long>{c?.why??'\u00a0'}</Line></Box>)}
   <Line>{result.evidence.length?`Matched report words: ${result.evidence.join(', ')}`:'No report keywords matched.'}</Line>
   <Text>{note}</Text>
   <Pick name="criterion" label="Confirm a WCAG criterion" options={candidates} value={review.criterion} disabled={frozen||result.undetermined} change={v=>choose('criterion',v)}/>
   <Pick name="severity" label="Confirm severity" options={severities} value={review.severity?String(review.severity):''} disabled={frozen||result.undetermined} change={v=>choose('severity',Number(v))}/>
   <Heading as="h2">Preview</Heading>
   <Line>{preview?'Review, edit, and approve the comment before posting.':'Confirm a suggested criterion and severity to complete the preview.'}</Line>
   {edit('problem','Problem (for planners)')}
   {edit('fix','Fix (for developers and AI coding tools)')}
   <Heading as="h3">Severity</Heading><Text>{preview?.severity.label??'Not confirmed'}</Text>
   <Line>{preview?`Suggestion rationale: ${preview.severityReason}`:'\u00a0'}</Line>
   <Heading as="h3">WCAG</Heading><Line>{preview?`${preview.criterion.id} ${preview.criterion.name} (${preview.criterion.level})`:'Not confirmed'}</Line>
   <Heading as="h3">Environment</Heading>
   {rows.map(([label,key],i)=><Line key={key}>{`${label}: ${preview?.environment[i]?.[1]||'—'}`}</Line>)}
   <Heading as="h3">How to verify</Heading><Line long>{preview?.verify??'Not confirmed'}</Line>
   {postedId?<><Heading as="h3">Posting confirmation</Heading><Text>{`Posted with approval (comment ${postedId}).`}</Text></>:<Pick name="approval" label="Posting confirmation" options={approval} value={review.approved?'approve':'pending'} disabled={frozen||!ready} change={approve}/>}
   <Button appearance="primary" isDisabled={!canPost} onClick={submit}>Add comment</Button>
   {postedId&&<Button onClick={()=>router.navigate(`/browse/${report.issue}?focusedCommentId=${postedId}#comment-${postedId}`)}>Open comment</Button>}
 </>;
}
ForgeReconciler.render(<App/>);
