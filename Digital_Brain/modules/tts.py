import edge_tts
import asyncio
import base64
import os
import tempfile


class TTSEngine:
    def __init__(self):
        # 推荐声音:
        # zh-CN-XiaoxiaoNeural (温柔女声)
        # zh-CN-YunxiNeural (沉稳男声)
        self.voice = "zh-CN-XiaoxiaoNeural"

    async def generate_audio(self, text: str) -> str:
        """
        生成语音并返回 Base64 编码的音频数据
        """
        if not text.strip():
            return None

        try:
            communicate = edge_tts.Communicate(text, self.voice)

            # 临时保存音频文件
            # 注意：生产环境建议直接处理内存流，这里为了稳定先存文件
            with tempfile.NamedTemporaryFile(delete=False, suffix=".mp3") as temp_file:
                temp_path = temp_file.name

            await communicate.save(temp_path)

            # 读取文件并转为 Base64
            with open(temp_path, "rb") as audio_file:
                audio_data = audio_file.read()
                base64_audio = base64.b64encode(audio_data).decode('utf-8')

            # 清理临时文件
            os.remove(temp_path)

            return base64_audio

        except Exception as e:
            print(f"❌ TTS生成失败: {e}")
            return None