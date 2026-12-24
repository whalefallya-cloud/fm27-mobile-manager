# 绿茵传奇足球经理 2027 (FM27 Mobile Manager)

基于 React + TypeScript + Vite + Tailwind CSS + Three.js + Capacitor Android 打造的移动端足球模拟经营游戏。

- 当前版本：`V2.2`（`versionCode 8` / `versionName "2.2"`）
- 最新安装包：[`releases/FM27_V2.2.apk`](releases/FM27_V2.2.apk)（同时已上传至 GitHub Releases）

## 本地开发与调试

```bash
npm install
npm run dev
```

## 类型检查、构建与测试

```bash
npx tsc -b && npm run build
npm test
```

## 同步 Android 工程并打包 APK

```bash
npm run cap:sync
cd android
# Windows PowerShell
.\gradlew.bat assembleDebug
# macOS / Linux
./gradlew assembleDebug
```

打包完成后，APK 输出路径为 `android/app/build/outputs/apk/debug/app-debug.apk`。

## iOS 工程与云端打包（未签名 `.ipa`）

- **在 GitHub Actions 云端打包**：打开仓库 → `Actions` → `Build iOS Unsigned IPA` → 点击 `Run workflow`（可选填 `release_tag: v2.2` 自动挂载到 Release），完成后下载 `FM27_V2.2_unsigned.ipa`。
- **侧载安装到 iPhone/iPad**：使用 [Sideloadly](https://sideloadly.io/) / AltStore / 爱思助手，搭配个人 Apple ID 签名侧载（免费账号每 7 天需续签一次）。
- **在 Mac 本地构建**：
  ```bash
  npm install
  npm run cap:sync:ios
  npx cap open ios
  ```

