# REACTOR — 声场反应堆

一个纯静态的实时音频可视化实验：709 根控制棒排成圆形阵列，随音频频谱实时起伏；低频在中心、高频在边缘，配合可旋转的 2.5D 视角与实时读数，让音乐“驱动堆芯”。

**在线试玩：** https://vanwong-1234.github.io/reactor-audio-lab/ — 打开后切到「音游」，点「开始演奏」。

![桌面端 1440px](tests/screenshots/desktop-1440.png)

## 功能

- **709 根控制棒**：按中心到边缘映射频段，随频谱高度变化。
- **三种音频输入**：内置演示信号、麦克风、本地文件（MP3 / WAV / M4A / FLAC）。
- **音游模式**：用《It's Happening》的谱面做成四键下落式节奏游戏，曲子由页面用 Web Audio 现场重奏，声音同时喂给控制棒阵列——弹的时候堆芯也在跟着曲子起伏。
- **播放控制**：播放 / 暂停、进度拖拽（文件模式）、输入源切换。
- **响应参数**：灵敏度、运动平滑度、播放音量。
- **实时读数**：输入电平（dB）、峰值频率（Hz）、迷你频谱。
- **视角交互**：拖动旋转、滚轮缩放、重置视角、全屏。
- **响应式布局**：桌面双栏，窄屏上下堆叠。
- **本地处理**：音频只在浏览器内解码与分析，不会上传。

## 音游模式

切到「音游」，点「开始演奏」：曲子从头播放，四条轨道上的音符落到判定线时按 `D` `F` `J` `K`（手机点判定线上那四个键）。

![音游模式 1440px](tests/screenshots/game-1440.png)

- **四条轨按音高分**：低音（左手和弦根音）、摆钟（中音区重复音）、中音、高音（旋律）。
- **谱面来自 `score.js`**：62 小节、♩ = 100、2′29″。音符时间和音频排程同源，所以听觉和判定不会漂。
- **判定**：PERFECT ±70ms / GREAT ±130ms / GOOD ±200ms；漏掉的记 MISS 并断连击。
- **结算**：准确率 ≥95 为 S、≥88 为 A、≥75 为 B，其余 C。
- **和堆芯联动**：曲子接进同一个 analyser，控制棒随谱面起伏；每次击中再叠一次能量脉冲（`ITHGame.boost()`），敲得越准堆芯跳得越明显。

## 运行

项目没有构建步骤，任何静态服务器都能直接托管。

推荐：

```bash
# 在项目根目录
python -m http.server 8000
```

然后打开 <http://localhost:8000/>。

也可以双击 `index.html` 直接打开，但部分浏览器在 `file://` 下会限制麦克风，建议使用本地服务器。其他方式：VS Code Live Server、`npx serve`、任意 Nginx/Caddy 静态目录。

部署时把 `index.html`、`style.css`、`app.js` 三个文件放到站点根目录即可。

## 浏览器支持

- 主要验证目标：桌面版 Chrome / Edge（最新版）。
- Firefox、Safari 使用标准 Web Audio / Canvas API，理论上可用，但未做过完整回归。
- 依赖能力：Canvas 2D、Web Audio API、`ResizeObserver`、Fullscreen API。
- 移动端浏览器需要支持 `100svh` 与 Pointer Events。

## 麦克风权限说明

1. 点击控制台中的「麦克风」，浏览器会弹出授权提示，允许后开始实时分析。
2. 页面必须通过 **HTTPS** 或 **http://localhost** 打开。`file://` 以及普通 HTTP 的局域网地址在多数浏览器中会被拒绝 `getUserMedia`。
3. 监听期间播放增益被设为 0，**不会把麦克风声音外放**，避免啸叫与回授；可视化仍由输入信号驱动。
4. 如果误点了“拒绝”：在地址栏的站点设置中重新允许麦克风，刷新页面后再试；也可以改用「导入音频文件」。
5. 音频数据全程留在本机，不上传服务器。

## 操作

| 操作 | 方式 |
|---|---|
| 旋转视角 | 在阵列上按住拖动 |
| 缩放 | 鼠标滚轮 |
| 重置视角 | 点击「重置视角 ⤾」 |
| 播放 / 暂停 | 点击圆形播放按钮 |
| 切换输入 | 「演示信号」/「麦克风」/「导入音频文件」/「音游」 |
| 音游按键 | 键盘 `D` `F` `J` `K`，或点判定线上的四个触控键 |
| 拖动进度 | 文件模式下拖动时间轴 |
| 全屏 | 右上角「全屏 ↗」 |

![移动端 390px](tests/screenshots/mobile-390.png)

## 项目结构

```
.
├── index.html                  # 页面结构
├── style.css                   # 全站样式与响应式规则
├── app.js                      # Canvas 阵列 + Web Audio 分析 + 交互
├── score.js                    # 《It's Happening》谱面数据（音游用）
├── game.js                     # 音游：排程、判定、渲染、结算
├── README.md
└── tests/
    ├── smoke_test.py           # Playwright 冒烟测试（麦克风除外）
    ├── game_test.py            # 音游模式测试（开局/音频/结算/移动端）
    ├── capture_screenshots.py  # 重新生成 README 截图
    ├── _site.py                # 本地静态服务器 + 浏览器启动辅助
    ├── make_test_audio.py      # 生成 4 秒测试音
    ├── test-tone.wav           # 生成的测试音频
    ├── requirements.txt        # Python 测试依赖
    ├── screenshots/            # 文档用截图（1440 / 390 / 音游）
    └── legacy/                 # 早期 304px 移动端截图（JPEG）
```

## 测试

冒烟测试依赖 Python 3.10+、Playwright 与 Pillow：

```bash
python -m pip install -r tests/requirements.txt
python -m playwright install chromium

# 从项目根目录运行
python tests/smoke_test.py
```

脚本优先使用 Playwright 自带的 Chromium；如果本机没有安装，会自动回退到已安装的 Chrome / Edge。

脚本会自动启动本地静态服务器，然后依次检查：

- 页面加载、标题、709 根控制棒、初始待机状态；
- 演示信号播放、电平/频率读数、计时、暂停；
- 导入 `test-tone.wav`、时长/文件名、进度拖拽到 75%；
- 切回演示信号、三个滑块的输出与应用状态；
- 拖动旋转、滚轮缩放、重置视角、全屏进入/退出；
- 390px 视口下的堆叠布局与无横向溢出；
- 桌面与移动端均无 JS / 控制台错误。

**麦克风不在自动化范围内**，需要在真实浏览器中手动验证（无头环境没有真实设备与授权弹窗）。

音游模式单独一个脚本：

```bash
python tests/game_test.py
```

它检查：切到音游后的状态与文案、开局后谱面音符数、音频确实进了 analyser（电平不再是 `—`）、按键无报错、跑到结尾能出结算面板、移动端无横向溢出，以及全程无脚本/控制台错误。

重新生成文档截图：

```bash
python tests/capture_screenshots.py
```

重新生成测试音频：

```bash
python tests/make_test_audio.py
```

## 已知限制

- 709 根控制棒每帧约绘制 3500 个多边形，低端移动设备可能掉帧。
- 内置演示信号由振荡器实时合成，不是真实曲目；切歌/暂停后数组会回到接近静止的基线。
- 源码采用紧凑写法（`app.js` 30 行、`style.css` 单行），且没有构建/压缩步骤，便于直接阅读与部署。
- `window.__CF$cv$params` 等早期 Cloudflare 注入脚本已移除。
