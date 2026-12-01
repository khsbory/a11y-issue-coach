# Golden ticket examples

These synthetic fixtures contain no customer issues. The UI Kit panel uses the same server-side analysis and preview logic shown here. The Problem and Fix below are unedited output from `analyze(input)` and `makePreview(...)`, using each fixture’s first expected candidate and expected severity as the reviewer choices. These examples were not posted to Jira.

## 02-ko-icon-name

Fixture: [`02-ko-icon-name.json`](../test/golden/02-ko-icon-name.json). Preview choice: WCAG 4.1.2; severity 2.

### Input

```json
{
  "summary": "버튼이 안 읽혀요",
  "description": "",
  "answers": {
    "action": "save the form",
    "element": "the save icon button",
    "assistive": "NVDA",
    "completion": "workaround",
    "barrier": "is not announced",
    "workaround": "opening the File menu"
  }
}
```

### Problem

```text
NVDA users can save the form only by opening the File menu.
This is because the save icon button is not announced.
Impact if not fixed: Without a fix, NVDA users must keep opening the File menu each time they need to save the form.
```

### Fix

```text
For a control such as the save icon button, use native semantics and give it a meaningful accessible name: prefer visible text or aria-labelledby, and use aria-label for an icon-only button without visible text. Keep exposed states in sync if applicable.
```

## 06-en-activation

Fixture: [`06-en-activation.json`](../test/golden/06-en-activation.json). Preview choice: WCAG 2.1.1; severity 2.

### Input

```json
{
  "summary": "Cannot activate the button with the keyboard",
  "description": "I can complete the task with a workaround.",
  "answers": {
    "action": "send the message",
    "element": "the Send button",
    "assistive": "Keyboard only",
    "completion": "workaround",
    "barrier": "does not respond to keyboard activation",
    "workaround": "using a mouse"
  }
}
```

### Problem

```text
Keyboard-only users can send the message only by using a mouse.
This is because the Send button does not respond to keyboard activation.
Impact if not fixed: Without a fix, Keyboard-only users must keep using a mouse each time they need to send the message.
```

### Fix

```text
Use an appropriate native control for the Send button; keep it in the tab sequence and use native keyboard activation, not a pointer-only handler.
```

## 07-en-trap

Fixture: [`07-en-trap.json`](../test/golden/07-en-trap.json). Preview choice: WCAG 2.1.2; severity 1.

### Input

```json
{
  "summary": "Keyboard trap in the dialog",
  "description": "I cannot complete the task.",
  "answers": {
    "action": "finish checkout",
    "element": "the shipping dialog",
    "assistive": "Keyboard only",
    "completion": "blocked",
    "barrier": "traps keyboard focus"
  }
}
```

### Problem

```text
Keyboard-only users cannot finish checkout.
This is because the shipping dialog traps keyboard focus.
Impact if not fixed: Without a fix, Keyboard-only users cannot finish checkout on their own; they must ask for help or give up.
```

### Fix

```text
Keep an accessible keyboard exit from the shipping dialog; document any nonstandard exit method.
```

## 13-en-low-contrast

Fixture: [`13-en-low-contrast.json`](../test/golden/13-en-low-contrast.json). Preview choice: WCAG 1.4.3; severity 3.

### Input

```json
{
  "summary": "Low contrast on the account balance",
  "answers": {
    "action": "read the account balance",
    "assistive": "Screen magnifier",
    "completion": "minor",
    "element": "the account balance",
    "barrier": "has low contrast"
  }
}
```

### Problem

```text
Screen magnifier users can read the account balance, but with minor inconvenience.
This is because the account balance has low contrast.
Impact if not fixed: Without a fix, Screen magnifier users face the same inconvenience each time they read the account balance.
```

### Fix

```text
Measure and adjust the account balance’s foreground and background colors to reach at least 4.5:1 for normal text and 3:1 for large text where required.
```

## 17-ko-focus

Fixture: [`17-ko-focus.json`](../test/golden/17-ko-focus.json). Preview choice: WCAG 2.4.3; severity 3.

### Input

```json
{
  "summary": "필터를 닫으면 포커스가 사라져요",
  "answers": {
    "action": "review the filtered results",
    "assistive": "VoiceOver (iOS)",
    "completion": "minor",
    "element": "the filter dialog",
    "barrier": "does not return focus to its opener"
  }
}
```

### Problem

```text
VoiceOver (iOS) users can review the filtered results, but with minor inconvenience.
This is because the filter dialog does not return focus to its opener.
Impact if not fixed: Without a fix, VoiceOver (iOS) users face the same inconvenience each time they review the filtered results.
```

### Fix

```text
Keep the filter dialog in logical DOM order, and restore focus to a meaningful control if the focused item is removed or a dialog closes.
```
