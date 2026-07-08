import { NotificationConfig, HarnessResult } from "../types";
import { INotifier, formatResult } from "./index";

export class TelegramNotifier implements INotifier {
  private config: NotificationConfig;

  constructor(config: NotificationConfig) {
    this.config = config;
  }

  async notify(result: HarnessResult): Promise<void> {
    const botToken = this.config.config.bot_token || process.env.TELEGRAM_BOT_TOKEN;
    const chatId = this.config.config.chat_id || process.env.TELEGRAM_CHAT_ID;

    if (!botToken || !chatId) {
      console.warn("Telegram bot_token or chat_id not configured");
      return;
    }

    const message = formatResult(result);

    await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: message,
        parse_mode: "Markdown",
      }),
    });
  }
}
