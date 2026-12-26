import asyncio
from contextlib import asynccontextmanager
import json

from aiohttp import ClientSession, web
from aiohttp.test_utils import TestServer
import pytest
import socketio

from Digital_Brain import config
from Digital_Brain.config import Provider, Settings
from Digital_Brain.evaluate import evaluate
from Digital_Brain.main import create_app
from Digital_Brain.modules.database import Database
from Digital_Brain.modules.llm import next_mood
from Digital_Brain.modules.recall import parse_command, rank


def test_offline_benchmark():
    assert all(position == 1 for _, position in evaluate())
    assert not rank("我生日是哪天？", [{"content": "我喜欢咖啡"}])
    assert not rank("我最喜欢的乐器是什么？", [{"content": "我最喜欢的颜色是绿色"}])
    assert not rank("我喝什么咖啡？", [{"content": "我喝可乐"}])
    assert parse_command("你记住了什么？") == (None, "")


def test_mood_decays():
    mood = next_mood({"score": 0}, "我不开心")
    assert mood["label"] == "sad"
    assert next_mood(mood, "我好开心")["label"] == "happy"
    for _ in range(4):
        mood = next_mood(mood, "今天周五")
    assert mood["label"] == "neutral"


def test_portable_build_disables_unbundled_voice(monkeypatch):
    monkeypatch.setattr(config, "FROZEN", True)
    monkeypatch.setattr(config, "load_dotenv", lambda *_args, **_kwargs: None)
    monkeypatch.setenv("ENABLE_ASR", "1")
    monkeypatch.setenv("ENABLE_TTS", "1")
    settings = Settings.load()
    assert not settings.asr and not settings.tts


def test_correction_and_forgetting_are_user_scoped():
    db = Database(":memory:")
    uid = db.add_user("one", b"", b"", "a", "b")
    other = db.add_user("two", b"", b"", "a", "b")
    mid = db.add_memory(uid, "青柠水")
    mood = {"label": "happy", "score": 0.5}
    db.save_turn(uid, "喝什么", "青柠水", "offline", db.memories(uid), mood)
    db.save_turn(uid, "另一件事", "好", "offline", [], mood)
    assert db.history(uid)[1]["sources"][0]["id"] == mid
    with pytest.raises(ValueError):
        db.change_memory(other, mid)
    assert db.history(other) == [] and db.memories(other) == []
    db.change_memory(uid, mid, "拿铁")
    assert len(db.history(uid)) == 2
    assert db.history(uid, mode="offline") == []
    db.change_memory(uid, mid)
    assert not db.memories(uid)
    db.close()


@asynccontextmanager
async def api(server, observe=None):
    client = socketio.AsyncClient(reconnection=False)
    events = {}

    @client.on("*")
    async def handle(name, data):
        events[name] = data
        if observe:
            observe(name, data)

    await client.connect(str(server.make_url("/")), transports=["websocket"])

    async def call(name, data=None):
        events.clear()
        await client.call(name, data=data, timeout=5)
        return events.copy()

    try:
        yield call
    finally:
        await client.disconnect()


def test_guest_socket_and_headers():
    async def scenario():
        async with TestServer(create_app(Settings(database=":memory:"))) as server:
            async with ClientSession() as client:
                async with client.get(server.make_url("/health")) as response:
                    assert (await response.json())["app"] == "digital-life"
                async with client.get(server.make_url("/health"), headers={"Host": "example.org"}) as response:
                    assert response.status == 403
            async with api(server) as call:
                assert "app_error" in await call("get_memories")
                profile = (await call("guest_login"))["login_response"]
                assert profile["guest"] and profile["modes"] == ["offline"]
                assert "app_error" in await call("update_profile", {"mode": "cloud"})
                assert "app_error" in await call("message", {"type": "audio", "content": "AA=="})
                assert "app_error" in await call("message", {"content": "a" * 2001})
                assert "app_error" in await call("delete_memory", {"id": True})
                assert "app_error" in await call("message", "bad")
                result = await call("message", {"content": "记住我喜欢喝冰美式"})
                source = result["memories_data"][0]
                assert {"drink", "coffee", "like"}.issubset(source["topics"])
                assert result["reply"]["sources"] == [source] and len(result["history_data"]) == 2
                assert (await call("nudge"))["reply"]["proactive"]
                assert (await call("message", {"content": "喜欢什么饮品？"}))["reply"]["sources"] == [source]
                assert (await call("message", {"content": "它是什么？"}))["reply"]["sources"] == [source]
                update = await call("message", {"content": "更正我喜欢喝拿铁"})
                assert "冰美式" not in str(update) and "拿铁" in str(update)
                erased = await call("message", {"content": "忘记我喜欢喝拿铁"})
                assert not erased["memories_data"] and "拿铁" not in str(erased)
                assert not (await call("message", {"content": "我爱喝什么？"}))["reply"]["sources"]
                await call("add_memory", {"content": "访客会话"})
                async with api(server) as another:
                    assert not (await another("guest_login"))["memories_data"]
                assert not (await call("clear_history"))["history_data"]
                assert len((await call("get_memories"))["memories_data"]) == 1
                await call("logout")
                assert "app_error" in await call("get_history")
                assert not (await call("guest_login"))["memories_data"]
    asyncio.run(scenario())


