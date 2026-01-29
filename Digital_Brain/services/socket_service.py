import socketio
import base64
import os
import time
import asyncio
from modules.llm import LLMEngine
from modules.tts import TTSEngine
from modules.asr import ASREngine


class SocketIOService:
    def __init__(self, sio: socketio.AsyncServer):
        self.sio = sio
        self.llm = LLMEngine()
        self.tts = TTSEngine()
        self.asr = ASREngine()

    def register_handlers(self):
        @self.sio.event
        async def connect(sid, environ):
            print(f"🔗 客户端已连接: {sid}")
            await self.sio.emit('reply', {'text': '[happy] 我准备好啦！'}, room=sid)

        @self.sio.event
        async def disconnect(sid):
            print(f"🔌 客户端断开: {sid}")

        @self.sio.event
        async def message(sid, data):
            # 1. 解析输入
            user_text = ""
            if data.get('type') == 'audio':
                # 音频处理逻辑 (保持不变)
                print(f"🎤 收到音频数据，长度: {len(data['content'])}")
                audio_data = base64.b64decode(data['content'])
                temp_audio_path = f"temp_{sid}_{int(time.time())}.webm"
                with open(temp_audio_path, "wb") as f:
                    f.write(audio_data)
                user_text = self.asr.transcribe(temp_audio_path)
                print(f"识别结果: {user_text}")
                if os.path.exists(temp_audio_path):
                    os.remove(temp_audio_path)
                await self.sio.emit('reply', {'type': 'asr_result', 'text': user_text}, room=sid)
            else:
                user_text = data.get('content', '')

            if not user_text:
                return

            # 2. LLM + 标签解析 + TTS
            print(f"思考中: {user_text}")

            # 状态变量
            full_reply = ""
            current_sentence = ""
            tag_buffer = ""
            in_tag = False  # 标记是否正在读取标签 [xxx]

            async for chunk in self.llm.chat(user_text):
                # 逐字符处理，以支持流式标签解析
                for char in chunk:
                    if char == '[':
                        in_tag = True
                        tag_buffer = ""  # 开始记录标签
                        continue

                    if char == ']':
                        in_tag = False
                        # --- 核心逻辑：检测到标签，发送表情指令 ---
                        if tag_buffer:
                            print(f"触发表情: {tag_buffer}")
                            await self.sio.emit('reply', {
                                'type': 'expression',
                                'content': tag_buffer
                            }, room=sid)
                        tag_buffer = ""
                        continue

                    if in_tag:
                        # 如果在标签内，只记录到 tag_buffer，不加到 current_sentence
                        tag_buffer += char
                    else:
                        # 正常的文本内容
                        full_reply += char
                        current_sentence += char

                        # TTS 断句逻辑 (标点符号)
                        if char in ["，", "。", "！", "？", ",", ".", "!", "?", "\n", "—"]:
                            if len(current_sentence.strip()) > 1:
                                # 生成并发送音频
                                await self.process_tts(sid, current_sentence)
                                current_sentence = ""

            # 处理剩余文本
            if current_sentence.strip():
                await self.process_tts(sid, current_sentence)

            print(f"回复完成 (原文): {full_reply}")

    async def process_tts(self, sid, text):
        """辅助函数：生成并发送 TTS"""
        audio_b64 = await self.tts.generate_audio(text)
        if audio_b64:
            await self.sio.emit('reply', {
                'type': 'audio_stream',
                'text': text,
                'audio': audio_b64
            }, room=sid)