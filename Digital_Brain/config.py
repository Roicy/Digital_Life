"""Server-side settings. No credentials or service URLs come from the client."""

from dataclasses import dataclass, field
import os
from pathlib import Path
import sys
from urllib.parse import urlsplit

from dotenv import load_dotenv

FROZEN = getattr(sys, "frozen", False)
ROOT = Path(sys.executable).resolve().parent if FROZEN else Path(__file__).resolve().parent.parent
WEB = ROOT / "web" if FROZEN else ROOT / "Digital_Body_Web" / "dist"
LOOPBACK = ("localhost", "127.0.0.1", "::1")


@dataclass(frozen=True)
class Provider:
    url: str
    model: str
    key: str = field(repr=False)


@dataclass
class Settings:
    database: str = str(ROOT / "data" / "digital_life.sqlite3")
    port: int = 8000
    providers: dict[str, Provider] = field(default_factory=dict)
    asr: bool = False
    tts: bool = False

    @classmethod
    def load(cls):
        load_dotenv(ROOT / ".env", interpolate=False)
        config = cls()
        config.database = os.getenv("DIGITAL_LIFE_DB") or config.database
        config.port = int(os.getenv("PORT") or 8000)
        config.asr = not FROZEN and os.getenv("ENABLE_ASR", "").lower() in ("1", "true", "yes")
        config.tts = not FROZEN and os.getenv("ENABLE_TTS", "").lower() in ("1", "true", "yes")
        for mode in ("local", "cloud"):
            prefix = mode.upper()
            url = os.getenv(f"{prefix}_BASE_URL", "").strip()
            model = os.getenv(f"{prefix}_MODEL", "").strip()
            key = os.getenv(f"{prefix}_API_KEY", "").strip()
            if not (url and model) or (mode == "cloud" and not key):
                continue
            parsed = urlsplit(url)
            if not parsed.hostname or parsed.username or parsed.query or parsed.fragment:
                raise ValueError(f"Invalid {prefix}_BASE_URL")
            if mode == "local":
                if parsed.hostname not in LOOPBACK or parsed.scheme not in ("https", "http"):
                    raise ValueError("LOCAL_BASE_URL must use a loopback host")
            elif parsed.scheme != "https":
                raise ValueError("CLOUD_BASE_URL must use HTTPS")
            config.providers[mode] = Provider(url, model, key or "local")
        return config
