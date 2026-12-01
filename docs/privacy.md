# A11y Issue Coach privacy notice

A11y Issue Coach is maintained by Hyongsop Kim, an independent developer. This notice describes the app's handling of data, not Atlassian's own processing of Jira, Forge, or Rovo data.

## What the app reads and writes

When you open the UI Kit panel in the Jira issue view, it reads the current issue's key, ID, summary, and description under your Jira permissions. It uses that report and your answers to suggest accessibility criteria and prepare a preview. The app does not request access to attachments or account profiles. It does not collect passwords, payment details, or advertising or analytics identifiers. Please leave names, health information, and other unnecessary personal details out of reports, interview answers, and previews.

If you choose to use Rovo, its interview runs within Atlassian. A confirmed save stores the answers and an issue ID in Forge Key-Value Storage (KVS), under the issue key for that installation. Manual panel answers are not saved as drafts. The app also uses Forge KVS for a posting reservation or Jira comment ID keyed to the issue, so it can prevent repeat posting. The app does not set automatic expiration for these records.

If you approve and submit the preview, the app posts it to Jira as you and adds two labels. The resulting comment and labels are Jira content, subject to your site's access and retention settings. The app does not send report or interview content to services outside the Atlassian platform or call a separate AI provider.

## Removing data

There is no delete-draft button. To request removal of an issue's stored Rovo draft, ask your Jira administrator to contact the developer with the site and issue key only. Once the installation and authority are verified, the developer can arrange removal of that issue's draft from the installation's Forge KVS. Do not send the interview answers or credentials. Deleting the draft does not remove the Jira comment or labels, reset duplicate protection, or delete any Rovo conversation. Ask your Jira administrator about removing posted content and use Atlassian's controls for conversation history.

Uninstalling is not an immediate purge. Atlassian manages retention and backups for Forge-hosted records; see the [Forge storage data lifecycle](https://developer.atlassian.com/platform/forge/storage-reference/hosted-storage-data-lifecycle/).

Privacy contact: [Email the developer](mailto:khsruru@gmail.com).
