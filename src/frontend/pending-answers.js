function stageAnswer(pending, applied, key, value) {
  if (value === (applied[key] ?? '')) delete pending[key];
  else pending[key] = value;
}

function hasPendingAnswers(pending) {
  return Object.keys(pending).length > 0;
}

module.exports = { stageAnswer, hasPendingAnswers };
