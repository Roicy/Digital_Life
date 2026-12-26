"""Run with python main.py, python Digital_Brain/main.py or python -m Digital_Brain.main."""

import sys
from pathlib import Path

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from aiohttp import web
import socketio

from Digital_Brain.config import LOOPBACK, Settings, WEB
from Digital_Brain.services.socket_service import SocketIOService


@web.middleware
async def local_only(request, handler):
    if request.url.host not in LOOPBACK:
        raise web.HTTPForbidden()
    return await handler(request)


async def frontend(request):
    target = (WEB / (request.match_info["path"] or "index.html")).resolve()
    if not target.is_relative_to(WEB.resolve()) or not target.is_file():
        if request.path == "/" and not (WEB / "index.html").exists():
            return web.Response(text="服务已就绪。请在 Digital_Body_Web 中运行 npm run build 后刷新。")
        raise web.HTTPNotFound()
    return web.FileResponse(target, headers={
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "DENY",
        "Referrer-Policy": "no-referrer",
        "Cache-Control": "no-cache",
    })


async def health(request):
    return web.json_response({"app": "digital-life", "version": "2.0.0", "status": "ok"})


def create_app(settings=None):
    settings = settings or Settings.load()
    allowed = [
        f"http://{host}:{port}" for host in ("localhost", "127.0.0.1")
        for port in {settings.port, 5173, 4173}
    ]
    sio = socketio.AsyncServer(async_mode="aiohttp", cors_allowed_origins=allowed,
                               max_http_buffer_size=4_200_000)
    app = web.Application(middlewares=[local_only], client_max_size=4_200_000)
    sio.attach(app)
    service = SocketIOService(sio, settings)
    service.register_handlers()

    async def cleanup(_app):
        await sio.shutdown()
        service.close()

    app.on_cleanup.append(cleanup)
    app.router.add_get("/health", health)
    app.router.add_get("/{path:.*}", frontend)
    return app


def run():
    settings = Settings.load()
    web.run_app(create_app(settings), host="127.0.0.1", port=settings.port)


if __name__ == "__main__":
    run()
