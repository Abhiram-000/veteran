"""Runtime configuration. Secrets are read from the environment / .env only."""
from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

try:
    from dotenv import load_dotenv

    load_dotenv(Path(__file__).resolve().parent.parent / ".env")
except Exception:  # pragma: no cover - dotenv is optional
    pass

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
DATA_DIR.mkdir(exist_ok=True)

# Runtime state directory. On read-only/serverless filesystems (Vercel) fall back
# to /tmp; seed data always stays in DATA_DIR.
import tempfile as _tempfile

_env_state = os.getenv("VETERAN_STATE_DIR", "").strip()
if _env_state:
    STATE_DIR = Path(_env_state)
elif os.getenv("VERCEL") or os.getenv("VERCEL_ENV"):
    STATE_DIR = Path(_tempfile.gettempdir()) / "veteran-state"
else:
    STATE_DIR = DATA_DIR
try:
    STATE_DIR.mkdir(parents=True, exist_ok=True)
except Exception:
    STATE_DIR = Path(_tempfile.gettempdir()) / "veteran-state"
    STATE_DIR.mkdir(parents=True, exist_ok=True)


@dataclass(frozen=True)
class Settings:
    hindsight_api_key: str
    hindsight_base_url: str
    groq_api_key: str
    groq_model: str
    groq_fallback_model: str
    memory_backend: str
    llm_backend: str
    band_chat_id: str
    band_enabled: bool
    band_as: str = "abhiram258456/veteran"
    band_mention: str = "@abhiram258456"

    @property
    def use_hindsight(self) -> bool:
        if self.memory_backend == "hindsight":
            return True
        if self.memory_backend == "local":
            return False
        return bool(self.hindsight_api_key)

    @property
    def use_groq(self) -> bool:
        if self.llm_backend == "groq":
            return True
        if self.llm_backend == "local":
            return False
        return bool(self.groq_api_key)


def get_settings() -> Settings:
    return Settings(
        hindsight_api_key=os.getenv("HINDSIGHT_API_KEY", "").strip(),
        hindsight_base_url=os.getenv("HINDSIGHT_BASE_URL", "https://api.hindsight.ai").strip(),
        groq_api_key=os.getenv("GROQ_API_KEY", "").strip(),
        groq_model=os.getenv("GROQ_MODEL", "openai/gpt-oss-120b").strip(),
        groq_fallback_model=os.getenv("GROQ_FALLBACK_MODEL", "qwen/qwen3-32b").strip(),
        memory_backend=os.getenv("MEMORY_BACKEND", "auto").strip().lower(),
        llm_backend=os.getenv("LLM_BACKEND", "auto").strip().lower(),
        band_chat_id=os.getenv("BAND_CHAT_ID", "").strip(),
        band_enabled=os.getenv("BAND_ENABLED", "true").strip().lower() in {"1", "true", "yes", "on"},
        band_as=os.getenv("BAND_AS", "abhiram258456/veteran").strip(),
        band_mention=os.getenv("BAND_MENTION", "@abhiram258456").strip(),
    )
