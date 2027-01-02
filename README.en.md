<div align="center">

<img src="public/app-icon.jpg" width="120" height="120" alt="Football Manager Mobile 2027" style="border-radius: 28px;" />

# ⚽ Football Manager Mobile 2027

### An open-source, zero-ad, full-depth football manager built for mobile & web

**No Ads · No IAP · No Energy Bars · 14 Real European Leagues · Live 3D/2D Matches · Solo Indie & Open Source**

**[简体中文](README.md) · English**

[![Live Demo](https://img.shields.io/badge/🎮_Live_Demo-Play_Now-10b981?style=flat-square)](https://whalefallya-cloud.github.io/football-manager-mobile/)
[![Version](https://img.shields.io/badge/Version-v3.2.1-0ea5e9?style=flat-square)](https://github.com/whalefallya-cloud/football-manager-mobile/releases/tag/v3.2.1)
[![Language](https://img.shields.io/badge/Language-English%20%7C%20中文-6366f1?style=flat-square)](https://whalefallya-cloud.github.io/football-manager-mobile/)
[![Solo Dev](https://img.shields.io/badge/Developer-Solo_Indie-8b5cf6?style=flat-square)](https://github.com/whalefallya-cloud/football-manager-mobile/discussions)
[![Discussions](https://img.shields.io/badge/Community-GitHub_Discussions-ec4899?style=flat-square)](https://github.com/whalefallya-cloud/football-manager-mobile/discussions)
[![License](https://img.shields.io/badge/License-MIT-f59e0b?style=flat-square)](#-license--credits)

### 👉 **[Launch Instant Browser Demo](https://whalefallya-cloud.github.io/football-manager-mobile/)** 👈

<sub>No install required · Native source-level <b>English / 中文</b> toggle (zero DOM hacks) · Play on phone or desktop</sub>

**[🎮 Play Online](https://whalefallya-cloud.github.io/football-manager-mobile/) · [📦 Download APK / IPA](https://github.com/whalefallya-cloud/football-manager-mobile/releases/tag/v3.2.1) · [📝 Changelog](CHANGELOG.md) · [📸 Screenshots](#-screenshots-swipe-horizontally) · [💬 Discussions](https://github.com/whalefallya-cloud/football-manager-mobile/discussions)**

</div>

---

## 📸 Screenshots (Swipe Horizontally)

<table>
  <tr>
    <td align="center" width="260">
      <img src="docs/screenshots/en-01-inbox.jpg" width="240" alt="English inbox and media hub" /><br/>
      <sub><b>Inbox &amp; Media Hub</b><br/>Matchday hero · Scout / Physio / Analyst briefs</sub>
    </td>
    <td align="center" width="260">
      <img src="docs/screenshots/06-match3d.jpg" width="240" alt="Live 3D stadium and team talk" /><br/>
      <sub><b>3D Match &amp; Team Talks</b><br/>4 camera angles · 21 mocap clips · Shouts</sub>
    </td>
    <td align="center" width="260">
      <img src="docs/screenshots/en-03-tactics.jpg" width="240" alt="English 4-3-3 tactics board" /><br/>
      <sub><b>Tactics Board</b><br/>6 formations · Drag/tap swaps · Free roles</sub>
    </td>
    <td align="center" width="260">
      <img src="docs/screenshots/en-02-squad.jpg" width="240" alt="English squad table with swipe hint" /><br/>
      <sub><b>Squad &amp; Real Contracts</b><br/>Sticky columns · Swipe hint · Multi-sort</sub>
    </td>
    <td align="center" width="260">
      <img src="docs/screenshots/en-04-transfers.jpg" width="240" alt="English transfer market" /><br/>
      <sub><b>Transfers &amp; Fog of War</b><br/>20 leagues · Real market values · Filters</sub>
    </td>
    <td align="center" width="260">
      <img src="docs/screenshots/07-landscape-squad.jpg" width="240" alt="High-density landscape squad table" /><br/>
      <sub><b>Landscape / Tablet Density</b><br/>Left function rail · Full squad per screen</sub>
    </td>
  </tr>
</table>

<sub>💡 <b>Note</b>: Swipe horizontally to browse all 6 screenshots. Inside the game, switch instantly between <b>English / 中文</b> and <b>Dark / Light / OLED</b> themes from the cover screen or Settings.</sub>

---

## Why I Built This

I like football manager games and wanted a free one I could play on my phone without ads or energy timers. I built it in my spare time up to `v3.2.1` (full per-version notes in [CHANGELOG.md](CHANGELOG.md)). It runs in a browser and has Android APK and unsigned iOS IPA builds on GitHub.

Because I maintain it solo, there are still rough edges and bugs I haven't caught. It's open source under MIT, so feel free to play it, report issues, suggest balance tweaks, or help out with data, audio, or code.

> Note: 3D animations are still a work in progress and well behind big-studio football games. Real club/player names and public stats are for personal, non-commercial use without official licensing. Switch on fictional mode if you prefer (replaces names and crests).

---

## 🧭 Core Features & Gameplay Systems

### 1. 🌍 European Football World & Real Data
- **13 Nations · 20 Leagues · 360 Clubs**: Full top-flight and Tier-2 coverage for **England, Spain, Italy, Germany, France, Netherlands, and Portugal**, plus 6 real Transfermarkt-backed top-flight leagues (**Türkiye, Belgium, Scotland, Austria, Switzerland, and Saudi Arabia**) with promotion/relegation and season archives.
- **Authentic UEFA & Cup Competitions**:
  - 36-club Swiss-format **Champions League, Europa League & Conference League** with same-country avoidance and interactive knockout bracket draws (1 team / 1 tie / simulate all).
  - 7 domestic FA cups plus the **Carabao Cup** and **Taça da Liga** (European clubs enter with Round 1 byes).
- **Transfermarkt Open Data**: **94.8%** top-flight starter coverage (**681 players** with verified 2019–2026 club careers & historical market value curves; **669** with real contract expiration years).
- **Rare Consortium Takeovers**: Low-probability takeovers triggering cash injections and boardroom shakeups.

### 2. ⚽ Live 3D / 2D Match Engine & Touchline Management
- **20Hz Continuous Match Simulation**: Players and ball have velocity, acceleration, and turning limits, shared across live and quick sim, with a two-color momentum chart, per-shot xG step chart, and ball-carrier name tag.
- **3D Broadcast Stadium**: Floodlit bowl stadium with 4 selectable cameras (`TV`, `High`, `Close`, `Goal`), CC0 rigged footballer mesh + **21 mocap clips** (idle, walk, jog, sprint, slide, jump, dive, celebrate, GK ready), and a GPU kit shader rendering team kits, shorts, socks, boots, gloves, skin tones & hair diversity.
- **60fps Canvas 2D Tactical Pitch**: Shared dual-snapshot interpolation loop with turf friction, lofted parabolas, celebration holds, and synthesized whistle/kick/post SFX.
- **Full Matchday Loop**: `Pause / 0.5x / 1x / 2x / 4x / Skip`, pre-match & half-time team talks (5 options with varied morale outcomes), **9-man bench & 5 subs**, drag/tap swaps, live tactical adjustments, stats, and native English/Chinese live commentary.

### 3. 📋 Squad Management, Tactics & Role Retraining
- **6 Formations + Free Positioning**: `4-3-3`, `4-2-3-1`, `4-4-2`, `3-5-2`, `5-3-2`, `4-1-4-1`, drag/tap swaps, custom pitch dragging, and one-tap Auto-Pick.
- **Deep Attributes, Role Highlighting & Comparison**: 25 attributes (1–20), 6-axis radar chart, condition arrows, 7 squad-status tiers, and 15-zone familiarity — **tap any position on the pitch map to highlight key (emerald) and important (sky) attributes live** — plus retraining and side-by-side **Player Comparison**.
- **Real Registration Rules**: Seasonal **25-man squad registration** (homegrown checks, U21 exemptions, non-EU rules), U21/U18 promotion/demotion, mutual termination with severance, and automated daily training.

### 4. 💼 Transfers, Loans, Agents & Contract Renewals
- **Full Market Filters & Sorting**: Filter by league, position, status, age group, and price cap; sort by value, CA, goals, assists, rating, wage, or age; plus shortlist, rumors buzz, and free agents.
- **Realistic Negotiation Mechanics**:
  - Multi-round club bids & counter-offers with **both sliders and exact numeric inputs**: upfront cash, 12-month installments, 25-app milestone bonuses, future sell-on %, and loans with option to buy.
  - **Real-world safeguards & wealthy-league premiums**: arch-rival bans, player willingness & stature checks, same-window lock, 14-day cooldown, **agent pitches with commissions**, and age-weighted premiums for **Saudi Pro League, Turkish Big 3, and Premier League** buyers (tagged directly on offer cards).
  - **Cardified Offers, Agents & Chronicle**: Offer cards feature club crests, value delta, and 4-segment round progress bars; Chronicle adds a **league spending bar chart** and **Top Deals cards**; Deadline Day ticks hour by hour.
- **FM-Style Contract Renewals**: Negotiate weekly wage, length, **signing bonus**, and **promised squad role** (lowering wage demands), complete with agent counter-offers.

### 5. 🔭 Scouting Fog of War, Dual Academies & Staff
- **1–200 CA/PA Fog of War**: Unknown players show hidden/estimated ranges until scouted. Optional CA/PA hiding mode for pure discovery runs.
- **Squad-Need Diagnosis & Scout Reports**: Scouts diagnose GK/DEF/MID/FWD needs (strength, depth, expiring deals, aging), respect budget & willingness, diversify per club/position, and present collapsible full-width report cards filterable by tapping a need card.
- **U21 & U18 Youth Leagues & Trial Cards**: Simulated academy matches, automatic aging-out at 22, and trial/monthly intake cards showing **potential star bars and top 3 attribute bars**.
- **11 Staff Roles (Max 22 Staff)**: Grouped into 6 filter cards with **scout regional specialties** speeding up scouting, severance fees, reputation gates, proactive briefings, and delegation.
- **Medical & Training Visuals**: Squad fitness/risk distribution bar chart, injury recovery countdown cards, high-risk player cards (7d light load / physio), and training focus icons with mini boost/load bars.

### 6. 💰 Finance, Commercial Empire & Stadium Expansion
- **Finance Charts, Pools & 5-Tier Ticketing**: Revenue breakdown stacked bar and recent cash balance trend chart, weekly P&L ledger, **75% default transfer-fee retention**, FFP warnings, and **five-tier ticket pricing** triggering fan/board reactions within a week.
- **3-Tier Stadium Expansions**: Stand Tier Expansion (+5,000 seats · €18M · 45d), New Double-Tier Stand (+10,000 · €34M · 75d), Flagship Roofed Renovation (+18,000 · €58M · 105d).
- **Pricing & Global Retail**: Matchday tickets (€15–€140) and official shirts (€40–€160) impacting attendance & satisfaction; Retail Empire Lv.1–3 (up to 2.0× multiplier), 8 sponsor tiers, and 6 marketing campaigns.

### 7. 🗞️ Dual-Channel Inbox, Press Conferences & Manager Career
- **World Memory, News Summary & Season Documentary**: An event ledger lets reports, fans, and media quote real streaks, former players, and records; articles include a structured data summary strip with collapsible long paragraphs; completed seasons generate shareable documentary chapters.
- **Manager Career, Board Factions & Radar**: Starting reputation preview (unrestricted first club, gated job switches), 3-faction boardroom politics, **7-axis manager attribute radar**, coaching licences, Lv.99 progression, 18 perks, 26 milestones, interviews, sackings, and 16+ awards.

### 8. 💾 Saves, Themes, Native Bilingual & Live Editor
- **20 Local Save Slots**: IndexedDB storage with second-precision timestamps and **JSON export/import** backups.
- **Native Bilingual `English / 中文`**: True source-level React i18n covering all **28+ UI components** and all **18 simulation engines** (including 781 players, 331 clubs, live match commentary, team talks, press conferences, news, briefings, transfers, awards, and financial logs).
- **Customization, Facepacks & In-App Updates**: Dark / Light / OLED / System themes, 6 accent colors (incl. club colors), currency switching (`EUR` / `GBP` / `USD`), `M/K` vs CN formatting, font scale, density, **in-app Check for Updates** (self-hosted OTA preserving saves & facepacks, auto-rollback), **optional offline custom facepack import** (local `.zip` or direct HTTPS URL; no portraits bundled), and a **built-in real-time Live Editor**.

---

## 📊 Honest Completeness Overview (v3.2.1)

Every core loop is verified by **25 Vitest files / 188 automated tests**:

| Area | Status | Notes |
| :--- | :---: | :--- |
| **Leagues, UEFA & Real Data** | 🟢 Solid | 13 nations, 20 leagues, 360 clubs, Swiss UEFA, domestic cups, real Transfermarkt careers & contracts |
| **Transfers, Loans & Renewals** | 🟢 Solid | Multi-round sliders + exact inputs, sell-on/installments, rival bans, Deadline Day, signing bonuses |
| **Finance, Commercial & Stadium** | 🟢 Solid | Budget pools, FFP, 3 stadium tiers, ticket/shirt pricing, Lv.1–3 merch, 8 sponsors, 6 campaigns |
| **Scouting, Youth, Staff & Medical** | 🟢 Solid | Fog of war, U21/U18 leagues, 11 staff roles + delegation briefings, Medical Center |
| **Career, News, Awards & Bilingual** | 🟢 Solid | Licences, Lv.99, interviews, 5-Q pressers, 16+ awards, **full native English & Chinese**, Live Editor |
| **3D / 2D Match Presentation** | 🟡 Improving | Playable 3D bowl stadium, 4 cams, 21 mocap clips, GPU kit shader, 60fps 2D pitch; still far from FIFA/eFootball-grade animation fidelity |
| **More Cups & Tier-2 Careers** | 🟡 Improving | Super cups and deeper Tier-2 historical career logs still have room to grow |
| **Audio / Cloud Saves** | 🟡 Partial | Synthesized whistle/kick/post/UI SFX (no crowd roar yet); local saves only (with manual JSON backup) |

---

## 🚧 Known Shortcomings & Wishlist

1. **Match audio & stadium atmosphere**: No whistle, post clank, or goal roar yet — a lightweight Web Audio SFX pack would massively lift immersion.
2. **3D animation polish**: Current CC0 mocap covers movement, slides, jumps, dives, and celebrations, but dedicated shooting wind-ups, first-touch turns, headers, and shirt numbers on backs would be huge upgrades.
3. **Old saves keep creation-time news text**: Switching to English translates all UI and every newly generated news item/commentary/briefing immediately; older historical news entries already written inside a Chinese save stay in the language they were created in.
4. **Mobile distribution**: iOS builds are currently **unsigned IPAs** (require Sideloadly / AltStore / SideStore with 7-day free-cert refresh). Android APKs on Releases are signed by GitHub Actions — back up via JSON export if switching from an older locally signed build.

---

## 🎮 Quick Start

### Option 1: Play Online (Instant)
Open **[whalefallya-cloud.github.io/football-manager-mobile](https://whalefallya-cloud.github.io/football-manager-mobile/)** in any modern phone or desktop browser.

### Option 2: Mobile Packages (v3.2.1 · In-App Updates + Full English & Chinese)
Download from **[GitHub Releases · v3.2.1](https://github.com/whalefallya-cloud/football-manager-mobile/releases/tag/v3.2.1)**:
- **Android**: `FM27_V3.2.1.apk` (`versionCode 16`, persistent signing for in-place updates + in-app Check for Updates)
- **iOS**: `FM27_V3.2.1_unsigned.ipa` (install via Sideloadly / AltStore / SideStore / i4Tools + in-app Check for Updates)

### Option 3: Run Locally
```bash
git clone https://github.com/whalefallya-cloud/football-manager-mobile.git
cd football-manager-mobile
npm install
npm run dev
```

---

## 🤝 Contributing

You don’t need to write code to help improve the game:
- **Football data researchers**: Fix squads, club colors, stadium capacities, honours, or contracts.
- **Veteran FM players**: Tune transfer inflation, injuries, youth PA balance, and league finances.
- **Audio / 3D artists**: Contribute Web Audio SFX, kit textures, shirt numbers, or football mocap GLBs.
- **Engineers**: Help with set-piece tactics, shot maps, pass networks, PWA offline mode, or performance.

Share ideas and saves in **[GitHub Discussions](https://github.com/whalefallya-cloud/football-manager-mobile/discussions)** or open an **[Issue](https://github.com/whalefallya-cloud/football-manager-mobile/issues)**.

<details>
<summary><b>🛠️ Tech Stack & Developer Commands</b></summary>

| Layer | Tech |
| :--- | :--- |
| Frontend | React 19 · TypeScript 5 · Vite 7 · Tailwind CSS v4 |
| Rendering | Three.js (`GLTFLoader` + `SkeletonUtils` + GPU Kit Shader) · HTML5 Canvas 2D |
| Mobile | Capacitor 7 (Android & iOS) |
| CI/CD | GitHub Actions (Pages / Android APK / iOS Unsigned IPA / Transfermarkt Sync) |
| Testing | Vitest (19 end-to-end simulation tests) |

```bash
npm run dev          # Start local dev server
npm run build        # TypeScript check + production build
npm test             # Run all 182 tests
npm run cap:sync     # Sync Android native project
npm run cap:sync:ios # Sync iOS native project (macOS / Xcode)
```
</details>

---

## 📄 License & Credits

- Source code is licensed under the **MIT License**.
- 3D player mesh and 21-clip mocap animations are **CC0**, referencing pipelines from [open-clutch-xi](https://github.com/chrisguindon/open-clutch-xi) and [Quaternius](https://quaternius.com/).
- Real player career histories and market value curves originate from publicly available football statistics (Transfermarkt Open Dataset) for non-commercial educational and research purposes.
- Club, competition, and player names are used strictly for simulation gameplay with no official affiliation.

<div align="center">

**Enjoying this solo open-source project? Give it a ⭐ Star to help more football fans find it!**

</div>
