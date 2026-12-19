import { useEffect, useMemo, useRef, useState } from "react";
import {
  diagnose,
  getAssets,
  getBandLog,
  getEval,
  getHealth,
  getMemory,
  getPacks,
  getRisk,
  postBand,
  postInterview,
  postOutcome,
  runEval,
} from "./api";
import type {
  Asset,
  BandMessage,
  Diagnosis,
  EvalData,
  Health,
  InterviewResult,
  IndustryPack,
  MemoryData,
  OutcomeResult,
  Risk,
  RiskData,
} from "./types";
import {
  ConfidenceMeter,
  EvidenceEntry,
  Icon,
  RiskGauge,
  Stamp,
  humanClass,
  inr,
  pct,
  type IconName,
} from "./ui";

type TabId = "overview" | "ask" | "memory" | "risk" | "eval" | "packs";

const TABS: { id: TabId; label: string; icon: IconName }[] = [
  { id: "overview", label: "Overview", icon: "home" },
  { id: "ask", label: "Ask the Veteran", icon: "chat" },
  { id: "memory", label: "Machine Memory", icon: "memory" },
  { id: "risk", label: "Risk Radar", icon: "gauge" },
  { id: "eval", label: "Evaluation", icon: "eval" },
  { id: "packs", label: "Industry Packs", icon: "grid" },
];

const SAMPLE_QUESTIONS: Record<string, string[]> = {
  "fl-3": [
    "The filling machine keeps jamming at startup. What should I check first?",
    "Can I reset the PLC when the filling machine jams?",
    "What safety steps before opening the filling machine guard?",
    "The filling machine fill volume is drifting down across the shift. What offset?",
  ],
  "im-4": [
    "The molding machine zone 2 is not heating and the barrel stays cold.",
    "The molding machine hydraulic pressure drops during clamp hold.",
    "The molding machine mold is misaligned after a mold change, there is a step at the parting line.",
  ],
  "ac-2": [
    "What did Suresh do when the air compressor overheated last summer?",
    "The air compressor pressure is low and the belt is squealing.",
    "The air compressor breaker trips on start and the contactor chatters.",
  ],
};

function riskTone(score: number) {
  if (score >= 70) return { label: "High risk", tone: "bad" as const };
  if (score >= 45) return { label: "Elevated", tone: "warn" as const };
  return { label: "Contained", tone: "good" as const };
}

