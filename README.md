<div align="center">

<img src="public/app-icon.jpg" width="120" height="120" alt="绿茵传奇足球经理 2027" style="border-radius: 28px;" />

# ⚽ 绿茵传奇足球经理 2027

### 给所有“等不及下一代手游 FM”的球迷，一个真正能玩、也真正属于你的开源足球世界

**零广告 · 零内购 · 零体力条 · 14 级真实欧洲联赛 · 3D/2D 实时比赛 · 全平台开源共创**

[![Version](https://img.shields.io/badge/版本-v2.4.0-10b981?style=flat-square)](https://github.com/whalefallya-cloud/fm27-mobile-manager/releases/tag/v2.4.0)
[![Solo Dev](https://img.shields.io/badge/开发模式-个人独立开发-8b5cf6?style=flat-square)](https://github.com/whalefallya-cloud/fm27-mobile-manager/discussions)
[![Platform](https://img.shields.io/badge/平台-Web%20%7C%20Android%20%7C%20iOS-0ea5e9?style=flat-square)](#-欢迎体验30-秒就能开档)
[![Discussions](https://img.shields.io/badge/社区-GitHub%20Discussions-ec4899?style=flat-square)](https://github.com/whalefallya-cloud/fm27-mobile-manager/discussions)
[![License](https://img.shields.io/badge/License-MIT-f59e0b?style=flat-square)](#-开源协议与声明)

**[🎮 立刻体验](#-欢迎体验30-秒就能开档) · [📸 实机截图](#-实机截图预览左右滑动查看更多) · [📊 客观完整度](#-客观说说当前到底做得怎么样) · [🚧 诚实交代不足](#-坦诚说这些地方还不够好) · [💬 参与讨论](https://github.com/whalefallya-cloud/fm27-mobile-manager/discussions)**

</div>

---

## 📸 实机截图预览（左右滑动查看更多）

<table>
  <tr>
    <td align="center" width="260">
      <img src="docs/screenshots/01-inbox.jpg" width="240" alt="FM 式双频道收件箱与主页" /><br/>
      <sub><b>主页 &amp; 双频道收件箱</b><br/>杯赛抽签 · 球探/队医/分析简报</sub>
    </td>
    <td align="center" width="260">
      <img src="docs/screenshots/06-match3d.jpg" width="240" alt="3D 实况球场与更衣室动员" /><br/>
      <sub><b>3D 实况球场 &amp; 更衣室动员</b><br/>4 机位转播 · 21 动作库 · 赛前喊话</sub>
    </td>
    <td align="center" width="260">
      <img src="docs/screenshots/02-tactics.jpg" width="240" alt="4-3-3 战术板与拖拽换人" /><br/>
      <sub><b>自由战术板</b><br/>6 大阵型 · 拖拽换人 · 自由站位</sub>
    </td>
    <td align="center" width="260">
      <img src="docs/screenshots/03-squad.jpg" width="240" alt="一线队阵容与真实合同" /><br/>
      <sub><b>一线队 &amp; 真实合同</b><br/>注册名额 · 周薪 · 多维排序与对比</sub>
    </td>
    <td align="center" width="260">
      <img src="docs/screenshots/04-transfers.jpg" width="240" alt="转会市场与球探迷雾" /><br/>
      <sub><b>转会市场 &amp; 球探迷雾</b><br/>真实身价 · 未知球员考察解锁</sub>
    </td>
    <td align="center" width="260">
      <img src="docs/screenshots/05-finance.jpg" width="240" alt="财务商务与球场扩建" /><br/>
      <sub><b>财务、商业 &amp; 球场扩建</b><br/>预算池 · 球票定价 · 周度流水</sub>
    </td>
  </tr>
</table>

<sub>💡 <b>提示</b>：手机端与桌面端均支持在上方表格中左右滑动浏览全部 6 张实机画面（浅色主题截图，内置深色 / 浅色 / OLED 自由切换）。</sub>

---

## 为什么你会想点开这个项目？

每一个资深 FM 玩家都懂那种感觉：

- **凌晨两点的压哨截止日**，时间按小时走，你和对方总监反复拉锯分期与二转分成；同城死敌的报价，哪怕砸再多钱也直接拉黑。
- **在手机上亲眼看着自己的战术开花**：你刚调完逼抢强度与位置职责，下一秒前腰送出直塞，皮球顺着草皮减速滚到前锋脚下，射门飞入死角，夜场球场看台瞬间沸腾。
- **把一支二级联赛小球会熬成欧冠豪门**：派球探在迷雾里刮出 16 岁未知天才、从 U18 梯队联赛练起来、拿欧战奖金扩建球场、调整球票和球衣定价、拉来顶级航空赞助。
- **也有真实的残酷与压力**：战绩崩盘会被董事会发最后通牒甚至解雇，失业期间停薪待业，再重新从低级别球队或面试桌杀回来。

我把这一切做成了一个**打开浏览器就能玩、装进手机就能带走**的开源足球经理游戏。

> **关于项目现状**：本项目目前由**我个人独立开发与维护**，利用业余时间一路迭代到 `v2.4.0`。一个人精力有限，所以今天正式把它开源出来——欢迎所有球迷、玩家、美术和开发者一起体验、交流和共创。

---

## 📊 客观说说：当前到底做得怎么样？

我不吹“完美复刻 PC 版 FM”，也不画空饼。下面是 **v2.4.0 的真实完整度清单**（所有核心循环已通过 19 项多赛季仿真测试）：

| 核心板块 | 当前状态 | 真实完成度说明 |
| :--- | :---: | :--- |
| **联赛与欧战世界观** | 🟢 成熟可玩 | 覆盖英、西、意、德、法、荷、葡 **7 国 14 级联赛、272 支球队**；完整升降级；36 队瑞士轮制 **欧冠 / 欧联 / 欧协联**（同国回避 + 交互式淘汰赛抽签）；7 国足协杯 + 卡拉宝杯 / 葡萄牙联赛杯（欧战球队首轮轮空） |
| **球员真实数据** | 🟢 成熟可玩 | 接入 Transfermarkt 公开数据，一级联赛主力覆盖率 **94.8%**（681 名球员含 2019–2026 真实履历与历史身价曲线，669 名含真实合同到期年份） |
| **转会、租借与续约** | 🟢 成熟可玩 | 多轮报价/还价、分期付款、二次转会分成、死敌直转禁令、经纪人推销抽成、单窗二次转会锁、按小时推进截止日；续约支持**签字费 + 队内定位承诺换降薪 + 经纪人还价** |
| **财务、商业与球场** | 🟢 成熟可玩 | 分级转播分成、周度收支流水、赞助招商、FFP/PSR 赤字预警与转会冻结；**3 档球场扩建工程、球票/球衣定价联动上座率与满意度、商业版图 Lv.1–3 升级与 6 类推广** |
| **青训、球探与职员** | 🟢 成熟可玩 | 1–200 CA/PA 球探迷雾、区域外派挖掘、U21/U18 双梯队（各 20 人）与梯队联赛轮换成长、超龄自动毕业；总监/球探/队医/助教/分析师完整编制、解约金与主动委派简报 |
| **主帅生涯、新闻与奖项** | 🟢 成熟可玩 | 执教执照考核、Lv.99 成长、60 天跳槽冷却、董事会面试、解雇与失业机制；双频道 FM 式收件箱、赛前/赛后 5 题发布会、金球奖/世界足球先生/雅辛奖/金童奖/金足奖/欧洲金靴 |
| **存档与自定义** | 🟢 成熟可玩 | 20 槽位 IndexedDB 本地存档（精确到秒 + JSON 导入/导出备份）、深色/浅色/OLED 主题、**内置实时核武编辑器** |
| **3D / 2D 实时比赛** | 🟡 持续打磨 | 已有夜场碗形 3D 球场、4 机位切换、CC0 轻量化足球骨骼 + 21 动作库 + GPU 分区球衣/肤色着色器、双快照插值 + 抛物线球轨迹 + 60fps Canvas 2D 视角。**但距离实况/FIFA 级的动作细腻度和比赛演出仍有明显差距** |
| **更多杯赛与二级联赛数据** | 🟡 持续打磨 | 已有 7 国主杯赛 + 英/葡联赛杯，但德/西/意/法超级杯与更多杯赛赛制、二级联赛球员的深度真实履历仍有扩充空间 |
| **声音演出 / 多语言 / 云存档** | 🔴 暂未实现 | 目前**无音效/现场助威声/解说配音**，界面为**纯中文**，存档仅限**本地存储**（支持手动导入/导出 JSON） |

---

## 🚧 坦诚说，这些地方还不够好

如果你今天体验下来觉得哪里别扭，大概率我已经记在账本上了——**非常欢迎去 [Discussions](https://github.com/whalefallya-cloud/fm27-mobile-manager/discussions) 聊聊、提 Issue 吐槽，更欢迎直接提 PR 一起修**：

1. **3D 动作细腻度还有限**：目前采用 CC0 通用动作库 + 足球场景状态机 + GPU 球衣着色器，跑动、滑铲、起跳、扑救、庆祝都已能区分，但缺少**专业动捕级别的射门摆腿、停球转身、头球冲顶和门将单手托球**，球鞋/球衣背号与队徽贴图也还可以做得更精细。
2. **战术演练与比赛临场感还能更深**：目前 2D/3D 比赛已经打通了真实传球飞行、射门入网与庆祝缓冲，但定位球战术（角球/任意球站位）、反越位陷阱、球员体力下滑后的视觉节奏变化还可以更逼真。
3. **听觉氛围目前是空白**：没有开哨声、击中门柱、进球全场山呼海啸和赛场环境音——补上一套轻量化 Web Audio 音效系统，代入感能直接上一个台阶。
4. **手机端安装包体验**：Android APK 支持固定签名覆盖升级保留存档；iOS 端目前提供的是**未签名 IPA**，需要用 Sideloadly / AltStore / SideStore / 爱思助手签名安装（免费证书 7 天续签）。

---

## 🎮 欢迎体验！30 秒就能开档

### 方式一：本地网页版（最推荐 · 打开即玩最新代码）
```bash
git clone https://github.com/whalefallya-cloud/fm27-mobile-manager.git
cd fm27-mobile-manager
npm install
npm run dev
```
浏览器打开 `http://localhost:5173`，选一支你的主队（或者直接去二级联赛白手起家），第一场比赛两分钟后就能开哨。

### 方式二：手机端安装包（v2.4.0 直装包已发布）
前往 [GitHub Releases · v2.4.0](https://github.com/whalefallya-cloud/fm27-mobile-manager/releases/tag/v2.4.0) 下载对应平台包：
- **Android**：下载 `FM27_V2.4.0.apk` 直接安装（`versionCode 10`，已同步新应用图标）
- **iOS**：下载 `FM27_V2.4.0_unsigned.ipa`，使用 Sideloadly / AltStore / SideStore / 爱思助手自签安装（免费 Apple ID 证书需每 7 天续签）

> 💡 玩完觉得哪里爽、哪里离谱、或者发现某位球星的真实数据写错了，欢迎到 [GitHub Discussions 讨论区](https://github.com/whalefallya-cloud/fm27-mobile-manager/discussions) 畅聊攻略与脑洞，或到 [Issues](https://github.com/whalefallya-cloud/fm27-mobile-manager/issues) 反馈 Bug——**你的每一条反馈，都可能出现在下个版本里！**

---

## 🤝 来这里，你不需要非得会写代码

一个人能做一个游戏原型，但只有一群热爱足球的人，才能把一个开源足球经理打磨成经典。无论你擅长什么，都欢迎加入：

- **数据考据党 / 铁杆球迷**：修正某支球队的阵容、球衣配色、球场容量、历史冠军荣誉、真实合同年限。
- **资深 FM 玩家 / 数值策划**：反馈转会溢价、伤病频率、联赛财政梯度、青训产出比例的真实性问题。
- **美术 / 3D / 音效爱好者**：贡献更好看的球衣贴图/球场光影、Mixamo/动捕足球动作 GLB、轻量化 Web Audio 赛场音效。
- **前端 / 游戏 / 移动端开发者**：认领比赛引擎 AI、定位球演出、英文/多语言 i18n、PWA 离线体验、性能调优。

### 🗺️ 近期最欢迎认领的共创任务
- [ ] **音效系统**：开哨/终场哨、射门、门柱、进球看台欢呼声（Web Audio，支持静音开关）
- [ ] **3D 动作升级**：补充专业足球动捕动作（抽射摆腿、头球攻门、精准扑救）+ 球衣背面号码显示
- [ ] **数据库补全**：扩展 7 大二级联赛球员真实历史履历与更多真实杯赛/超级杯
- [ ] **国际化**：接入 i18n 支持英文界面，让全球 FM 球迷都能无障碍开档
- [ ] **战术与复盘增强**：更多定位球战术编排、赛后射门热力图与传球网络可视化

---

<details>
<summary><b>🛠️ 开发者常用命令 & 技术栈（点此展开）</b></summary>

| 层级 | 技术 |
| :--- | :--- |
| 前端框架 | React 19 · TypeScript 5 · Vite 7 · Tailwind CSS v4 |
| 3D / 2D 渲染 | Three.js (`GLTFLoader` + `SkeletonUtils` + GPU Kit Shader) · HTML5 Canvas 2D |
| 跨端封装 | Capacitor 7（Android & iOS） |
| 自动化工作流 | GitHub Actions（APK 打包 / iOS IPA 打包 / Transfermarkt 真实履历同步） |
| 仿真测试 | Vitest（19 项核心系统全流程测试） |

```bash
npm run dev          # 启动本地开发服务器
npm run build        # TypeScript 类型检查 + 生产构建
npm test             # 运行全部 19 项仿真测试
npm run cap:sync     # 同步 Android 原生工程
npm run cap:sync:ios # 同步 iOS 原生工程（需 macOS / Xcode）
```
</details>

---

## 📄 开源协议与声明

- 项目源码采用 **MIT License** 开源，欢迎自由体验、学习、Fork 与二次创作。
- 3D 球员模型与 21 动作动捕库采用 **CC0（公共领域）** 资源，动作管线参考自 [open-clutch-xi](https://github.com/chrisguindon/open-clutch-xi) 与 [Quaternius](https://quaternius.com/)。
- 真实球员履历与历史身价数据源自公开足球统计数据集（Transfermarkt Open Dataset），仅用于学习交流与非商业研究。
- 项目中的俱乐部、赛事与球员名称仅作模拟经营游戏展示用途，与任何官方机构或俱乐部无隶属关系。

<div align="center">

**觉得这个个人开源项目有意思？点一颗 ⭐ Star 帮更多球迷看到它。**
**也欢迎来 [Discussions](https://github.com/whalefallya-cloud/fm27-mobile-manager/discussions) 晒出你的执教存档、冠军截图和改进建议。**

</div>
