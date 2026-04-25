# Slack Unread Watcher Kit

This repository bundles two things:

1. `slack-unread-watcher/`
   The main Node.js/TypeScript project. Share this by default.
2. `companion-skills/openclaw-slack-unread-alerts/`
   An optional Codex/OpenClaw skill wrapper for people who want skill-based installation.

## Which Folder Should Someone Use?

- If they use Claude Code, Codex on a normal repo, or no agent at all:
  use `slack-unread-watcher/`
- If they specifically want a Codex/OpenClaw skill:
  optionally also use `companion-skills/openclaw-slack-unread-alerts/`

## Privacy

This kit is sanitized for sharing:

- no `.env`
- no browser profiles
- no runtime logs
- no personal chat ids, tokens, SSH key paths, or EC2 hostnames

## Start Here

- Main project guide:
  [slack-unread-watcher/README.md](/Users/nicoleli/Documents/Playground/slack-unread-watcher-kit/slack-unread-watcher/README.md)
- Sharing guide:
  [slack-unread-watcher/SHARING.md](/Users/nicoleli/Documents/Playground/slack-unread-watcher-kit/slack-unread-watcher/SHARING.md)
- Optional skill wrapper:
  [companion-skills/openclaw-slack-unread-alerts/SKILL.md](/Users/nicoleli/Documents/Playground/slack-unread-watcher-kit/companion-skills/openclaw-slack-unread-alerts/SKILL.md)
