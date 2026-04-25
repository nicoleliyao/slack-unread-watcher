# Deployment Notes

## Use Cases

- install the watcher on an Ubuntu EC2 host that already runs OpenClaw
- update an existing watcher deployment without retyping the project files
- prepare a shareable repo or archive without personal tokens, chat ids, SSH paths, or browser data

## Recommended Path

- copy the bundled project template to `/opt/slack-unread-watcher`
- use the rendered `slack-unread-watcher.service` for `systemd`
- keep `.env` and any browser data out of git

## First Login Flow

1. ensure the OpenClaw visual browser stack is reachable through noVNC
2. start the watcher once
3. log into Slack in the `slack-watcher` browser profile
4. stop the foreground run and move to `systemd` or PM2

## Safety Rules

- never open channels, DMs, or threads on purpose just to inspect content
- only rely on visible unread indicators
- never commit `.env`, browser profiles, or logs with chat ids/tokens
- treat source names as best-effort because Slack may change sidebar DOM

## Share Checklist

- include `SKILL.md`, `agents/openai.yaml`, `scripts/install_project.py`, `references/deployment.md`, and `assets/project-template/`
- exclude `node_modules/`, `dist/`, runtime logs, browser data, and host-specific secrets
- keep the template `.env.example` generic
