# EP06 RPG · 制作进度（断点续做用）

> 额度用完或中途停下时，下次打开会话（或定时任务唤醒时）先读这里，从“下一步”接着做。命令都在仓库根目录运行。
> 每完成一步：更新本文件 → 提交 → `git push origin main`。

## 目标

《我的世界小游戏起源》第六期：我的世界里的 RPG 是从哪来的、怎么发展的（最早的 RPG / 冒险地图、最早的 RPG 服务器、发展史；重点讲高质量 RPG 地图，例如盘灵古域）。
**不给服务器打广告**：只讲史实，不报 IP、不排名。形式和第四、五期一样：边玩一张 RPG 地图边讲历史（第一人称实况）。
画面是 Three.js 现搭的方块世界，旁白、配乐、音效都由代码生成。流畅度第一：动作全部由 `src/motion.js` 逐 tick 模拟。

## 代码从哪来

- `tools/`、`ep06-rpg/src/`（含 `motion.js` 动作系统、`course.js`）、`vendor/`、`assets/fonts/`、`assets/voice/` 从 EP05（`z3363225414/paoku`，定稿提交 0014c5b）复制。
- `src/scenes.js`、`src/course.js` 现在还是跑酷的，**要整个换成 RPG**（跑酷的版本留在 paoku 里作参考）。
- 字体是按 EP05 的字裁剪的，定稿后要重新裁剪（`tools/subset_font.py`；源字体在 `/home/user/fontsrc`）。

## 计划

1. 史料检索 → `facts.md`（出处 + 置信度 + 能说 / 不能说；“第一个”要特别小心）
2. 分镜旁白 → `script.json`（估计 2:30 左右）
3. 一张 RPG 地图的第一人称实况：村子里接任务（NPC 对话框）→ 出村打怪（剑、击退、经验、升级）→ 地牢 → Boss → 奖励；动作系统补上需要的（攻击连击、怪物 AI、对话）
4. 整期 `scenes.js`，按估计时间轴抽帧检查
5. 配音（多个云端会话并行）→ 真时间轴 → 字体裁剪、音效、混音 → 按真时间轴复查
6. 分段渲染（多个云端会话）→ 拼接 → **1080p 先提交仓库** → 720p60 预览发用户 → 关掉定时任务
7. 封面、字幕、`publish.md`、README

## 进度

- [x] 接入 `rpg`，复制 EP05 的工具链和代码，写 `CLAUDE.md`、本文件、`FEEDBACK.md`
- [x] 史料检索 → `facts.md`（13 条 + 能说 / 不能说；“第一张 RPG 地图 / 第一个 RPG 服务器”查不到公认答案，旁白照实说；盘灵古域作者、分工、时间交叉核实）
- [x] 分镜旁白 → `script.json`（6 段 22 句，估计 2:40–3:00：村子 → mcMMO / Heroes → 冒险模式、命令方块 → Herobrine's Mansion、Wynncraft（只讲史实）→ 盘灵古域（重点）→ Boss）
- [x] 原创 RPG 地图 + 怎么玩 → `src/rpg.js`（不依赖 THREE，`node tools/rpgtest.mjs ep06-rpg` 自检）；整期 `scenes.js`（NPC 对话框、任务栏、怪的名字和血、伤害数字、Boss 血条、冒险模式拆不动、命令方块开门、卡片、封面）；按估计时间轴抽帧看过（修了城墙太暗、背光、Boss 太近、隔墙显示名字）

## 下一步

配音（4 个云端会话在跑：session_012Uj5yekzAX7Bqid2haxTtQ R01–R06、session_012Uj5ycKWgXaX2JXjdj6eac R07–R11、session_012Uj5ybVhaKuwEJyTYzvevs R12–R17、session_012Uj5ybaqPuNFZmu2KpXm9M R18–R22）。四批都推上来以后：`git pull` → `python3 tools/tts.py ep06-rpg` 出真时间轴 → `node tools/rpgtest.mjs ep06-rpg` → 抽帧复查 → 字体、音效、混音 → 分段渲染。（原计划：配音分给 4 个云端会话（R01–R06、R07–R11、R12–R17、R18–R22，各自 `tools/tts.py ep06-rpg --only ...` 后推送 `data/tts/`）；本机同时写 RPG 地图和整期 `scenes.js`。四批都推上来以后：`git pull` → `python3 tools/tts.py ep06-rpg` 出真时间轴。

## 环境（新会话要先装好）

```bash
pip install "sherpa-onnx>=1.12" numpy soundfile scipy fonttools brotli praat-parselmouth
pip install --index-url https://download.pytorch.org/whl/cpu torch torchaudio && pip install qwen-tts
python3 tools/hf_download.py Qwen/Qwen3-TTS-12Hz-1.7B-Base      # 需要环境放行 huggingface.co；断了重跑会续传
mkdir -p models && cd models    # 不进仓库（.gitignore）
R=https://github.com/k2-fsa/sherpa-onnx/releases/download
curl -LO $R/asr-models/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17.tar.bz2 && tar xjf sherpa-onnx-sense-voice-*.tar.bz2 && rm sherpa-onnx-sense-voice-*.tar.bz2
```

渲染需要 playwright 和 Chromium（云端容器里已经预装）。
