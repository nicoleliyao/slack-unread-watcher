import pino from "pino";
import { loadConfig } from "./config";
import { createNotifier } from "./notifiers";
import { OpenClawClient } from "./openclaw";
import { LoginRequiredError, type UnreadStatus, SlackWatcher } from "./slackWatcher";

const logger = pino({
  level: process.env.LOG_LEVEL || "info"
});

function shouldNotify(previous: UnreadStatus, next: UnreadStatus): boolean {
  if (!next.hasUnread) {
    return false;
  }

  if (!previous.hasUnread) {
    return true;
  }

  if (previous.unreadCount === undefined || next.unreadCount === undefined) {
    return false;
  }

  return next.unreadCount > previous.unreadCount;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function formatAlertMessage(status: UnreadStatus): string {
  const countText = status.unreadCount
    ? `Slack has ${status.unreadCount} unread item${status.unreadCount === 1 ? "" : "s"}`
    : "Slack has new unread activity";
  const sourceNames = status.unreadSources.filter((name) => !/^threads?$/i.test(name));
  const visibleSources = sourceNames.slice(0, 5);
  const sourceText = visibleSources.length > 0
    ? ` Sources: ${visibleSources.join(", ")}${sourceNames.length > visibleSources.length ? ", ..." : ""}.`
    : "";
  const threadText = status.hasThreadActivity ? " Threads also has unread replies." : "";
  return `${countText}.${sourceText}${threadText} Please check Slack.`;
}

function formatHealthAlertMessage(error: unknown): string {
  const detail = error instanceof Error ? error.message : "Unknown watcher error.";
  return `Slack watcher needs attention. Its browser session or automation connection dropped, so Slack unread monitoring is paused. Error: ${detail}`;
}

function shouldSendHealthAlert(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }

  const detail = `${error.name} ${error.message}`.toLowerCase();
  const patterns = [
    "targetclosederror",
    "browser has been closed",
    "context or browser has been closed",
    "cdp",
    "connectovercdp",
    "timed out waiting for openclaw browser profile",
    "failed to start chrome cdp",
    "did not expose a cdp url"
  ];

  return patterns.some((pattern) => detail.includes(pattern));
}

async function main(): Promise<void> {
  const config = loadConfig();
  const openClaw = config.browserBackend === "openclaw" || config.notifier === "openclaw_telegram"
    ? new OpenClawClient(config, logger)
    : undefined;
  const notifier = createNotifier(config, logger, openClaw);
  const watcher = new SlackWatcher(config, logger, openClaw);

  let stopped = false;
  let initialized = false;
  let previousStatus: UnreadStatus = {
    hasUnread: false,
    unreadSources: [],
    hasThreadActivity: false,
    source: "unknown"
  };
  let checkCount = 0;
  let lastAlertAt = 0;
  let loginInstructionShown = false;
  let healthAlertActive = false;

  const shutdown = async (signal: NodeJS.Signals): Promise<void> => {
    if (stopped) {
      return;
    }

    stopped = true;
    logger.info({ signal }, "Shutting down watcher.");
    await watcher.close();
    process.exit(0);
  };

  process.once("SIGINT", () => {
    void shutdown("SIGINT");
  });

  process.once("SIGTERM", () => {
    void shutdown("SIGTERM");
  });

  logger.info(
    {
      slackUrl: config.slackUrl,
      browserBackend: config.browserBackend,
      notifier: config.notifier,
      headless: config.headless,
      checkIntervalMs: config.checkIntervalMs,
      alertCooldownMs: config.alertCooldownMs
    },
    "Slack unread watcher started."
  );

  while (!stopped) {
    try {
      const status = await watcher.checkUnread();
      checkCount += 1;
      loginInstructionShown = false;
      healthAlertActive = false;

      if (checkCount % config.statusLogEveryChecks === 0) {
        logger.info({ checkCount, status }, "Watcher heartbeat.");
      }

      if (!initialized) {
        initialized = true;
        previousStatus = status;
        logger.info({ status }, "Watcher baseline established.");
      } else if (shouldNotify(previousStatus, status)) {
        const now = Date.now();
        if (now - lastAlertAt >= config.alertCooldownMs) {
          await notifier.notify(formatAlertMessage(status));
          lastAlertAt = now;
        } else {
          logger.info(
            {
              status,
              secondsUntilNextAllowedAlert: Math.ceil((config.alertCooldownMs - (now - lastAlertAt)) / 1000)
            },
            "Unread activity detected but alert is in cooldown."
          );
        }
      }

      previousStatus = status;
    } catch (error) {
      if (error instanceof LoginRequiredError) {
        if (!loginInstructionShown) {
          logger.warn(error.message);
          if (config.headless) {
            logger.warn("Set HEADLESS=false for the first run so you can complete Slack login.");
          }
          loginInstructionShown = true;
        }
      } else {
        logger.error({ err: error }, "Watcher check failed.");
        if (!healthAlertActive && shouldSendHealthAlert(error)) {
          try {
            await notifier.notify(formatHealthAlertMessage(error));
            healthAlertActive = true;
            logger.warn("Watcher health alert sent.");
          } catch (notifyError) {
            logger.error({ err: notifyError }, "Failed to send watcher health alert.");
          }
        }
      }
    }

    await sleep(config.checkIntervalMs);
  }
}

void main().catch((error) => {
  logger.fatal({ err: error }, "Slack unread watcher exited unexpectedly.");
  process.exit(1);
});
