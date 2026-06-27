"""Tiny OpenAI Responses-API helper for the Adaptive AI Tutor.

Reads settings from a local .env (never committed). Uses gpt-5.4-nano with low
reasoning effort + low verbosity so structured JSON comes back fast and intact.
Every call fails soft (returns None) so the app keeps working offline.
"""
from __future__ import annotations

import json
import logging
import os
from functools import lru_cache
from pathlib import Path
from typing import Any

LOGGER = logging.getLogger(__name__)
_DOTENV_LOADED = False


def _load_dotenv() -> None:
    global _DOTENV_LOADED
    if _DOTENV_LOADED:
        return
    _DOTENV_LOADED = True
    env_path = Path(__file__).resolve().parent / ".env"
    if not env_path.exists():
        return
    try:
        for line in env_path.read_text(encoding="utf-8").splitlines():
            clean = line.strip()
            if not clean or clean.startswith("#") or "=" not in clean:
                continue
            key, value = clean.split("=", 1)
            key = key.strip()
            value = value.strip().strip('"').strip("'")
            if key and key not in os.environ:
                os.environ[key] = value
    except OSError as exc:
        LOGGER.warning("Could not read .env: %s", exc)


@lru_cache(maxsize=64)
def setting(name: str, default: str = "") -> str:
    _load_dotenv()
    value = os.getenv(name, "").strip()
    return value or default


def openai_enabled() -> bool:
    return bool(setting("OPENAI_API_KEY"))


def openai_text(system: str, user: str, *, max_output_tokens: int = 900) -> str | None:
    if not openai_enabled():
        return None
    try:
        from openai import OpenAI

        client = OpenAI(
            api_key=setting("OPENAI_API_KEY"),
            timeout=float(setting("OPENAI_TIMEOUT_SECONDS", "30")),
        )
        response = client.responses.create(
            model=setting("OPENAI_MODEL", "gpt-5.4-nano"),
            input=[
                {"role": "system", "content": system},
                {"role": "user", "content": user},
            ],
            reasoning={"effort": setting("OPENAI_REASONING_EFFORT", "low")},
            text={"verbosity": setting("OPENAI_VERBOSITY", "low")},
            max_output_tokens=max_output_tokens,
        )
        return (response.output_text or "").strip() or None
    except Exception as exc:  # noqa: BLE001 - fail soft, keep the app running
        LOGGER.warning("OpenAI call failed: %s", exc)
        return None


def _extract_json(text: str) -> str | None:
    starts = [pos for pos in (text.find("{"), text.find("[")) if pos >= 0]
    if not starts:
        return None
    start = min(starts)
    end = max(text.rfind("}"), text.rfind("]"))
    if end <= start:
        return None
    return text[start : end + 1]


def openai_json(system: str, user: str, *, max_output_tokens: int = 900) -> Any | None:
    """Return a parsed dict/list from the model, or None on any failure."""
    text = openai_text(system, user, max_output_tokens=max_output_tokens)
    if not text:
        return None
    for candidate in (text, _extract_json(text)):
        if not candidate:
            continue
        try:
            return json.loads(candidate)
        except json.JSONDecodeError:
            continue
    return None
