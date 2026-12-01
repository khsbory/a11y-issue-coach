const {analyze,SYMPTOMS,COMPLETIONS,ASSISTIVE,SEVERITIES,SEVERITY_NOTE}=require('../engine');
const {makePreview}=require('../frontend/preview');
function createPanel(loadReport) {
  return async request => {
    const report=await loadReport(request);
    if(report.error)return report;
    const payload=request.payload ?? {};
    const defaults=analyze(report).answers;
    const answers=Object.fromEntries(Object.keys(defaults).filter(k=>typeof payload.answers?.[k]==='string').map(k=>[k,payload.answers[k].slice(0,500)]));
    const analysis=analyze({...report,answers});
    const preview=makePreview(analysis,payload.criterion,Number(payload.severity));
    return {report,analysis,preview,options:{symptom:SYMPTOMS,completion:COMPLETIONS,assistive:ASSISTIVE,severity:SEVERITIES},note:SEVERITY_NOTE};
  };
}
module.exports={createPanel};
