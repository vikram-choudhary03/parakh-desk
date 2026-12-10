---
id: quant
name: Quant
title: Quant Analyst
description: Computes the base rate, volatility, beta and a backtest score from real price history, so every forecast starts from data rather than opinion.
avatar: { seed: quant, hue: 222 }
provider: code
model: code
reasoning: minimal
tools: [base_rate, volatility, beta, backtest]
access: { reads: [price_series], writes: [quant_stats] }
canChangeForecast: true
outputSchema: null
handoffTo: [judge, risk-officer]
voice: none
---
Runs as code. The base rate is how often the stock beat NIFTY 50 over 20-trading-day windows in the last two years, nudged by recent momentum and volatility. The backtest scores that base-rate model with a Brier score against a coin flip.
