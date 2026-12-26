"""Optional, lazily loaded local speech recognition."""

import base64
from pathlib import Path
import re
import subprocess
import tempfile


class ASREngine:
    def __init__(self):
        self.model = None

    def transcribe(self, content):
        from funasr import AutoModel

        audio = base64.b64decode(content, validate=True)
        if not audio.startswith(b"\x1a\x45\xdf\xa3"):
            raise ValueError("需要 WebM 音频")
        with tempfile.TemporaryDirectory(prefix="digital-life-") as folder:
            wav = Path(folder) / "sample.wav"
            subprocess.run(
                ["ffmpeg", "-nostdin", "-loglevel", "error", "-protocol_whitelist", "pipe",
                 "-f", "webm", "-i", "pipe:0", "-vn", "-t", "60", "-ar", "16000",
                 "-ac", "1", str(wav)],
                input=audio, check=True, timeout=20,
                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL
            )
            if self.model is None:
                self.model = AutoModel(model="iic/SenseVoiceSmall", device="cpu",
                                       trust_remote_code=False, disable_update=True)
            result = self.model.generate(input=str(wav), cache={}, language="zh", use_itn=True)
            return re.sub(r"<\|.*?\|>", "", result[0]["text"]).strip()
