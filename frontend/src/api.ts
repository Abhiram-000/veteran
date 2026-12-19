import type {
  AssetSummary,
  BandMessage,
  Diagnosis,
  EvalData,
  Health,
  InterviewResult,
  MemoryData,
  OutcomeResult,
  PacksResponse,
  RiskData,
} from "./types";

export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`${res.status} ${detail.slice(0, 240)}`);
  }
  return (await res.json()) as T;
}

const json = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export const getHealth = () => api<Health>("/api/health");
export const getPacks = () => api<PacksResponse>("/api/industry-packs");
export const getAssets = () => api<AssetSummary>("/api/assets");
export const getMemory = (assetId: string) => api<MemoryData>(`/api/assets/${assetId}/memory`);
export const getRisk = (assetId: string) => api<RiskData>(`/api/risk/${assetId}`);
export const getEval = () => api<EvalData>("/api/eval");
export const runEval = () => api<EvalData>("/api/eval?run=true");
export const getBandLog = () => api<{ messages: BandMessage[] }>("/api/band/log");

export const diagnose = (query: string, assetId: string) =>
  api<Diagnosis>("/api/diagnose", json({ query, asset_id: assetId }));

export const postOutcome = (args: {
  assetId: string;
  failureClass: string;
  confirmed: boolean;
  query: string;
  answer: string;
}) =>
  api<OutcomeResult>(
    "/api/outcome",
    json({
      asset_id: args.assetId,
      failure_class: args.failureClass,
      confirmed: args.confirmed,
      query: args.query,
      answer: args.answer,
    })
  );

export const postInterview = (assetId: string, failureClass: string, answer: string) =>
  api<InterviewResult>(
    "/api/interview/answer",
    json({ asset_id: assetId, failure_class: failureClass, answer })
  );

export const postBand = (text: string) =>
  api<{ sent: boolean; backend: string }>("/api/band/message", json({ text }));
