import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type pino from "pino";
import type { AppConfig } from "./config";

const execFileAsync = promisify(execFile);

interface BrowserProfilesResponse {
  profiles: Array<{
    name: string;
    cdpPort?: number;
    cdpUrl?: string;
    running?: boolean;
  }>;
}

interface BrowserStatusResponse {
  running: boolean;
  cdpUrl?: string;
  cdpPort?: number;
  cdpReady?: boolean;
}

export class OpenClawClient {
  constructor(
    private readonly config: AppConfig,
    private readonly logger: pino.Logger
  ) {}

  async ensureBrowserProfile(): Promise<string> {
    if (this.config.openclawBrowserCdpUrl) {
      return this.config.openclawBrowserCdpUrl;
    }

    await this.ensureVisualStack();

    const profileName = this.config.openclawBrowserProfile!;
    const profiles = await this.getProfiles();
    const exists = profiles.profiles.some((profile) => profile.name === profileName);

    if (!exists) {
      this.logger.info({ profileName }, "Creating dedicated OpenClaw browser profile for Slack watcher.");
      await this.runOpenClaw([
        "browser",
        "create-profile",
        "--name",
        profileName,
        "--color",
        this.config.openclawBrowserColor || "#1D9BF0"
      ]);
    }

    await this.startBrowser(profileName);
    const status = await this.waitForBrowser(profileName);
    if (!status.cdpUrl) {
      throw new Error(`OpenClaw browser profile ${profileName} did not expose a CDP URL.`);
    }

    return status.cdpUrl;
  }

  async sendTelegram(message: string): Promise<void> {
    await this.runOpenClaw([
      "message",
      "send",
      "--channel",
      "telegram",
      "--target",
      this.config.openclawTelegramTarget!,
      "--message",
      message,
      "--json"
    ]);
  }

  private async getProfiles(): Promise<BrowserProfilesResponse> {
    const stdout = await this.runOpenClaw(["browser", "profiles", "--json"]);
    return JSON.parse(stdout) as BrowserProfilesResponse;
  }

  private async getBrowserStatus(profileName: string): Promise<BrowserStatusResponse> {
    const stdout = await this.runOpenClaw(["browser", "--browser-profile", profileName, "status", "--json"]);
    return JSON.parse(stdout) as BrowserStatusResponse;
  }

  private async startBrowser(profileName: string): Promise<void> {
    const { stderr } = await execFileAsync(
      "docker",
      ["exec", "-d", this.config.openclawContainerName!, "openclaw", "browser", "--browser-profile", profileName, "start"],
      {
        timeout: 60000,
        maxBuffer: 1024 * 1024
      }
    );

    if (stderr.trim()) {
      this.logger.debug({ stderr, profileName }, "Detached OpenClaw browser start stderr.");
    }
  }

  private async ensureVisualStack(): Promise<void> {
    await execFileAsync("docker", ["exec", this.config.openclawContainerName!, "/usr/local/bin/nicoco-visual-stack"], {
      timeout: 60000,
      maxBuffer: 1024 * 1024
    });

    const deadline = Date.now() + 15000;
    while (Date.now() < deadline) {
      try {
        await execFileAsync(
          "docker",
          [
            "exec",
            this.config.openclawContainerName!,
            "sh",
            "-lc",
            "pgrep -f 'Xvfb :99' >/dev/null && pgrep -f 'x11vnc -display :99' >/dev/null && pgrep -f 'websockify .*127.0.0.1:6080' >/dev/null"
          ],
          {
            timeout: 5000,
            maxBuffer: 1024 * 1024
          }
        );
        return;
      } catch {
        await new Promise((resolve) => {
          setTimeout(resolve, 1000);
        });
      }
    }

    throw new Error("Timed out waiting for the OpenClaw visual stack to become ready.");
  }

  private async waitForBrowser(profileName: string): Promise<BrowserStatusResponse> {
    const deadline = Date.now() + 45000;

    while (Date.now() < deadline) {
      const status = await this.getBrowserStatus(profileName);
      if (status.running && status.cdpReady && status.cdpUrl) {
        return status;
      }

      await new Promise((resolve) => {
        setTimeout(resolve, 1000);
      });
    }

    throw new Error(`Timed out waiting for OpenClaw browser profile ${profileName} to become ready.`);
  }

  private async runOpenClaw(args: string[]): Promise<string> {
    const fullArgs = ["exec", this.config.openclawContainerName!, "openclaw", ...args];
    const { stdout, stderr } = await execFileAsync("docker", fullArgs, {
      timeout: 60000,
      maxBuffer: 1024 * 1024
    });

    if (stderr.trim()) {
      this.logger.debug({ stderr, args }, "OpenClaw command stderr.");
    }

    return stdout.trim();
  }
}
