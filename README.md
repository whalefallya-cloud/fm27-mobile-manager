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
