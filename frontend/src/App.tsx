import { useEffect, useMemo, useState } from "react";

type Risk = {
  asset_id: string;
  score: number;
  missing_share: number;
  thin_share: number;
  single_tech_share: number;
  missing_classes: string[];
  thin_classes: string[];
  top_technician: string | null;
  docs_count: number;
  observations_count: number;
  downtime_cost_per_hour: number;
  exposure_per_hour: number;
};
type Asset = {
  id: string;
  name: string;
  short_name: string;
  site: string;
  downtime_cost_per_hour: number;
  critical_classes: string[];
  retiring_expert: string;
  retiring_in_days: number;
  risk: Risk;
};
type Evidence = {
  id: string;
  text: string;
  kind: string;
  technician?: string | null;
  date?: string | null;
  proof_count: number;
  tags: string[];
  failure_class?: string | null;
  outcome?: string | null;
  score: number;
  source: string;
};
type Hypothesis = { failure_class: string; label: string; probability: number; prior?: number | null; rationale: string };
type Diagnosis = {
  asset_id: string;
  query: string;
  answer: string;
  evidence: Evidence[];
  hypotheses: Hypothesis[];
  next_question?: string | null;
  question_reason?: string | null;
  confidence: number;
  abstained: boolean;
  trace: string[];
  memory_backend: string;
  llm_backend: string;
};
type Observation = {
  failure_class: string;
  label: string;
  short: string;
  belief: string;
  proof_count: number;
  technicians: string[];
  first_seen: string;
  last_confirmed: string;
  evidence_ids: string[];
  quotes: { date: string; technician: string; text: string }[];
  superseded: { date: string; technician: string; text: string }[];
};
type Doc = {
  doc_id: string;
  date: string;
  technician: string;
  context: string;
  failure_class: string;
  outcome: string;
  summary: string;
  tags: string[];
};
type MemoryData = { asset: Asset; observations: Observation[]; documents: Doc[]; risk: Risk };
type Gap = { id: string; failure_class: string; kind: string; question: string; priority: number };
type RiskData = { asset: Asset; risk: Risk; gaps: Gap[] };
type EvalRow = {
  id: string;
  category: string;
  answerable: boolean;
  passed: boolean;
  abstained: boolean;
  confidence: number;
  expected_classes: string[];
  top_hypothesis: string | null;
  must_include_ok: boolean;
  citations: number;
  answer: string;
};
type EvalData = {
  total: number;
  passed: number;
  accuracy: number;
  answerable_passed: number;
  answerable_total: number;
  answerable_accuracy: number;
  abstention_correct: number;
  abstention_total: number;
  abstention_accuracy: number;
  citation_coverage: number;
  mean_confidence: number;
  memory_backend: string;
  rows: EvalRow[];
};
type Health = {
  ok: boolean;
  version: string;
  status: { hindsight: string; llm: string; model: string };
  band_room_configured: boolean;
};

const SAMPLE_QUESTIONS: Record<string, string[]> = {
  "fl-3": [
    "FL-3 filler keeps jamming at startup. What should I check first?",
    "Can I reset the PLC when the FL-3 filler jams?",
    "What safety steps before opening the FL-3 guard?",
    "FL-3 fill volume is drifting down across the shift. What offset?",
  ],
  "im-4": [
    "IM-4 zone 2 is not heating and the barrel stays cold.",
    "IM-4 hydraulic pressure drops during clamp hold.",
    "IM-4 mold is misaligned after a mold change, there is a step at the parting line.",
  ],
  "ac-2": [
    "What did Suresh do when AC-2 overheated last summer?",
    "AC-2 pressure is low and the belt is squealing.",
    "AC-2 breaker trips on start and the contactor chatters.",
  ],
};

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, init);
  if (!r.ok) throw new Error(`${r.status} ${await r.text()}`);
  return (await r.json()) as T;
}

function pct(n: number) {
  return `${Math.round(n * 100)}%`;
}

function inr(n: number) {
  return `₹${n.toLocaleString("en-IN")}`;
}

function riskLabel(score: number) {
  if (score >= 70) return { label: "HIGH RISK", cls: "bad" };
  if (score >= 45) return { label: "ELEVATED", cls: "warn" };
  return { label: "LOW", cls: "good" };
}

