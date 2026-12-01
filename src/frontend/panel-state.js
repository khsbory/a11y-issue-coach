const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
function reconcile(review, before, after, oldPreview, newPreview) {
  const {criterion,severity,approved}=review;
  const cleared=[];
  const c=criterion && !after.undetermined && after.candidates.some(x=>x.id===criterion && same(x,before.candidates.find(y=>y.id===criterion))) ? criterion : '';
  const s=severity && !after.undetermined && before.severity===after.severity && before.severityReason===after.severityReason ? severity : 0;
  if(criterion&&!c)cleared.push('WCAG criterion');
  if(severity&&!s)cleared.push('severity');
  const a=Boolean(approved&&c&&s&&oldPreview&&newPreview&&same(oldPreview,newPreview));
  if(approved&&!a)cleared.push('posting approval');
  return {criterion:c,severity:s,approved:a,cleared};
}
function updateStatus(review, unchanged, previous) {
  const kept=[review.criterion,review.severity,review.approved].filter(Boolean).length;
  const detail=review.cleared.length
    ? ` Review again: ${review.cleared.join(', ')} cleared.`
    : unchanged ? (kept ? ` No changes; your ${kept} ${kept===1?'choice is':'choices are'} kept.` : ' No changes.') : '';
  const [first,repeat]=unchanged ? ['Suggestions checked.','Suggestions rechecked.'] : ['Suggestions updated.','Suggestions refreshed.'];
  // Change the text in the existing live region even for consecutive identical results.
  return (previous===first+detail ? repeat : first)+detail;
}
module.exports={reconcile,updateStatus};
