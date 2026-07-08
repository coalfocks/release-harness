import { MonitoringConfig, MonitoringStatus } from "../types";
import { IMonitor } from "./index";

export class DatadogMonitor implements IMonitor {
  private config: MonitoringConfig;

  constructor(config: MonitoringConfig) {
    this.config = config;
  }

  async watch(): Promise<MonitoringStatus> {
    const apiKey = this.config.config.api_key || process.env.DATADOG_API_KEY;
    const appKey = this.config.config.app_key || process.env.DATADOG_APP_KEY;
    const duration = this.config.watch_duration_seconds || 900;

    if (!apiKey || !appKey) {
      return {
        watched: false,
        anomalies: ["DATADOG_API_KEY or DATADOG_APP_KEY not set"],
        durationSeconds: 0,
      };
    }

    // Query Datadog Metrics API for error rate
    const errorQuery = "sum:http.errors.rate{env:production}.as_count() / sum:http.requests.total{env:production}.as_count() * 100";
    const latencyQuery = "p99:http.request.duration{env:production}";

    try {
      const now = Math.floor(Date.now() / 1000);
      const from = now - duration;

      const [errorRes, latencyRes] = await Promise.all([
        fetch(
          `https://api.datadoghq.com/api/v1/query?from=${from}&to=${now}&query=${encodeURIComponent(errorQuery)}`,
          { headers: { "DD-API-KEY": apiKey, "DD-APPLICATION-KEY": appKey } }
        ),
        fetch(
          `https://api.datadoghq.com/api/v1/query?from=${from}&to=${now}&query=${encodeURIComponent(latencyQuery)}`,
          { headers: { "DD-API-KEY": apiKey, "DD-APPLICATION-KEY": appKey } }
        ),
      ]);

      const errorData = await errorRes.json();
      const latencyData = await latencyRes.json();

      const errorRate = errorData.series?.[0]?.pointlist?.slice(-1)?.[0]?.[1] || 0;
      const latency = latencyData.series?.[0]?.pointlist?.slice(-1)?.[0]?.[1] || 0;

      const anomalies: string[] = [];
      const errorThreshold = (this.config.error_threshold || 0.05) * 100;
      if (errorRate > errorThreshold) {
        anomalies.push(`Error rate ${errorRate.toFixed(2)}% exceeds threshold ${errorThreshold}%`);
      }

      const latencyThreshold = this.config.latency_threshold_ms;
      if (latencyThreshold && latency > latencyThreshold) {
        anomalies.push(`P99 latency ${latency.toFixed(0)}ms exceeds threshold ${latencyThreshold}ms`);
      }

      return {
        watched: true,
        errorRate: errorRate / 100,
        latencyMs: latency,
        anomalies,
        durationSeconds: duration,
      };
    } catch (err: any) {
      return {
        watched: false,
        anomalies: [`Datadog monitoring error: ${err.message}`],
        durationSeconds: 0,
      };
    }
  }
}
