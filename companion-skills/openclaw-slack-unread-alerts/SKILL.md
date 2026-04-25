---
name: openclaw-slack-unread-alerts
description: Optional Codex/OpenClaw skill wrapper for installing or updating the Slack unread-only watcher project on Ubuntu EC2. Use when Codex needs a skill-based workflow around the watcher project, especially for OpenClaw hosts that route alerts through OpenClaw Telegram. Do not use this as the primary shared artifact when a normal project folder is enough.
---

# OpenClaw Slack Unread Alerts

## Overview

Use this skill to scaffold or refresh the Slack unread watcher project on a host that already runs OpenClaw with the visual browser stack. This skill is optional. The normal watcher project remains the default thing to share with people using Claude Code, Codex on a normal repo, or any other tool.

## Workflow

1. Read [references/deployment.md](references/deployment.md) for the deployment and sharing constraints.
2. Copy the bundled watcher template from `assets/project-template/` into the target location.
3. Prefer running `scripts/install_project.py --dest /target/path` so the `systemd` file is rendered with the correct directory and user.
4. Edit `.env` only with the target host's own values.
5. Install dependencies, build, and start the service.
6. For first login, use the host's noVNC/OpenClaw visual browser path and log into Slack once in the `slack-watcher` profile.

## Installer

Run:

```bash
python3 scripts/install_project.py --dest /opt/slack-unread-watcher
```

Add `--force` when replacing an old copy. Use `--service-user` if the service should run as a non-`ubuntu` user.

## Bundled Template

The shareable watcher project lives in `assets/project-template/`. It already includes:

- sanitized `.env.example`
- generic `README.md`
- `systemd` and PM2 templates
- TypeScript source files
- package manifests

Do not add runtime secrets, browser profiles, or host-specific state into this template.

## Sharing Rules

- keep the template generic
- never include `.env`, Telegram bot tokens, chat ids, SSH key paths, hostnames, or Slack browser data
- never include `node_modules/`, `dist/`, or logs unless the user explicitly wants a release artifact
- if the user asks whether the watcher project is already a skill, answer no: the project is an app/daemon, and this folder is only an optional companion skill
- if the recipient does not need a skill wrapper, share the watcher project instead of this folder

## Resources

- `scripts/install_project.py`: copy and render the bundled project into a target directory
- `references/deployment.md`: deployment, sharing, and privacy checklist
- `assets/project-template/`: the reusable watcher project to install or share
