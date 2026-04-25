import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import type pino from "pino";
import type { AppConfig } from "./config";
import { OpenClawClient } from "./openclaw";

export type UnreadSource = "title" | "badge" | "unknown";

export interface UnreadStatus {
  hasUnread: boolean;
  unreadCount?: number;
  unreadSources: string[];
  hasThreadActivity: boolean;
  source: UnreadSource;
}

export class LoginRequiredError extends Error {
  constructor(message = "Please complete Slack login in the opened browser.") {
    super(message);
    this.name = "LoginRequiredError";
  }
}

export class SlackWatcher {
  private browser?: Browser;
  private context?: BrowserContext;
  private page?: Page;

  constructor(
    private readonly config: AppConfig,
    private readonly logger: pino.Logger,
    private readonly openClaw?: OpenClawClient
  ) {}

  async checkUnread(): Promise<UnreadStatus> {
    const page = await this.ensurePage();

    try {
      await this.ensureSlackLoaded(page);
      const loggedIn = await this.isLoggedIn(page);

      if (!loggedIn) {
        throw new LoginRequiredError();
      }

      return await this.detectUnread(page);
    } catch (error) {
      if (error instanceof LoginRequiredError) {
        throw error;
      }

      await this.reset("Slack watcher recovery after failure.");
      throw error;
    }
  }

  async close(): Promise<void> {
    if (this.config.browserBackend === "openclaw") {
      await this.browser?.close().catch(() => undefined);
      this.browser = undefined;
      this.context = undefined;
      this.page = undefined;
      return;
    }

    await this.browser?.close().catch(() => undefined);
    await this.context?.close().catch(() => undefined);
    this.browser = undefined;
    this.context = undefined;
    this.page = undefined;
  }

  private async reset(reason: string): Promise<void> {
    this.logger.warn({ reason }, "Resetting Playwright context.");
    await this.close();
  }

  private async ensurePage(): Promise<Page> {
    if (this.config.browserBackend === "openclaw") {
      return this.ensureOpenClawPage();
    }

    if (!this.context) {
      this.logger.info(
        {
          headless: this.config.headless,
          userDataDir: this.config.userDataDir
        },
        "Launching persistent Chromium context."
      );

      this.context = await chromium.launchPersistentContext(this.config.userDataDir, {
        headless: this.config.headless,
        chromiumSandbox: false,
        viewport: {
          width: 1440,
          height: 960
        },
        args: ["--disable-dev-shm-usage"]
      });
    }

    const existingPage = this.page && !this.page.isClosed() ? this.page : this.context.pages()[0];
    this.page = existingPage ?? (await this.context.newPage());
    return this.page;
  }

  private async ensureOpenClawPage(): Promise<Page> {
    if (!this.browser) {
      if (!this.openClaw) {
        throw new Error("OpenClaw client is required for BROWSER_BACKEND=openclaw.");
      }

      const cdpUrl = await this.openClaw.ensureBrowserProfile();
      this.logger.info(
        {
          cdpUrl,
          browserProfile: this.config.openclawBrowserProfile
        },
        "Connecting to OpenClaw browser over CDP."
      );

      this.browser = await chromium.connectOverCDP(cdpUrl);
      this.context = this.browser.contexts()[0] ?? (await this.browser.newContext());
    }

    const pages = this.context?.pages() ?? [];
    const slackPage = pages.find((candidate) => candidate.url().startsWith("https://app.slack.com"));
    this.page = slackPage ?? pages[0] ?? (await this.context!.newPage());
    await this.parkSlackInBackground(this.page);
    return this.page;
  }

  private async ensureSlackLoaded(page: Page): Promise<void> {
    const currentUrl = page.url();

    if (!currentUrl.startsWith("https://app.slack.com")) {
      await page.goto(this.config.slackUrl, {
        waitUntil: "domcontentloaded",
        timeout: 60000
      });
    } else {
      await page.waitForLoadState("domcontentloaded", { timeout: 60000 });
    }
  }

  private async isLoggedIn(page: Page): Promise<boolean> {
    const currentUrl = page.url().toLowerCase();
    if (currentUrl.includes("signin") || currentUrl.includes("login") || currentUrl.includes("oauth")) {
      return false;
    }

    return await page.evaluate(() => {
      const title = document.title.toLowerCase();
      if (title.includes("sign in") || title.includes("login")) {
        return false;
      }

      const loginForm = document.querySelector(
        'form[action*="signin"], input[type="email"], input[type="password"]'
      );
      if (loginForm) {
        return false;
      }

      const shellSelectors = [
        '[data-qa="client-ui"]',
        '[data-qa="page_contents"]',
        '[aria-label*="Slack"]',
        '[class*="p-client_workspace"]',
        '[class*="p-client_sidebar"]'
      ];

      return shellSelectors.some((selector) => Boolean(document.querySelector(selector))) || location.pathname.startsWith("/client");
    });
  }

