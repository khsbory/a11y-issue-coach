async function rovoAvailable(rovo) {
  try { return (await rovo?.isEnabled()) === true; } catch { return false; }
}
async function readRovoDraft(enabled, invoke, issue) {
  if (!enabled) return null;
  const result = await invoke('loadDraft', {});
  if (result?.error) throw new Error(result.error);
  return result?.issue === issue ? result.draft?.answers ?? null : null;
}
module.exports = { rovoAvailable, readRovoDraft };
