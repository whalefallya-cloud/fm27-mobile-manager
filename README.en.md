<div align="center">

<img src="public/app-icon.jpg" width="120" height="120" alt="Football Manager Mobile 2027" style="border-radius: 28px;" />

# ⚽ Football Manager Mobile 2027

### An open-source, zero-ad, full-depth football manager built for mobile & web

**No Ads · No IAP · No Energy Bars · 14 Real European Leagues · Live 3D/2D Matches · Solo Indie & Open Source**

**[简体中文](README.md) · English**

[![Live Demo](https://img.shields.io/badge/🎮_Live_Demo-Play_Now-10b981?style=flat-square)](https://whalefallya-cloud.github.io/football-manager-mobile/)
[![Version](https://img.shields.io/badge/Version-v3.1.0-0ea5e9?style=flat-square)](https://github.com/whalefallya-cloud/football-manager-mobile/releases/tag/v3.1.0)
[![Language](https://img.shields.io/badge/Language-English%20%7C%20中文-6366f1?style=flat-square)](https://whalefallya-cloud.github.io/football-manager-mobile/)
[![Solo Dev](https://img.shields.io/badge/Developer-Solo_Indie-8b5cf6?style=flat-square)](https://github.com/whalefallya-cloud/football-manager-mobile/discussions)
[![Discussions](https://img.shields.io/badge/Community-GitHub_Discussions-ec4899?style=flat-square)](https://github.com/whalefallya-cloud/football-manager-mobile/discussions)
[![License](https://img.shields.io/badge/License-MIT-f59e0b?style=flat-square)](#-license--credits)

### 👉 **[Launch Instant Browser Demo](https://whalefallya-cloud.github.io/football-manager-mobile/)** 👈

<sub>No install required · Native source-level <b>English / 中文</b> toggle (zero DOM hacks) · Play on phone or desktop</sub>

**[🎮 Play Online](https://whalefallya-cloud.github.io/football-manager-mobile/) · [📦 Download APK / IPA](https://github.com/whalefallya-cloud/football-manager-mobile/releases/tag/v3.1.0) · [📝 Changelog](CHANGELOG.md) · [📸 Screenshots](#-screenshots-swipe-horizontally) · [💬 Discussions](https://github.com/whalefallya-cloud/football-manager-mobile/discussions)**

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

## What Changed in v3.1.0

- **Expanded to 13 nations, 20 leagues, 360 clubs**: Added Süper Lig, Belgian Pro League, Scottish Premiership, Austrian Bundesliga, Swiss Super League, and Saudi Pro League (excluded from UEFA) with 2,100+ real players, league logos, missing club crests, and 669 official Chinese names.
- **Squad-need diagnosis & scout expertise**: Scouts automatically diagnose GK/DEF/MID/FWD needs (strength, depth, expiring contracts, aging), filter by budget and willingness, limit repeat clubs/positions, and get speed bonuses from primary/secondary region specialties. Staff are organized into 6 filter cards.
- **Wealthy-league transfer premiums**: Saudi Pro League, Turkish Big 3, and Premier League buyers offer realistic age-weighted fees and higher negotiation ceilings, tagged directly on offer cards.
- **Interactive 15-zone attribute highlighting**: Tap any position badge on a player's 15-zone pitch map to highlight key (emerald) and important (sky) attributes live.
- **Cards & charts across the app**: Cardified Offers, Agent Pitches, and Chronicle (with round progress bars, league spending bar chart, and top deals); added revenue breakdown & cash trend charts in Finance, fitness risk distribution & injury/risk cards in Medical, icons & mini bars in Training, potential star cards for youth trialists, a 7-axis manager radar, and a structured news summary strip with collapsible long paragraphs.
- **Polish & fixes**: Fixed Dashboard pending-offer banner to jump straight to `Transfers → Offers`, added starting reputation preview, added collapsible portrait league/cup/country pickers, and fixed light-mode contrast and narrow-screen clipping.

## What Changed in v3.0.0

- **Rebuilt match simulation**: 20Hz continuous sim where players and the ball have velocity, acceleration and turning limits. Passing, shooting, keeper distribution, pressing and counters run on shared physics and decision logic, with a two-color momentum chart, per-shot xG step chart and ball-carrier name tag.
- **Event ledger and news memory**: matches, transfers, injuries, board actions and press conferences are recorded so later reports and fan/media/board reactions reference actual streaks and history.
- **Better news and squad status**: match reports explain goal sequence, tactical causes and table context; transfer stories note squad fit and budget risk. Cup draws run in the proper months, and 7 squad-status tiers keep rotation players from complaining as if they were guaranteed starters.
- **Season documentary**: generates chapters (low point, turning point, climax, coda) from real scores and dates, exportable as a shareable image.
- **Reputation and board factions**: chair, sporting director and finance have separate priorities. Your track record turns into reputation labels that carry over if you move clubs or get sacked.
- **Anchored squads and five-tier ticketing**: Premier League squads start anchored to real players. Five ticket tiers settle match by match, and price changes trigger fan and board reactions within a week.
- **Layout and UI cleanup**: landscape uses a left sidebar with higher-density squad and league tables; portrait phone tables pin the first column, name and actions while the middle columns scroll horizontally with a subtle swipe hint. Scout reports now render as collapsible full-width cards, and the perks and milestones lists start collapsed.
- **Options**: toggle real or fictional player/club names and crests, toggle PA visibility (hidden by default), and control volume for synthesized whistle, kick, post and UI sounds.

> Note: 3D animations are still a work in progress and well behind big-studio football games. Real club/player names and public stats are for personal, non-commercial use without official licensing. Switch on fictional mode if you prefer.

## Why I Built This

I like football manager games and wanted a free one I could play on my phone without ads or energy timers. I built it in my spare time up to `v3.1.0`. It runs in a browser and has Android APK and unsigned iOS IPA builds on GitHub.

Because I maintain it solo, there are still rough edges and bugs I haven't caught. It's open source under MIT, so feel free to play it, report issues, suggest balance tweaks, or help out with data, audio, or code.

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
- **3D Broadcast Stadium**: Floodlit bowl stadium with 4 selectable cameras (`TV`, `High`, `Close`, `Goal`), CC0 rigged footballer mesh + **21 mocap clips** (idle, walk, jog, sprint, slide, jump, dive, celebrate, GK ready), and a GPU kit shader rendering team kits, shorts, socks, boots, gloves, skin tones & hair diversity.
- **60fps Canvas 2D Tactical Pitch**: Shared dual-snapshot interpolation loop with analytic turf friction (`easeOutQuad`), lofted ball parabolas (`sin(πt)`), dribble foot lock, real shot-to-net / save flights, and celebration holds.
- **Full Matchday Loop**: `Pause / 0.5x / 1x / 2x / 4x / Skip`, pre-match & half-time team talks (5 options with varied morale outcomes), **9-man bench & 5 subs**, drag/tap swaps, live tactical adjustments, stats, and native English/Chinese live commentary.

### 3. 📋 Squad Management, Tactics & Role Retraining
- **6 Formations + Free Positioning**: `4-3-3`, `4-2-3-1`, `4-4-2`, `3-5-2`, `5-3-2`, `4-1-4-1`, drag/tap swaps, custom pitch dragging, and one-tap Auto-Pick.
- **Deep Attributes & Player Comparison**: 25 attributes (1–20), 6-axis radar chart, condition arrows, injuries, 15-zone positional familiarity, new position retraining, and side-by-side **Player Comparison**.
- **Real Registration Rules**: Seasonal **25-man squad registration** (homegrown checks, U21 exemptions, non-EU rules), U21/U18 promotion/demotion, mutual termination with severance, and automated daily training.

### 4. 💼 Transfers, Loans, Agents & Contract Renewals
- **Full Market Filters & Sorting**: Filter by league, position, status, age group, and price cap; sort by value, CA, goals, assists, rating, wage, or age; plus shortlist, rumors buzz, and free agents.
- **Realistic Negotiation Mechanics**:
  - Multi-round club bids & counter-offers with **both sliders and exact numeric inputs**: upfront cash, 12-month installments, 25-app milestone bonuses, future sell-on %, and loans with option to buy.
  - **Real-world safeguards**: arch-rival direct transfer bans, player willingness & club stature checks, same-window double-transfer lock, 14-day rejection cooldown, and **super-agent pitches with brokerage commissions**.
  - **Transfer Deadline Day**: Optional **hourly lobby** ticking hour by hour until the window slams shut.
- **FM-Style Contract Renewals**: Negotiate weekly wage, length, **signing bonus**, and **promised squad role** (lowering wage demands), complete with agent counter-offers.

### 5. 🔭 Scouting Fog of War, Dual Academies & Staff
- **1–200 CA/PA Fog of War**: Unknown players show hidden/estimated ranges until scouted. Optional CA/PA hiding mode for pure discovery runs.
- **U21 & U18 Youth Leagues (20-cap each)**: Simulated academy matches with real goals/assists/ratings, monthly youth intakes tied to club facilities & scouts, and automatic aging-out at 22.
- **11 Staff Roles (Max 22 Staff)**: Director of Football, Assistant Manager, First-Team Coach, Chief Scout, Scout, Fitness Coach, GK Coach, Head of Youth Dev, Youth Coach, Head Physio, Physio, and Chief Analyst — complete with severance fees, reputation gates, **proactive briefings**, and delegation options.
- **Medical Center**: Dedicated tab tracking injuries, fatigue risks, 7-day light-load protection, and recovery rates linked to medical staff & facilities.

### 6. 💰 Finance, Commercial Empire & Stadium Expansion
- **Budget Pools & FFP/PSR**: Tiered TV deals, weekly P&L ledger (120-entry cap), pool allocation, **75% default transfer-fee retention** (25%–90%), and FFP deficit warnings / transfer freezes.
- **3-Tier Stadium Expansions**: Stand Tier Expansion (+5,000 seats · €18M · 45d), New Double-Tier Stand (+10,000 · €34M · 75d), Flagship Roofed Renovation (+18,000 · €58M · 105d).
- **Pricing & Global Retail**: Matchday tickets (€15–€140) and official shirts (€40–€160) impacting attendance & satisfaction; Retail Empire Lv.1–3 (up to 2.0× multiplier), 8 sponsor tiers, and 6 marketing campaigns.

### 7. 🗞️ Dual-Channel Inbox, Press Conferences & Manager Career
- **Inbox & World News**: 10+ news categories, one-tap Mark All Read, direct action links, and club/player following.
- **Pre/Post-Match 5-Question Press Conferences**: Separate T-1 and post-match sessions, with option to delegate to your Assistant Manager.
- **Board Meetings & Reports**: Mandatory pre-season, mid-season & end-of-season board meetings; monthly analytics reports and bi-monthly player valuation updates.
- **Full Manager RPG & Awards**: Coaching licences (up to UEFA Pro), Lv.99 progression, 18 courses/entourage/lifestyle perks, 26 career milestones, 60-day job-switch cooldown, interviews, sackings, and 16+ awards (**Ballon d'Or, FIFA The Best, Yashin Trophy, Golden Boy, Golden Foot, European Golden Shoe, Golden Glove, POTM, TOTW, TOTS, MOTM**).

### 8. 💾 Saves, Themes, Native Bilingual & Live Editor
- **20 Local Save Slots**: IndexedDB storage with second-precision timestamps and **JSON export/import** backups.
- **Native Bilingual `English / 中文`**: True source-level React i18n covering all **28+ UI components** and all **18 simulation engines** (including 781 players, 331 clubs, live match commentary, team talks, press conferences, news, briefings, transfers, awards, and financial logs).
- **Customization**: Dark / Light / OLED / System themes, 6 accent colors (incl. club colors), currency switching (`EUR` / `GBP` / `USD`), `M/K` vs CN formatting, font scale, density, and a **built-in real-time Live Editor**.

---

## 📊 Honest Completeness Overview (v3.1.0)

Every core loop is verified by **24 Vitest files / 186 automated tests**:

| Area | Status | Notes |
| :--- | :---: | :--- |
| **Leagues, UEFA & Real Data** | 🟢 Solid | 13 nations, 20 leagues, 360 clubs, Swiss UEFA, domestic cups, real Transfermarkt careers & contracts |
| **Transfers, Loans & Renewals** | 🟢 Solid | Multi-round sliders + exact inputs, sell-on/installments, rival bans, Deadline Day, signing bonuses |
| **Finance, Commercial & Stadium** | 🟢 Solid | Budget pools, FFP, 3 stadium tiers, ticket/shirt pricing, Lv.1–3 merch, 8 sponsors, 6 campaigns |
| **Scouting, Youth, Staff & Medical** | 🟢 Solid | Fog of war, U21/U18 leagues, 11 staff roles + delegation briefings, Medical Center |
| **Career, News, Awards & Bilingual** | 🟢 Solid | Licences, Lv.99, interviews, 5-Q pressers, 16+ awards, **full native English & Chinese**, Live Editor |
| **3D / 2D Match Presentation** | 🟡 Improving | Playable 3D bowl stadium, 4 cams, 21 mocap clips, GPU kit shader, 60fps 2D pitch; still far from FIFA/eFootball-grade animation fidelity |
| **More Cups & Tier-2 Careers** | 🟡 Improving | Super cups and deeper Tier-2 historical career logs still have room to grow |
| **Audio / Cloud Saves** | 🔴 Not yet | No match audio/crowd SFX yet; local saves only (with manual JSON backup) |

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

### Option 2: Mobile Packages (v3.1.0 · Full English & Chinese)
Download from **[GitHub Releases · v3.1.0](https://github.com/whalefallya-cloud/football-manager-mobile/releases/tag/v3.1.0)**:
- **Android**: `FM27_V3.1.0.apk` (`versionCode 13`, persistent signing for in-place updates)
- **iOS**: `FM27_V3.1.0_unsigned.ipa` (install via Sideloadly / AltStore / SideStore / i4Tools)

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
