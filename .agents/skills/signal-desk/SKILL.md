---
name: signal-desk
description: Reproduce a synthetic API support case, compare a counterexample, and write a customer update and regression check.
---
Use only fictional or thoroughly sanitized, minimal evidence. Never read customer logs, credentials or webhook secrets. Run from this project's root in Node 20+.

1. Choose limits (429), stream (Responses events) or hooks (verified webhook IDs). Run `node cli.mjs MODE 1` and `node cli.mjs MODE 2`, substituting the selected name. For an alternate synthetic fixture, pipe JSON into `node cli.mjs MODE`.
2. Compare the reports. Explain which observed field changes the decision and what remains unknown. A status alone cannot identify the 429 cause. A text-part end is not response completion; missing terminal events cannot prove a server failure. Repeated webhook IDs cannot establish duplicate external effects or verify a signature.
3. Write a two-sentence customer reply, engineering handoff and executable regression assertion. Run `node --test` and state any gaps. Never claim a live incident was fixed or send a message.
