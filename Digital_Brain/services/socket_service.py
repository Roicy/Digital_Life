"""Socket.IO API. A connection owns its session and never supplies an account id."""

import asyncio
from collections import deque
from dataclasses import dataclass
import logging
import re
import secrets
from time import monotonic
from weakref import WeakValueDictionary

from ..modules import llm, recall
from ..modules.asr import ASREngine
from ..modules.database import Database, derive, verify
from ..modules.tts import synthesize

DEFAULT_NAME = "小晴"
DEFAULT_PERSONA = "你是小晴，一个温柔、好奇的数字伙伴。用自然、简短的中文和我交流，记得我们聊过的事。"
logger = logging.getLogger(__name__)


def field(value, limit, label, *, password=False):
    if not isinstance(value, str) or re.search(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\ud800-\udfff]", value):
        raise ValueError(f"{label}格式不正确")
    if not password:
        value = value.strip()
    if not value.strip() or len(value) > limit:
        raise ValueError(f"{label}不能为空且不能超过 {limit} 个字符")
    return value


def profile_fields(data, current):
    name = field(data.get("ai_name", current["ai_name"]), 32, "伙伴名")
    persona = field(data.get("ai_persona", current["ai_persona"]), 1500, "人格")
    return name, persona


@dataclass
class Session:
    db: Database
    uid: int
    guest: bool = False

    def close(self):
        if self.guest:
            self.db.close()


