// ============================================================================
// Monitor Factory — Pluggable monitoring providers
// ============================================================================

import { MonitoringConfig, MonitoringStatus } from "../types";
import { AxiomMonitor } from "./axiom";
import { DatadogMonitor } from "./datadog";
import { CloudWatchMonitor } from "./cloudwatch";

export interface IMonitor {
  watch(): Promise<MonitoringStatus>;
}

export function createMonitor(config: MonitoringConfig): IMonitor | null {
  switch (config.provider) {
    case "axiom":
      return new AxiomMonitor(config);
    case "datadog":
      return new DatadogMonitor(config);
    case "cloudwatch":
      return new CloudWatchMonitor(config);
    case "prometheus":
      // TODO: Prometheus provider
      return null;
    case "none":
      return null;
    default:
      return null;
  }
}
