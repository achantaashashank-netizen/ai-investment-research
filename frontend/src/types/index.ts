export type AgentStatus = "idle" | "running" | "done" | "error";

export interface AgentState {
  id: string;
  label: string;
  icon: string;
  status: AgentStatus;
  message: string;
  summary: string;
}

export interface ResearchRequest {
  query: string;
  ticker?: string;
}

// Single job reference returned in the create response
export interface ReportRef {
  id: number;
  ticker: string;
}

// POST /api/research response — may be 1 or 2 jobs
export interface CreateResearchResponse {
  reports: ReportRef[];
  query: string;
  comparison: boolean;
}

export interface SSEEvent {
  event: string;
  agent?: string;
  message?: string;
  data?: Record<string, unknown>;
}

export interface FinalReport {
  ticker: string;
  company_name: string;
  query: string;
  current_price: number | null;
  news: NewsOutput;
  fundamental: FundamentalOutput;
  sentiment: SentimentOutput;
  technical: TechnicalOutput;
  recommendation: RecommendationOutput;
}

export interface NewsOutput {
  key_events: { event: string; category: string; impact: string }[];
  overall_tone: string;
  summary: string;
  risk_flags: string[];
  catalysts: string[];
  raw_articles: { title: string; source: string; published: string; url: string }[];
}

export interface FundamentalOutput {
  valuation: string;
  growth_outlook: string;
  financial_health: string;
  key_strengths: string[];
  key_risks: string[];
  summary: string;
  revenue_trend: string;
  profitability_score: number;
  metrics: {
    current_price: number | null;
    market_cap: number | null;
    pe_ratio: number | null;
    forward_pe: number | null;
    revenue_growth: number | null;
    profit_margin: number | null;
    debt_to_equity: number | null;
    beta: number | null;
    "52w_high": number | null;
    "52w_low": number | null;
    analyst_recommendation: string | null;
    target_price: number | null;
    company_name: string;
    sector: string;
  };
}

export interface SentimentOutput {
  score: number;
  label: string;
  institutional_bias: string;
  retail_mood: string;
  key_themes: string[];
  momentum_bias: string;
  contrarian_note: string;
  summary: string;
}

export interface TechnicalOutput {
  trend: string;
  momentum: string;
  rsi_interpretation: string;
  macd_interpretation: string;
  key_levels: { support: number | null; resistance: number | null; target: number | null };
  signals: string[];
  entry_zone: string;
  risk_zone: string;
  technical_score: number;
  summary: string;
  raw_indicators: {
    rsi_14: number | null;
    macd: number | null;
    macd_histogram: number | null;
    ema_50: number | null;
    ema_200: number | null;
    adx_14: number | null;
    current_price: number | null;
    trend: string;
    support: number | null;
    resistance: number | null;
  };
}

export interface RecommendationOutput {
  action: string;
  allocation_pct: number;
  confidence: number;
  time_horizon: string;
  price_target: number | null;
  thesis: string;
  bull_case: string;
  bear_case: string;
  key_catalysts: string[];
  key_risks: string[];
  risk_level: string;
  overall_score: number;
}

export interface SavedReport {
  id: number;
  ticker: string;
  query: string;
  status: string;
  final_report: string | null;
  created_at: string;
}

// Tracks one slot (one ticker) during a research session
export interface ReportSlot {
  id: number;
  ticker: string;
  agents: AgentState[];
  report: FinalReport | null;
  done: boolean;
  error: string | null;
}
