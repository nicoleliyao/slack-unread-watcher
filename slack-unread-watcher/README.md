# Slack Unread Watcher

A production-oriented Node.js/TypeScript daemon that watches Slack Web unread indicators and sends alerts through OpenClaw's Telegram channel, a direct Telegram bot, a generic webhook, WeCom, or the console.

This repository is the watcher project itself. It is the primary thing to share with other people, regardless of whether they use Codex, Claude Code, OpenClaw, or no coding agent at all.

It is not a Codex/OpenClaw skill by itself. If someone wants a skill-style installer for Codex/OpenClaw, that can live alongside this project as an optional companion folder.

The recommended deployment mode is:

- reuse the existing OpenClaw visual browser on the same EC2 instance
- connect to that browser over CDP
- route final alerts through `openclaw message send --channel telegram`

This project only checks unread signals such as the page title unread count, unread badges, and visible sidebar/thread indicators. It does not read, store, or forward message bodies.

## Sharing Model

Use this folder when:

- someone wants the actual watcher project
- someone uses Claude Code or another coding agent and can work from a normal repo
- someone wants to deploy manually on EC2

Use an optional companion skill only when:

- someone specifically wants a Codex/OpenClaw skill wrapper for installing this watcher
- someone wants a skill directory with `SKILL.md` and agent metadata

If in doubt, share this folder, not the skill wrapper.

## Features

- OpenClaw browser/CDP mode for servers that already run OpenClaw with a visual browser
- Optional standalone Playwright mode with local persistent storage
- Multiple unread detection strategies without opening channels, DMs, or threads
- Alerts can include unread count, visible unread source names, and a `Threads` hint when Slack exposes them in the sidebar
- First successful check establishes a baseline so existing unread items do not immediately alert after a restart
- OpenClaw Telegram, direct Telegram, generic webhook, WeCom, and console notifiers
- Cooldown logic to avoid alert spam
- One-time health alert when the Slack browser session/CDP connection drops and monitoring pauses
- Graceful shutdown and basic retry behavior
- `systemd` service template and optional PM2 config

## Requirements

- Node.js 20+
- Docker available on the EC2 host if using OpenClaw mode
- A running OpenClaw container with Telegram already configured if using `NOTIFIER=openclaw_telegram`

## Setup

```bash
npm install
cp .env.example .env
```

Edit `.env` and set at least:

- `SLACK_URL`
- `NOTIFIER`
- `OPENCLAW_CONTAINER_NAME`
- `OPENCLAW_BROWSER_PROFILE`
- `OPENCLAW_TELEGRAM_TARGET` if using `NOTIFIER=openclaw_telegram`

If you are not using OpenClaw browser mode, also run:

```bash
npx playwright install chromium
```

## Recommended EC2 Mode

Use this when your EC2 already runs OpenClaw with the visual browser stack.

Example `.env`:

```bash
BROWSER_BACKEND=openclaw
NOTIFIER=openclaw_telegram
OPENCLAW_CONTAINER_NAME=my-openclaw
OPENCLAW_BROWSER_PROFILE=slack-watcher
OPENCLAW_BROWSER_COLOR=#1D9BF0
OPENCLAW_TELEGRAM_TARGET=YOUR_TELEGRAM_CHAT_ID_OR_USERNAME
SLACK_URL=https://app.slack.com/client
CHECK_INTERVAL_SECONDS=30
ALERT_COOLDOWN_SECONDS=300
```

The watcher will:

1. create the browser profile if it does not exist
2. ensure OpenClaw's visual browser stack is running
3. start the OpenClaw browser profile
4. connect over CDP
5. send notifications via `openclaw message send --channel telegram`

## First Slack Login On EC2

Create an SSH tunnel from your local machine:

```bash
ssh -i /path/to/key.pem -N -L 16080:127.0.0.1:6080 ubuntu@YOUR_EC2_HOST
```

Then open:

```text
http://127.0.0.1:16080/vnc.html
```

Run the watcher:

```bash
npm run dev
```

If Slack is not logged in yet, the watcher will print:

```text
Please complete Slack login in the opened browser.
```

In the noVNC browser window, complete Slack login once in the `slack-watcher` browser profile. The watcher reads existing unread indicators only and tries to keep Slack parked in a background standby tab so it does not intentionally mark conversations as read.

## Start After Login

Build and run:

```bash
npm run build
npm start
```

For long-running Ubuntu hosts you can also use the included `systemd` template:

```bash
sudo cp slack-unread-watcher.service /etc/systemd/system/slack-unread-watcher.service
sudo systemctl daemon-reload
sudo systemctl enable --now slack-unread-watcher.service
```

## PM2

```bash
pm2 start ecosystem.config.cjs
pm2 logs slack-unread-watcher
```

## Available Commands

```bash
npm run dev
npm run typecheck
npm run build
npm start
```

## Notification Behavior

It only alerts when:

- unread state changes from `false` to `true`, or
- unread count increases
- the watcher loses its Slack browser/CDP session and monitoring pauses

Typical alert shape:

```text
Slack has 3 unread items. Sources: #general, Alice. Threads also has unread replies. Please check Slack.
```

Health alert shape:

```text
Slack watcher needs attention. Its browser session or automation connection dropped, so Slack unread monitoring is paused. Error: browserContext.newPage: Target page, context or browser has been closed
```

The exact source names depend on what Slack exposes in the visible sidebar. The watcher does not open conversations or read message bodies.

## Detection Strategy

The watcher uses safe signals only:

- unread count from `document.title`, for example `(1) Slack`
- visible unread badge or unread-dot style indicators in the Slack shell
- visible unread items in Slack's sidebar tree, including `Threads` when Slack marks it unread

The result is normalized to:

```json
{
  "hasUnread": true,
  "unreadCount": 3,
  "unreadSources": ["general", "Alice", "Threads"],
  "hasThreadActivity": true,
  "source": "badge"
}
```

## EC2 Deployment Notes

1. Copy this folder to the EC2 host, for example to `/opt/slack-unread-watcher`.
2. Run `npm install`.
3. Copy `.env.example` to `.env`.
4. Set `BROWSER_BACKEND=openclaw` and `NOTIFIER=openclaw_telegram`.
5. Set `OPENCLAW_CONTAINER_NAME` to your running container name.
6. Set `OPENCLAW_TELEGRAM_TARGET` to your Telegram user id or chat id.
7. Start the watcher once and log into Slack through noVNC.
8. Keep it running with PM2 or systemd.

## Sharing Safely

Before sharing this project, make sure you do not include:

- `.env`
- `data/`
- browser profiles
- logs with chat ids or tokens
- host-specific service files you have already edited locally

The committed templates in this folder are generic and do not require your personal Telegram token, chat id, SSH key path, or EC2 hostname.

For a quick chooser of what to send to different audiences, see `SHARING.md`.

## Security Note

This tool does not use Slack API OAuth, does not request message history permissions, does not parse message text, and does not send anything back to Slack. It only checks unread indicators. In OpenClaw mode it sends the final notification through your existing OpenClaw Telegram channel instead of calling Slack or Telegram APIs directly from the watcher.