function Tabs({
  tab,
  setTab,
  evalOk,
}: {
  tab: string;
  setTab: (t: string) => void;
  evalOk: boolean;
}) {
  return (
    <nav className="tabs">
      {[
        ["ask", "💬 Ask the Veteran"],
        ["memory", "🧠 Machine Memory"],
        ["risk", "🚨 Risk Radar & Exit Interview"],
        ["eval", `📊 Evaluation${evalOk ? "" : ""}`],
      ].map(([id, label]) => (
        <button key={id} className={`tab ${tab === id ? "active" : ""}`} onClick={() => setTab(id)}>
          {label}
        </button>
      ))}
    </nav>
  );
}

function EvidenceCard({ e }: { e: Evidence }) {
  const good = e.outcome === "confirmed_fix" || e.outcome === "verified_fact";
  return (
    <div className="ev-card">
      <div className="ev-head">
        <span className={`chip ${e.kind === "observation" ? "chip-obs" : ""}`}>{e.kind}</span>
        <span className="ev-meta">
          {e.technician || "—"} · {e.date || "—"}
        </span>
        {e.outcome && (
          <span className={`chip ${good ? "chip-good" : "chip-warn"}`}>{e.outcome.replace(/_/g, " ")}</span>
        )}
        <span className="chip chip-ghost">{e.source}</span>
      </div>
      <p>{e.text}</p>
    </div>
  );
}

function ConfidenceBar({ value }: { value: number }) {
  return (
    <div className="conf">
      <div className="conf-track">
        <div className="conf-fill" style={{ width: `${Math.max(4, Math.round(value * 100))}%` }} />
      </div>
      <span className="mono">{pct(value)}</span>
    </div>
  );
}

