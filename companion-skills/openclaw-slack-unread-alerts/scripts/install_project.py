#!/usr/bin/env python3
from __future__ import annotations

import argparse
import shutil
import sys
from pathlib import Path


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Copy the bundled Slack unread watcher template into a destination directory."
    )
    parser.add_argument("--dest", required=True, help="Destination directory, for example /opt/slack-unread-watcher")
    parser.add_argument("--service-user", default="ubuntu", help="User for the systemd service template")
    parser.add_argument("--force", action="store_true", help="Replace the destination if it already exists")
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    skill_dir = Path(__file__).resolve().parents[1]
    template_dir = skill_dir / "assets" / "project-template"
    dest = Path(args.dest).expanduser().resolve()

    if not template_dir.exists():
      print(f"Template directory not found: {template_dir}", file=sys.stderr)
      return 1

    if dest.exists():
        if not args.force:
            print(f"Destination already exists: {dest}", file=sys.stderr)
            print("Re-run with --force to replace it.", file=sys.stderr)
            return 1
        shutil.rmtree(dest)

    shutil.copytree(template_dir, dest)

    service_path = dest / "slack-unread-watcher.service"
    service_text = service_path.read_text()
    service_text = service_text.replace("/opt/slack-unread-watcher", str(dest))
    service_text = service_text.replace("User=ubuntu", f"User={args.service_user}")
    service_path.write_text(service_text)

    print("Installed project template.")
    print(f"Destination: {dest}")
    print("Next steps:")
    print(f"1. cd {dest}")
    print("2. npm install")
    print("3. cp .env.example .env")
    print("4. Fill in .env with your OpenClaw container name and Telegram target")
    print("5. npm run build")
    print("6. Install the rendered slack-unread-watcher.service if you want systemd")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
