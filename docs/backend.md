# Digital Brain 2.0

## 本地启动

在项目根目录执行以下 PowerShell 命令。开发环境使用 Python 3.11。已安装依赖时只需执行最后一行。

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe main.py
```

也可使用 `python Digital_Brain/main.py`。打开 [本机首页](http://127.0.0.1:8000/)，缺少界面时先在 `Digital_Body_Web` 内运行 `npm ci` 和 `npm run build`。服务从该目录的 `dist` 提供静态文件，开发时亦允许本机 5173 和 4173 端口。通过 `GET /health` 可读取 `{"app":"digital-life","version":"2.0.0","status":"ok"}`。仅监听 IPv4 回环地址，定位为单机应用，请勿通过公网或反向代理暴露。

直接试用可以在访客对话中发送“记住我喜欢喝冰美式”，随后问“我常喝什么饮品？”。发送“更正我喜欢喝拿铁”，确认回答引用已更新。发送“忘记我喜欢喝拿铁”后重新询问，应无相应引用。访客的数据只存在独立内存库，切换账号、退出或连接断开后销毁，注册不会迁移访客数据。

## 配置和数据

源码版从项目根目录读取 `.env`。便携版从 `DigitalLifeServer.exe` 所在目录读取 `.env`，界面位于同目录的 `web\`。环境变量优先于文件。配置更改后重启服务。无模型时保留离线功能。

| 变量 | 含义 |
| --- | --- |
| PORT | HTTP 和 Socket.IO 共用端口，默认 8000 |
| DIGITAL_LIFE_DB | SQLite 文件路径。默认相对项目根目录或服务程序目录的 `data/digital_life.sqlite3`。建议使用可写的绝对路径，`:memory:` 便于测试 |
| LOCAL_BASE_URL / LOCAL_MODEL | 同时设置后启用本机模型选项，示例地址 `http://127.0.0.1:11434/v1`，仅限本机。按需设置 LOCAL_API_KEY |
| CLOUD_BASE_URL / CLOUD_MODEL / CLOUD_API_KEY | 三项齐备后启用云端模型选项，地址要求 HTTPS。密钥只在服务端配置 |
| ENABLE_ASR | 仅源码版，默认关闭。设为 1 启用本地 SenseVoiceSmall，首次使用可能下载模型，需要 FFmpeg |
| ENABLE_TTS | 仅源码版，默认关闭。设为 1 允许在云端模式主动开启朗读时将回复前 500 字交给 Edge TTS |

两个模型选项均调用兼容 OpenAI 的 `POST {BASE_URL}/chat/completions`。地址填写到 API 前缀即可，不应包含查询参数。每个账号需主动选择模式，失败后返回可处理的错误。模型收到角色设定、当前输入、同模式最近六轮上下文和最多三条匹配记忆。记忆库跨模式共享，选用云端模型时匹配的记忆可能包含原先在离线模式录入的内容。引用代表提供给模型的参考资料，不能证明其回答正确。离线模式使用规则、分词、中文双字片段及同义词组进行检索和应答，不具备通用大模型的自由生成能力。

本地和云端生成请求均携带 `stream: true`，优先接收 `text/event-stream`。若兼容服务直接返回普通 JSON，则一次展示完整文本。离线应答、主动问候和记忆操作均由本机规则处理。流式响应在收到结束标志或达到 4000 字符上限后保存，意外中断时不保存半条消息。

语音扩展按需用 `python -m pip install -r requirements-voice.txt` 安装，仅限源码版。便携版忽略 ENABLE_ASR 和 ENABLE_TTS。语音输入支持 WebM，网页录音限制 30 秒，服务端限制约 3 MB 和 60 秒。音频通过临时目录处理后删除。两种版本的网页均可使用本机中文语音朗读，具体可用性取决于浏览器和系统安装的语音包。