def test_persistent_accounts_and_recall(tmp_path):
    async def scenario():
        settings = Settings(database=str(tmp_path / "fresh.db"))
        auth = dict(username="小明", password="test-only-123")
        async with TestServer(create_app(settings)) as server, api(server) as call:
            assert (await call("register", auth))["register_response"]["success"]
            assert not (await call("register", auth))["register_response"]["success"]
            assert not (await call("login", dict(auth, password="incorrect")))["login_response"]["success"]
            assert (await call("login", auth))["login_response"]["success"]
            await call("message", {"content": "记住我的生日是五月初"})
            for i in range(30):
                await call("add_memory", {"content": f"文件夹编号{i}"})
        async with TestServer(create_app(settings)) as server, api(server) as call:
            initial = await call("login", auth)
            assert len(initial["memories_data"]) == 31
            assert "五月初" in initial["history_data"][1]["content"]
            response = (await call("message", {"content": "我的生辰是什么时候？"}))["reply"]
            assert len(response["sources"]) == 1 and "五月初" in response["text"]
            mid = response["sources"][0]["id"]
            auth2 = dict(auth, username="另一个人")
            assert (await call("register", auth2))["register_response"]["success"]
            assert not (await call("login", auth2))["memories_data"]
            assert "app_error" in await call("edit_memory", {"id": mid, "content": "新的日期"})
            assert "app_error" in await call("delete_memory", {"id": mid})
            assert (await call("login", auth))["memories_data"][-1]["id"] == mid
            assert len((await call("delete_memory", {"id": mid}))["memories_data"]) == 30
            assert "五月初" not in str(await call("get_history"))
    asyncio.run(scenario())


@pytest.mark.parametrize("mode", ["local", "cloud"])
def test_provider_requests_are_scoped(mode):
    async def scenario():
        requests = []

        async def fake(request):
            requests.append(await request.json())
            return web.json_response({"choices": [{"message": {"content": "模型回复"}}]})

        fake_model = web.Application()
        fake_model.router.add_post("/v1/chat/completions", fake)
        async with TestServer(fake_model) as model:
            settings = Settings(database=":memory:", providers={
                mode: Provider(str(model.make_url("/v1")), "test-model", "test-key")
            })
            async with TestServer(create_app(settings)) as server, api(server) as call:
                auth = dict(username="third", password="test-only-123")
                await call("register", auth)
                await call("login", auth)
                await call("add_memory", {"content": "喜欢喝冰美式"})
                await call("add_memory", {"content": "无关资料"})
                await call("message", {"content": "离线内容"})
                assert requests == []
                await call("update_profile", {"mode": mode})
                response = (await call("message", {"content": "我爱喝什么？"}))["reply"]
                assert response["text"] == "模型回复" and response["mode"] == mode
                assert requests[0]["stream"] is True
                assert "冰美式" in str(requests) and "无关资料" not in str(requests)
                assert "离线内容" not in str(requests) and "test-only" not in str(requests)
                await call("message", {"content": "继续"})
                assert "模型回复" in str(requests[1])
    asyncio.run(scenario())


def test_sse_only_reaches_requesting_socket_and_commits_once():
    async def scenario():
        first_seen = asyncio.Event()
        outgoing = []
        other_tab = []
        truncate = False

        def observe(event, item):
            if event == "reply":
                outgoing.append(item)
                if item.get("type") == "text_delta":
                    first_seen.set()

        async def stream(request):
            assert (await request.json())["stream"] is True
            response = web.StreamResponse(headers={"Content-Type": "text/event-stream; charset=utf-8"})
            await response.prepare(request)
            await response.write(b': keepalive\r\n\r\ndata: {"choices":[{"delta":{"role":"assistant"}}]}\r\n\r\n')
            for fragment in ("冰", "美式"):
                packet = {"choices": [{"delta": {"content": fragment, "reasoning_content": "hidden"}}]}
                event = ("data: " + json.dumps(packet, ensure_ascii=False) + "\r\n\r\n").encode()
                split = event.index(fragment.encode()) + 1
                await response.write(event[:split])
                await response.write(event[split:])
                if fragment == "冰":
                    # A buffered implementation cannot satisfy this handshake.
                    await asyncio.wait_for(first_seen.wait(), timeout=2)
            if not truncate:
                await response.write(b'data: {"choices":[],"usage":{}}\n\ndata: [DONE]\n\n')
            await response.write_eof()
            return response

        fake = web.Application()
        fake.router.add_post("/v1/chat/completions", stream)
        async with TestServer(fake) as model:
            settings = Settings(database=":memory:", providers={
                "local": Provider(str(model.make_url("/v1")), "stub", "local")
            })
            async with TestServer(create_app(settings)) as server, api(server, observe) as call, \
                    api(server, lambda event, item: other_tab.append((event, item))) as second:
                auth = {"username": "多窗口", "password": "test-only-123"}
                await call("register", auth)
                await call("login", auth)
                await second("login", auth)
                other_tab.clear()
                await call("update_profile", {"mode": "local"})
                await call("message", {"content": "喝什么？"})
                assert [m["type"] for m in outgoing] == ["text_delta", "text_delta", "text"]
                assert [m["text"] for m in outgoing] == ["冰", "美式", "冰美式"]
                assert not other_tab
                history = (await call("get_history"))["history_data"]
                assert len(history) == 2 and history[-1]["content"] == "冰美式"
                truncate = True
                first_seen.clear()
                outgoing.clear()
                assert "app_error" in await call("message", {"content": "重复一次"})
                assert not any(m["type"] == "text" for m in outgoing)
                assert (await call("get_history"))["history_data"] == history
    asyncio.run(scenario())
