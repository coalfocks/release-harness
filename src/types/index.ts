// ============================================================================
// Core Types — The shared vocabulary of the entire harness
// ============================================================================

export type ChangeCategory =
  | "frontend"
  | "backend"
  | "billing"
  | "auth"
  | "infra"
  | "database"
  | "config"
  | "docs"
  | "test"
  | "unknown";

export type GateType =
  | "lint"
  | "test"
  | "snapshot"
  | "integration"
  | "smoke"
  | "security-scan"
  | "dry-run"
  | "plan-review"
  | "manual-approval"
  | "custom";

export type GateStatus = "pass" | "fail" | "skip" | "pending" | "warn";

export type Severity = "info" | "low" | "medium" | "high" | "critical";

export interface DiffFile {
  path: string;
  additions: number;
  deletions: number;
  status: "added" | "modified" | "removed" | "renamed";
  category: ChangeCategory;
}

export interface DiffAnalysis {
  files: DiffFile[];
  categories: ChangeCategory[];
  summary: string;
  riskLevel: Severity;
  riskReasons: string[];
}

export interface GateResult {
  gate: GateType;
  status: GateStatus;
  message: string;
  durationMs?: number;
  artifacts?: Record<string, string>;
}

export interface HarnessConfig {
  project: ProjectConfig;
  change_types: Record<string, ChangeTypeConfig>;
  monitoring?: MonitoringConfig;
  deployment?: DeploymentConfig;
  analysis?: AnalysisConfig;
  notifications?: NotificationConfig;
}

export interface ProjectConfig {
  name: string;
  language: string;
  root?: string;
}

export interface ChangeTypeConfig {
  paths: string[];
  gates: GateType[];
  approvers?: string[];
  custom_gates?: CustomGate[];
}

export interface CustomGate {
  name: string;
  command: string;
  required: boolean;
}

export interface MonitoringConfig {
  provider: "axiom" | "datadog" | "cloudwatch" | "prometheus" | "none";
  config: Record<string, any>;
  error_threshold?: number;
  latency_threshold_ms?: number;
  watch_duration_seconds?: number;
}

export interface DeploymentConfig {
  strategy: "staged" | "direct" | "blue-green" | "canary";
  environments: EnvironmentConfig[];
}

export interface EnvironmentConfig {
  name: string;
  auto_promote: boolean;
  smoke_tests: boolean;
  rollback_on_failure: boolean;
  provider?: "aws" | "vercel" | "fly" | "custom";
  provider_config?: Record<string, any>;
}

export interface AnalysisConfig {
  provider: "openai" | "anthropic" | "google" | "local" | "none";
  model?: string;
  api_key?: string;
  prompt_template?: string;
}

export interface NotificationConfig {
  provider: "slack" | "telegram" | "discord" | "webhook" | "none";
  config: Record<string, any>;
}

export interface HarnessResult {
  prNumber: number;
  repo: string;
  analysis: DiffAnalysis;
  gateResults: GateResult[];
  deploymentStatus?: DeploymentStatus;
  monitoringStatus?: MonitoringStatus;
  overallStatus: "success" | "failed" | "rolled-back" | "blocked";
  timestamp: string;
}

export interface DeploymentStatus {
  environment: string;
  version: string;
  promoted: boolean;
  rolledBack: boolean;
}

export interface MonitoringStatus {
  watched: boolean;
  errorRate?: number;
  latencyMs?: number;
  anomalies: string[];
  durationSeconds: number;
}
