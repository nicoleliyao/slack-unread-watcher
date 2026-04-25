import path from "node:path";
import dotenv from "dotenv";

dotenv.config();

export type NotifierType = "openclaw_telegram" | "telegram" | "webhook" | "wechat_work" | "console";
export type BrowserBackend = "openclaw" | "persistent";

export interface AppConfig {
  slackUrl: string;
  checkIntervalMs: number;
  alertCooldownMs: number;
  browserBackend: BrowserBackend;
  headless: boolean;
  notifier: NotifierType;
  openclawContainerName?: string;
  openclawBrowserProfile?: string;
  openclawBrowserColor?: string;
  openclawBrowserCdpUrl?: string;
  openclawTelegramTarget?: string;
  telegramBotToken?: string;
  telegramChatId?: string;
  webhookUrl?: string;
  wechatWorkWebhookUrl?: string;
  userDataDir: string;
  statusLogEveryChecks: number;
}

const DEFAULT_ALERT_MESSAGE = "\u{1F514} Slack has new unread activity. Please check Slack.";

function parseBoolean(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined) {
    return fallback;
  }

  return value.trim().toLowerCase() === "true";
}

function parsePositiveInt(value: string | undefined, fallback: number, name: string): number {
  if (value === undefined || value.trim() === "") {
    return fallback;
  }

  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`${name} must be a positive integer.`);
  }

  return parsed;
}

function parseNotifier(value: string | undefined): NotifierType {
  const notifier = (value ?? "console").trim() as NotifierType;
  const allowed: NotifierType[] = ["openclaw_telegram", "telegram", "webhook", "wechat_work", "console"];

  if (!allowed.includes(notifier)) {
    throw new Error(`NOTIFIER must be one of: ${allowed.join(", ")}`);
  }

  return notifier;
}

function parseBrowserBackend(value: string | undefined): BrowserBackend {
  const backend = (value ?? "openclaw").trim() as BrowserBackend;
  const allowed: BrowserBackend[] = ["openclaw", "persistent"];

  if (!allowed.includes(backend)) {
    throw new Error(`BROWSER_BACKEND must be one of: ${allowed.join(", ")}`);
  }

  return backend;
}

export function getAlertMessage(): string {
  return DEFAULT_ALERT_MESSAGE;
}

export function loadConfig(): AppConfig {
  const notifier = parseNotifier(process.env.NOTIFIER);
  const config: AppConfig = {
    slackUrl: process.env.SLACK_URL?.trim() || "https://app.slack.com/client",
    checkIntervalMs: parsePositiveInt(process.env.CHECK_INTERVAL_SECONDS, 30, "CHECK_INTERVAL_SECONDS") * 1000,
    alertCooldownMs: parsePositiveInt(process.env.ALERT_COOLDOWN_SECONDS, 300, "ALERT_COOLDOWN_SECONDS") * 1000,
    browserBackend: parseBrowserBackend(process.env.BROWSER_BACKEND),
    headless: parseBoolean(process.env.HEADLESS, false),
    notifier,
    openclawContainerName: process.env.OPENCLAW_CONTAINER_NAME?.trim(),
    openclawBrowserProfile: process.env.OPENCLAW_BROWSER_PROFILE?.trim(),
    openclawBrowserColor: process.env.OPENCLAW_BROWSER_COLOR?.trim() || "#1D9BF0",
    openclawBrowserCdpUrl: process.env.OPENCLAW_BROWSER_CDP_URL?.trim(),
    openclawTelegramTarget: process.env.OPENCLAW_TELEGRAM_TARGET?.trim(),
    telegramBotToken: process.env.TELEGRAM_BOT_TOKEN?.trim(),
    telegramChatId: process.env.TELEGRAM_CHAT_ID?.trim(),
    webhookUrl: process.env.WEBHOOK_URL?.trim(),
    wechatWorkWebhookUrl: process.env.WECHAT_WORK_WEBHOOK_URL?.trim(),
    userDataDir: path.resolve(process.cwd(), "data", "slack-profile"),
    statusLogEveryChecks: 5
  };

  if (config.browserBackend === "openclaw" && !config.openclawContainerName) {
    throw new Error("OPENCLAW_CONTAINER_NAME is required when BROWSER_BACKEND=openclaw.");
  }

  if (config.browserBackend === "openclaw" && !config.openclawBrowserProfile) {
    throw new Error("OPENCLAW_BROWSER_PROFILE is required when BROWSER_BACKEND=openclaw.");
  }

  if (notifier === "openclaw_telegram" && !config.openclawContainerName) {
    throw new Error("OPENCLAW_CONTAINER_NAME is required when NOTIFIER=openclaw_telegram.");
  }

  if (notifier === "openclaw_telegram" && !config.openclawTelegramTarget) {
    throw new Error("OPENCLAW_TELEGRAM_TARGET is required when NOTIFIER=openclaw_telegram.");
  }

  if (notifier === "telegram" && (!config.telegramBotToken || !config.telegramChatId)) {
    throw new Error("TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID are required when NOTIFIER=telegram.");
  }

  if (notifier === "webhook" && !config.webhookUrl) {
    throw new Error("WEBHOOK_URL is required when NOTIFIER=webhook.");
  }

  if (notifier === "wechat_work" && !config.wechatWorkWebhookUrl) {
    throw new Error("WECHAT_WORK_WEBHOOK_URL is required when NOTIFIER=wechat_work.");
  }

  return config;
}
