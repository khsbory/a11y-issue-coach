# Testing A11y Issue Coach in Jira

## Install and prepare

[Install A11y Issue Coach on Jira](https://developer.atlassian.com/console/install/babc2908-c8c6-4817-b018-d4603d29d5a8?signature=AYABeAJSjNS2bTcEFLKciFx5fyAAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucB4FSnYWKJ%2Bok4CTmsu4O5zgAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDLtw43YgOdsNmHSfwQIBEIA7dHlCMXN5gqTzAXyNlSSagqAT2zkM7k3Ej04XVG6fB4eeUk8aANAdNwpagVGOPSBTmo52q9jiV8ZOfjIAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgHmoSh2rxq8QF2SOXlP6%2B8wAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMJ%2F%2FjUIdqH65%2Fo2sIAgEQgDvXMT%2BkXtvL38I5z91t4TTMEPdXD6iJ%2BI8p%2BNzZCfbAPRypUW7gKzPiL5TKBms90%2FFzefudNKJr93%2FekgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAb7sRACjzTM7%2Ba1%2B8g2zjjoAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxRY6I8YF0jUIw%2F4uECARCAO6PoqmkllPVlHz%2FeIXqCzmSQpgbi6o6K%2FiCP6VfEHV9TctEcoXPjNyPOu3e8a6ypENX%2Bs73o0Hcrp5LjAgAAAAAMAAAQAAAAAAAAAAAAAAAAAGPcPDlKY5sVYjRYMD%2F5r8n%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADLEYYVTVem2DqEhhPX7C1m1Ut4JYjYuAzikcM2gItT%2FxwkIKyfniLVAgxoRRipw89dDOi16eRITui9AZQK52UHuljw%3D&product=jira)

See the [privacy notice](https://github.com/khsbory/a11y-issue-coach/blob/main/docs/privacy.md).

Ask an authorized Jira Cloud administrator to use the installation link and select the test site. For the walkthrough, use an account that can browse and create issues in the project, add comments, and edit issues to add labels. Issue security can restrict access even if the project grants these permissions. The app asks for `read:jira-work`, `write:jira-work`, and `storage:app`; it uses your Jira permissions when reading or writing issues.

Create three new test issues using the summaries and descriptions below. Use synthetic data. If possible, give the first issue a pre-existing label such as `judge-test` so you can check that posting preserves it. Open each issue and look for **A11y Issue Coach** in the main issue view. If its heading is visible but the panel is collapsed, expand it using the panel control. If it is not listed in the issue body, open **View app actions** in the issue toolbar and select **A11y Issue Coach**. If the entry is absent, verify the app is installed for Jira on this site, then reload the issue.

## Three reports to try

### 1. Korean: a save button is not announced

- Summary: `버튼이 안 읽혀요`. Leave the description empty.
- Before adding answers: the original report stays visible, the panel asks for missing facts, the result is undetermined, and **Add comment** is disabled.
- Enter `save the form` as the task and `Save icon button` as the element. Choose the symptom that the control is not announced, select `VoiceOver (macOS)`, and answer `No, not at all` for task completion. Use **Update suggestions**.
- Expect WCAG `4.1.2` and suggested severity `1`. After you select them, the preview should say that VoiceOver (macOS) users cannot save the form and that the screen reader does not announce the Save icon button. The impact should describe the loss of independent completion.

### 2. English: a button does not respond to a keyboard

- Summary: `Cannot activate the button with the keyboard`. Description: `I can complete the task with a workaround.`
- Enter `send the message` and `Send button`. Choose the symptom that the element cannot be activated and select `Keyboard only`. Choose the completion answer for a workaround and enter `using a mouse` as the workaround. If the panel asks for input method, enter `keyboard input`, meaning the method used when encountering the barrier. Use **Update suggestions**.
- Expect WCAG `2.1.1` and suggested severity `2`. The preview should say that keyboard-only users can send the message only by using a mouse. The suggested fix should use native keyboard activation.

### 3. English: account-balance text has low contrast

- Summary: `Low contrast on the account balance`. Leave the description empty.
- Enter `read the account balance` and `account balance`. Choose low contrast, `Screen magnifier`, and `Yes, with minor inconvenience`. Use **Update suggestions**.
- Expect `1.4.3` and `1.4.11` as candidates and suggested severity `3`. Select `1.4.3` for this text example. The preview should describe inconvenience rather than an inability to read the balance, and the Fix should ask for a measured text contrast ratio. The app does not measure the affected interface itself.

## Complete the first issue using only a keyboard

1. Use Tab and Shift+Tab to move through the panel. Use arrow keys within a radio group and Space to select a focused option. Activate **Update suggestions** with Enter or Space. Check the evidence and severity reason. Supply facts you know; do not guess at missing environment details.
2. Select the WCAG criterion and the severity, then review the editable **Problem** and **Fix** and the **How to verify** steps. Under **Posting confirmation**, select **I approve this comment and its two labels**. Use **Update suggestions** again without changing answers and check that the criterion, severity, and approval remain selected.
3. Activate **Add comment** once. Expect `Comment <ID> added.` at the top and an **Open comment** button. Check the issue for one comment under your account, the `a11y` and `a11y-sev-1` labels, and preservation of the original summary, description, priority, and any existing label. The comment has Problem, Fix, Severity, WCAG, Environment, and How to verify sections.
4. Reload the issue and reopen the panel. Expect `Comment already added. Comment ID: <ID>. No duplicate will be posted.` and a disabled posting control. If the original posting attempt instead produced an uncertain result, inspect the existing Jira comments before taking any further action. Do not repost to see whether the first attempt worked.

## Try the optional Rovo interview

On a Rovo-enabled site, use **Ask Rovo to interview the reporter** on a fresh test issue. Give the same synthetic facts as in one of the examples. Review and confirm the draft-saving action in the chat, then return to the panel and choose **Refresh Rovo draft**. Expect `Draft from Rovo — review before use` and the draft values on that issue only. Open a different issue that has no saved draft and check that none of those answers appear. The Rovo action should not create a comment or labels.

On a site without Rovo, the interview and refresh controls are hidden. Enter the same facts directly in the panel and complete the manual workflow above.

## Known limitations

- In the VoiceOver test with Safari 27.0.1 on macOS (development 3.15.0, the UI Kit baseline later shipped in production 2.3.0 and retained in 2.4.0), Jira reread the full UI Kit panel once after each **Update suggestions** and after posting. The result was the first sentence each time, followed by the rest of the panel.
- That screen-reader test did not cover NVDA, JAWS, or Windows, or subsequent production changes. The public link was tested by reinstalling on a test site, not by a first install in an unrelated organization.
- Question and confirmation titles are separate level-three headings. They can be reached by heading navigation, but VoiceOver did not announce them as radio-group names. Before posting, **Posting confirmation** has two radio options: **Not approved** and **I approve this comment and its two labels**. Current production replaces the options after posting with `Posted with approval (comment <ID>).`
- A candidate is a suggestion backed by reported evidence. It is not a conformance finding. Severity is a consultant's task-impact scale: 1 critical, 2 moderate, 3 minor, 4 advisory. WCAG A/AA/AAA levels do not assign those severities.
