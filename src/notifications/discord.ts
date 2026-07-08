import { NotificationConfig, HarnessResult } from "../types";
import { INotifier, formatResult } from "./index";

export class DiscordNotifier implements INotifier {
  private config: NotificationConfig;

  constructor(config: NotificationConfig) {
    this.config = config;
  }

  async notify(result: HarnessResult): Promise<void> {
    const webhookUrl = this.config.config.webhook_url || process.env.DISCORD_WEBHOOK_URL;

    if (!webhookUrl) {
      console.warn("No Discord webhook URL configured");
      return;
    }

    const message = formatResult(result);

    const color =
      result.overallStatus === "success" ? 0x00ff00 :
      result.overallStatus === "failed" ? 0xff0000 :
      result.overallStatus === "rolled-back" ? 0xff9900 :
      0xffff00;

    await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        embeds: [
          {
            title: `Release Harness — PR #${result.prNumber}`,
            description: message,
            color,
            timestamp: result.timestamp,
          },
        ],
      }),
    });
  }
}
