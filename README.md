# A11y Issue Coach

A11y Issue Coach is a Jira Cloud issue panel for turning a short accessibility report into a ticket that a planner can understand and a developer can test. The panel keeps the original report alongside follow-up questions, suggested WCAG 2.2 criteria, and an editable preview. A reviewer checks what actually happened and decides what to post.

## What it does

- A deterministic rules engine matches report evidence to WCAG candidates. It includes a catalog of 55 WCAG 2.2 A/AA criteria; it does not automatically detect or certify conformance. When facts are missing, it asks for them rather than guessing the impact.
- The reviewer selects a criterion and a severity, edits the Problem and Fix if needed, then explicitly approves the preview. Severity reflects task impact on a consultant's four-level scale, not WCAG conformance levels.
- The app posts one structured Jira comment as the signed-in user and adds `a11y` and `a11y-sev-N` without replacing existing labels. A duplicate guard prevents a second app comment on the same issue. The app does not rewrite the summary, description, or priority.
- An optional Rovo interview saves the reporter's answers as an editable draft for that issue. Rovo cannot confirm the preview or post a comment. The manual workflow works without Rovo.

## How it fits together

```text
Jira issue (summary and description)
  -> Forge resolver (reads as the signed-in user)
  -> rules engine -> candidates, evidence, and questions
  -> Forge UI Kit panel in the Jira issue view -> reviewer selection and approval
  -> Forge resolver -> Jira comment and label additions
                     -> Forge KVS duplicate guard

Optional Rovo interview -> Forge KVS issue draft -> same issue panel
```

## Install and develop

For an existing distribution, follow the [judge testing guide](TESTING.md). You need a Jira Cloud site and an authorized administrator to install the app. Use a sandbox issue to try posting.

For local development, use Node.js 24 and npm. Run from the directory containing `manifest.yml`:

```sh
npm ci
npm test
npm run lint
npm run build:panel

```

The source manifest contains a placeholder Forge app ID. To deploy your own copy, [set up the Forge CLI](https://developer.atlassian.com/platform/forge/set-up-forge/), register your own Forge app, replace the placeholder with your registered app ID, and use a development site you are authorized to administer:

```sh
forge lint
forge deploy -e development --non-interactive
forge install -e development --site YOUR_APPROVED_JIRA_SITE --product jira --non-interactive
```

`npm test` runs the rules, golden tickets, preview, and resolver tests without a Jira site. See [five generated Problem and Fix examples](docs/examples.md) and the [agent guide for implementing a fix](skill/SKILL.md).

## Data handling

The app does not send issue or interview content outside Atlassian or call an external AI API. It stores optional Rovo drafts and minimal duplicate-prevention metadata in Forge KVS. Manual form edits are not saved as drafts. Jira receives a comment and label additions only after a reviewer approves and submits them. See the [privacy notice](https://github.com/khsbory/a11y-issue-coach/blob/main/docs/privacy.md).

## Accessibility self-test

The panel puts the result status above **Original report**. Separate level-three headings introduce the radio-option sets, including the two choices for posting approval. Text input is applied when the reviewer selects **Update suggestions**.

In the 3.15.0 test with VoiceOver on macOS and Safari 27.0.1, the panel was reachable after all 10 reloads. Typing and tabbing out of five fields produced no full-panel rereads. Each tested update and the posting action still reread the panel once, but the result came first. The test posted one Jira comment (`84915`) and verified that reloading blocked a second post.

See [why we returned to UI Kit](docs/build-story.md).

## License

Published under the [MIT License](LICENSE).

Built with AI coding agents.
