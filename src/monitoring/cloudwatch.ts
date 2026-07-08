import { MonitoringConfig, MonitoringStatus } from "../types";
import { IMonitor } from "./index";
import { execSync } from "child_process";

export class CloudWatchMonitor implements IMonitor {
  private config: MonitoringConfig;

  constructor(config: MonitoringConfig) {
    this.config = config;
  }

  async watch(): Promise<MonitoringStatus> {
    const logGroup = this.config.config.log_group || process.env.CW_LOG_GROUP;
    const region = this.config.config.region || process.env.AWS_REGION || "us-east-1";
    const duration = this.config.watch_duration_seconds || 900;

    if (!logGroup) {
      return {
        watched: false,
        anomalies: ["CW_LOG_GROUP not set"],
        durationSeconds: 0,
      };
    }

    try {
      // Use AWS CLI to query CloudWatch Logs Insights
      const startTime = Math.floor((Date.now() - duration * 1000) / 1000);
      const endTime = Math.floor(Date.now() / 1000);

      const query = execSync(
        `aws logs start-query ` +
          `--log-group-name "${logGroup}" ` +
          `--start-time ${startTime} ` +
          `--end-time ${endTime} ` +
          `--query-string 'fields @timestamp, level, duration_ms ` +
          `| stats count(*) as total, ` +
          `count(level="ERROR" or level="error") as errors, ` +
          `pct(duration_ms, 99) as p99 ` +
          `| sort @timestamp desc' ` +
          `--region ${region} ` +
          `--query 'queryId' --output text`,
        { stdio: "pipe", encoding: "utf-8" }
      ).trim();

      // Wait for query results
      await new Promise((resolve) => setTimeout(resolve, 3000));

      const results = execSync(
        `aws logs get-query-results --query-id "${query}" --region ${region} --output json`,
        { stdio: "pipe", encoding: "utf-8" }
      );

      const parsed = JSON.parse(results);
      const fields = parsed.results?.[0] || [];
      const getField = (name: string) =>
        fields.find((f: any) => f.field === name)?.value || "0";

      const total = parseInt(getField("total")) || 0;
      const errors = parseInt(getField("errors")) || 0;
      const latency = parseFloat(getField("p99")) || 0;

      const errorRate = total > 0 ? errors / total : 0;

      const anomalies: string[] = [];
      const errorThreshold = this.config.error_threshold || 0.05;
      if (errorRate > errorThreshold) {
        anomalies.push(`Error rate ${(errorRate * 100).toFixed(2)}% exceeds threshold`);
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
        anomalies: [`CloudWatch monitoring error: ${err.message}`],
        durationSeconds: 0,
      };
    }
  }
}
