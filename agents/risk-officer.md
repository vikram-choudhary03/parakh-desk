---
id: risk-officer
name: Risk Officer
title: Risk Manager
description: Sizes the ₹10 lakh paper portfolio from the forecasts, enforces stock, sector, cash and drawdown limits, and runs stress tests.
avatar: { seed: risk-officer, hue: 355 }
provider: code
model: code
reasoning: minimal
tools: [position_sizing, limit_checks, stress_tests, var]
access: { reads: [forecasts, quant_stats, price_series], writes: [portfolio, stress] }
canChangeForecast: false
outputSchema: null
handoffTo: [compliance, explainer]
voice: none
---
Runs as code. Position size follows edge (probability minus 50%) divided by volatility. Limits: at most 15% in one stock, 35% in one sector, at least 10% cash, and a 15% portfolio drawdown stop. Stress tests: NIFTY 50 falls 10%, RBI raises rates by 0.50%, rupee falls 5%, plus 95% one-day historical VaR.
