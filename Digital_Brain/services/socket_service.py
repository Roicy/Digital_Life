import socketio
import base64
import os
import time
from modules.llm import LLMEngine
from modules.tts import TTSEngine
from modules.asr import ASREngine
from modules.database import Database


class SocketIOService:
    def __init__(self, sio: socketio.AsyncServer):
        self.sio = sio
        self.llm = LLMEngine()
        self.tts = TTSEngine()
        self.asr = ASREngine()
        self.db = Database()
        self.sessions = {}

    def register_handlers(self):
        @self.sio.event
        async def connect(sid, environ):
            print(f"🔗 客户端连接: {sid}")

        @self.sio.event
        async def disconnect(sid):
            if sid in self.sessions: del self.sessions[sid]
            print(f"🔌 客户端断开: {sid}")

        # --- 基础认证 ---
        @self.sio.event
        async def register(sid, data):
            success, msg = self.db.register_user(data['username'], data['password'], data.get('ai_name', '如琳'),
                                                 data.get('ai_persona', '助手'))
            await self.sio.emit('register_response', {'success': success, 'message': msg}, room=sid)

        @self.sio.event
        async def login(sid, data):
            user = self.db.login_user(data['username'], data['password'])
            if user:
                self.sessions[sid] = {'user_id': user['id'], 'ai_name': user['ai_name'],
                                      'system_prompt': user['ai_persona']}
                await self.sio.emit('login_response',
                                    {'success': True, 'ai_name': user['ai_name'], 'ai_persona': user['ai_persona']},
                                    room=sid)
                welcome = f"[happy] 欢迎回来，我是{user['ai_name']}。"
                await self.process_tts(sid, welcome)
            else:
                await self.sio.emit('login_response', {'success': False, 'message': '验证失败'}, room=sid)

        # --- 管理面板接口 ---
        @self.sio.event
        async def update_profile(sid, data):
            if sid not in self.sessions: return
            user_id = self.sessions[sid]['user_id']

            # 更新数据库
            self.db.update_profile(user_id, data['ai_name'], data['ai_persona'])

            # 更新当前会话缓存
            self.sessions[sid]['ai_name'] = data['ai_name']
            self.sessions[sid]['system_prompt'] = data['ai_persona']

            await self.sio.emit('profile_updated', {'success': True}, room=sid)

        @self.sio.event
        async def get_memories(sid):
            if sid not in self.sessions: return
            memories = self.db.get_memories(self.sessions[sid]['user_id'])
            await self.sio.emit('memories_data', memories, room=sid)

        @self.sio.event
        async def add_memory(sid, data):
            if sid not in self.sessions: return
            self.db.add_memory(self.sessions[sid]['user_id'], data['content'])
            # 刷新列表
            memories = self.db.get_memories(self.sessions[sid]['user_id'])
            await self.sio.emit('memories_data', memories, room=sid)

        @self.sio.event
        async def delete_memory(sid, data):
            if sid not in self.sessions: return
            self.db.delete_memory(data['id'], self.sessions[sid]['user_id'])
            memories = self.db.get_memories(self.sessions[sid]['user_id'])
            await self.sio.emit('memories_data', memories, room=sid)

        # --- 聊天核心逻辑 ---
        @self.sio.event
        async def message(sid, data):
            if sid not in self.sessions:
                await self.sio.emit('reply', {'text': '请先登录'}, room=sid)
                return

            session = self.sessions[sid]
            user_id = session['user_id']
            base_prompt = session['system_prompt']

            # 1. 解析输入
            user_text = ""
            if data.get('type') == 'audio':
                # (这里简写了，请保持你原有的ASR完整逻辑)
                audio_data = base64.b64decode(data['content'])
                temp_audio_path = f"temp_{sid}_{int(time.time())}.webm"
                with open(temp_audio_path, "wb") as f:
                    f.write(audio_data)
                user_text = self.asr.transcribe(temp_audio_path)
                if os.path.exists(temp_audio_path): os.remove(temp_audio_path)
                await self.sio.emit('reply', {'type': 'asr_result', 'text': user_text}, room=sid)
            else:
                user_text = data.get('content', '')

            if not user_text: return

            # 2. 注入记忆 (简易版 RAG)
            # 从数据库捞出最近的记忆，拼接进 Prompt
            memories = self.db.get_memories(user_id)
            memory_text = "\n".join([f"- {m['content']}" for m in memories])

            full_system_prompt = f"""
            {base_prompt}

            【重要：这是用户专属的记忆库，请根据上下文灵活使用这些信息】
            {memory_text}
            """

            print(f"🧠 {session['ai_name']} 思考中 (已注入{len(memories)}条记忆)")

            # 3. LLM 生成
            full_reply = ""
            current_sentence = ""
            tag_buffer = ""
            in_tag = False

            async for chunk in self.llm.chat(user_text, full_system_prompt):
                for char in chunk:
                    if char == '[':
                        in_tag = True
                        tag_buffer = ""
                        continue
                    if char == ']':
                        in_tag = False
                        if tag_buffer:
                            await self.sio.emit('reply', {'type': 'expression', 'content': tag_buffer}, room=sid)
                        tag_buffer = ""
                        continue
                    if in_tag:
                        tag_buffer += char
                    else:
                        full_reply += char
                        current_sentence += char
                        if char in ["，", "。", "！", "？", ",", ".", "!", "?", "\n"]:
                            if len(current_sentence.strip()) > 1:
                                await self.process_tts(sid, current_sentence)
                                current_sentence = ""

            if current_sentence.strip():
                await self.process_tts(sid, current_sentence)

    async def process_tts(self, sid, text):
        audio_b64 = await self.tts.generate_audio(text)
        if audio_b64:
            await self.sio.emit('reply', {'type': 'audio_stream', 'text': text, 'audio': audio_b64}, room=sid)