"""Seed Hindsight Cloud with the Veteran memory corpus (idempotent)."""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from app.memory import ASSETS, DATA_DIR, HindsightMemory  # noqa: E402


def main() -> int:
    hm = HindsightMemory()
    if not hm.api_key:
        print("No HINDSIGHT_API_KEY in .env — nothing to seed.")
        return 1
    if not hm.ping():
        print("Hindsight API unreachable — check key/base URL.")
        return 1
    docs = json.loads((DATA_DIR / "seed_conversations.json").read_text())
    ok = 0
    for aid in ASSETS:
        hm.ensure_bank(aid)
        print(f"bank ready: asset-{aid}")
    for d in docs:
        if hm.retain_doc(d["asset_id"], d):
            ok += 1
            print(f"  retained {d['doc_id']}")
        else:
            print(f"  FAILED  {d['doc_id']}")
    print(f"done: {ok}/{len(docs)} documents retained in Hindsight Cloud")
    return 0 if ok == len(docs) else 2


if __name__ == "__main__":
    raise SystemExit(main())
