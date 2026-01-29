import os
import re
import subprocess
import time

from funasr import AutoModel


class ASREngine:
    def __init__(self):
        print("正在加载 ASR 模型 (SenseVoiceSmall)...")
        self.model = AutoModel(
            model="iic/SenseVoiceSmall",
            trust_remote_code=True,
            device="cuda",
            disable_update=True
        )
        print("ASR 模型加载完毕")

    def transcribe(self, audio_path: str) -> str:
        """
        将音频文件转录为文本 (自动转换为 16k wav)
        """
        if not os.path.exists(audio_path):
            return ""

        # 临时转换后的文件路径
        wav_path = audio_path + "_16k.wav"

        try:
            # 1. 格式转换：强制转为 16000Hz, 单声道, WAV
            # -y: 覆盖输出文件
            # -i: 输入文件
            # -ar 16000: 采样率 16k
            # -ac 1: 单声道
            # -map_channel 0.0.0: 只取第一个声道(防止多声道问题)
            command = [
                'ffmpeg', '-y',
                '-i', audio_path,
                '-ar', '16000',
                '-ac', '1',
                wav_path
            ]

            # 执行转换命令，不显示过多日志
            subprocess.run(command, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

            # 2. 推理
            res = self.model.generate(
                input=wav_path,
                cache={},
                language="zh",
                use_itn=True,
                batch_size_s=60,
            )

            # 3. 结果清洗
            raw_text = res[0]['text']

            # 使用正则表达式去除所有尖括号标签 <|...|>
            clean_text = re.sub(r'<\|.*?\|>', '', raw_text)
            print(f"ASR识别结果: {clean_text}")

            return clean_text.strip()

        except Exception as e:
            print(f"ASR识别失败: {e}")
            return ""

        finally:
            # 生成的临时 wav 文件保存到 /tmp，用日期时间分钟命名
            os.makedirs("/tmp", exist_ok=True)
            timestamp = time.strftime("%Y%m%d%H%M%S")
            wav_path = os.path.join("/tmp", f"{timestamp}.wav")
            os.rename(audio_path + "_16k.wav", wav_path)
            print(f"临时文件保存在: {wav_path}")


            # if os.path.exists(wav_path):
            #     os.remove(wav_path)