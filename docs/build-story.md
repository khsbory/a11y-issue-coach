# Why we returned to UI Kit

We first moved A11y Issue Coach from Forge UI Kit to Custom UI because VoiceOver was rereading the whole issue panel during ordinary navigation. Custom UI let us announce just the result. Then reload testing showed a more serious problem: sometimes the panel was visible in Safari but absent from its accessibility tree. VoiceOver skipped it entirely. After a Safari restart, the original Custom UI panel was still reachable in only 7 of 10 VoiceOver trials.

The omission was not confined to our product code. With VoiceOver off, Safari exposed the frame of an unchanged, minimal Forge Custom UI prototype in 6 of 10 reloads. Chrome exposed both frames on the same two-panel issue in 10 of 10 reloads in a separate test. That check measured frame exposure only, not completed rendering or Chrome with VoiceOver. We did not establish the root cause.

We tried delaying the render, refreshing the first heading, and briefly changing the height. With those changes combined, Safari exposed the product in 9 of 15 paired reloads and the unchanged prototype in 10 of 15. Scrolling missing panels into view restored none of the four tested frames. A Jira menu opened a separate Custom UI dialog on screen in 10 of 10 trials, but Safari exposed none of its contents to VoiceOver in those trials.

We returned to UI Kit and moved the result to the top of the panel. In the final macOS test with Safari 27.0.1 and VoiceOver, we reached the panel after 10 of 10 reloads. Typing and tabbing out of five fields caused no full-panel rereads. Updating suggestions and posting still triggered a full reread, but the result was spoken first. We kept that trade-off so the main workflow would not depend on a separate frame.
