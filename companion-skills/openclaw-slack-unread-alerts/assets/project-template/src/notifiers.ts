import { OpenClawClient } from "./openclaw";
import type pino from "pino";
import type { AppConfig, NotifierType } from "./config";

export interface Notifier {
  notify(message: string): Promise<void>;
}

class ConsoleNotifier implements Notifier {
  constructor(private readonly logger: pino.Logger) {}

  async notify(message: string): Promise<void> {
    this.logger.info({ notification: message }, "Console notification sent.");
  }
}

class OpenClawTelegramNotifier implements Notifier {
  constructor(private readonly openClaw: OpenClawClient) {}

  async notify(message: string): Promise<void> {
    await this.openClaw.sendTelegram(message);
  }
}

class TelegramNotifier implements Notifier {
  constructor(
    private readonly logger: pino.Logger,
    private readonly botToken: string,
    private readonly chatId: string
  ) {}

  async notify(message: string): Promise<void> {
    const response = await fetch(`https://api.telegram.org/bot${this.botToken}/sendMessage`, {
      method: "POST",
      headers: {
        "content-type": "application/json"
      },
      body: JSON.stringify({
        chat_id: this.chatId,
        text: message,
        disable_web_page_preview: true
      })
    });

    if (!response.ok) {
      const body = await response.text();
      throw new Error(`Telegram notifier failed with ${response.status}: ${body}`);
    }

    this.logger.info("Telegram notification sent.");
  }
}

class WebhookNotifier implements Notifier {
  constructor(
    private readonly logger: pino.Logger,
    private readonly url: string
  ) {}

  async notify(message: string): Promise<void> {
    const response = await fetch(this.url, {
      method: "POST",
      headers: {
        "content-type": "application/json"
      },
      body: JSON.stringify({
        text: message,
        source: "slack-unread-watcher",
        timestamp: new Date().toISOString()
      })
    });

    if (!response.ok) {
      const body = await response.text();
      throw new Error(`Webhook notifier failed with ${response.status}: ${body}`);
    }

    this.logger.info("Webhook notification sent.");
  }
}

class WechatWorkNotifier implements Notifier {
  constructor(
    private readonly logger: pino.Logger,
    private readonly url: string
  ) {}

  async notify(message: string): Promise<void> {
    const response = await fetch(this.url, {
      method: "POST",
      headers: {
        "content-type": "application/json"
      },
      body: JSON.stringify({
        msgtype: "text",
        text: {
          content: message
        }
      })
    });

    if (!response.ok) {
      const body = await response.text();
      throw new Error(`WeChat Work notifier failed with ${response.status}: ${body}`);
    }

    this.logger.info("WeChat Work notification sent.");
  }
}

export function createNotifier(config: AppConfig, logger: pino.Logger, openClaw?: OpenClawClient): Notifier {
  const factories: Record<NotifierType, () => Notifier> = {
    console: () => new ConsoleNotifier(logger),
    openclaw_telegram: () => new OpenClawTelegramNotifier(openClaw!),
    telegram: () => new TelegramNotifier(logger, config.telegramBotToken!, config.telegramChatId!),
    webhook: () => new WebhookNotifier(logger, config.webhookUrl!),
    wechat_work: () => new WechatWorkNotifier(logger, config.wechatWorkWebhookUrl!)
  };

  return factories[config.notifier]();
}
