// ============================================================================
// Notification Factory — Pluggable notification providers
// ============================================================================

import { NotificationConfig, HarnessResult } from "../types";
import { SlackNotifier } from "./slack";
import { TelegramNotifier } from "./telegram";
import { DiscordNotifier } from "./discord";
import { WebhookNotifier } from "./webhook";

export interface INotifier {
  notify(result: HarnessResult): Promise<void>;
}

export function createNotifier(config: NotificationConfig): INotifier | null {
  switch (config.provider) {
    case "slack":
      return new SlackNotifier(config);
    case "telegram":
      return new TelegramNotifier(config);
    case "discord":
      return new DiscordNotifier(config);
    case "webhook":
      return new WebhookNotifier(config);
    case "none":
      return null;
    default:
      return null;
  }
}

export function formatResult(result: HarnessResult): string {
  const emoji =
    result.overallStatus === "success" ? "✅" :
    result.overallStatus === "failed" ? "❌" :
    result.overallStatus === "rolled-back" ? "⏪" :
    "⏸️";

  const lines: string[] = [
    `${emoji} Release Harness — PR #${result.prNumber}`,
    ``,
    `Status: **${result.overallStatus.toUpperCase()}**`,
    `Risk: ${result.analysis.riskLevel.toUpperCase()}`,
    ``,
    `📊 Diff: ${result.analysis.summary}`,
  ];

  if (result.analysis.riskReasons.length > 0) {
    lines.push(``, `⚠️ Risk factors:`);
    for (const reason of result.analysis.riskReasons) {
      lines.push(`  • ${reason}`);
    }
  }

  if (result.gateResults.length > 0) {
    lines.push(``, `🔒 Gates:`);
    for (const gate of result.gateResults) {
      const statusEmoji =
        gate.status === "pass" ? "✅" :
        gate.status === "fail" ? "❌" :
        gate.status === "skip" ? "⏭️" :
        gate.status === "warn" ? "⚠️" :
        "⏸️";
      lines.push(`  ${statusEmoji} ${gate.gate}: ${gate.message.split("\n")[0]}`);
    }
  }

  if (result.deploymentStatus) {
    lines.push(``, `🚀 Deploy: ${result.deploymentStatus.environment} @ ${result.deploymentStatus.version}`);
    if (result.deploymentStatus.rolledBack) {
      lines.push(`  ⏩ Rolled back due to monitoring failure`);
    }
  }

  if (result.monitoringStatus?.watched) {
    const errorPct = ((result.monitoringStatus.errorRate || 0) * 100).toFixed(2);
    lines.push(``, `📈 Monitor: ${errorPct}% error rate`);
    if (result.monitoringStatus.anomalies.length > 0) {
      lines.push(`  ⚠️ ${result.monitoringStatus.anomalies.join(", ")}`);
    }
  }

  return lines.join("\n");
}
