const { asUser, route } = require('@forge/api');
const { kvs } = require('@forge/kvs');
const { makeResolver } = require('@forge/resolver');
const { analyze, SEVERITIES } = require('../engine');
const { createResolvers } = require('./jira');
const { createRovoHandlers } = require('./rovo');

const dependencies = {
  requestJira: (path, options) => asUser().requestJira(path, options),
  route,
  store: kvs,
  analyze,
  severities: SEVERITIES,
};
const rovo = createRovoHandlers({ ...dependencies, log: message => console.info(message) });
const jira = createResolvers(dependencies);
const { createPanel } = require('./panel');
exports.handler = makeResolver({ ...jira, loadDraft: rovo.loadDraft, panelState: createPanel(jira.loadReport) });
exports.analyzeIssue = rovo.analyzeIssue;
exports.saveDraft = rovo.saveDraft;
