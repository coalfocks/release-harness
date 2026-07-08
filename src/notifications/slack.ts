import { NotificationConfig, HarnessResult } from "../types";
import { INotifier, formatResult } from "./index";

export class SlackNotifier implements INotifier {
  private config: NotificationConfig;

  constructor(config: NotificationConfig) {
    this.config = config;
  }

  async notify(result: HarnessResult): Promise<void> {
    const webhookUrl = this.config.config.webhook_url || process.env.SLACK_WEBHOOK_URL;
    const channel = this.config.config.channel;

    if (!webhookUrl) {
      console.warn("No Slack webhook URL configured");
      return;
    }

    const message = formatResult(result);

    const payload: any = { text: message };
    if (channel) payload.channel = channel;

    await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  }
}
