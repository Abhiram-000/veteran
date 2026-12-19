import type { ReactNode } from "react";
import type { Evidence } from "./types";

export type IconName =
  | "chat"
  | "memory"
  | "gauge"
  | "eval"
  | "search"
  | "check"
  | "x"
  | "copy"
  | "send"
  | "arrow"
  | "refresh"
  | "shield"
  | "alert"
  | "wrench"
  | "grid"
  | "home";

const PATHS: Record<IconName, ReactNode> = {
  chat: <path d="M4 5h16v11H9l-5 4V5Z" />,
  memory: (
    <>
      <rect x="7" y="7" width="10" height="10" rx="2" />
      <path d="M9 3v4M15 3v4M9 17v4M15 17v4M3 9h4M3 15h4M17 9h4M17 15h4" />
    </>
  ),
  gauge: (
    <>
      <path d="M4 15a8 8 0 1 1 16 0" />
      <path d="M12 15l4-5" />
      <circle cx="12" cy="15" r="1.4" />
    </>
  ),
  eval: <path d="M5 20v-6M12 20V8M19 20V4" />,
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16 16l4 4" />
    </>
  ),
  check: <path d="M5 12.5l4.2 4.2L19 7" />,
  x: <path d="M6 6l12 12M18 6L6 18" />,
  copy: (
    <>
      <rect x="8" y="8" width="11" height="11" rx="2" />
      <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
    </>
  ),
  send: <path d="M4 12l16-7-6 16-3-6-7-3Z" />,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  refresh: <path d="M20 11a8 8 0 1 0-2.3 6.1M20 5v6h-6" />,
  shield: <path d="M12 3l7 3v6c0 4-3 6.4-7 8-4-1.6-7-4-7-8V6l7-3Z" />,
  alert: (
    <>
      <path d="M12 4l9 16H3L12 4Z" />
      <path d="M12 10v4M12 17.2v.2" />
    </>
  ),
  wrench: <path d="M14.5 6.5a4 4 0 0 0-5.3 5L4 16.7 7.3 20l5.2-5.2a4 4 0 0 0 5-5.3l-2.6 2.6-2-2 2.6-2.6Z" />,
  grid: (
    <>
      <rect x="4" y="4" width="7" height="7" rx="1.5" />
      <rect x="13" y="4" width="7" height="7" rx="1.5" />
      <rect x="4" y="13" width="7" height="7" rx="1.5" />
      <rect x="13" y="13" width="7" height="7" rx="1.5" />
    </>
  ),
  home: <path d="M4 11l8-7 8 7M6 10v9h12v-9M10 19v-5h4v5" />,
};

export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return (
    <svg
      className="icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {PATHS[name]}
    </svg>
  );
}

export function Stamp({
  tone,
  children,
}: {
  tone: "good" | "bad" | "warn" | "ink" | "muted";
  children: ReactNode;
}) {
  return <span className={`stamp stamp-${tone}`}>{children}</span>;
}

export function ConfidenceMeter({ value }: { value: number }) {
  const pctVal = Math.max(0, Math.min(100, Math.round(value * 100)));
  return (
    <div
      className="meter"
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pctVal}
      aria-label="Answer confidence"
    >
      <div className="meter-track">
        <div className="meter-fill" style={{ width: `${Math.max(3, pctVal)}%` }} />
      </div>
      <span className="meter-num">{pctVal}%</span>
    </div>
  );
}

export function EvidenceEntry({ ev, index }: { ev: Evidence; index: number }) {
  const good = ev.outcome === "confirmed_fix" || ev.outcome === "verified_fact";
  const outcomeLabel = ev.outcome ? ev.outcome.replace(/_/g, " ") : ev.kind;
  return (
    <article className="evidence-entry">
      <div className="evidence-date">
        <span className="evidence-idx">{String(index + 1).padStart(2, "0")}</span>
        <span>{ev.date || "undated"}</span>
      </div>
      <div className="evidence-body">
        <div className="evidence-top">
          <span className="evidence-tech">
            {ev.technician || (ev.kind === "observation" ? "Consolidated belief" : "Unattributed memory")}
          </span>
          <Stamp tone={good ? "good" : ev.kind === "observation" ? "ink" : "warn"}>{outcomeLabel}</Stamp>
          <span className="evidence-kind">{ev.kind}</span>
          <span className={`evidence-src evidence-src-${ev.source}`}>{ev.source}</span>
        </div>
        <p>{ev.text}</p>
      </div>
    </article>
  );
}

export function RiskGauge({ score }: { score: number }) {
  const clamped = Math.max(0, Math.min(100, score));
  const r = 56;
  const c = 2 * Math.PI * r;
  const filled = (clamped / 100) * c;
  const tone = clamped >= 70 ? "bad" : clamped >= 45 ? "warn" : "good";
  return (
    <div className={`gauge gauge-${tone}`} aria-hidden="true">
      <svg viewBox="0 0 140 140" width="156" height="156">
        <circle cx="70" cy="70" r={r} className="gauge-track-c" />
        <circle
          cx="70"
          cy="70"
          r={r}
          className="gauge-arc"
          strokeDasharray={`${filled} ${c}`}
          transform="rotate(-90 70 70)"
        />
      </svg>
      <div className="gauge-center">
        <span className="gauge-number">{Math.round(clamped)}%</span>
        <span className="gauge-caption">handover risk</span>
      </div>
    </div>
  );
}

export function pct(n: number) {
  return `${Math.round(n * 100)}%`;
}

export function inr(n: number) {
  return `₹${n.toLocaleString("en-IN")}`;
}

export function humanClass(s: string | null | undefined) {
  return (s || "unknown").replace(/_/g, " ");
}
