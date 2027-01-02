# Changelog · 更新日志

本项目的所有重要版本变更均记录于此文件（仅存于仓库文档，不放入游戏内界面）。
All notable changes to **Football Manager Mobile (绿茵传奇足球经理 2027)** are documented here.

格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)。

---

## [v3.2.1] - 2027-01-02

> 双端安装包：[GitHub Releases · v3.2.1](https://github.com/whalefallya-cloud/football-manager-mobile/releases/tag/v3.2.1)（`FM27_V3.2.1.apk` + `FM27_V3.2.1_unsigned.ipa`）
> Packages: [GitHub Releases · v3.2.1](https://github.com/whalefallya-cloud/football-manager-mobile/releases/tag/v3.2.1) (`FM27_V3.2.1.apk` + `FM27_V3.2.1_unsigned.ipa`)

### Added / 新增
- **精致 2D 广播视角（设为主默认） / Polished 2D Broadcast View (New Default)**：
  - 比赛默认视角切换为全新升级的 2D 广播球场（顶部仍支持随时切换 `2D | 3D`），入口按钮文案统一为「进入比赛日」。
  - 球场新增草纹肌理、场边 LED 广告条、教练席与技术区、中线球员通道、角球弧与摆动角旗、带网纹景深球门；球员升级为立体球衣花纹圆片、背号自动反白/反黑、跑动朝向点与门将专属配色。
  - 新增传球/传中/射门动态尾迹、铲球草屑扩散圈、进球与扑救球门波纹、围裁判抗议虚线环；底部新增 **`越位线`** 与 **`阵型`** 实时战术叠加开关。
  - 比赛默认速度调整为 **`2x`**，开球直接按默认倍速进行。

### Improved / 优化
- **赛程间隔更贴近真实 / Realistic Fixture Spacing**：联赛优先安排在周末，避开欧战与国内杯赛前后相邻日期，不再出现连续两天背靠背连赛；读档时也会自动修正未开赛的隔天冲突。
- **收件箱精简与职员报告合并 / Cleaner Inbox & Consolidated Staff Briefings**：
  - 顶部频道将 **`全部`** 放在第一位并去掉易混淆的 `(0)` 计数，12 个分类改为单行横向滑动标签栏。
  - 区分提醒等级：合同续约、伤病处理与发布会保留红色 **「待处理」**，球探/总监引援提案改为浅蓝 **「建议」**。
  - 同类事务合并汇报：临期合同、伤病/负荷、经纪人推销、球探追踪目标均整合为单份汇总简报；队医负荷预警仅在近 7 天已踢 ≥ 2 场正式比赛且体能明显下滑时触发；季前热身赛不再重复发送额外「媒体点评」。
- **比赛过程与定位球更真实 / Authentic Match Flow & Set-Piece Positioning**：
  - 重写开球（全员位于各自半场、防守方退出中圈）、点球（仅主罚手与门将在禁区内）、角球、任意球（9.15m 人墙）与球门球 5 类站位，并支持下半场自动换边。
  - 优化传射选择：以地面短中传与直塞推进为主，大幅降低大范围长传与无脑回传，严禁本方半场或超远距离吊门，门将出球以短传后卫与手抛球为主。
  - 判罚争议时暂停开球流程，让双方附近球员真正围到裁判身边理论，修复画面悬浮提示条宽度异常问题。
- **瘦身安装包**：移除未使用的冗余 3D 模型，减少约 2.86 MB 体积。

### Fixed / 修复
- 修复官方最佳 11 人大名单中部分球员姓名/位置被右侧文字挤空、截断过短的问题，以及战报标题日期重复显示。
- 修复 9 月初球队刚踢几场比赛时双月身价评估误报「缺少出场证明」的问题。
- 修复 5-0 等大比分胜利中晚间进球被误写为「绝杀」、多人梅开二度文案重复、以及叠词错字。
- 修复热身赛连胜被错误计入正式比赛连胜统计的问题。
- 修复出席或委派助教完成新闻发布会后收件箱仍保留重复邀请通知的问题。
- 彻底移除比赛画面底部的自动回放与集锦回放条，改用顶部记分牌/图表、中部球场、底部横向切换栏的一屏式布局。

---

## [v3.2.0] - 2026-12-31

> 双端安装包：[GitHub Releases · v3.2.0](https://github.com/whalefallya-cloud/football-manager-mobile/releases/tag/v3.2.0)（`FM27_V3.2.0.apk` + `FM27_V3.2.0_unsigned.ipa`）
> Packages: [GitHub Releases · v3.2.0](https://github.com/whalefallya-cloud/football-manager-mobile/releases/tag/v3.2.0) (`FM27_V3.2.0.apk` + `FM27_V3.2.0_unsigned.ipa`)

### Added / 新增
- **应用内检查更新 / In-app Updates**：
  - 在「设置 → 应用版本与更新」中新增 **检查更新**，后续常规版本更新可以直接在手机里下载完成，不用每次重新下载安装包或重签。
  - 更新过程保留原有全部存档与已导入的头像包，支持「立即更新并重启」和「下次启动生效」两种方式；如果新版本异常，会自动退回上一可用版本。
  - 新增自定义更新源入口与恢复内置版本选项。

---

## [v3.1.1] - 2026-12-31

> 双端安装包：[GitHub Releases · v3.1.1](https://github.com/whalefallya-cloud/football-manager-mobile/releases/tag/v3.1.1)（`FM27_V3.1.1.apk` + `FM27_V3.1.1_unsigned.ipa`）
> Packages: [GitHub Releases · v3.1.1](https://github.com/whalefallya-cloud/football-manager-mobile/releases/tag/v3.1.1) (`FM27_V3.1.1.apk` + `FM27_V3.1.1_unsigned.ipa`)

### Added / 新增
- **自定义球员头像包（面补） / Custom Player Facepacks**：
  - 在「设置 → 外置球员面补包」中支持导入本地 `.zip` 头像包（iPhone 可直接从「文件」App 选取）或填入直链地址一键拉取，导入后离线可用，覆盖升级游戏不会丢失。
  - 游戏本体不含任何真人照片；没有匹配到头像或开启虚构模式时，自动显示内置卡通头像。
  - 头像支持完整头部构图与柔和模糊背景过渡，显示更自然。
- **补充英文译名**：补全 `尼科·奥赖利`（`Nico O'Reilly`）。

### Improved / 优化
- 优化球员详情页头像加载体验，打开页面时不再闪一下默认底图。

---

## [v3.1.0] - 2026-12-31

> 双端安装包：[GitHub Releases · v3.1.0](https://github.com/whalefallya-cloud/football-manager-mobile/releases/tag/v3.1.0)（`FM27_V3.1.0.apk` + `FM27_V3.1.0_unsigned.ipa`）
> Packages: [GitHub Releases · v3.1.0](https://github.com/whalefallya-cloud/football-manager-mobile/releases/tag/v3.1.0) (`FM27_V3.1.0.apk` + `FM27_V3.1.0_unsigned.ipa`)

### Added / 新增
- **新增 6 个顶级联赛（扩充至 13 国 · 20 级联赛 · 360 队） / 6 new top-flight leagues (13 nations, 20 leagues, 360 clubs)**：新增土超、比甲、苏超、奥超、瑞超与沙特职业联赛（沙特不进入欧战），补齐 2,100+ 名真实球员、真实合同到期年份与历史履历，并同步补齐 6 张联赛图标与 73 张缺失队徽及 669 个官方中文译名。/ Added Süper Lig, Belgian Pro League, Scottish Premiership, Austrian Bundesliga, Swiss Super League, and Saudi Pro League (excluded from UEFA) with 2,100+ real players, real contract expiries, career history, 6 league logos, 73 missing club crests, and 669 official Chinese names.
- **智能阵容短板诊断 & 球探专精区域 / Squad-need diagnosis & scout regional expertise**：球探系统自动诊断门/卫/中/前四条线的主力强度、深度、临期合同与老化风险，结合预算与球员意愿筛选推荐并限制单俱乐部/单位置重复；职员页改为 6 类卡片筛选并新增球探主/辅专精赛区加速。/ Scouts now diagnose GK/DEF/MID/FWD needs (strength, depth, expiring deals, aging), respect budget and willingness, diversify per club/position, and benefit from regional expertise.
- **土豪联赛转会溢价 / Wealthy-league transfer premiums**：沙特四强与其他沙特球队、土超三强及英超买方按球员年龄段与联赛财力给出更符合现实的报价、还价上限与薪资吸引力（避免对小将盲目溢价），报价卡直接标出溢价标签。/ Saudi Pro League, Turkish Big 3, and Premier League buyers now submit realistic age-weighted premiums and higher counter-offer ceilings.
- **球员 15 区位置属性联动高亮 / Interactive 15-zone attribute highlighting**：在球员详情页点击 15 区熟练度球场图上的任意位置，实时高亮该位置的关键（绿）与重要（蓝）属性。/ Tap any position badge on the 15-zone pitch map to highlight its key (emerald) and important (sky) attributes.
- **全板块卡片化与可视化图表升级 / Cards & charts across transfers, finance, medical, training, youth, club & news**：
  - 转会「报价 / 推销 / 专栏」改为卡片布局（含 4 格谈判轮次条、各联赛投入分布条形图与 TOP 成交卡）。/ Cardified Offers, Agent Pitches, and Chronicle with round progress bars, league spending bar chart, and top deals cards.
  - 财务新增收入构成堆叠占比条与近期现金余额折线图；医学新增体能/负荷风险分布柱状图、伤病恢复倒计时卡与高负荷预警卡；训练卡补齐语义图标与增益/负荷小条；青训试训与月度选才改为潜力星级+关键属性条卡片。/ Added revenue breakdown & cash trend charts, squad risk distribution chart, injury countdown & risk cards, training icons/bars, and youth trial cards.
  - 俱乐部档案排名曲线补齐纵轴与面积渐变；主帅 7 维属性新增 SVG 雷达图；新闻详情新增数据摘要条并折叠多余长段。/ Upgraded dossier rank chart, added 7-axis manager radar, and added news summary strip with collapsible long text.
- **初始声望展示 & 竖屏折叠筛选 / Starting reputation & portrait collapsible pickers**：新档创建页显示预估初始声望（首次执教不限，跳槽严格受声望门槛约束）；竖屏下赛事联赛/杯赛与选队国家切换改为可折叠网格。/ Added starting reputation preview (unrestricted first club, gated job switches) and collapsible portrait league/cup/country pickers.

### Fixed / 修复
- 首页待处理报价点击「处理 →」直接进入「转会 → 报价」。/ Pending-offer banner now jumps straight to `Transfers → Offers`.
- 修复浅色模式下多处文字看不清、横屏筛选栏被误隐藏、医学预警表窄屏 `体能` 列被裁切及部分卡片 `CA` 重复显示的问题。/ Fixed light-mode contrast issues, hidden landscape filter bar, narrow-screen medical column clipping, and duplicate `CA` labels.
- Android 云端安装包支持直接覆盖升级并保留存档。/ Android updates can now be installed in place while keeping saves.

---

## [v3.0.0] - 2026-12-30

> 双端安装包：[GitHub Releases · v3.0.0](https://github.com/whalefallya-cloud/football-manager-mobile/releases/tag/v3.0.0)（`FM27_V3.0.0.apk` + `FM27_V3.0.0_unsigned.ipa`）
> Packages: [GitHub Releases · v3.0.0](https://github.com/whalefallya-cloud/football-manager-mobile/releases/tag/v3.0.0) (`FM27_V3.0.0.apk` + `FM27_V3.0.0_unsigned.ipa`)

### Added / 新增
- **比赛仿真重建 / Match simulation rebuild**：20Hz 连续仿真，球员与球均为带速度、加速度与转向限制的物理实体；传球、射门、扑救、定位球、逼抢分工、高位压迫与低位防守均由空间位置与效用决策驱动，快速模拟与实况共用同一仿真并经 380 场批量校准。/ 20Hz continuous simulation with physical players/ball, spatial utility decisions for passing, shooting, goalkeeping, set pieces and pressing, calibrated over 380 simulated matches.
- **世界记忆 / World memory**：世界事件账本记录比赛、转会、伤病、董事会与发布会事件，新闻、球迷与媒体反应会引用真实历史（连胜连败、旧将、纪录），模板去重且重要事件零冷却。/ An event ledger lets news, fans and media cite real history (streaks, former players, records) with template dedup and no blanket cooldowns.
- **新闻文案深度 / Deeper editorial copy**：新闻按「发生了什么 → 为什么 → 意味着什么」组织，引用排名利害、战术成因与历史回响；媒体声音分化（严肃 / 小报 / 球迷 / 董事会）。/ News now explains what happened, why, and what it means, with distinct media voices.
- **赛季纪录片 + 主帅声誉与董事会政治 / Season documentary, manager reputation & board politics**：账本事件按戏剧权重生成叙事弧章节与可分享长图；声誉标签由真实行为推导，主席 / 体育总监 / 财务三派系议程影响续约、引援与下课去向。/ Documentary arcs generated from the ledger with a shareable long image; behaviour-derived reputation labels and three board factions shaping contracts, signings and sackings.
- **真实阵容锚定与球员定位 / Real-squad anchoring & squad status**：开档阵容确定性锚定（英超 20 队真实球员 ≥22），7 级球员定位（明星 / 重要 / 常规首发 / 轮换 / 替补 / 突破新星 / 青训）驱动出场期望与谈判。/ Deterministic real squads at save start and a 7-level squad-status system driving playing-time expectations and negotiations.
- **完整票价财务 / Full ticketing & finance**：五档票价、上座率模型、逐场票务与餐饮零售结算、调价连锁反应，账目逐条可查。/ Five-tier pricing, attendance modelling, per-match settlement and price-change knock-on effects with a traceable ledger.
- **横屏 / 平板高密度与表格列对齐 / Landscape & tablet density, aligned tables**：横屏左功能区右信息区、二级菜单入左栏；球员列表固定列宽表格对齐（横屏一屏 11 人、平板全队 22 人、竖屏一屏 14 人），积分榜双列完整 20 队。/ Landscape left-rail layout, fixed-column aligned player tables across phone portrait/landscape and tablet.
- **其他 / Also**：真实 / 虚构名称与队徽显示切换、PA 显示设置开关、程序化音效（无看台声浪）、种子随机可复现、杯赛抽签真实赛历、浅色模式可读性修复。/ Real/fictional name & crest display toggle, PA visibility setting, procedural sound effects, seeded RNG, real cup-draw calendars, light-mode readability fixes.

---

## [v2.5.0] - 2026-12-28

> 双端安装包：[GitHub Releases · v2.5.0](https://github.com/whalefallya-cloud/football-manager-mobile/releases/tag/v2.5.0)（`FM27_V2.5.0.apk` + `FM27_V2.5.0_unsigned.ipa`，**首个含完整中英双语的正式安装包**）

### Added / 新增
- **英文仓库主页 `README.en.md`**：新增完整英文 GitHub 介绍页，并与 `README.md` 顶部互挂 `简体中文 / English` 切换入口。
- **GitHub Pages 在线试玩部署**：新增 `.github/workflows/deploy-pages.yml`，推送 `main` 自动构建发布至 [whalefallya-cloud.github.io/football-manager-mobile](https://whalefallya-cloud.github.io/football-manager-mobile/)；引入 `assetUrl()` 适配子路径下的队徽、贴图与 3D `.glb` 模型加载。（`f03b719`）
- **源码级中英双语切换（React Native i18n）**：
  - 新增 `src/i18n/index.ts`（`useLang()` / `tL()`）、`gameLabels.ts`、`managerTranslations.ts`、`entities.generated.ts`（覆盖 **781 名球员英文名、331 家俱乐部 / 477 个别名**）。
  - 完成全部 **28+ 个核心 UI 组件与弹窗** 的源码级双语改造（封面/存档/创建教练/选队、设置、董事会会议、主页收件箱、一线队/战术板/位置分布/训练/医学/职员/青训/财务、赛事/欧战/抽签/杯赛、转会/关注/经纪人推销、俱乐部/名帅 18 项课程资产与 26 项成就、球员详情、双人对比、3D/2D 比赛、发布会、颁奖、谈判、核武编辑器）。（`3d1fc28`）
  - 彻底移除早期实验性的 `MutationObserver` DOM 替换逻辑（`templates.ts` / `uiDict.ts`），杜绝混合中英文杂糅。（`a091a70` → `3d1fc28`）
- **正式开源与社区建设**：
  - 采用 MIT License 开源，开启 GitHub Discussions 讨论区，仓库重命名为 `football-manager-mobile`。（`99f821f`, `54c3d9e`）
  - `README.md` 新增 6 张实机截图横向滑动预览画廊、个人独立开发声明与 8 大核心板块玩法详解。（`8544927`, `54c3d9e`）

- **全引擎动态新闻与比赛解说原生双语化（`src/engine/` 全 18 个文件）**：
  - `matchEngine.ts`：比赛解说、赛前/中场更衣室喊话（实时 getter）、比赛基调、进球/点球/红黄牌/换人/VAR/伤病/战报摘要全双语。
  - `pressAndReportsEngine.ts`、`staffBriefingsEngine.ts`、`takeoverEngine.ts`：赛前/赛后 5 题发布会、助教委派、转会流言、月度/赛季分析报告、双月身价报告、职员主动简报、医疗护理与财团收购全双语。
  - `financeEngine.ts`、`transferEngine.ts`、`awardsEngine.ts`：定价/扩建/赞助/推广/预算分配/FFP、报价还价/冷却期/租借/续约/截止日、金球奖/世界足球先生/金靴/金手套/POTM/TOTW/MOTM 与颁奖词全双语。
  - `seasonEngine.ts`、`managerEngine.ts`、`scoutingEngine.ts`、`staffEngine.ts`、`uefaEngine.ts`、`registrationEngine.ts`、`rivalryAndAgentEngine.ts`、`boardAndCupDrawEngine.ts`、`saveStorage.ts`、`scheduler.ts`、`utils.ts`：战报、伤病、青训、赛季结算、面试、解雇警告、球探考察、欧战/杯赛抽签、注册校验与存档提示全双语。
  - 同步补齐 `托特纳姆热刺球场`、`Gtech 社区球场`、`考文垂建筑协会竞技场` 英文球场名。
- **修复第三方 API 写入截断事故**：完整恢复被截断的 `matchEngine.ts`、`pressAndReportsEngine.ts`、`financeEngine.ts`，修复 `staffEngine.ts` 语法/类型问题并移除无效死代码 `matchI18n.ts`。（`0897c35`）

### Known Remaining / 已知待完善
- 旧的纯中文存档里已写入历史 `GameState` 的旧新闻正文仍保持存档时的语言；新开存档或切换英文后新生成的动态新闻、简报与解说均为 100% 纯英文。

---

## [v2.4.0] - 2026-12-26

> 双端安装包：[GitHub Releases · v2.4.0](https://github.com/whalefallya-cloud/football-manager-mobile/releases/tag/v2.4.0)（`FM27_V2.4.0.apk` + `FM27_V2.4.0_unsigned.ipa`）

### Added / 新增
- **3D 球员模型与动作库全面升级**：
  - 接入 CC0 Quaternius 足球人物模型（`ocx_player.glb`）与 **21 段动捕动作库**（`ocx_anims.glb`），涵盖待机、步行、慢跑、冲刺、滑铲、起跳、扑救、庆祝、门将准备等动作。（`66b4117`, `3ec4d89`）
  - 新增 **GPU 绑定姿势球衣着色器**（`makeKitMaterial`），渲染主客队球衣、球裤、球袜、球鞋、门将手套、多样肤色与发色。（`bfa3422`）
- **比赛引擎流畅度与物理轨迹**：
  - 新增双快照插值与解析球路轨迹（`ballInterpolation.ts`）：地滚球摩擦减速（`easeOutQuad`）、高空球抛物线（`sin(πt)`）、盘带脚下锁定、真实射门入网/扑救 `ballFlight` 与进球后庆祝缓冲。（`d00fee1`, `0fa9390`）
  - 重写 `Pitch2D.tsx` 为 60fps Retina `<canvas>`，与 3D 共享帧循环并解耦 React HUD 重绘。（`d00fee1`）
  - 整体比赛节奏提升约 **2.6×**（`0.5x: 750ms`、`1x: 420ms`、`2x: 210ms`、`4x: 95ms`）。（`6719cbf`）
- **财务商务、球场扩建与新杯赛**：
  - 新增 **3 档球场扩建工程**（+5,000 / +10,000 / +18,000 座）、**球票/球衣定价**联动上座率与满意度、**商业零售版图 Lv.1–3** 及 6 类全球商业推广活动，财务板块默认折叠。（`8883749`）
  - 新增 **卡拉宝杯（`cup_eng_lg`）** 与 **葡萄牙联赛杯（`cup_por_lg`）**，欧战球队首轮轮空。（`7837f9d`）
  - 续约谈判新增**签字费**与**队内定位承诺**换降薪机制，支持经纪人还价与一键接受。（`7837f9d`）
- **应用图标全端同步**：同步全新 `public/app-icon.jpg` 至 iOS（1024×1024）与 Android 全尺寸 mipmap（`#091326` 深色自适应背景），Android `versionCode` 升至 `10`。（`6719cbf`, `2457003`）

### Fixed & Calibrated / 修复与数值校准
- **7 大模块深度审计修复**（`f5817d0`, `d6618bb`, `f8b1863`, `68ad60c`, `43f9dc1`）：
  - 财务与青训：修复五大联赛转播费 ID、补充周度收支流水（上限 120 条）、推广冷却期 120 天、FFP/PSR 赤字预警与转会冻结、青训本队 HG 标记、梯队轮换与 22 岁超龄毕业。
  - 欧战、杯赛与主帅：修复 `primeira_liga` ID、瑞士轮同国回避、点球 50/50 公平判定、杯赛偶数队配对、解雇后停薪待业、28 天空缺后 AI 补位、60 天跳槽冷却与 180 天涨薪冷却。
  - 奖项、球探与职员：修复 POTS/POTW MVP 记录对象、公平教练胜率加权、欧洲金靴二级联赛系数、全量球探池打乱、无资金降速考察、职员上限 22 与声望门槛、防止首席球探简报泄露隐藏 PA。
  - 注册、赛程、存档与编辑器：修复 U21 豁免门将重复计数、自动注册优先本队青训、赛程避开欧战/杯赛周中、平局赛后发布会文案、编辑器表单自动同步、保存弹窗隐藏空槽位。
- **体验修复**：清理封面多余角标、修复空白球探 Toast 提示、非线性拉大豪门与普通俱乐部初始预算梯度、修复高声望球队（如利物浦）求购意愿判定 bug。（`8883749`, `7837f9d`）

---

## [v2.3.1] - 2026-12-25

### Added / 新增
- **Transfermarkt 真实履历与合同同步**：新增自动化同步脚本与 GitHub Actions 工作流（`sync-real-careers.yml`），补全一级联赛主力球员 **2019/20–2025/26 赛季真实履历、历史身价曲线与合同到期年份**，并剔除 151 条无俱乐部的国家队异常记录。（`39be254`, `ee87a7d`, `a4247dd`, `710cf5b`, `89d76e9`）
- **FM27 式双频道收件箱与媒体中心**：拆分「收件箱 / 足坛资讯」、必回事项置顶、分类头图、上一篇/下一篇未读快捷跳转、7 天去重与更衣室声音。（`714af93`）
- **碗形 3D 球场与 4 机位转播视角**：升级程序化碗形看台、球场草坪纹理、滚动 LED 广告牌、泛光灯束、4 机位切换（转播/高空/近景/球门）与 `0.5x` 慢动作。（`310e200`, `7e3224e`, `89d76e9`）
- **统一合同卡片与新应用图标**：修复浅色模式合同卡片对比度、对齐体能/士气条标签、锚定真实身价、重新校准分联赛冬夏窗转会预算。（`c62c825`, `4e66107`, `e4ecd29`, `118af65`）

### Fixed / 修复
- **转会规则完整性加固**：禁止单转会窗二次转会、严格校验转会窗开启/周薪/预算闸门、修复还价接受状态异常、限制自由球员上限与伦敦德比宿敌判定。（`e33034f`）
- **比赛画面与移动端体验**：移除杂乱传球轨迹线、稳定控球链逻辑、修复浅色模式字体不可见与手机端 Toast 换行问题。（`c62c825`, `7e3224e`）

---

## [v2.3] - 2026-12-24

> 双端安装包：[GitHub Releases · v2.3](https://github.com/whalefallya-cloud/football-manager-mobile/releases/tag/v2.3)

### Added / 新增
- **真实球员历史履历数据库初版**：录入 160/718 名核心球员真实生涯数据。（`17eb74a`）
- **无损覆盖存档与 JSON 导入/导出备份**：支持跨版本/跨设备无损迁移本地存档。（`17eb74a`）
- **Capacitor iOS 工程与自动化打包**：新增 iOS 原生工程、安全区适配与 macOS 未签名 IPA GitHub Actions 工作流（`build-ios.yml`）。（`04e0204`）

---

## [v2.2] - 2026-12-19

> 安装包：[GitHub Releases · v2.2](https://github.com/whalefallya-cloud/football-manager-mobile/releases/tag/v2.2)

### Added / 新增
- **开源代码库首个基线版本**（`2c9ae6f`, `5722c18`）：
  - 7 国 14 级真实欧洲联赛、272 支俱乐部、36 队瑞士轮欧战、国内足协杯抽签系统。
  - 季前/季中/赛季末董事会会议、出售球员默认 75% 留成、预算校验、租借还价、球员解约、U21/U18 双梯队（上限 20 人）、历史赛季档案与荣誉奖项系统。
  - 20 槽位 IndexedDB 本地存档、内置实时核武编辑器、深色/浅色/OLED 三主题切换。
  - 新增 GitHub Actions Android APK 自动构建工作流（`build-apk.yml`）。