持久账号的口令使用独立的随机盐和 PBKDF2-HMAC-SHA256 验证。账号信息、记忆及对话记录保存在本机 SQLite 中，内容没有加密。备份前请先关闭应用，只复制自己的数据库，切勿将它或 `.env` 上传至仓库或分发包。每个账号最多保存 1000 条显式记忆与最近 100 轮对话。清空对话会重置心情并保留长期记忆。编辑或删除记忆会移除直接引用原文的轮次并重置模型上下文，其他历史中可能仍有意思相近的表述，如需彻底清除当前账号的对话请再执行清空对话。已发送到第三方服务的内容无法通过本机操作撤回。

## Socket.IO 事件

在默认 namespace 使用 Socket.IO 4.x 客户端与网页同源连接。除注册、登录、访客登录、退出外，操作必须绑定当前连接的已认证账号。服务端仅依据连接的身份判断数据归属。

| 客户端事件 | 参数 | 服务端事件 |
| --- | --- | --- |
| guest_login | 空 | login_response + memories_data + history_data |
| register | username、password，可选 ai_name、ai_persona | register_response，成功后需登录 |
| login | username、password | login_response，成功后推送 memories_data、history_data |
| logout | 空 | logout_response |
| update_profile | 可选 ai_name、ai_persona、mode | profile_updated |
| get_memories / add_memory | 空 / content | memories_data |
| edit_memory / delete_memory | id 和 content / id | memories_data + history_data |
| get_history / clear_history | 空 | history_data，清空时另发 mood_reset |
| message | type 为 chat 或 audio，content 为文本或 WebM 的 Base64，可选 speak | reply，命令改变记忆后另发 memories_data 与 history_data |
| nudge | 可选 speak | reply，proactive 为 true |

用户名、伙伴名各 1–32 字符，密码 6–128 字符，人格 1–1500 字符，文本发言 1–2000 字符，单条记忆 1–500 字符。账号操作失败返回对应的 response，其他失败使用 `app_error`，均含 `success: false` 和 `message`。本机所有连接一分钟合计最多 30 次口令登录或注册尝试。

- 登录及档案成功事件包含 username、ai_name、ai_persona、guest、mode、modes、mood、asr 和 tts。模式包括 offline、local、cloud。访客仅可使用 offline。
- memories_data 返回数组，元素包含 id、content、source、topics、created_at、updated_at。来源为 manual 或 chat，topics 为离线提取的话题标记数组。时间为 UTC。
- history_data 返回按时间排序的消息数组，含 role、content、sources 和 created_at。role 为 user 或 assistant。
- 流式模型调用会先向发起请求的连接发送零或多条 `reply`，其中 `type` 为 `text_delta`，`text` 为本次新增片段。客户端累积片段用于预览。收到最终 text 时用完整内容替换预览，收到 app_error 或断开时清除预览。
- reply 主事件的 type 为 text，含 text、sources、mood、mode、proactive。mood 的 label 为 neutral、happy、sad、angry 或 surprised，score 在 −1 到 1 之间，仅用于角色表情。语音输入成功时先发 asr_result 与识别文本，在线朗读成功后另发 audio_stream 和 Base64 MP3。
- 显式记忆命令以“记住”“更正”“忘记”开头。纠错要求目标唯一，删除需提供原文或能唯一确定原文的片段。多项匹配时用记忆库逐条操作。

## 验证和打包

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m pytest tests -q
.\.venv\Scripts\python.exe -m Digital_Brain.evaluate
```

测试启动真实回环 Socket.IO 和临时数据库，并使用本机模拟端点检查模型请求，完全不需要个人数据库、云服务或在线密钥。评测在 12 条中英目标事实前加 40 条较新的干扰项，报告各目标的检索排名和 Top-1、Top-3 命中数。这是小规模固定回归集，不能代表真实使用准确率。

Windows 下用 `.\.venv\Scripts\python.exe -m pip install pyinstaller` 安装构建工具，随后运行 `.\scripts\package-brain.ps1`。默认输出目录为 `release\brain\`，可用 `-Output` 指向新的空目录。发布时保留 `DigitalLifeServer.exe` 及同级 `_internal`，另行放入前端 `web\`。便携版不附带语音模型及服务端语音扩展。
