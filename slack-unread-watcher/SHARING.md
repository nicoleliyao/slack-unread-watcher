# Sharing Guide

## Default

If you are sending this to another person and you are not sure what tool they use, send the whole `slack-unread-watcher/` folder.

This works for:

- manual deployment
- Claude Code
- Codex acting on a normal repo
- any other agent that can read a normal project directory

## If The Recipient Uses Codex Or OpenClaw Skills

You can optionally also send the companion skill:

- `openclaw-slack-unread-alerts/`

That skill is just a wrapper around this project. It is useful for skill-driven installation flows, but it is not required to run the watcher.

## If The Recipient Uses Claude Code

Just send:

- `slack-unread-watcher/`

They do not need `agents/openai.yaml` or the companion skill unless they personally want it.

## If The Recipient Uses Some Other Tool

Still send:

- `slack-unread-watcher/`

Because this is a normal Node.js project with:

- `README.md`
- `.env.example`
- `src/`
- `package.json`
- service templates

## Do Not Share

- `.env`
- `data/`
- browser profiles
- runtime logs
- any local copies with real chat ids, tokens, hostnames, or SSH paths