  private async detectUnread(page: Page): Promise<UnreadStatus> {
    return await page.evaluate<UnreadStatus>(() => {
      const normalizeText = (value: string): string => value.replace(/\s+/g, " ").trim();
      const uniqueSources = new Set<string>();

      const titleMatch = document.title.match(/^\((\d+)\)\s*/);

      const isVisible = (element: Element): boolean => {
        const rect = element.getBoundingClientRect();
        const style = window.getComputedStyle(element);
        return rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && style.display !== "none";
      };

      const getConversationTreeItem = (element: Element): Element | null => {
        const treeItem = element.closest('[role="treeitem"]');
        const tree = treeItem?.closest('[role="tree"]');
        const treeLabel = tree?.getAttribute("aria-label") ?? "";

        if (!treeItem || !tree || !/channels and direct messages/i.test(treeLabel)) {
          return null;
        }

        return treeItem;
      };

      const extractSourceName = (element: Element): string | null => {
        const container = getConversationTreeItem(element);
        if (!container || !isVisible(container)) {
          return null;
        }

        const textSegments = Array.from(container.querySelectorAll("*"))
          .filter((node) => node.children.length === 0)
          .map((node) => normalizeText(node.textContent ?? ""))
          .filter(Boolean)
          .filter((segment) => !/^\d+$/.test(segment))
          .filter((segment) => !/^(active|away)$/i.test(segment));

        const sourceName = textSegments.find((segment) => {
          if (/^(drafts? & sent|directories|starred|external connections|huddles)$/i.test(segment)) {
            return false;
          }

          return segment.length <= 60;
        });

        if (!sourceName) {
          return null;
        }

        return sourceName.trim();
      };

      const getBadgeCount = (element: Element): number => {
        const treeItem = getConversationTreeItem(element);
        if (!treeItem) {
          return 0;
        }

        const combined = normalizeText(
          [
            element.getAttribute("aria-label") ?? "",
            element.getAttribute("data-qa") ?? "",
            element.textContent ?? ""
          ].join(" ")
        );
        const match = combined.match(/\b(\d+)\b/);

        return match ? Number.parseInt(match[1], 10) : 1;
      };

      const candidateSelectors = [
        '[data-qa*="unread"]',
        '[data-qa*="badge"]',
        '[data-qa*="notification"]',
        '[aria-label*="unread" i]',
        '[aria-label*="notification" i]',
        '[class*="unread"]',
        '[class*="badge"]',
        '[class*="notification"]',
        '[class*="p-channel_sidebar__badge"]',
        '[class*="p-channel_sidebar__link--unread"]'
      ];

      const candidates = candidateSelectors.flatMap((selector) => Array.from(document.querySelectorAll(selector)));
      let totalBadgeCount = 0;
      let hasBadgeUnread = false;
      let hasThreadActivity = false;

      for (const element of candidates) {
        if (!isVisible(element)) {
          continue;
        }

        const sourceName = extractSourceName(element);
        if (!sourceName) {
          continue;
        }

        hasBadgeUnread = true;
        totalBadgeCount += getBadgeCount(element);
        uniqueSources.add(sourceName);

        if (/^threads?$/i.test(sourceName)) {
          hasThreadActivity = true;
        }
      }

      const unreadSources = Array.from(uniqueSources).slice(0, 12);
      const titleCount = titleMatch ? Number.parseInt(titleMatch[1], 10) : undefined;
      if (titleCount || hasBadgeUnread) {
        return {
          hasUnread: true,
          unreadCount: titleCount ?? (totalBadgeCount > 0 ? totalBadgeCount : undefined),
          unreadSources,
          hasThreadActivity,
          source: titleCount ? "title" : "badge"
        };
      }

      return {
        hasUnread: false,
        unreadSources: [],
        hasThreadActivity: false,
        source: "unknown"
      };
    });
  }

  private async parkSlackInBackground(slackPage: Page): Promise<void> {
    const context = slackPage.context();
    const standbyUrl = "data:text/html,<title>Slack Watcher Standby</title><body>Slack watcher standby tab</body>";
    let standbyPage = context.pages().find((candidate) => candidate.url().startsWith("data:text/html,<title>Slack Watcher Standby"));

    if (!standbyPage) {
      standbyPage = await context.newPage();
      await standbyPage.goto(standbyUrl, {
        waitUntil: "domcontentloaded",
        timeout: 15000
      });
    }

    if (!standbyPage.isClosed()) {
      await standbyPage.bringToFront().catch(() => undefined);
    }
  }
}
