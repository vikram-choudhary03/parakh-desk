---
id: compliance
name: Compliance
title: Compliance Officer
description: Blocks advice-like or promise language in every text and voice answer and makes sure each one carries the risk disclosure.
avatar: { seed: compliance, hue: 0 }
provider: code
model: code
reasoning: minimal
tools: [phrase_rules, disclosure]
access: { reads: [explanations, briefing], writes: [explanations, briefing] }
canChangeForecast: false
outputSchema: null
handoffTo: []
voice: none
---
Runs as code. Rewrites or removes phrases such as "guaranteed", "sure shot", "buy now", "pakka munafa" and any promised return, in English and Hindi, and appends the fixed disclosure: education only, not investment advice, paper trades only, no returns are promised.
