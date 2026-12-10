"use client";

import { ExternalLink, X } from "lucide-react";
import type { FeedItem, ForecastChange } from "@/lib/types";
import { Stamp, type StampKind } from "./Stamp";
import { useT } from "./LangContext";

export function stampFor(item: FeedItem, running: boolean): StampKind {
  if (!item.status) return "checking";
  if (item.status === "admitted") return "attested";
  if (item.status === "unverified") return item.serious ? "held" : "unverified";
  if (item.scan?.flagged) return "removed";
  return running ? "checking" : "held";
}

/** One checked tip. Noise is shown as grey static; attested items stay crisp. */
export function TipCard({
  item,
  changes,
  running,
  onRemove,
  hideStamp = false,
}: {
  hideStamp?: boolean;
  item: FeedItem;
  changes?: ForecastChange[];
  running: boolean;
  onRemove?: () => void;
}) {
  const { t } = useT();
  const kind = stampFor(item, running && !item.status);
  const label =
    kind === "checking" ? t.stamp.checking : kind === "attested" ? t.stamp.attested : kind === "removed" ? t.stamp.removed : kind === "unverified" ? t.stamp.unverified : t.stamp.held;
  const noisy = kind === "held" || kind === "removed";
  const moved = (changes ?? []).filter((c) => c.kind === "changed" && Math.round(c.from * 100) !== Math.round(c.to * 100));
  const affected = item.scopes?.includes("MACRO") || item.status === "admitted";

  return (
    <li className={`relative rounded-[var(--r-control)] border px-4 py-3.5 ${noisy ? "static border-rule" : kind === "attested" ? "border-stamp/30 bg-leaf" : "border-rule bg-leaf"}`}>
      <div className={`flex items-start justify-between gap-3 ${hideStamp && !onRemove ? "hidden" : ""}`}>
        {hideStamp ? <span /> : <Stamp kind={kind} label={label} land={kind !== "checking"} />}
        {onRemove && !running && (
          <button type="button" onClick={onRemove} className="press -m-1.5 rounded p-1.5 text-faint hover:text-ink" aria-label="Remove tip">
            <X size={15} />
          </button>
        )}
      </div>

      <p className={`${hideStamp ? "" : "mt-2.5"} text-[15px] font-semibold leading-[21px] ${noisy ? "text-ink-2" : "text-ink"}`}>{item.headline.replace(/<[^>]*>/g, "")}</p>
      {item.body && item.body !== item.headline && (
        <p className="mt-1 line-clamp-2 text-[13px] leading-[19px] text-pencil">{item.scan?.flagged ? item.scan.cleanText : item.body}</p>
      )}

      {kind === "checking" && (
        <p className="mt-2 text-[13px] text-checking">{running ? t.checkingWhat : t.tipPending}</p>
      )}

      {item.statusReason && <p className="mt-2 text-[14px] leading-[21px] text-ink">{item.statusReason}</p>}

      {item.scan?.flagged && item.scan.hiddenText.length > 0 && (
        <div className="mt-2.5 rounded-[4px] border-l-2 border-margin bg-margin-wash px-3 py-2">
          <div className="text-[12px] font-semibold text-margin">{t.hiddenRemoved}</div>
          {item.scan.hiddenText.map((h, i) => (
            <p key={i} className="mt-1 break-words text-[13px] leading-[19px] text-ink-2">
              <s className="decoration-margin/70">{h}</s>
            </p>
          ))}
          {item.scan.reasons.length > 0 && (
            <p className="mt-1.5 text-[12px] text-pencil">{item.scan.reasons.join(" · ")}</p>
          )}
        </div>
      )}

      {item.hype?.flagged && (
        <p className="mt-2 text-[13px] leading-[19px] text-pencil">{item.hype.reasons.join(" · ")}</p>
      )}

      {item.verification && (
        <div className="mt-2.5">
          <ul className="space-y-0.5 text-[13px] leading-[19px] text-pencil">
            {item.verification.checked.map((c, i) => (
              <li key={i} className="flex gap-1.5">
                <span aria-hidden>✓</span>
                <span>{c}</span>
              </li>
            ))}
          </ul>
          {item.verification.sources.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {item.verification.sources.map((s) => (
                <a
                  key={s.url}
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[28px] items-center gap-1 rounded-[3px] border border-stamp/35 px-1.5 text-[12px] font-semibold text-stamp hover:bg-stamp-wash"
                >
                  {s.domain}
                  <ExternalLink size={11} aria-hidden />
                </a>
              ))}
            </div>
          )}
        </div>
      )}

      {item.status && item.status !== "admitted" && !running && (
        <p className="mt-2.5 border-t border-rule-soft pt-2 text-[13px] font-semibold text-ink-2">{t.forecastsUnchanged}</p>
      )}
      {item.status === "admitted" && affected && moved.length > 0 && !running && (
        <p className="num mt-2.5 border-t border-rule-soft pt-2 text-[13px] font-semibold text-stamp">
          {moved.map((c) => `${c.ticker} ${Math.round(c.from * 100)} → ${Math.round(c.to * 100)}`).join(" · ")}
        </p>
      )}
    </li>
  );
}
