# Digital Life 2.0

一个有 3D 形象、能保留对话和查找记忆的中文桌面伙伴。可以离线使用记忆问答，也可以连接自己选择的本机或云端大模型。默认只在本机运行，无需 API Key。

![Digital Life 主界面](docs/home.png)

## 先试一次记忆问答

1. Windows 便携版解压整个目录，打开 `Digital Life.exe`。默认以访客进入。想要下次继续，请先在右上角注册本机账号并登录。
2. 发一句「记住我喜欢喝冰美式」，再问「我平时喜欢喝什么？」。点开回答下的引用，查看它使用了哪条记录。
3. 进入记忆库，添加其他偏好，打开关系图查看相关话题。可以直接编辑、删除，也能在对话里说「更正我喜欢喝拿铁」。
4. 点击右上角悬浮窗图标或在窗口内按 `Ctrl+Shift+Space` 切换为置顶悬浮窗。再按一次恢复，切换期间保留当前对话。按 Alt 可访问桌面菜单。

### 更换本地角色

默认伙伴是一只戴云朵帽、系水手巾的小海鸥，由 Three.js 在本机绘制。点击舞台左上角的「导入 VRM」可选择自己有权使用的模型。支持自包含的 VRM 0.x 和 1.0 文件，大小不超过 64 MiB，需要 WebGL 2。模型只在当前页面中使用，不会发送到后端或模型服务。点击「恢复默认」或刷新页面即可卸载。访客如需保留临时对话，请使用「恢复默认」。

访客数据在连接断开、刷新或切换账号后消失。登录后数据保存在本机 SQLite，账号之间独立。Windows 便携版在用户应用数据目录下的 `Digital Life/data/` 保存数据库。卸载、迁移或备份前请先关闭程序。2.0 创建新库，不附带或自动导入旧分支中的数据库。

## 日常使用

- **记忆与对话**　按内容、词组、同义主题和最近引用检索整个记忆库。可保留 1,000 条显式记忆和最近 100 轮对话。清空对话会保留记忆，修改或删除记忆也会清除直接引用它的历史轮次。
- **形象与陪伴**　3D 角色支持切换镜头与表情，心情随对话线索变化。可以调整角色名和人格设定。打开主动陪伴后，空闲 90 秒可能收到一次问候。无 WebGL 时可继续使用静态头像。
- **模型**　默认离线模式提供规则问答和记忆检索。需要自由对话时，在服务端配置 OpenAI 兼容的模型，登录后到设置里切换。模型可获得当前输入、角色设定、同一模式最近六轮对话和至多三条匹配记忆，支持流式回复。
- **设备**　相机实景背景需要授权。可用系统中文声音朗读，效果取决于设备。便携版不包含后端语音识别和在线语音合成，源码版可按需安装扩展。

![记忆库与话题关联](docs/memories.png)

## 源码启动

建议 Python 3.11 与 Node.js 24。在仓库根目录执行以下 PowerShell 命令。

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
npm --prefix Digital_Body_Web ci
npm --prefix Digital_Body_Web run build
.\.venv\Scripts\python.exe main.py
```

浏览器打开 [本机 8000 端口](http://127.0.0.1:8000)。如果想用桌面窗口，完成网页构建后执行下面两条命令。桌面端会自己启动并关闭后端，不需要单独运行 main.py。

```powershell
npm --prefix desktop ci
npm --prefix desktop start
```

### 可选模型

源码版可参考 [.env.example](.env.example) 在仓库根目录新建 `.env`。Windows 便携版放在 `resources/brain/`。填写服务地址及该服务实际提供的模型名后重启。前端不用保存密钥。离线记忆也可能被选中发给云端模型，请先确认需要使用的服务。数据库内容未加密，切勿公开自己的配置或聊天记录。

### 验证和打包

```powershell
npm --prefix Digital_Body_Web run lint
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m pytest tests -q
.\.venv\Scripts\python.exe -m Digital_Brain.evaluate
```

固定回归集中，12 个中英问题在插入 40 条较新干扰记忆后均首先检索到预期记录。评测只测这组样例的检索排序。模型接口用本地模拟服务验证，真实输出取决于所连接的服务。

在 Windows x64 完成上述依赖安装、前端构建和 desktop 依赖安装后，运行以下脚本生成 `release/Digital-Life-2.0.0-windows-x64.zip`。

```powershell
.\.venv\Scripts\python.exe -m pip install pyinstaller
.\scripts\package-brain.ps1
.\scripts\package-win.ps1
```

更多细节请参阅[界面与交互](Digital_Body_Web/README.md)和[后端配置、数据及事件协议](docs/backend.md)。
