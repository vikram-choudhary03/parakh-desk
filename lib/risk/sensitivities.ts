// Desk assumptions for stress tests. These are labelled assumptions, not evidence:
// rough one-off price moves by sector for each scenario, shown to users as such.

export type Sector = "Banks" | "IT" | "Energy" | "FMCG" | "Telecom" | "Pharma" | "Auto";

/** Price move (fraction) for an RBI repo-rate hike of 50 basis points. */
export const RBI_HIKE_50BPS: Record<Sector, { move: number; why: string }> = {
  Banks: { move: -0.03, why: "higher rates slow loan growth and raise bad-loan risk" },
  Auto: { move: -0.04, why: "car and two-wheeler loans get costlier, so demand slows" },
  Telecom: { move: -0.02, why: "heavy borrowing costs more to service" },
  Energy: { move: -0.015, why: "large capital projects get costlier to fund" },
  FMCG: { move: -0.01, why: "consumer spending cools a little" },
  IT: { move: -0.005, why: "mostly earns abroad, so little direct effect" },
  Pharma: { move: -0.005, why: "steady demand, little direct effect" },
};

/** Price move (fraction) for the rupee weakening 5% against the US dollar. */
export const INR_DOWN_5: Record<Sector, { move: number; why: string }> = {
  IT: { move: 0.03, why: "earns in dollars, so revenue rises in rupees" },
  Pharma: { move: 0.02, why: "large export sales gain in rupee terms" },
  Energy: { move: -0.02, why: "imported crude oil gets costlier" },
  Auto: { move: -0.015, why: "imported parts and metals get costlier" },
  FMCG: { move: -0.01, why: "imported raw materials get costlier" },
  Banks: { move: -0.01, why: "foreign investors may pull money out" },
  Telecom: { move: -0.01, why: "imported network equipment gets costlier" },
};

export const ASSUMPTION_NOTE =
  "Sector moves are Parakh's stated assumptions for a quick what-if, not forecasts or evidence.";