class SocketIOService:
    def __init__(self, sio, settings):
        self.sio = sio
        self.settings = settings
        self.db = Database(settings.database)
        self.sessions = {}
        self.clients = {}
        self.account_locks = WeakValueDictionary()
        self.auth_attempts = deque()
        self.asr = ASREngine()
        self.asr_lock = asyncio.Lock()

    def close(self):
        for session in self.sessions.values():
            session.close()
        self.sessions.clear()
        self.clients.clear()
        self.db.close()

    def profile(self, session):
        profile = session.db.profile(session.uid)
        modes = ["offline"]
        if not session.guest:
            modes.extend(self.settings.providers)
        if profile["mode"] not in modes:
            profile["mode"] = "offline"
        return dict(profile, modes=modes, guest=session.guest, success=True,
                    asr=self.settings.asr, tts=self.settings.tts and profile["mode"] == "cloud")

    def drop_session(self, sid):
        session = self.sessions.pop(sid, None)
        if session:
            session.close()

    async def emit(self, sid, event, payload):
        if sid in self.clients:
            await self.sio.emit(event, payload, to=sid)

    def register_handlers(self):
        @self.sio.event
        async def connect(sid, environ, auth=None):
            self.clients[sid] = asyncio.Lock()

        @self.sio.event
        async def disconnect(sid, reason=None):
            lock = self.clients.pop(sid, None)
            if lock:
                async with lock:
                    self.drop_session(sid)

        def handler(event):
            async def receive(sid, data=None, *extra):
                lock = self.clients.get(sid)
                if not lock:
                    return
                async with lock:
                    if sid not in self.clients:
                        return
                    try:
                        if extra or (data is not None and not isinstance(data, dict)):
                            raise ValueError("请求格式不正确")
                        await self.dispatch(sid, event, data or {})
                    except Exception as exc:
                        error = "app_error"
                        if event in ("login", "guest_login", "register"):
                            error = "register_response" if event == "register" else "login_response"
                        if isinstance(exc, ValueError):
                            msg = str(exc)
                        else:
                            logger.warning("Failed to handle %s (%s)", event, type(exc).__name__)
                            msg = "暂时无法完成请求，请稍后重试"
                        await self.emit(sid, error, {"success": False, "message": msg})
            return receive

        for name in ("register", "login", "guest_login", "logout", "get_memories",
                     "add_memory", "edit_memory", "delete_memory", "update_profile",
                     "get_history", "clear_history", "message", "nudge"):
            self.sio.on(name, handler(name))

    async def authenticate(self, sid, event, data):
        if event == "guest_login":
            db = Database(":memory:")
            uid = db.add_user("访客", b"", b"", DEFAULT_NAME, DEFAULT_PERSONA)
            session = Session(db, uid, guest=True)
        else:
            now = monotonic()
            while self.auth_attempts and self.auth_attempts[0] < now - 60:
                self.auth_attempts.popleft()
            if len(self.auth_attempts) >= 30:
                raise ValueError("尝试次数过多，请稍后重试")
            self.auth_attempts.append(now)
            username = field(data.get("username"), 32, "用户名")
            if not username.isprintable():
                raise ValueError("用户名不能包含控制字符")
            password = field(data.get("password"), 128, "密码", password=True)
            if len(password) < 6:
                raise ValueError("密码至少 6 个字符")
            if event == "register":
                name, persona = profile_fields(data, dict(ai_name=DEFAULT_NAME, ai_persona=DEFAULT_PERSONA))
                salt = secrets.token_bytes(16)
                digest = await asyncio.to_thread(derive, password, salt)
                self.db.add_user(username, salt, digest, name, persona)
                await self.emit(sid, "register_response", {"success": True, "message": "注册成功"})
                return
            row = self.db.credentials(username)
            if not await asyncio.to_thread(verify, password, row):
                raise ValueError("用户名或密码不正确")
            session = Session(self.db, row["id"])
        self.drop_session(sid)
        self.sessions[sid] = session
        await self.emit(sid, "login_response", self.profile(session))
        await self.sync(sid, session)

    async def sync(self, sid, session):
        await self.emit(sid, "memories_data", session.db.memories(session.uid))
        await self.emit(sid, "history_data", session.db.history(session.uid))

    async def dispatch(self, sid, event, data):
        if event == "logout":
            self.drop_session(sid)
            await self.emit(sid, "logout_response", {"success": True})
            return
        if event in ("register", "login", "guest_login"):
            await self.authenticate(sid, event, data)
            return
        session = self.sessions.get(sid)
        if not session:
            raise ValueError("请先登录")
        db, uid = session.db, session.uid
        # Serialize edits, erasure and model calls even across two tabs of one account.
        key = (id(db), uid)
        lock = self.account_locks.setdefault(key, asyncio.Lock())
        async with lock:
            if sid not in self.clients:
                return
            if event == "update_profile":
                profile = self.profile(session)
                name, persona = profile_fields(data, profile)
                mode = data.get("mode", profile["mode"])
                if mode not in profile["modes"]:
                    raise ValueError("此模式尚未配置")
                db.update_profile(uid, name, persona, mode)
                await self.emit(sid, "profile_updated", self.profile(session))
            elif event in ("get_memories", "add_memory"):
                if event == "add_memory":
                    db.add_memory(uid, field(data.get("content"), 500, "记忆"))
                await self.emit(sid, "memories_data", db.memories(uid))
            elif event in ("delete_memory", "edit_memory"):
                mid = data.get("id")
                if type(mid) is not int or not 0 < mid < 2**63:
                    raise ValueError("记忆编号格式不正确")
                content = None if event == "delete_memory" else field(data.get("content"), 500, "记忆")
                db.change_memory(uid, mid, content)
                await self.sync(sid, session)
            elif event in ("get_history", "clear_history"):
                if event == "clear_history":
                    db.clear_history(uid)
                    await self.emit(sid, "mood_reset", self.profile(session)["mood"])
                await self.emit(sid, "history_data", db.history(uid))
            else:
                await self.chat(sid, session, data, proactive=event == "nudge")

    async def transcribe(self, sid, data):
        if not self.settings.asr:
            raise ValueError("未启用本地语音识别，请改用文字输入")
        content = field(data.get("content"), 4_000_000, "音频")
        async with self.asr_lock:
            try:
                result = await asyncio.to_thread(self.asr.transcribe, content)
            except Exception:
                raise ValueError("语音识别失败，请检查语音依赖、模型和 WebM 格式") from None
        text = field(result, 2000, "识别结果")
        await self.emit(sid, "reply", {"type": "asr_result", "text": text})
        return text

    async def chat(self, sid, session, data, proactive=False):
        db, uid = session.db, session.uid
        profile = self.profile(session)
        mode = profile["mode"]
        if proactive:
            text = ""
        elif data.get("type") == "audio":
            text = await self.transcribe(sid, data)
        elif data.get("type", "chat") == "chat":
            text = field(data.get("content"), 2000, "消息")
        else:
            raise ValueError("不支持此消息格式")
        facts = db.memories(uid)
        history = db.history(uid, limit=6, mode=mode)
        mood = llm.next_mood(profile["mood"], text)
        verb, body = recall.parse_command(text)
        sources = []
        changed = False
        if verb:
            body = field(body, 500, "记忆")
            target = recall.unique_target(body, facts) if verb != "remember" else None
            if verb == "remember":
                mid = db.add_memory(uid, body, "chat")
                sources = [m for m in db.memories(uid) if m["id"] == mid]
                answer = f"我记下了「{body}」。"
                changed = True
            elif not target:
                answer = "没能确认唯一一条记忆。请从记忆列表中选择具体的记录操作。"
            elif verb == "forget":
                if recall.normalize(body) not in recall.normalize(target["content"]):
                    answer = "为免删错，请在记忆列表中删除，或在“忘记”后给出原文。"
                else:
                    db.change_memory(uid, target["id"])
                    answer = "已删除这条记忆，并清除了直接引用它的对话。"
                    changed = True
            else:
                db.change_memory(uid, target["id"], body)
                sources = [m for m in db.memories(uid) if m["id"] == target["id"]]
                answer = f"已更正为「{body}」。"
                changed = True
        else:
            sources = recall.nudge_source(facts, history) if proactive else recall.rank(text, facts, history)
            if mode == "offline" or proactive:
                answer = llm.offline(text, profile["ai_name"], history, sources, proactive)
            else:
                async def send_delta(fragment):
                    if sid not in self.clients:
                        raise ConnectionError("连接已关闭")
                    await self.emit(sid, "reply", {"type": "text_delta", "text": fragment})

                try:
                    answer = await llm.complete(self.settings.providers[mode], profile, text,
                                                history, sources, send_delta)
                except Exception:
                    raise ValueError("无法获取模型回复，请检查模型服务或切换为离线模式") from None
                if sid not in self.clients:
                    return

        # A successful deletion must not re-store the forgotten text as a question.
        question = None if proactive else ("忘记指定记忆" if verb == "forget" else text)
        db.save_turn(uid, question, answer, mode, sources, mood)
        await self.emit(sid, "reply", dict(type="text", text=answer, sources=sources,
                                           mood=mood, mode=mode, proactive=proactive))
        if changed:
            await self.sync(sid, session)
        if profile["tts"] and data.get("speak") is True and sid in self.clients:
            try:
                audio = await asyncio.wait_for(synthesize(answer[:500]), timeout=15)
            except Exception:
                logger.info("Speech synthesis unavailable")
            else:
                await self.emit(sid, "reply", {"type": "audio_stream", "audio": audio})
