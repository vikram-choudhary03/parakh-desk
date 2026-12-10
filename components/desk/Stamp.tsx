"use client";

import { BadgeCheck, EyeOff, Hourglass, ShieldAlert, CircleHelp } from "lucide-react";

export type StampKind = "attested" | "checking" | "held" | "removed" | "unverified";

const STYLE: Record<StampKind, { color: string; Icon: typeof BadgeCheck; tilt: boolean }> = {
  attested: { color: "text-stamp", Icon: BadgeCheck, tilt: true },
  checking: { color: "text-checking", Icon: Hourglass, tilt: false },
  held: { color: "text-ink-2", Icon: ShieldAlert, tilt: true },
  removed: { color: "text-margin", Icon: EyeOff, tilt: true },
  unverified: { color: "text-checking", Icon: CircleHelp, tilt: true },
};

/** The signature element: a rubber-stamp verdict. Always icon + word, never colour alone. */
export function Stamp({
  kind,
  label,
  land = true,
  className = "",
}: {
  kind: StampKind;
  label: string;
  land?: boolean;
  className?: string;
}) {
  const s = STYLE[kind];
  const dashed = kind === "checking" ? "border-dashed" : "";
  return (
    <span
      className={`stamp ${s.color} ${dashed} ${s.tilt ? "stamp-tilt" : ""} ${s.tilt && land ? "stamp-land" : ""} ${className}`}
    >
      <s.Icon aria-hidden size={13} strokeWidth={2.25} />
      <span>{label}</span>
      {kind === "checking" && (
        <span className="dots" aria-hidden>
          <span>.</span>
          <span>.</span>
          <span>.</span>
        </span>
      )}
    </span>
  );
}
