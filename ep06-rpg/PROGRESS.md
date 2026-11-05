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

- [x] **第二轮（用户：更长、更震撼）**：脚本加开场过场 + N00–N07（Bukkit、命令方块升级、bossbar、自定义模型、盘灵古域设定、Drehmal），facts 14–21；画面加开场过场（飞过全图 + “主线任务 · 古城的异变”）、玉剑（自定义模型）、Boss 两阶段（入夜、闪电、召唤三只小怪、紫色光）、挨打镜头歪（原版 hurtCameraEffect）、结尾过场（灯从院子往外一盏盏亮、天亮）；估计 4:00 左右

- [x] 配音（6 个云端会话，每句 4 遍挑最好）→ 真时间轴 4:04（243.9 秒）；回听全部和原文一致（晨风→尘风、古域→古玉之类是同音；英文名识别不出是识别的问题）
- [x] 按真时间轴复查：`rpgtest` 每段都按时、Boss 在“古城的灯”那句前 1.1 秒倒下；最快转身 154°/秒；修了卡片重叠；字体裁剪、音效点（72 个）、混音、封面（俯瞰整张地图）

- [x] 分段渲染（60 帧，13 段 × 20 秒，5 个云端会话）→ 拼接（14634 帧 = 243.9 秒，接缝逐段看过）→ 107 MB，两遍编码 2550k 压到 85 MB
- [x] **1080p 成片已提交**：`ep06-rpg/out/ep06-rpg-1080p.mp4`（提交 60e66ae），分段已撤掉；720p60 预览已发给用户；定时任务已关掉
- [x] 封面、字幕、`publish.md`、README

- [x] **第四轮（用户：开场大气、技能特效、模型丰满）**：地形连到地平线（`terrain.js`：山谷、雪山、森林、湖、崖顶瀑布、地牢上的小山）；新开场（日出时沿山谷飞向古城）；
  技能特效（`fx.js` + `rpgfx.js`：剑弧、暴击火花、升级光柱、剑气、经验球、Boss 砸地冲击波、能量球、召唤法阵、终结技金色法阵和光柱、花瓣、火把、萤火虫、瀑布水雾、镜头抖动）；
  模型（`mobs.js`：僵尸、骷髅拿弓、长角的小妖、盔甲巨人 Boss 带角、红眼、肩甲、披风、巨剑）；地图加房子、麦田、旗子、石头、木桶、牌坊、樱花树、火盆；封面换成终结技那一刻

- [x] 第四轮整片重渲（5 个云端会话；其中一个只渲完两段就停了，第 6 段在本机补渲）→ 拼接 185 MB → 两遍编码 2550k → 85 MB；**1080p 已提交**（3268010），分段已撤；预览按第三轮标准压成前后两段（各约 17 MB）发给用户；定时任务已关

## 下一步

- [x] 第五轮：新剧情（夜里的序章：封印碎裂、Boss 塔顶现身怒吼、田野僵尸破土 → 天亮村子被袭击，开局就打 → 田野僵尸从土里爬出来、旋风斩 → 城门紫色结界被命令方块打碎 → 骷髅拉弓放箭、雷霆一击 → Boss 从塔顶跳下、举剑蓄力 + 红色预警、怒吼 → 金色光柱重新封印、烟花、第三人称环绕、任务完成横幅）；怪物动作层（摇晃、扑咬、拉弓、蹦跳、受击后仰、化成光、呼吸）；字体、音效（149 个）、混音、封面都已重做并提交（2c568dd）
- [ ] 第五轮分段渲染：13 段（0–12），4 个云端会话各渲一部分（0-2、3-5、6-8、9-10）+ 本机渲 11-12；只认 2c568dd 之后的 "rendered part" 提交
- [ ] 拼接 → 两遍编码 ≤ 90 MB → 1080p 提交 → 预览前后两段发用户 → 关定时任务 → 更新 publish.md 章节时间（整体往后挪了约 12 秒）

**第四轮完成**，等用户看预览的反馈。改动只在某一段就只重渲那一段（`git show 3268010^` 之前的提交里有这一轮的分段：`git log --oneline | grep 'rendered part'`）。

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
