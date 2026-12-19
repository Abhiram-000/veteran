"""Cloud LLM provider (OpenAI-compatible).

Provider priority:
  1. Groq        — GROQ_API_KEY (recommended in the problem statement; free tier)
  2. Arena       — ARENA_TOKEN_FILE (default ~/.arena/token) + ARENA_MODEL
  3. Generic     — LLM_BASE_URL + LLM_API_KEY + LLM_MODEL

Set LLM_BACKEND=local to force the deterministic grounded composer (tests / offline).
"""
from __future__ import annotations

import os
from pathlib import Path
from typing import Optional

import httpx

from .config import get_settings


class CloudLLM:
    def __init__(self) -> None:
        s = get_settings()
        self.forced_local = s.llm_backend == "local"
        self.provider: Optional[str] = None
        self.model: Optional[str] = None
        self.base_url: Optional[str] = None
        self.api_key: Optional[str] = None
        self.fallback_model: Optional[str] = None
        if self.forced_local:
            return
        # 1) Groq
        if s.groq_api_key:
            self.provider = "groq"
            self.model = s.groq_model
            self.fallback_model = s.groq_fallback_model
            self.base_url = "https://api.groq.com/openai/v1"
            self.api_key = s.groq_api_key
            return
        # 2) Arena (env token, or token file)
        token = os.getenv("ARENA_TOKEN", "").strip()
        if not token:
            token_path = Path(os.getenv("ARENA_TOKEN_FILE", str(Path.home() / ".arena" / "token"))).expanduser()
            if token_path.is_file():
                token = token_path.read_text().strip()
        if token:
            self.provider = "arena"
            self.model = os.getenv("ARENA_MODEL", "claude-sonnet-5-5").strip()
            self.base_url = os.getenv("ARENA_BASE_URL", "https://api.arena.ai/v1").strip()
            self.api_key = token
            return
        # 3) Generic OpenAI-compatible endpoint
        base = os.getenv("LLM_BASE_URL", "").strip()
        key = os.getenv("LLM_API_KEY", "").strip()
        model = os.getenv("LLM_MODEL", "").strip()
        if base and key and model:
            self.provider = "custom"
            self.model = model
            self.base_url = base.rstrip("/")
            self.api_key = key
            self.fallback_model = os.getenv("LLM_FALLBACK_MODEL", "").strip() or None

    @property
    def available(self) -> bool:
        return bool(self.provider and self.model and self.base_url and self.api_key)

    @property
    def label(self) -> str:
        if not self.available:
            return "local rules"
        return f"{self.provider} · {self.model}"

    def status(self) -> dict:
        return {
            "llm": "cloud" if self.available else "local rules",
            "llm_label": self.label,
            "llm_provider": self.provider or "none",
            "model": self.model or "deterministic rules",
        }

    def chat(self, system: str, user: str, max_tokens: int = 380, temperature: float = 0.1) -> Optional[str]:
        if not self.available:
            return None
        models = [self.model] + ([self.fallback_model] if self.fallback_model else [])
        for model in models:
            try:
                r = httpx.post(
                    f"{self.base_url}/chat/completions",
                    headers={
                        "Authorization": f"Bearer {self.api_key}",
                        "Content-Type": "application/json",
                    },
                    json={
                        "model": model,
                        "messages": [
                            {"role": "system", "content": system},
                            {"role": "user", "content": user},
                        ],
                        "temperature": temperature,
                        "max_tokens": max_tokens,
                    },
                    timeout=22.0,
                )
                if r.status_code != 200:
                    continue
                data = r.json()
                content = (data.get("choices") or [{}])[0].get("message", {}).get("content") or ""
                content = content.strip()
                if content:
                    if model != self.model:
                        self.model = model
                    return content
            except Exception:
                continue
        return None


_llm: CloudLLM | None = None
_llm_key: tuple | None = None


def get_llm() -> CloudLLM:
    """Return a CloudLLM; rebuild if relevant env changed (used by tests)."""
    global _llm, _llm_key
    key = (
        os.getenv("LLM_BACKEND"),
        os.getenv("GROQ_API_KEY"),
        os.getenv("ARENA_TOKEN"),
        os.getenv("ARENA_TOKEN_FILE"),
        os.getenv("ARENA_MODEL"),
        os.getenv("LLM_BASE_URL"),
        os.getenv("LLM_API_KEY"),
        os.getenv("LLM_MODEL"),
    )
    if _llm is None or key != _llm_key:
        _llm = CloudLLM()
        _llm_key = key
    return _llm