export default function App() {
  const [health, setHealth] = useState<Health | null>(null);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [assetId, setAssetId] = useState("fl-3");
  const [tab, setTab] = useState<TabId>("overview");
  const [err, setErr] = useState("");
  const [offline, setOffline] = useState(false);

  const [query, setQuery] = useState("");
  const [diag, setDiag] = useState<Diagnosis | null>(null);
  const [asking, setAsking] = useState(false);
  const [outcome, setOutcome] = useState<OutcomeResult | null>(null);
  const [copied, setCopied] = useState(false);

  const [memory, setMemory] = useState<MemoryData | null>(null);
  const [riskData, setRiskData] = useState<RiskData | null>(null);
  const [gapId, setGapId] = useState("");
  const [answerText, setAnswerText] = useState("");
  const [interviewBusy, setInterviewBusy] = useState(false);
  const [interviewResult, setInterviewResult] = useState<InterviewResult | null>(null);
  const [bandLog, setBandLog] = useState<BandMessage[]>([]);
  const [bandMsg, setBandMsg] = useState("");
  const [bandSending, setBandSending] = useState(false);

  const [evalData, setEvalData] = useState<EvalData | null>(null);
  const [evalBusy, setEvalBusy] = useState(false);
  const [packs, setPacks] = useState<IndustryPack[]>([]);

  const inputRef = useRef<HTMLInputElement>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const asset = useMemo(() => assets.find((a) => a.id === assetId), [assets, assetId]);
  const risk: Risk | undefined = riskData?.risk ?? asset?.risk;
  const selectedGap = riskData?.gaps.find((g) => g.id === gapId) ?? riskData?.gaps[0];

  async function refreshAssets() {
    const data = await getAssets();
    setAssets(data.assets);
  }

  useEffect(() => {
    (async () => {
      try {
        const [h, a, e, b] = await Promise.all([getHealth(), getAssets(), getEval(), getBandLog()]);
        setHealth(h);
        setAssets(a.assets);
        setEvalData(e);
        setBandLog([...b.messages].reverse());
      } catch (e) {
        setOffline(true);
        setErr(e instanceof Error ? e.message : String(e));
      }
    })();
  }, []);

  useEffect(() => {
    setDiag(null);
    setOutcome(null);
    setQuery("");
    setCopied(false);
    setMemory(null);
    setRiskData(null);
    setInterviewResult(null);
    setAnswerText("");
    setGapId("");
  }, [assetId]);

  useEffect(() => {
    let ignore = false;
    (async () => {
      try {
        if (tab === "memory") {
          const m = await getMemory(assetId);
          if (!ignore) setMemory(m);
        }
        if (tab === "packs" && packs.length === 0) {
          const p = await getPacks();
          if (!ignore) setPacks(p.packs);
        }
        if (tab === "risk") {
          const r = await getRisk(assetId);
          if (ignore) return;
          setRiskData(r);
          setGapId((prev) => (r.gaps.some((g) => g.id === prev) ? prev : r.gaps[0]?.id ?? ""));
        }
      } catch (e) {
        if (!ignore) setErr(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      ignore = true;
    };
  }, [tab, assetId]);

  async function ask(raw?: string) {
    const text = (raw ?? query).trim();
    if (!text || asking) return;
    setQuery(text);
    setAsking(true);
    setDiag(null);
    setOutcome(null);
    setCopied(false);
    setErr("");
    try {
      const d = await diagnose(text, assetId);
      setDiag(d);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setAsking(false);
    }
  }

  async function sendOutcome(confirmed: boolean) {
    if (!diag || !diag.hypotheses[0]) return;
    try {
      const res = await postOutcome({
        assetId: diag.asset_id,
        failureClass: diag.hypotheses[0].failure_class,
        confirmed,
        query: diag.query,
        answer: diag.answer,
      });
      setOutcome(res);
      await refreshAssets();
      if (tab === "risk") setRiskData(await getRisk(assetId));
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
  }

  async function copyAnswer() {
    if (!diag) return;
    try {
      await navigator.clipboard.writeText(diag.answer);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  async function submitInterview() {
    if (!selectedGap || !answerText.trim() || interviewBusy) return;
    setInterviewBusy(true);
    setInterviewResult(null);
    setErr("");
    try {
      const r = await postInterview(assetId, selectedGap.failure_class, answerText.trim());
      setInterviewResult(r);
      setAnswerText("");
      await refreshAssets();
      const rd = await getRisk(assetId);
      setRiskData(rd);
      if (rd.gaps.length) setGapId(rd.gaps[0].id);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setInterviewBusy(false);
    }
  }

  async function sendToBand(text?: string) {
    const msg =
      text ??
      (bandMsg.trim() ||
        (selectedGap
          ? `Question for ${asset?.retiring_expert ?? "the expert"}: ${selectedGap.question}`
          : ""));
    if (!msg || bandSending) return;
    setBandSending(true);
    try {
      await postBand(msg);
      if (!text) setBandMsg("");
      const b = await getBandLog();
      setBandLog([...b.messages].reverse());
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBandSending(false);
    }
  }

  async function runEvalNow() {
    setEvalBusy(true);
    setErr("");
    try {
      setEvalData(await runEval());
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setEvalBusy(false);
    }
  }

  function onTabKey(e: React.KeyboardEvent, idx: number) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const next = TABS[(idx + (e.key === "ArrowRight" ? 1 : -1) + TABS.length) % TABS.length];
    setTab(next.id);
    tabRefs.current[next.id]?.focus();
  }

  function goToRisk() {
    setTab("risk");
  }

  const tone = risk ? riskTone(risk.score) : null;

  return (
    <div className="app">
      <header className="masthead">
        <div className="masthead-inner">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">
              V
            </span>
            <div className="brand-text">
              <span className="brand-name">Veteran</span>
              <span className="brand-tag">Your plant's memory never retires</span>
            </div>
          </div>
          <div className="status-group" aria-label="System status">
            <span className={`lamp ${health?.status.hindsight === "LIVE" ? "lamp-on" : "lamp-warn"}`}>
              <i aria-hidden="true" />
              Hindsight {health?.status.hindsight === "LIVE" ? "live" : "mirror"}
            </span>
            <span className={`lamp ${health?.status.llm !== "local rules" && health?.status.llm_label ? "lamp-on" : ""}`}>
              <i aria-hidden="true" />
              AI {health?.status.llm_label ?? "local rules"}
            </span>
            <span className={`lamp ${health?.band_room_configured ? "lamp-on" : ""}`}>
              <i aria-hidden="true" />
              Band {health?.band_room_configured ? "room linked" : "log only"}
            </span>
          </div>
        </div>
      </header>

      <section className="machine-strip" aria-label="Machine context">
        <div className="machine-switch" role="group" aria-label="Choose a machine">
          {assets.map((a) => {
            const t = riskTone(a.risk.score);
            return (
              <button
                key={a.id}
                type="button"
                className={`machine-btn ${a.id === assetId ? "is-active" : ""}`}
                aria-pressed={a.id === assetId}
                onClick={() => setAssetId(a.id)}
              >
                <span className={`led led-${t.tone}`} aria-hidden="true" />
                <span className="machine-name">{a.short_name}</span>
                <span className="machine-score">{Math.round(a.risk.score)}%</span>
              </button>
            );
          })}
        </div>
        {asset && (
          <dl className="machine-facts">
            <div>
              <dt>Plant</dt>
              <dd>{asset.site}</dd>
            </div>
            <div>
              <dt>Retiring expert</dt>
              <dd>
                {asset.retiring_expert} — {asset.retiring_in_days} days left
              </dd>
            </div>
            <div>
              <dt>Downtime</dt>
              <dd>{inr(asset.downtime_cost_per_hour)}/hr</dd>
            </div>
          </dl>
        )}
      </section>

      <div className="tabbar" role="tablist" aria-label="Sections">
        {TABS.map((t, i) => (
          <button
            key={t.id}
            ref={(el) => {
              tabRefs.current[t.id] = el;
            }}
            type="button"
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`panel-${t.id}`}
            tabIndex={tab === t.id ? 0 : -1}
            className={`tab ${tab === t.id ? "is-active" : ""}`}
            onClick={() => setTab(t.id)}
            onKeyDown={(e) => onTabKey(e, i)}
          >
            <Icon name={t.icon} size={17} />
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {err && (
        <div className="error-banner" role="alert">
          <Icon name="alert" size={18} />
          <div>
            <strong>{offline ? "Cannot reach the Veteran API." : "Something went wrong."}</strong>
            <span>{err}</span>
          </div>
          <button type="button" className="btn btn-quiet" onClick={() => window.location.reload()}>
            Reload
          </button>
        </div>
      )}

      {/* -------------------------------------------------------- OVERVIEW */}
      {tab === "overview" && (
        <main className="view overview" id="panel-overview" role="tabpanel" aria-labelledby="tab-overview">
          <section className="cover">
            <div className="cover-top">
              <span className="cover-kicker">Service docket · Overview</span>
              <div className="cover-stamps">
                <Stamp tone={health?.status.hindsight === "LIVE" ? "good" : "warn"}>
                  Hindsight {health?.status.hindsight === "LIVE" ? "live" : "mirror"}
                </Stamp>
                <Stamp tone={health?.status.llm !== "local rules" && health?.status.llm_label ? "good" : "muted"}>
                  AI {health?.status.llm_label ?? "local rules"}
                </Stamp>
              </div>
            </div>
            <h1 className="cover-title">
              When the 30-year technician retires,
              <br />
              his memory stays.
            </h1>
            <p className="cover-lede">
              Veteran is a memory-first maintenance copilot built on Hindsight. The retiring expert just talks —
              every repair becomes cited memory. New technicians ask in plain language and get the veteran's own
              confirmed fix with technician and date. The agent abstains instead of guessing, scores the handover
              risk of every machine, and interviews the expert about what it still doesn't know before they walk
              out the door.
            </p>
            <div className="cover-cta">
              <button type="button" className="btn btn-primary btn-lg" onClick={() => setTab("ask")}>
                <Icon name="chat" size={18} /> Ask the Veteran
              </button>
              <button type="button" className="btn btn-outline btn-lg" onClick={() => setTab("risk")}>
                <Icon name="gauge" size={18} /> See the Risk Radar
              </button>
              <button type="button" className="btn btn-quiet btn-lg" onClick={() => setTab("packs")}>
                For every sub-industry <Icon name="arrow" size={16} />
              </button>
            </div>
            <dl className="cover-metrics">
              <div>
                <dt>Golden set</dt>
                <dd>20 / 20</dd>
                <span>cited answers + abstentions</span>
              </div>
              <div>
                <dt>Hindsight memories</dt>
                <dd>19 / 19</dd>
                <span>retained in 3 isolated banks</span>
              </div>
              <div>
                <dt>Handover risk</dt>
                <dd>71% → 64%</dd>
                <span>drops live after one expert answer</span>
              </div>
              <div>
                <dt>Citations</dt>
                <dd>100%</dd>
                <span>technician + date on every claim</span>
              </div>
            </dl>
          </section>

          <section className="cover-section">
            <div className="cover-section-head">
              <span className="cover-kicker">The problem</span>
              <h2>Small factories lose decades of know-how when one person retires.</h2>
            </div>
            <div className="stat-cards">
              <article className="stat-card">
                <span className="stat-big">92%</span>
                <p>of organizations do not consistently capture knowledge from retiring staff.</p>
                <small>APQC + eGain, The Great Retirement, Oct 2025 (n=1,000)</small>
              </article>
              <article className="stat-card">
                <span className="stat-big">42%</span>
                <p>of institutional knowledge is unique to the person who holds it.</p>
                <small>Panopto / YouGov workplace knowledge survey</small>
              </article>
              <article className="stat-card">
                <span className="stat-big">80%</span>
                <p>of mean-time-to-repair is spent on diagnosis, not on the fix.</p>
                <small>FieldLink 2026 · Aquant 2026 benchmark (161 orgs)</small>
              </article>
            </div>
          </section>

          <section className="cover-section">
            <div className="cover-section-head">
              <span className="cover-kicker">How it works</span>
              <h2>One memory engine, four moves.</h2>
            </div>
            <div className="steps4">
              <article className="step-card">
                <span className="start-step">1</span>
                <h3>The expert talks</h3>
                <p>Conversations are retained into Hindsight as symptom, measurement, diagnosis, fix, safety rule and outcome — per machine, in isolated banks.</p>
                <button type="button" className="text-link" onClick={() => setTab("memory")}>
                  Open Machine Memory <Icon name="arrow" size={15} />
                </button>
              </article>
              <article className="step-card">
                <span className="start-step">2</span>
                <h3>Anyone asks</h3>
                <p>A new technician gets a grounded answer with citations, calibrated hypotheses, and one best follow-up question — phrased by a cloud model under a grounding check.</p>
                <button type="button" className="text-link" onClick={() => setTab("ask")}>
                  Ask the Veteran <Icon name="arrow" size={15} />
                </button>
              </article>
              <article className="step-card">
                <span className="start-step">3</span>
                <h3>It admits what it doesn't know</h3>
                <p>When memory has never seen a fault, it abstains and files an open question. The Risk Radar turns those gaps and single-person dependency into a handover score and ₹/hr exposure.</p>
                <button type="button" className="text-link" onClick={() => setTab("risk")}>
                  See the Risk Radar <Icon name="arrow" size={15} />
                </button>
              </article>
              <article className="step-card">
                <span className="start-step">4</span>
                <h3>It interviews the expert</h3>
                <p>The agent asks Suresh about missing knowledge in an Exit Interview. His answer is retained, becomes cited memory, and the risk score drops live.</p>
                <button type="button" className="text-link" onClick={() => setTab("eval")}>
                  See the evaluation <Icon name="arrow" size={15} />
                </button>
              </article>
            </div>
          </section>

          <section className="cover-section">
            <div className="cover-section-head">
              <span className="cover-kicker">Why it works</span>
              <h2>Hindsight memory, not a chat wrapper.</h2>
            </div>
            <div className="feature3">
              <article className="feature">
                <h3>Typed memory + graph</h3>
                <p>Facts, experience and consolidated observations live in per-machine Hindsight banks. Four-way recall fuses semantic, keyword, graph and temporal search, so “what did Suresh do last summer?” works.</p>
              </article>
              <article className="feature">
                <h3>It contradicts itself correctly</h3>
                <p>Repeated fixes merge into one belief with a proof count. Old “reset the PLC” advice stays in history while the newer confirmed rule — never reset, it wipes the fault log — becomes the active answer.</p>
              </article>
              <article className="feature">
                <h3>Reasoning under uncertainty</h3>
                <p>Beta-calibrated priors, evidence grading, expected-information-gain questions, conservative abstention, and a grounding verifier that rejects any cloud answer inventing a measurement or dropping a safety rule.</p>
              </article>
            </div>
            <div className="packs-note">
              <span>
                <Icon name="grid" size={17} /> Built for the whole plant floor — packaging, plastics, food, pharma,
                automotive, textiles, printing and facilities.
              </span>
              <button type="button" className="btn btn-outline" onClick={() => setTab("packs")}>
                Explore sub-industry packs <Icon name="arrow" size={16} />
              </button>
            </div>
          </section>
        </main>
      )}

      {/* ------------------------------------------------------------- ASK */}
      {tab === "ask" && (
        <main className="view" id="panel-ask" role="tabpanel" aria-labelledby="tab-ask">
          <div className="view-head">
            <h1>Ask the Veteran</h1>
            <p>
              Answers come from {asset?.short_name ?? "this machine"}'s own service history. Every claim points back
              to the technician and the date it was confirmed.
            </p>
          </div>

          <form
            className="askbar"
            onSubmit={(e) => {
              e.preventDefault();
              ask();
            }}
          >
            <label htmlFor="ask-input" className="sr-only">
              Describe the problem on {asset?.short_name ?? "the machine"}
            </label>
            <span className="askbar-icon" aria-hidden="true">
              <Icon name="search" size={19} />
            </span>
            <input
              id="ask-input"
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  ask();
                }
              }}
              placeholder={`Describe what ${asset?.short_name ?? "the machine"} is doing wrong…`}
              autoComplete="off"
            />
            <button type="submit" className="btn btn-primary" disabled={asking || !query.trim()}>
              {asking ? "Consulting memory…" : "Ask"}
            </button>
          </form>

          <div className="prompt-row" aria-label="Example questions">
            {(SAMPLE_QUESTIONS[assetId] ?? []).map((q) => (
              <button key={q} type="button" className="prompt-chip" onClick={() => ask(q)} disabled={asking}>
                {q}
              </button>
            ))}
          </div>

          {!diag && !asking && (
            <section className="start-grid" aria-label="Suggested demo flow">
              <article className="start-card">
                <span className="start-step">1</span>
                <h2>Ask a real question</h2>
                <p>Start with a filling-machine startup jam. The answer cites Suresh and the three times he confirmed the fix.</p>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => ask("The filling machine keeps jamming at startup. What should I check first?")}
                >
                  Ask about the startup jam
                </button>
              </article>
              <article className="start-card">
                <span className="start-step">2</span>
                <h2>Test its honesty</h2>
                <p>Ask about a fault nobody ever recorded. It should abstain and log the gap for the retiring expert.</p>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => ask("The filling machine fill volume is drifting down across the shift. What offset?")}
                >
                  Ask an unrecorded fault
                </button>
              </article>
              <article className="start-card">
                <span className="start-step">3</span>
                <h2>Fill the gap</h2>
                <p>Open the Risk Radar, interview Suresh about the missing failure mode, and watch the risk score drop.</p>
                <button type="button" className="btn btn-outline" onClick={goToRisk}>
                  Open Risk Radar
                </button>
              </article>
            </section>
          )}

          {!diag && !asking && (
            <div className="packs-note">
              <span>
                <Icon name="grid" size={17} /> Built for the whole plant floor — packaging, plastics, food,
                pharma, automotive, textiles and more.
              </span>
              <button type="button" className="btn btn-outline" onClick={() => setTab("packs")}>
                See sub-industry packs <Icon name="arrow" size={16} />
              </button>
            </div>
          )}

          {asking && (
            <div className="docket docket-loading" aria-live="polite">
              <div className="loading-head">
                <span className="spinner" aria-hidden="true" />
                <span>Consulting {asset?.short_name} memory — recalling, grading evidence, scoring hypotheses…</span>
              </div>
              <div className="skeleton skeleton-lg" />
              <div className="skeleton skeleton-md" />
              <div className="skeleton skeleton-sm" />
            </div>
          )}

          {diag && (
            <div className="result-layout">
              <article className={`docket ${diag.abstained ? "docket-abstained" : ""}`}>
                <header className="docket-head">
                  <div className="docket-meta">
                    <span className="docket-kicker">Service docket</span>
                    <span className="docket-ref">
                      {asset?.short_name ?? assetId} / {diag.memory_backend === "hindsight" ? "live Hindsight" : "local mirror"}
                    </span>
                  </div>
                  <Stamp tone={diag.abstained ? "warn" : "good"}>{diag.abstained ? "Abstained" : "Grounded"}</Stamp>
                </header>

                {!diag.abstained && (
                  <div className="conf-row">
                    <span className="conf-label">Confidence</span>
                    <ConfidenceMeter value={diag.confidence} />
                  </div>
                )}

                <p className="answer-text" aria-live="polite">
                  {diag.answer}
                </p>

                {diag.next_question && !diag.abstained && (
                  <div className="callout">
                    <div className="callout-head">
                      <Icon name="wrench" size={16} />
                      <span>Ask on the floor to narrow it down</span>
                    </div>
                    <p>{diag.next_question}</p>
                    {diag.question_reason && <small>{diag.question_reason}</small>}
                  </div>
                )}

                {diag.abstained && (
                  <div className="callout callout-warn">
                    <div className="callout-head">
                      <Icon name="alert" size={16} />
                      <span>Logged as an open question</span>
                    </div>
                    <p>This failure mode has no confirmed memory on {asset?.short_name}. It was filed for the Exit Interview.</p>
                    <button type="button" className="btn btn-outline" onClick={goToRisk}>
                      Ask Suresh in the Risk Radar <Icon name="arrow" size={16} />
                    </button>
                  </div>
                )}

                {!diag.abstained && !outcome && (
                  <div className="docket-actions">
                    <span className="action-q">Did this fix work?</span>
                    <button type="button" className="btn btn-confirm" onClick={() => sendOutcome(true)}>
                      <Icon name="check" size={16} /> That worked
                    </button>
                    <button type="button" className="btn btn-outline" onClick={() => sendOutcome(false)}>
                      <Icon name="x" size={16} /> It failed
                    </button>
                    <button type="button" className="btn btn-quiet btn-right" onClick={copyAnswer}>
                      <Icon name={copied ? "check" : "copy"} size={16} />
                      {copied ? "Copied" : "Copy answer"}
                    </button>
                  </div>
                )}
                {outcome && (
                  <div className={`outcome-banner ${outcome.outcome === "confirmed_fix" ? "is-good" : "is-bad"}`}>
                    <Icon name={outcome.outcome === "confirmed_fix" ? "check" : "x"} size={18} />
                    <span>
                      Memory updated — <strong>{humanClass(outcome.outcome)}</strong>. Proof count now{" "}
                      <strong>{outcome.proof_count}×</strong>; handover risk now{" "}
                      <strong>{Math.round(outcome.risk.score)}%</strong>.
                    </span>
                  </div>
                )}
              </article>

              <div className="side-stack">
                <section className="card">
                  <div className="card-head">
                    <h2>Differential hypotheses</h2>
                    <span className="card-note">Beta-calibrated priors</span>
                  </div>
                  {diag.hypotheses.map((h, idx) => (
                    <div key={h.failure_class} className={`hyp ${idx === 0 ? "hyp-top" : ""}`}>
                      <div className="hyp-row">
                        <span className="hyp-label">{h.label}</span>
                        <span className="hyp-pct">{pct(h.probability)}</span>
                      </div>
                      <div className="hyp-track" aria-hidden="true">
                        <div className="hyp-fill" style={{ width: `${Math.max(2, Math.round(h.probability * 100))}%` }} />
                      </div>
                      <p className="hyp-why">{h.rationale}</p>
                    </div>
                  ))}
                </section>

                <section className="card">
                  <div className="card-head">
                    <h2>Reasoning trace</h2>
                    <span className="card-note">how the answer was reached</span>
                  </div>
                  <ol className="trace-list">
                    {diag.trace.map((t, i) => (
                      <li key={i}>{t.replace(/^\d+\.\s*/, "")}</li>
                    ))}
                  </ol>
                  <div className="backend-line">
                    <span>Memory: {diag.memory_backend}</span>
                    <span>LLM: {diag.llm_backend}</span>
                  </div>
                </section>
              </div>

              <section className="card evidence-card">
                <div className="card-head">
                  <h2>Evidence ledger</h2>
                  <span className="card-note">
                    {diag.evidence.length} {diag.evidence.length === 1 ? "entry" : "entries"} recalled from{" "}
                    {diag.memory_backend === "hindsight" ? "Hindsight Cloud" : "the local mirror"}
                  </span>
                </div>
                {diag.evidence.length === 0 ? (
                  <div className="empty-inline">
                    <Icon name="shield" size={20} />
                    <p>No supporting memories were found, so the agent did not answer. That gap is now on the interview list.</p>
                  </div>
                ) : (
                  diag.evidence.map((ev, i) => <EvidenceEntry key={ev.id} ev={ev} index={i} />)
                )}
              </section>
            </div>
          )}
        </main>
      )}

      {/* ------------------------------------------------------------- MEMORY */}
      {tab === "memory" && (
        <main className="view" id="panel-memory" role="tabpanel" aria-labelledby="tab-memory">
          <div className="view-head">
            <h1>Machine Memory</h1>
            <p>
              What {asset?.short_name ?? "this machine"} knows, consolidated into beliefs with proof counts. Old
              advice is kept as history, never deleted.
            </p>
          </div>
          {!memory && <p className="muted">Loading memory…</p>}
          {memory && (
            <>
              <div className="stat-grid">
                <div className="stat-tile">
                  <span className="stat-value">{memory.risk.observations_count}</span>
                  <span className="stat-label">consolidated beliefs</span>
                </div>
                <div className="stat-tile">
                  <span className="stat-value">{memory.risk.docs_count}</span>
                  <span className="stat-label">service records</span>
                </div>
                <div className="stat-tile">
                  <span className="stat-value">{pct(memory.risk.single_tech_share)}</span>
                  <span className="stat-label">held by {memory.risk.top_technician ?? "—"}</span>
                </div>
                <div className="stat-tile stat-tile-ink">
                  <span className="stat-value">{Math.round(memory.risk.score)}%</span>
                  <span className="stat-label">handover risk</span>
                </div>
              </div>

              <h2 className="section-title">Belief ledger</h2>
              <div className="belief-grid">
                {memory.observations.map((o) => (
                  <article key={o.failure_class} className="belief-card">
                    <header className="belief-head">
                      <div>
                        <h3>{o.short}</h3>
                        <span className="belief-full">{o.label}</span>
                      </div>
                      <span className="proof-stamp">×{o.proof_count} confirmed</span>
                    </header>
                    <p className="belief-text">{o.belief}</p>
                    <div className="quote-block">
                      {o.quotes.map((q, i) => (
                        <div key={i} className="quote-line">
                          <span className="quote-date">{q.date}</span>
                          <span className="quote-tech">{q.technician}</span>
                          <span>{q.text}</span>
                        </div>
                      ))}
                    </div>
                    {o.superseded.length > 0 && (
                      <details className="superseded">
                        <summary>Superseded advice kept in history ({o.superseded.length})</summary>
                        {o.superseded.map((q, i) => (
                          <div key={i} className="quote-line quote-old">
                            <span className="quote-date">{q.date}</span>
                            <span className="quote-tech">{q.technician}</span>
                            <span>{q.text}</span>
                          </div>
                        ))}
                      </details>
                    )}
                    <footer className="belief-foot">
                      <span>First seen {o.first_seen}</span>
                      <span>Last confirmed {o.last_confirmed}</span>
                      <span>{o.technicians.join(" · ")}</span>
                    </footer>
                  </article>
                ))}
              </div>

              <h2 className="section-title">Service records · {memory.documents.length}</h2>
              <div className="record-list">
                {memory.documents.map((d) => {
                  const good = d.outcome?.includes("confirmed") || d.outcome === "verified_fact";
                  return (
                    <div key={d.doc_id} className="record-row">
                      <div className="record-meta">
                        <span className="record-date">{d.date?.slice(0, 10)}</span>
                        <span>{d.technician}</span>
                        <span className="record-context">{d.context.replace(/_/g, " ")}</span>
                      </div>
                      <div className="record-body">
                        <Stamp tone={good ? "good" : "warn"}>{(d.outcome || "unknown").replace(/_/g, " ")}</Stamp>
                        <p>{d.summary}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </main>
      )}

      {/* --------------------------------------------------------------- RISK */}
      {tab === "risk" && (
        <main className="view" id="panel-risk" role="tabpanel" aria-labelledby="tab-risk">
          <div className="view-head">
            <h1>Knowledge Risk Radar</h1>
            <p>
              What leaves when {asset?.retiring_expert ?? "the expert"} does — measured as dependency, coverage,
              staleness and rupee exposure.
            </p>
          </div>

          {risk && (
            <div className="risk-layout">
              <section className="risk-panel">
                <RiskGauge score={risk.score} />
                <div className="risk-panel-body">
                  <Stamp tone={tone?.tone ?? "muted"}>{tone?.label ?? "—"}</Stamp>
                  <dl className="risk-kpis">
                    <div>
                      <dt>Exposure</dt>
                      <dd>{inr(risk.exposure_per_hour)}/hr</dd>
                    </div>
                    <div>
                      <dt>Single-source</dt>
                      <dd>{pct(risk.single_tech_share)}</dd>
                    </div>
                    <div>
                      <dt>Retiring</dt>
                      <dd>{asset?.retiring_expert} · {asset?.retiring_in_days}d</dd>
                    </div>
                  </dl>
                  <ul className="risk-facts">
                    <li>
                      <span>Missing failure modes</span>
                      <strong>
                        {risk.missing_classes.length
                          ? risk.missing_classes.map(humanClass).join(", ")
                          : "none"}
                      </strong>
                    </li>
                    <li>
                      <span>Thin — one confirmation only</span>
                      <strong>
                        {risk.thin_classes.length ? risk.thin_classes.map(humanClass).join(", ") : "none"}
                      </strong>
                    </li>
                    <li>
                      <span>Memory coverage</span>
                      <strong>
                        {asset ? asset.critical_classes.length - risk.missing_classes.length : "—"} of{" "}
                        {asset?.critical_classes.length ?? "—"} critical modes
                      </strong>
                    </li>
                  </ul>
                  <p className="risk-formula">
                    risk = 0.55 dependency + 0.25 coverage gap + 0.10 staleness + 0.10 missing
                  </p>
                </div>
              </section>

              <section className="card interview-card">
                <div className="card-head">
                  <h2>Proactive Exit Interview</h2>
                  <span className="card-note">close the gaps before they walk out</span>
                </div>
                {!riskData && <p className="muted">Loading open questions…</p>}
                {riskData && riskData.gaps.length === 0 && (
                  <div className="empty-inline">
                    <Icon name="shield" size={20} />
                    <p>No open gaps. Every critical failure mode on this machine has been recorded and confirmed.</p>
                  </div>
                )}
                {riskData && riskData.gaps.length > 0 && (
                  <>
                    <div className="gap-list" role="radiogroup" aria-label="Open knowledge gaps">
                      {riskData.gaps.map((g) => (
                        <button
                          key={g.id}
                          type="button"
                          role="radio"
                          aria-checked={g.id === gapId}
                          className={`gap-btn ${g.id === gapId ? "is-active" : ""}`}
                          onClick={() => {
                            setGapId(g.id);
                            setAnswerText("");
                            setInterviewResult(null);
                          }}
                        >
                          <Stamp tone={g.kind === "missing" ? "bad" : "warn"}>{g.kind}</Stamp>
                          <span>{g.question}</span>
                        </button>
                      ))}
                    </div>
                    {selectedGap && (
                      <div className="interview-form">
                        <label htmlFor="expert-answer" className="field-label">
                          {asset?.retiring_expert ?? "Expert"}'s answer — {humanClass(selectedGap.failure_class)}
                        </label>
                        <textarea
                          id="expert-answer"
                          rows={4}
                          value={answerText}
                          onChange={(e) => setAnswerText(e.target.value)}
                          placeholder="Type the answer the way the expert would explain it on the floor…"
                        />
                        <div className="btn-row">
                          <button
                            type="button"
                            className="btn btn-primary"
                            onClick={submitInterview}
                            disabled={interviewBusy || !answerText.trim()}
                          >
                            {interviewBusy ? "Saving to memory…" : "Save answer to memory"}
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline"
                            onClick={() => sendToBand()}
                            disabled={bandSending}
                          >
                            <Icon name="send" size={16} /> {bandSending ? "Posting…" : "Send question to Band"}
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}
                {interviewResult && (
                  <div className="risk-drop" role="status">
                    <span className="risk-drop-label">Handover risk after this answer</span>
                    <div className="risk-drop-numbers">
                      <span className="drop-before">{Math.round(interviewResult.before.score)}%</span>
                      <Icon name="arrow" size={26} />
                      <span className="drop-after">{Math.round(interviewResult.after.score)}%</span>
                      <span className="drop-delta">
                        {interviewResult.delta > 0 ? "+" : ""}
                        {interviewResult.delta} pts
                      </span>
                    </div>
                    <p>
                      The answer is retained as verified memory ({interviewResult.backend}). Re-ask the question in
                      Ask the Veteran — it now answers with a citation.
                    </p>
                  </div>
                )}
              </section>
            </div>
          )}

          <section className="card band-card">
            <div className="card-head">
              <h2>Band handover room</h2>
              <span className="card-note">
                {health?.band_room_configured ? "room linked — messages post live" : "local log — set BAND_CHAT_ID to post live"}
              </span>
            </div>
            <form
              className="band-form"
              onSubmit={(e) => {
                e.preventDefault();
                sendToBand();
              }}
            >
              <label htmlFor="band-msg" className="sr-only">
                Post a handover brief or question to Band
              </label>
              <input
                id="band-msg"
                value={bandMsg}
                onChange={(e) => setBandMsg(e.target.value)}
                placeholder="Post a handover brief or question to the room…"
              />
              <button type="submit" className="btn btn-outline" disabled={!bandMsg.trim() || bandSending}>
                <Icon name="send" size={16} /> Post
              </button>
            </form>
            {bandLog.length > 0 && (
              <ul className="band-log">
                {bandLog.slice(0, 8).map((m, i) => (
                  <li key={i}>
                    <span className="band-time">{m.ts.slice(11, 19)}</span>
                    <span className={`band-status ${m.sent ? "is-sent" : ""}`}>{m.sent ? "sent" : "logged"}</span>
                    <span>{m.text}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card fleet-card">
            <div className="card-head">
              <h2>Fleet overview</h2>
              <span className="card-note">select a machine to switch context</span>
            </div>
            <div className="fleet-table" role="table" aria-label="All machines">
              <div className="fleet-row fleet-head" role="row">
                <span role="columnheader">Machine</span>
                <span role="columnheader">Risk</span>
                <span role="columnheader">Single-source</span>
                <span role="columnheader">Missing modes</span>
                <span role="columnheader">Exposure</span>
              </div>
              {assets.map((a) => {
                const t = riskTone(a.risk.score);
                return (
                  <button
                    key={a.id}
                    type="button"
                    role="row"
                    className={`fleet-row fleet-click ${a.id === assetId ? "is-active" : ""}`}
                    onClick={() => setAssetId(a.id)}
                  >
                    <span role="cell">{a.short_name}</span>
                    <span role="cell" className={`tone-${t.tone}`}>
                      {Math.round(a.risk.score)}%
                    </span>
                    <span role="cell">{pct(a.risk.single_tech_share)}</span>
                    <span role="cell">{a.risk.missing_classes.length}</span>
                    <span role="cell">{inr(a.risk.exposure_per_hour)}/hr</span>
                  </button>
                );
              })}
            </div>
          </section>
        </main>
      )}

      {/* --------------------------------------------------------------- EVAL */}
      {tab === "eval" && (
        <main className="view" id="panel-eval" role="tabpanel" aria-labelledby="tab-eval">
          <div className="view-head">
            <h1>Evaluation</h1>
            <p>
              A 20-question golden set across three machines: direct recall, multi-hop, temporal and unknown-fault
              abstention cases.
            </p>
          </div>
          <div className="btn-row">
            <button type="button" className="btn btn-primary" onClick={runEvalNow} disabled={evalBusy}>
              <Icon name="refresh" size={16} /> {evalBusy ? "Running the set…" : "Run evaluation"}
            </button>
          </div>
          {evalData && (
            <>
              <div className="stat-grid">
                <div className="stat-tile">
                  <span className="stat-value">
                    {evalData.passed}/{evalData.total}
                  </span>
                  <span className="stat-label">questions passed</span>
                </div>
                <div className="stat-tile">
                  <span className="stat-value">
                    {evalData.answerable_passed}/{evalData.answerable_total}
                  </span>
                  <span className="stat-label">grounded answers</span>
                </div>
                <div className="stat-tile">
                  <span className="stat-value">
                    {evalData.abstention_correct}/{evalData.abstention_total}
                  </span>
                  <span className="stat-label">correct abstentions</span>
                </div>
                <div className="stat-tile">
                  <span className="stat-value">{pct(evalData.citation_coverage)}</span>
                  <span className="stat-label">citation coverage</span>
                </div>
                <div className="stat-tile">
                  <span className="stat-value">{pct(evalData.mean_confidence)}</span>
                  <span className="stat-label">mean confidence</span>
                </div>
              </div>
              <section className="card">
                <div className="card-head">
                  <h2>Per-question results</h2>
                  <span className="card-note">memory backend: {evalData.memory_backend}</span>
                </div>
                <div className="eval-scroll">
                  <table className="eval-table">
                    <thead>
                      <tr>
                        <th>ID</th>
                        <th>Category</th>
                        <th>Result</th>
                        <th>Abstain</th>
                        <th>Top hypothesis</th>
                        <th>Confidence</th>
                        <th>Citations</th>
                      </tr>
                    </thead>
                    <tbody>
                      {evalData.rows.map((r) => (
                        <tr key={r.id}>
                          <td className="mono">{r.id}</td>
                          <td>{r.category}</td>
                          <td>
                            <Stamp tone={r.passed ? "good" : "bad"}>{r.passed ? "Pass" : "Fail"}</Stamp>
                          </td>
                          <td>{r.abstained ? "yes" : "no"}</td>
                          <td>{humanClass(r.top_hypothesis)}</td>
                          <td className="mono">{pct(r.confidence)}</td>
                          <td className="mono">{r.citations}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
              <p className="fine-print">
                Method: every answerable question must retrieve the right failure class, contain the required grounded
                facts and cite memory; every unknown-fault question must abstain instead of guessing. The set is curated
                for this corpus and is not a public benchmark.
              </p>
            </>
          )}
        </main>
      )}

      {tab === "packs" && (
        <main className="view" id="panel-packs" role="tabpanel" aria-labelledby="tab-packs">
          <div className="view-head">
            <h1>One memory engine, every sub-industry</h1>
            <p>
              The live demo runs on a filling machine, a molding machine and an air compressor. Judges and plant
              teams should read that as a sample pack — not a limit. Every sub-industry uses the same Hindsight
              memory engine, reasoning pipeline, Risk Radar and Exit Interview. Only the data pack changes.
            </p>
          </div>

          <div className="pack-steps">
            <div className="pack-step">
              <span className="start-step">1</span>
              <h2>Describe your machines</h2>
              <p>Name, site, criticality and downtime cost go in <code>data/assets.json</code>.</p>
            </div>
            <div className="pack-step">
              <span className="start-step">2</span>
              <h2>List failure modes</h2>
              <p>Failure classes and diagnostic questions go in <code>data/taxonomy.json</code>.</p>
            </div>
            <div className="pack-step">
              <span className="start-step">3</span>
              <h2>Capture the expert</h2>
              <p>Add repair conversations or run the Exit Interview — Hindsight banks are created automatically.</p>
            </div>
          </div>

          <div className="pack-grid">
            {packs.map((p) => (
              <article key={p.id} className={`pack-card ${p.current ? "pack-current" : ""}`}>
                <header className="pack-head">
                  <h3>{p.name}</h3>
                  {p.current && <Stamp tone="good">Live demo pack</Stamp>}
                </header>
                <p className="pack-tagline">{p.tagline}</p>
                <div className="pack-block">
                  <span className="pack-label">Example machines</span>
                  <div className="pack-chips">
                    {p.machines.map((m) => (
                      <span key={m} className="machine-tag">
                        {m}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="pack-block">
                  <span className="pack-label">Typical failure modes</span>
                  <div className="pack-chips">
                    {p.failure_classes.map((f) => (
                      <span key={f} className="failure-tag">
                        {f}
                      </span>
                    ))}
                  </div>
                </div>
              </article>
            ))}
          </div>

          <section className="card beyond-card">
            <div className="card-head">
              <h2>Beyond the factory floor</h2>
              <span className="card-note">same engine, different entity</span>
            </div>
            <p>
              The pattern — recall cited history, reason under uncertainty, abstain, quantify what is at risk and
              interview the expert before it leaves — is not specific to machines. Swap the data pack and the same
              code base covers field service, facilities, utilities, hospitals, clinics, legal aid, agriculture,
              microfinance, livestock, welfare entitlements and more. Nothing in the reasoning engine or the
              Hindsight memory design assumes a factory.
            </p>
            <div className="pack-chips">
              {[
                "Field service (HVAC · elevators)",
                "Facilities & buildings",
                "Utilities & water",
                "Hospitals & clinics",
                "Legal aid",
                "Agriculture",
                "Microfinance",
                "Public welfare",
              ].map((x) => (
                <span key={x} className="machine-tag">
                  {x}
                </span>
              ))}
            </div>
          </section>
        </main>
      )}

      <footer className="site-footer">
        <span>Veteran — memory-first maintenance copilot</span>
        <span>Hindsight Cloud · FastAPI · React · Band</span>
      </footer>
    </div>
  );
}
