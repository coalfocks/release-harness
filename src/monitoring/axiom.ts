import { MonitoringConfig, MonitoringStatus } from "../types";
import { IMonitor } from "./index";

export class AxiomMonitor implements IMonitor {
  private config: MonitoringConfig;

  constructor(config: MonitoringConfig) {
    this.config = config;
  }

  async watch(): Promise<MonitoringStatus> {
    const apiKey = this.config.config.api_key || process.env.AXIOM_API_KEY;
    const orgId = this.config.config.org_id || process.env.AXIOM_ORG_ID;
    const dataset = this.config.config.dataset || process.env.AXIOM_DATASET || "default";
    const duration = this.config.watch_duration_seconds || 900; // 15 min default
    const errorThreshold = this.config.error_threshold || 0.05;

    if (!apiKey) {
      return {
        watched: false,
        anomalies: ["AXIOM_API_KEY not set"],
        durationSeconds: 0,
      };
    }

    // Query Axiom for error rate in the watch window
    const query = {
      startTime: `now-${duration}s`,
      endTime: "now",
      resolution: "auto",
      aggregations: [
        {
          alias: "total_requests",
          op: "count",
        },
        {
          alias: "errors",
          op: "count",
          filter: {
            field: "level",
            op: "eq",
            value: "error",
          },
        },
        {
          alias: "p99_latency",
          op: "p99",
          field: "duration_ms",
        },
      ],
    };

    try {
      const response = await fetch(
        `https://api.axiom.co/v1/datasets/${dataset}/query`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "X-Axiom-Org-ID": orgId || "",
            "Content-Type": "application/json",
          },
          body: JSON.stringify(query),
        }
      );

      if (!response.ok) {
        throw new Error(`Axiom API error: ${response.status}`);
      }

      const data = await response.json();
      const total = data.aggregations?.series?.[0]?.total_requests || 0;
      const errors = data.aggregations?.series?.[0]?.errors || 0;
      const latency = data.aggregations?.series?.[0]?.p99_latency || 0;

      const errorRate = total > 0 ? errors / total : 0;

      const anomalies: string[] = [];
      if (errorRate > errorThreshold) {
        anomalies.push(
          `Error rate ${(errorRate * 100).toFixed(2)}% exceeds threshold ${(errorThreshold * 100).toFixed(2)}%`
        );
      }

      const latencyThreshold = this.config.latency_threshold_ms;
      if (latencyThreshold && latency > latencyThreshold) {
        anomalies.push(
          `P99 latency ${latency}ms exceeds threshold ${latencyThreshold}ms`
        );
      }

      return {
        watched: true,
        errorRate,
        latencyMs: latency,
        anomalies,
        durationSeconds: duration,
      };
    } catch (err: any) {
      return {
        watched: false,
        anomalies: [`Axiom monitoring error: ${err.message}`],
        durationSeconds: 0,
      };
    }
  }
}
