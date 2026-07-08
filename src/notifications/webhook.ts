import { NotificationConfig, HarnessResult } from "../types";
import { INotifier, formatResult } from "./index";

export class WebhookNotifier implements INotifier {
  private config: NotificationConfig;

  constructor(config: NotificationConfig) {
    this.config = config;
  }

  async notify(result: HarnessResult): Promise<void> {
    const url = this.config.config.url;
    const headers = this.config.config.headers || { "Content-Type": "application/json" };
    const method = this.config.config.method || "POST";

    if (!url) {
      console.warn("No webhook URL configured");
      return;
    }

    await fetch(url, {
      method,
      headers,
      body: JSON.stringify({
        event: "release-harness",
        result,
        formatted: formatResult(result),
        timestamp: new Date().toISOString(),
      }),
    });
  }
}