export default function App() {
  const [health, setHealth] = useState<Health | null>(null);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [assetId, setAssetId] = useState("fl-3");
  const [tab, setTab] = useState("ask");
  const [err, setErr] = useState("");

  const [query, setQuery] = useState("");
  const [diag, setDiag] = useState<Diagnosis | null>(null);
  const [asking, setAsking] = useState(false);
  const [outcome, setOutcome] = useState<{ proof_count: number; outcome: string; risk: Risk } | null>(null);

  const [memory, setMemory] = useState<MemoryData | null>(null);
  const [riskData, setRiskData] = useState<RiskData | null>(null);
  const [gapId, setGapId] = useState("");
  const [answerText, setAnswerText] = useState("");
  const [interviewBusy, setInterviewBusy] = useState(false);
  const [interviewResult, setInterviewResult] = useState<{
    before: Risk;
    after: Risk;
    delta: number;
    backend: string;
  } | null>(null);
  const [bandLog, setBandLog] = useState<{ ts: string; text: string; sent: boolean; backend: string }[]>([]);
  const [bandMsg, setBandMsg] = useState("");

  const [evalData, setEvalData] = useState<EvalData | null>(null);
  const [evalBusy, setEvalBusy] = useState(false);

  const asset = useMemo(() => assets.find((a) => a.id === assetId), [assets, assetId]);
  const risk = useMemo(() => {
    const r = riskData?.risk ?? asset?.risk;
    return r;
  }, [riskData, asset]);

  async function refreshAssets() {
    const d = await api<{ assets: Asset[] }>("/api/assets");
    setAssets(d.assets);
  }

  useEffect(() => {
    (async () => {
      try {
        const [h, a, e, b] = await Promise.all([
          api<Health>("/api/health"),
          api<{ assets: Asset[] }>("/api/assets"),
          api<EvalData>("/api/eval"),
          api<{ messages: any[] }>("/api/band/log"),
        ]);
        setHealth(h);
        setAssets(a.assets);
        setEvalData(e);
        setBandLog(b.messages.reverse());
      } catch (e) {
        setErr(String(e));
      }
    })();
  }, []);

  useEffect(() => {
    setDiag(null);
    setOutcome(null);
    setQuery("");
    setMemory(null);
    setRiskData(null);
    setInterviewResult(null);
    setAnswerText("");
    setGapId("");
  }, [assetId]);

  useEffect(() => {
    (async () => {
      if (tab === "memory") {
        setMemory(await api<MemoryData>(`/api/assets/${assetId}/memory`));
      }
      if (tab === "risk") {
        const r = await api<RiskData>(`/api/risk/${assetId}`);
        setRiskData(r);
        if (r.gaps.length) {
          setGapId((prev) => (r.gaps.some((g) => g.id === prev) ? prev : r.gaps[0].id));
        } else {
          setGapId("");
        }
      }
    })();
  }, [tab, assetId]);

  async function ask(q?: string) {
    const text = (q ?? query).trim();
    if (!text) return;
    setQuery(text);
    setAsking(true);
    setDiag(null);
    setOutcome(null);
    setErr("");
    try {
      const d = await api<Diagnosis>("/api/diagnose", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: text, asset_id: assetId }),
      });
      setDiag(d);
    } catch (e) {
      setErr(String(e));
    } finally {
      setAsking(false);
    }
  }

  async function sendOutcome(confirmed: boolean) {
    if (!diag) return;
    const top = diag.hypotheses[0];
    if (!top) return;
    try {
      const r = await api<any>("/api/outcome", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          asset_id: diag.asset_id,
          failure_class: top.failure_class,
          confirmed,
          query: diag.query,
          answer: diag.answer,
        }),
      });
      setOutcome({ proof_count: r.proof_count, outcome: r.outcome, risk: r.risk });
      await refreshAssets();
    } catch (e) {
      setErr(String(e));
    }
  }

  async function submitInterview() {
    if (!riskData || !gapId || !answerText.trim()) return;
    const gap = riskData.gaps.find((g) => g.id === gapId);
    if (!gap) return;
    setInterviewBusy(true);
    setInterviewResult(null);
    try {
      const r = await api<any>("/api/interview/answer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ asset_id: assetId, failure_class: gap.failure_class, answer: answerText.trim() }),
      });
      setInterviewResult({
        before: r.before,
        after: r.after,
        delta: r.delta,
        backend: r.backend,
      });
      setAnswerText("");
      await refreshAssets();
      const rd = await api<RiskData>(`/api/risk/${assetId}`);
      setRiskData(rd);
      if (rd.gaps.length) setGapId(rd.gaps[0].id);
    } catch (e) {
      setErr(String(e));
    } finally {
      setInterviewBusy(false);
    }
  }

  async function postToBand(text?: string) {
    const msg =
      text ??
      (bandMsg.trim() ||
        (riskData?.gaps.find((g) => g.id === gapId)
          ? `Question for ${asset?.retiring_expert}: ${riskData.gaps.find((g) => g.id === gapId)?.question}`
          : ""));
    if (!msg) return;
    try {
      await api<any>("/api/band/message", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: msg }),
      });
      setBandMsg("");
      const b = await api<{ messages: any[] }>("/api/band/log");
      setBandLog(b.messages.reverse());
    } catch (e) {
      setErr(String(e));
    }
  }

  async function runEvalNow() {
    setEvalBusy(true);
    try {
      const d = await api<EvalData>("/api/eval?run=true");
      setEvalData(d);
    } catch (e) {
      setErr(String(e));
    } finally {
      setEvalBusy(false);
    }
  }

  const rl = risk ? riskLabel(risk.score) : null;
  const selectedGap = riskData?.gaps.find((g) => g.id === gapId);

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <div className="logo">V</div>
          <div>
            <div className="brand-name">VETERAN</div>
            <div className="brand-sub">Your plant's memory never retires.</div>
          </div>
        </div>
        <div className="status-row">
          <span className={`badge ${health?.status.hindsight === "LIVE" ? "ok" : "warn"}`}>
            Hindsight: {health?.status.hindsight ?? "…"}
          </span>
          <span className={`badge ${health?.status.llm === "GROQ" ? "ok" : ""}`}>LLM: {health?.status.llm ?? "…"}</span>
          <span className="badge">Band: ready</span>
        </div>
      </header>

      <section className="context-strip">
        <div className="asset-picker">
          {assets.map((a) => {
            const r = riskLabel(a.risk.score);
            return (
              <button
                key={a.id}
                className={`asset-btn ${a.id === assetId ? "active" : ""}`}
                onClick={() => setAssetId(a.id)}
              >
                <span className="asset-short">{a.short_name}</span>
                <span className={`dot ${r.cls}`} />
                <span className="mono asset-risk">{Math.round(a.risk.score)}%</span>
              </button>
            );
          })}
        </div>
        {asset && (
          <div className="context-info">
            <span className="mono">{asset.site}</span>
            <span className="sep">·</span>
            <span>
              Expert <b>{asset.retiring_expert}</b> retires in <b>{asset.retiring_in_days} days</b>
            </span>
            <span className="sep">·</span>
            <span>
              Downtime <b>{inr(asset.downtime_cost_per_hour)}/hr</b>
            </span>
          </div>
        )}
      </section>

      <Tabs tab={tab} setTab={setTab} evalOk={!!evalData} />

      {err && <div className="error-banner">{err}</div>}

      {/* ---------------------------------------------------------------- ASK */}
      {tab === "ask" && (
        <main className="panel ask-panel">
          <div className="ask-head">
            <h1>Ask the Veteran</h1>
            <p className="muted">
              Grounded answers from {asset?.short_name}'s memory — every claim cites a technician and date.
            </p>
          </div>

          <div className="ask-row">
            <input
              className="ask-input"
              placeholder={`Describe what's happening on ${asset?.short_name}…`}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && ask()}
            />
            <button className="btn primary" onClick={() => ask()} disabled={asking || !query.trim()}>
              {asking ? "Thinking…" : "Ask"}
            </button>
          </div>
          <div className="chips-row">
            {(SAMPLE_QUESTIONS[assetId] ?? []).map((q) => (
              <button key={q} className="sample-chip" onClick={() => ask(q)}>
                {q}
              </button>
            ))}
          </div>

          {diag && (
            <div className="result-grid">
              <div className="card answer-card">
                <div className="card-head">
                  <span className="label">Diagnosis</span>
                  <div className="card-head-right">
                    <span className={`chip ${diag.abstained ? "chip-warn" : "chip-good"}`}>
                      {diag.abstained ? "ABSTAINED" : "GROUNDED"}
                    </span>
                    <span className="chip chip-ghost">memory: {diag.memory_backend}</span>
                    <span className="chip chip-ghost">llm: {diag.llm_backend}</span>
                  </div>
                </div>
                {!diag.abstained && (
                  <div className="conf-row">
                    <span className="label">Confidence</span>
                    <ConfidenceBar value={diag.confidence} />
                  </div>
                )}
                <p className="answer-text">{diag.answer}</p>

                {diag.next_question && (
                  <div className="next-q">
                    <div className="label">One question to narrow it down</div>
                    <p>{diag.next_question}</p>
                    {diag.question_reason && <p className="muted small">{diag.question_reason}</p>}
                  </div>
                )}

                {!diag.abstained && !outcome && (
                  <div className="outcome-row">
                    <span className="muted small">Did this fix work?</span>
                    <button className="btn good" onClick={() => sendOutcome(true)}>
                      ✓ That worked
                    </button>
                    <button className="btn ghost" onClick={() => sendOutcome(false)}>
                      ✕ It failed
                    </button>
                  </div>
                )}
                {outcome && (
                  <div className={`outcome-done ${outcome.outcome === "confirmed_fix" ? "good" : "bad"}`}>
                    <b>Memory updated:</b> {outcome.outcome.replace(/_/g, " ")} · proof count now{" "}
                    <b>{outcome.proof_count}×</b> · handover risk now{" "}
                    <b>{Math.round(outcome.risk.score)}%</b>
                  </div>
                )}
              </div>

              <div className="card">
                <div className="card-head">
                  <span className="label">Differential hypotheses</span>
                  <span className="muted small">Beta-calibrated priors</span>
                </div>
                {diag.hypotheses.map((h) => (
                  <div key={h.failure_class} className="hyp">
                    <div className="hyp-top">
                      <span>{h.label}</span>
                      <span className="mono">{pct(h.probability)}</span>
                    </div>
                    <div className="hyp-track">
                      <div className="hyp-fill" style={{ width: `${Math.max(3, Math.round(h.probability * 100))}%` }} />
                    </div>
                    <div className="muted small">{h.rationale}</div>
                  </div>
                ))}
              </div>

              <div className="card evidence-card">
                <div className="card-head">
                  <span className="label">Evidence ({diag.evidence.length})</span>
                  <span className="muted small">from Hindsight memory</span>
                </div>
                {diag.evidence.length === 0 && <p className="muted">No supporting memories found.</p>}
                {diag.evidence.map((e) => (
                  <EvidenceCard key={e.id} e={e} />
                ))}
              </div>

              <div className="card trace-card">
                <div className="card-head">
                  <span className="label">Reasoning trace</span>
                  <span className="muted small">how the answer was reached</span>
                </div>
                <ol className="trace">
                  {diag.trace.map((t, i) => (
                    <li key={i}>{t}</li>
                  ))}
                </ol>
              </div>
            </div>
          )}
        </main>
      )}

      {/* ------------------------------------------------------------- MEMORY */}
      {tab === "memory" && (
        <main className="panel">
          <div className="section-head">
            <h1>Machine Memory — {asset?.short_name}</h1>
            <p className="muted">
              Consolidated beliefs (observations) with proof counts, quotes and superseded history. Living wiki,
              rendered from memory.
            </p>
          </div>
          {!memory && <p className="muted">Loading…</p>}
          {memory && (
            <>
              <div className="stat-row">
                <div className="stat">
                  <div className="stat-n">{memory.risk.observations_count}</div>
                  <div className="stat-l">observations</div>
                </div>
                <div className="stat">
                  <div className="stat-n">{memory.risk.docs_count}</div>
                  <div className="stat-l">memory documents</div>
                </div>
                <div className="stat">
                  <div className="stat-n">{pct(memory.risk.single_tech_share)}</div>
                  <div className="stat-l">knowledge held by {memory.risk.top_technician ?? "—"}</div>
                </div>
                <div className="stat">
                  <div className="stat-n">{Math.round(memory.risk.score)}%</div>
                  <div className="stat-l">handover risk</div>
                </div>
              </div>

              <h2>Observations</h2>
              <div className="obs-grid">
                {memory.observations.map((o) => (
                  <div key={o.failure_class} className="card obs">
                    <div className="card-head">
                      <span className="obs-title">{o.short}</span>
                      <span className="proof">proof {o.proof_count}×</span>
                    </div>
                    <div className="muted small">{o.label}</div>
                    <p className="belief">{o.belief}</p>
                    <div className="quote-list">
                      {o.quotes.map((q, i) => (
                        <div key={i} className="quote">
                          <span className="mono">{q.date}</span> · <b>{q.technician}</b> — {q.text}
                        </div>
                      ))}
                    </div>
                    {o.superseded.length > 0 && (
                      <details className="superseded">
                        <summary>Superseded / old advice kept in history ({o.superseded.length})</summary>
                        {o.superseded.map((q, i) => (
                          <div key={i} className="quote old">
                            <span className="mono">{q.date}</span> · <b>{q.technician}</b> — {q.text}
                          </div>
                        ))}
                      </details>
                    )}
                    <div className="muted small">
                      first seen {o.first_seen} · last confirmed {o.last_confirmed} ·{" "}
                      {o.technicians.join(", ")}
                    </div>
                  </div>
                ))}
              </div>

              <h2>Memory documents ({memory.documents.length})</h2>
              <div className="doc-list">
                {memory.documents.map((d) => (
                  <div key={d.doc_id} className="doc-row">
                    <div className="doc-meta mono">
                      {d.date?.slice(0, 10)} · {d.technician} · {d.context}
                    </div>
                    <div className="doc-body">
                      <span className={`chip ${d.outcome?.includes("confirmed") || d.outcome === "verified_fact" ? "chip-good" : "chip-warn"}`}>
                        {d.outcome}
                      </span>{" "}
                      {d.summary}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </main>
      )}

      {/* --------------------------------------------------------------- RISK */}
      {tab === "risk" && (
        <main className="panel">
          <div className="section-head">
            <h1>Knowledge Risk Radar — {asset?.short_name}</h1>
            <p className="muted">
              What happens if {asset?.retiring_expert} leaves tomorrow? Turn invisible knowledge concentration into a
              number.
            </p>
          </div>
          {risk && (
            <div className="risk-layout">
              <div className="card gauge-card">
                <div className="gauge-top">
                  <div>
                    <div className="label">Handover risk</div>
                    <div className="gauge-score">{Math.round(risk.score)}%</div>
                    <span className={`badge ${rl?.cls === "bad" ? "danger" : rl?.cls === "warn" ? "warn" : "ok"}`}>
                      {rl?.label}
                    </span>
                  </div>
                  <div className="gauge-side">
                    <div className="stat">
                      <div className="stat-n">{inr(risk.exposure_per_hour)}/hr</div>
                      <div className="stat-l">downtime exposure</div>
                    </div>
                    <div className="stat">
                      <div className="stat-n">{pct(risk.single_tech_share)}</div>
                      <div className="stat-l">held by {risk.top_technician ?? "—"}</div>
                    </div>
                  </div>
                </div>
                <div className="gauge-track">
                  <div className="gauge-fill" style={{ width: `${Math.max(3, risk.score)}%` }} />
                </div>
                <div className="risk-facts">
                  <div>
                    <span className="muted">Missing failure modes</span>
                    <b>{risk.missing_classes.length} — {risk.missing_classes.join(", ").replace(/_/g, " ") || "none"}</b>
                  </div>
                  <div>
                    <span className="muted">Thin (only 1 confirmation)</span>
                    <b>{risk.thin_classes.length} — {risk.thin_classes.join(", ").replace(/_/g, " ") || "none"}</b>
                  </div>
                  <div>
                    <span className="muted">Retiring expert</span>
                    <b>{asset?.retiring_expert} · {asset?.retiring_in_days} days left</b>
                  </div>
                </div>
              </div>

              <div className="card interview-card">
                <div className="card-head">
                  <span className="label">Proactive Exit Interview</span>
                  <span className="muted small">fill the gaps before they walk out</span>
                </div>
                {!riskData && <p className="muted">Loading gaps…</p>}
                {riskData && riskData.gaps.length === 0 && (
                  <p className="muted">No open gaps — this machine's memory is complete.</p>
                )}
                {riskData && riskData.gaps.length > 0 && (
                  <>
                    <div className="gap-list">
                      {riskData.gaps.map((g) => (
                        <button
                          key={g.id}
                          className={`gap ${g.id === gapId ? "active" : ""}`}
                          onClick={() => {
                            setGapId(g.id);
                            setAnswerText("");
                            setInterviewResult(null);
                          }}
                        >
                          <span className={`chip ${g.kind === "missing" ? "chip-bad" : "chip-warn"}`}>
                            {g.kind}
                          </span>{" "}
                          {g.question}
                        </button>
                      ))}
                    </div>
                    {selectedGap && (
                      <>
                        <div className="interview-q">
                          <div className="label">Ask {asset?.retiring_expert}</div>
                          <p>{selectedGap.question}</p>
                        </div>
                        <textarea
                          className="answer-input"
                          rows={4}
                          placeholder={`Type ${asset?.retiring_expert}'s answer as they would explain it on the floor…`}
                          value={answerText}
                          onChange={(e) => setAnswerText(e.target.value)}
                        />
                        <div className="btn-row">
                          <button
                            className="btn primary"
                            onClick={submitInterview}
                            disabled={interviewBusy || !answerText.trim()}
                          >
                            {interviewBusy ? "Saving to memory…" : "Save answer to memory"}
                          </button>
                          <button className="btn ghost" onClick={() => postToBand()}>
                            Send question to Band room
                          </button>
                        </div>
                      </>
                    )}
                  </>
                )}
                {interviewResult && (
                  <div className="interview-result">
                    <div className="label">Memory updated ({interviewResult.backend})</div>
                    <div className="risk-drop">
                      <span>{Math.round(interviewResult.before.score)}%</span>
                      <span className="arrow">→</span>
                      <span className="good-text">{Math.round(interviewResult.after.score)}%</span>
                      <span className="muted small">
                        {" "}
                        ({interviewResult.delta > 0 ? "+" : ""}
                        {interviewResult.delta} pts)
                      </span>
                    </div>
                    <p className="muted small">
                      The answer is now a verified memory. Coverage improved and the risk score dropped live.
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="card band-card">
            <div className="card-head">
              <span className="label">Band AI — handover room</span>
              <span className="muted small">
                {health?.band_room_configured ? "room connected" : "local log (set BAND_CHAT_ID to post into a room)"}
              </span>
            </div>
            <div className="band-row">
              <input
                className="ask-input"
                placeholder="Post a handover brief or question to Band…"
                value={bandMsg}
                onChange={(e) => setBandMsg(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && postToBand()}
              />
              <button className="btn ghost" onClick={() => postToBand()} disabled={!bandMsg.trim()}>
                Post
              </button>
            </div>
            {bandLog.length > 0 && (
              <div className="band-log">
                {bandLog.map((m, i) => (
                  <div key={i} className="band-msg">
                    <span className="mono">{m.ts.slice(11, 19)}</span> · {m.text}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card">
            <div className="card-head">
              <span className="label">All assets</span>
              <span className="muted small">live from the memory read model</span>
            </div>
            <div className="asset-table">
              <div className="at-row at-head">
                <span>Machine</span>
                <span>Risk</span>
                <span>Single-source</span>
                <span>Missing modes</span>
                <span>Exposure</span>
              </div>
              {assets.map((a) => {
                const r = riskLabel(a.risk.score);
                return (
                  <div
                    key={a.id}
                    className={`at-row ${a.id === assetId ? "active" : ""}`}
                    onClick={() => setAssetId(a.id)}
                  >
                    <span>{a.short_name}</span>
                    <span className={`mono ${r.cls}-text`}>{Math.round(a.risk.score)}%</span>
                    <span className="mono">{pct(a.risk.single_tech_share)}</span>
                    <span className="mono">{a.risk.missing_classes.length}</span>
                    <span className="mono">{inr(a.risk.exposure_per_hour)}/hr</span>
                  </div>
                );
              })}
            </div>
          </div>
        </main>
      )}

      {/* --------------------------------------------------------------- EVAL */}
      {tab === "eval" && (
        <main className="panel">
          <div className="section-head">
            <h1>Evaluation — does memory actually matter?</h1>
            <p className="muted">
              20-question golden set across 3 machines: direct recall, multi-hop, temporal and abstention
              (unknown-fault) cases.
            </p>
          </div>
          <div className="btn-row">
            <button className="btn primary" onClick={runEvalNow} disabled={evalBusy}>
              {evalBusy ? "Running…" : "Run evaluation"}
            </button>
          </div>
          {evalData && (
            <>
              <div className="stat-row">
                <div className="stat">
                  <div className="stat-n">{evalData.passed}/{evalData.total}</div>
                  <div className="stat-l">passed ({pct(evalData.accuracy)})</div>
                </div>
                <div className="stat">
                  <div className="stat-n">
                    {evalData.answerable_passed}/{evalData.answerable_total}
                  </div>
                  <div className="stat-l">answerable accuracy</div>
                </div>
                <div className="stat">
                  <div className="stat-n">
                    {evalData.abstention_correct}/{evalData.abstention_total}
                  </div>
                  <div className="stat-l">correct abstentions</div>
                </div>
                <div className="stat">
                  <div className="stat-n">{pct(evalData.citation_coverage)}</div>
                  <div className="stat-l">citation coverage</div>
                </div>
                <div className="stat">
                  <div className="stat-n">{pct(evalData.mean_confidence)}</div>
                  <div className="stat-l">mean confidence</div>
                </div>
              </div>
              <div className="card">
                <div className="card-head">
                  <span className="label">Per-question results</span>
                  <span className="muted small">backend: {evalData.memory_backend}</span>
                </div>
                <div className="eval-table">
                  <div className="eval-row eval-head">
                    <span>ID</span>
                    <span>Category</span>
                    <span>Result</span>
                    <span>Abstain</span>
                    <span>Top hypothesis</span>
                    <span>Conf.</span>
                    <span>Cites</span>
                  </div>
                  {evalData.rows.map((r) => (
                    <div key={r.id} className="eval-row">
                      <span className="mono">{r.id}</span>
                      <span>{r.category}</span>
                      <span className={r.passed ? "good-text" : "bad-text"}>{r.passed ? "PASS" : "FAIL"}</span>
                      <span>{r.abstained ? "yes" : "no"}</span>
                      <span className="mono">{(r.top_hypothesis ?? "—").replace(/_/g, " ")}</span>
                      <span className="mono">{pct(r.confidence)}</span>
                      <span className="mono">{r.citations}</span>
                    </div>
                  ))}
                </div>
              </div>
              <p className="muted small">
                Method: every answerable question must retrieve the right failure class, contain the required
                grounded facts and cite memory; every unknown-fault question must abstain instead of guessing.
              </p>
            </>
          )}
        </main>
      )}

      <footer className="footer">
        <span>VETERAN · memory-first maintenance copilot</span>
        <span className="muted">Hindsight memory · FastAPI · React</span>
      </footer>
    </div>
  );
}
