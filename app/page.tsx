"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Desk } from "@/components/desk/Desk";
import type { DemoState } from "@/lib/client/useDesk";
import { TICKERS, type Ticker } from "@/lib/types";

const DEMO_STATES: DemoState[] = ["first", "running", "done", "stock", "rbi", "fraud", "poison", "whatif"];

function DeskFromUrl() {
  const q = useSearchParams();
  const demo = q.get("demo") === "fixture";
  const s = q.get("state") as DemoState | null;
  const lang = q.get("lang") === "hi" ? "hi" : "en";
  const open = q.get("open") as Ticker | null;
  return (
    <Desk
      key={`${demo}-${s}-${lang}-${open}`}
      demo={demo}
      demoState={demo && s && DEMO_STATES.includes(s) ? s : demo ? "first" : undefined}
      initialLang={lang}
      initialOpen={open && (TICKERS as readonly string[]).includes(open) ? open : undefined}
    />
  );
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <DeskFromUrl />
    </Suspense>
  );
}
