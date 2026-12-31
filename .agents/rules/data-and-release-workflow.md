# FM27 数据工程与发版工作流规范

在当前项目（`fm27-mobile-manager`）中进行真实数据补全、构建或发版时，必须遵守以下准则：

## 1. 真实数据：优先寻找权威开源结构化数据源
- 当需要批量补全球员生涯、俱乐部荣誉、转会记录、赛程或市场估值等真实数据时，**先检索可靠的开源数据集**（如 `dcaribou/transfermarkt-datasets`、`salimt/football-datasets`、FBref/OpenFootball 等），编写可复用的同步脚本批量聚合入库。
- 严禁未经核实编造数据冒充“真实数据”；对上游未覆盖的球员或联赛，必须保留明确报告（如 `scripts/transfermarkt_sync_report.json`），并如实汇报覆盖率与缺口。

## 2. 第三方数据入库必须清洗并有单元测试兜底
- 合并外部数据集后，必须检查并过滤脏数据（例如：`appearances.csv` 中 `player_club_id` 不在 `clubs.csv` 的国家队/`未知俱乐部` 记录、同名人年龄/活跃赛季消歧）。
- 跨源统计口径保持统一（以同一权威数据源为准），并通过 Vitest 单元测试校验关键球星和边界条件。

## 3. 网络/构建瓶颈优先交给 GitHub Actions
- 本机代理直连 Cloudflare R2 或本地 Gradle 较慢时，优先使用 GitHub Actions（`ubuntu-latest` / `macos-latest`）执行数据拉取与打包。
- 用户明确要求“**先别打包**”或仅同步数据/代码时，提交信息必须带 `[skip ci]`，避免自动触发 `build-apk.yml`。

## 4. 安卓/iOS 覆盖安装无损保档约束
- 保持包名/Bundle ID（`com.fmmanager.mobile`）与本地数据库名（`fm_mobile_v5_db`）不变。
- 提供给桌面覆盖安装的安卓 APK 必须与旧版使用**同一签名密钥**（`~/.android/debug.keystore`）；若从 GitHub Actions 下载产物，需用 `apksigner` 重新签名并核对 SHA-256 证书指纹一致。

## 5. 每次发版同步更新首页介绍、GitHub About 与更新日志
- 每次发布新版本时，必须同步更新以下 4 处，保持口径一致：
  1. **GitHub 仓库 `About` 简介**（`gh repo edit --description ...`，更新联赛/球队数量与核心亮点）。
  2. **`README.md` 与 `README.en.md`**：首页不堆叠逐版本改动流水（`v3.x 主要改动`），而是把新能力直接合并进对应的玩法介绍板块，并更新版本号徽章、测试数量和下载链接。
  3. **`CHANGELOG.md`**：集中记录每个版本具体新增、优化、修复了哪些细节（面向玩家的描述性语言，不写插件名、数据库名、脚本名、校验哈希等开发实现细节）。
  4. **GitHub Release**：上传双端安装包（APK + unsigned IPA）与精简双语说明（同样面向玩家，不堆砌技术实现细节）。
