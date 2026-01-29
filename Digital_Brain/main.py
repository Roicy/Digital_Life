import socketio
from aiohttp import web
from services.socket_service import SocketIOService
from dotenv import load_dotenv

# 加载环境变量 (.env)
load_dotenv()

# 初始化 Web 应用和 Socket.IO
# 允许跨域，设置最大消息大小（为了接收音频）
sio = socketio.AsyncServer(
    async_mode='aiohttp',
    cors_allowed_origins='*',
    max_http_buffer_size=10*1024*1024 # 10MB
)
app = web.Application()
sio.attach(app)

# 初始化业务服务
socket_service = SocketIOService(sio)
socket_service.register_handlers()

async def index(request):
    return web.Response(text="Digital Brain v1.0 Running...", content_type='text/html')

app.router.add_get('/', index)

if __name__ == '__main__':
    print("🚀 Digital Brain 正在启动...")
    web.run_app(app, host='0.0.0.0', port=8000)