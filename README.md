# 🥗 Family Diet & Shopping

[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](https://www.gnu.org/licenses/gpl-3.0)
[![Docker Ready](https://img.shields.io/badge/Docker-Single%20Container-2496ED?logo=docker&logoColor=white)](./docker-compose.yml)
[![Next.js 15](https://img.shields.io/badge/Next.js-15.5-black?logo=next.js)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![SQLite WAL](https://img.shields.io/badge/SQLite-WAL%20Mode-003B57?logo=sqlite&logoColor=white)](https://www.sqlite.org/)
[![PWA Ready](https://img.shields.io/badge/PWA-Mobile%20Shop%20Mode-0f766e)](./public/manifest.json)

**A self-hosted, privacy-first web app (PWA) for your homeserver** that helps everyone in your household plan bespoke diets, follow independent timed eating & fasting schedules alongside shared family dinners, stay on top of calorie targets, and shop from a single live-synced supermarket list.

No subscriptions. No cloud lock-in. No ad-bloated food trackers. Just **one lightweight Docker container** and **one SQLite file** on your own server.

---

## ✨ Why Family Diet & Shopping?

Most diet apps assume you live alone, eat the exact same meals every day, and want to pay a monthly subscription to track a cup of tea. Real households don't work like that:

- One parent might be following a **16:8 intermittent fasting window** on a calorie deficit while another eats three meals a day, and the kids have their own portions and allergies.
- Everyone still sits down together for a **shared family dinner** — just with different portion sizes (`1.25×`, `1.0×`, `0.6×`).
- Real life happens: someone grabs an unexpected **Chinese takeaway** or **pub lunch**, shifts dinner later, has **three brews** during the day, or cooks extra curry for **tomorrow's leftovers**.
- At the supermarket, two family members want to tick items off the **same combined, aisle-ordered list** on their phones in real time.

**Family Diet & Shopping** was built from the ground up for exactly that workflow.

---

## 🚀 Key Features

### 🏠 Multi-Member Household & Managed Profiles
- **Local Accounts & Roles**: Secure `scrypt`-hashed username/password login with `ADMIN`, `MEMBER`, and login-less **`MANAGED` profiles** (ideal for children).
- **1-Tap Admin Profile Switching**: Parents/admins can switch into any family member's profile from the sidebar or mobile header to configure their calorie goals, diet, or schedule.
- **Per-Member Dietary Profiles**: Configure diet type (Omnivore, Vegetarian, Vegan, Pescatarian, Keto, Mediterranean, Gluten-Free, Dairy-Free, Custom), allergies, and disliked ingredients — with automatic non-blocking conflict warnings on recipes and schedules.

### 🔥 Calorie-Focused Tracking, TDEE & Progress
- **Clean Calories-Only UI**: Designed to stay fast and clutter-free without overwhelming macro noise.
- **Built-In Mifflin-St Jeor TDEE Calculator**: Computes BMR, maintenance TDEE, and deficit/surplus targets per member, with optional manual calorie overrides.
- **7-Day Calorie Balance & "Calorie Bank"**: Interactive Mon–Sun bar chart comparing each day against your target, plus your running weekly balance so you can see calories banked ahead of weekend meals or drinks. Click any day's bar to jump straight to that day.
- **Interactive Weight Check-In Graph**: Log weigh-ins per member with a smooth area & line chart, `30D / 90D / 1Y / ALL` zoom controls, optional moving-average trend curve, weekly pace (`kg/wk`), hover/tap point inspection, and a 1-click **Update Weight & TDEE** refresh prompt.
- **Hydration & UK Alcohol Units**: Daily 250 ml water-glass counter alongside automatic **UK Alcohol Units** calculation (`volume_ml × ABV% ÷ 1000`) tracked daily and weekly against the 14 units/week guideline.

### ☕ Go-To Drinks & Snacks Builder + Beverage & Snack Bank
- **Dedicated Drinks & Snacks Builder**: Build your everyday regulars in seconds without cooking-recipe clutter — e.g. *Go-To Decaf Brew* (decaf coffee + brown sugar + Coffee-Mate), *Tea or Coffee with Milk*, *Double JD & Pepsi Max*, or *Celery Sticks & Carrots* — with 1-click **Duplicate** to create variations.
- **Pre-Seeded UK Staples**: Ready-to-tap UK brew, mixer, alcohol, and snack ingredients (Decaf/Instant Coffee, Tea Bags, Brown/White Sugar, Coffee-Mate, Whole/Semi-Skimmed/Skimmed/Oat Milk, Jack Daniel's Single/Double, Pepsi Max, Gin, Slimline Tonic, Wine, Lager, Celery, Carrots).
- **`+1 / -1` Beverage & Snack Bank**: Instead of scheduling every cup of tea on a calendar, tap **`+1`** in Today's dedicated counter panel. The bank automatically computes **Calories Available** (`Daily Target − Main Meals Planned − Drinks & Snacks Used`), keeps your Meal Timeline tidy, and automatically updates Daily Calories, UK Alcohol Units, and the Family Shopping List.

### 🍜 Flexible Day-to-Day Living (Past, Today & Future)
- **Full Day Switcher**: Step backward to **Yesterday** (or any past date) to log/refine meals retrospectively, stay live on **Today**, or step forward to **Tomorrow** to plan ahead.
- **Eating Out / Ad-Hoc Meals**: Quickly log a takeaway or restaurant meal for any date with an optional **"Replace a planned meal"** picker (swapping out your home dinner without affecting other family members) and click the calorie badge anytime later to update title, calories, date, or time. Ad-hoc meals are automatically excluded from your supermarket list.
- **Inline Meal Time Overrides & Portion Fine-Tuning**: Tap any meal's time pill on the timeline to shift it for that day only, or use inline `-` / `+` buttons to tweak portions without deleting and re-adding.
- **Quick Plate Builder & Copy Previous Day**: Mix & match items on the spot (e.g. *2 Crumpets + Butter* or *Sausages + Eggs + Beans*), optionally saving the plate as a reusable meal/snack, or copy yesterday's meals in one tap.

### 📅 Independent & Shared Eating Schedules + Fasting Windows
- **Independent Weekly Calendars + Shared Family Meals**: Every member has their own meal slots and times while opting into shared family dinners with per-person portion multipliers (`0.5×`, `1×`, `1.25×`, `1.5×`, etc.).
- **Live Eating & Fasting Window Countdowns**: Configure `16:8`, `14:10`, `18:6`, `20:4`, or custom eating windows (including overnight windows) with a live ticking countdown, progress bar, and outside-window meal warnings.
- **Batch Cooking & Leftovers**: Mark a dinner to cook extra servings and auto-schedule tomorrow's leftovers — calories count accurately on both days while the shopping list buys the ingredients only once.
- **Reusable 1-Day & 7-Day Diet Templates**: Build dietary blueprints and apply them to any family member's week in one click.

### 🇬🇧 UK-First Food Lookup, Camera Barcode Scanner & Custom Brands
- **Smart 2-Key UK Food Lookup**: Powered by Open Food Facts' fast Search-a-licious API (plus optional USDA FoodData Central), with separate **Food / Keyword chips** and **Supermarket / Brand** keys, 1-tap UK shop pills (**Aldi, Lidl, Tesco, Sainsbury's, Asda, Morrisons, M&S, Co-op, Waitrose, Iceland, Greggs**), product packaging photos, typo-tolerant matching, and closest-UK-match fallback.
- **Device Camera Barcode Scanner**: Scan `EAN-13`, `EAN-8`, `UPC-A`, `UPC-E`, and `Code 128` barcodes directly from your phone or webcam (hardware `BarcodeDetector` + bundled offline `@zxing/browser` fallback for iOS Safari/Firefox, with flashlight & camera switching, plus a **"Snap / Upload Barcode Photo"** fallback that even works over plain LAN HTTP).
- **Custom Branded Foods & Smart Portions**: Create custom branded products with flexible calorie input (**per 100g / 100ml** *or* **per default portion** — auto-converting between the two) and multiple named portion presets (*1 pot*, *1 slice*, *1 average bowl*, *1 crumpet*, *1 sausage roll*, *Single 25ml / Double 50ml*).
- **Recipe URL Importer**: Paste links from BBC Good Food, Pinch of Nom, Tesco Real Food, etc. (`schema.org/Recipe` JSON-LD) to auto-extract title, servings, prep/cook times, instructions, and matched ingredients.

### 🛒 Live-Synced Family Shopping List (Mobile PWA)
- **Smart Metric Aggregation**: Merges quantities across selected family members and date ranges (`g` ↔ `kg`, `ml` ↔ `L`, `tsp`/`tbsp`, custom portions with pack hints like `700 g (~3.5 × Half tin)`), preserving specific brand names.
- **Supermarket Aisle Order**: Groups items in the exact order you walk through your local store (fully customizable in Household Admin).
- **Check Cupboard / Pantry Staples**: Items flagged as cupboard staples (oils, sugars, tea, coffee, spices) are cleanly tucked into a collapsible **Check Cupboard** section so they don't clutter your main run.
- **Estimated Shop Cost (£)**: Add optional pack prices & pack sizes to foods to see per-item estimates and a running total shop cost.
- **Real-Time Multi-Device Sync (SSE)**: Installable as a mobile PWA with large touch targets — two phones shopping in different aisles see checked items sync instantaneously via Server-Sent Events (no Redis required).

---

## 🏗️ Architecture

```mermaid
flowchart TB
  subgraph Clients["Family Devices (LAN / Reverse Proxy)"]
    Desktop["Desktop Browser"]
    Mobile["Phone PWA (Kitchen & Supermarket)"]
  end

  subgraph Container["Single Docker Container (Node 22 + Next.js 15 Standalone)"]
    UI["Next.js App Router UI + PWA Manifest"]
    API["REST API Routes (Auth, Foods, Recipes, Schedule, Shopping)"]
    Engines["Domain Engines (TDEE, Fasting Clock, UK Alcohol Units, Metric Aggregator)"]
    SSE["In-Process Event Bus (SSE Live Shopping Sync)"]
    DB["Drizzle ORM + better-sqlite3 (WAL Mode)"]
  end

  subgraph Volume["Persistent Volume (./data)"]
    SQLite[("family-diet.db")]
  end

  subgraph External["Optional External Lookup (Cached Locally)"]
    OFF["Open Food Facts (UK Search-a-licious + v2 Barcode)"]
    USDA["USDA FoodData Central (Optional API Key)"]
  end

  Desktop --> UI
  Mobile --> UI
  UI --> API
  Mobile -. "SSE live check-off" .-> SSE
  API --> Engines
  API --> SSE
  API --> DB
  DB --> SQLite
  API -. "Search, import & cache" .-> OFF
  API -. "Optional" .-> USDA
```

### Tech Stack
| Layer | Technology |
|---|---|
| **Framework** | Next.js 15.5 (App Router, Standalone Output), React 19, TypeScript (strict) |
| **Styling** | Tailwind CSS v4, Lucide Icons, Mobile-first PWA |
| **Database** | SQLite (`better-sqlite3` in WAL mode) + Drizzle ORM + idempotent startup migrations |
| **Auth** | Node `crypto.scrypt` password hashing, DB-backed HTTP-only session cookies, RBAC |
| **Barcode Scanning** | Native `BarcodeDetector` API + bundled `@zxing/browser` (100% local, no CDN) |
| **Real-Time Sync** | Server-Sent Events (SSE) via in-process event bus |
| **Testing** | Vitest (unit + isolated SQLite integration tests) & Playwright (headless Chromium E2E) |
| **Deployment** | Multi-stage `Dockerfile` + `docker-compose.yml` (runs as non-root `nextjs` user) |

---

## 🐳 Quick Start (Homeserver Deployment)

### Prerequisites
- Docker & Docker Compose v2 (no host Node.js required!)

### 1. Clone & Configure
```bash
git clone https://github.com/JonathanMoss/FamilyDietShopping.git
cd FamilyDietShopping
cp .env.example .env
```

Edit `.env` and set a strong random `APP_SECRET` (for example via `openssl rand -hex 32`):

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3000` | Port exposed on your homeserver |
| `APP_SECRET` | *(change me)* | Secret key used to sign session tokens |
| `COOKIE_SECURE` | `auto` | `auto` works over both LAN HTTP and HTTPS reverse proxies (`true` forces HTTPS only) |
| `USDA_API_KEY` | *(optional)* | Optional free USDA FoodData Central API key (UK Open Food Facts needs no key) |
| `TZ` | `UTC` | Your homeserver timezone (e.g. `Europe/London`) |

### 2. Build & Start
```bash
docker compose up -d --build
```

### 3. Complete First-Run Setup
1. Open `http://<your-homeserver-ip>:3000` in your browser.
2. Complete the **First-Run Household Admin** wizard to create your admin account and household name.
3. Add family members or login-less **Managed Profiles** under **Household Admin**.
4. On phones, use **Add to Home Screen** to install as a PWA.

> **Tip for Live Phone Camera Barcode Scanning:** Mobile browsers require HTTPS (or `localhost`) for live video camera streams (`getUserMedia`). Over plain LAN HTTP, the scanner automatically provides a **Snap / Upload Barcode Photo** button that works immediately. To unlock continuous live camera scanning across your home Wi-Fi, place the container behind HTTPS using Caddy, Nginx Proxy Manager, Traefik, or Tailscale Serve (with `COOKIE_SECURE=auto`).

---

## 💾 Data & Backups

- All household data lives in a single persistent SQLite database mounted at `./data/family-diet.db`.
- Admins can download a consistent live snapshot at any time from **Household Admin → Download SQLite Backup (.db)** (uses SQLite's online `.backup()` API safely while the app is running).
- Schema upgrades run automatically and idempotently on container startup — updating the app never wipes existing household data.

---

## 🧪 Automated Testing

The repository ships with a full 4-stage isolated Docker test pipeline that **never touches `./data/family-diet.db`**:

```bash
bash scripts/run-all-tests.sh
```

What it runs inside [Dockerfile.e2e](./Dockerfile.e2e):
1. **Strict TypeScript Typecheck** (`tsc --noEmit`)
2. **Vitest Unit & SQLite Integration Tests** (`19 tests` across [domain.test.ts](./src/lib/domain/__tests__/domain.test.ts) and [integration.test.ts](./src/lib/server/__tests__/integration.test.ts)):
   - Mifflin-St Jeor TDEE, per-serving calorie derivation, recipe calorie math, UK Alcohol Units
   - Daytime & overnight fasting windows, allergy/dislike conflict detection
   - Metric shopping aggregation, brand preservation, pack hints, pantry staples, GBP cost estimation
   - UK supermarket 2-key extraction, portion classification (cereals, sausages, crumpets, bread), `schema.org/Recipe` URL importer
   - `scrypt` auth & Admin/Member/Managed RBAC boundaries, `+1/-1` tally math, Batch Cooking/Leftovers shopping deduplication, Eating Out shopping exclusion, weight & hydration persistence
3. **Production Next.js Standalone Build** (`npm run build`)
4. **Playwright Headless Chromium E2E Suite** (`5 end-to-end browser journeys` in [e2e/app.spec.ts](./e2e/app.spec.ts) running against an isolated `/tmp/e2e-test.db`)

---

## 📁 Project Structure

```text
FamilyDietShopping/
├── Dockerfile                  # Lean multi-stage Node 22 standalone production image
├── Dockerfile.e2e              # Isolated Playwright + Vitest test runner image
├── docker-compose.yml          # Single-container homeserver deployment
├── .env.example                # Environment configuration template
├── LICENSE                     # GNU General Public License v3.0
├── scripts/run-all-tests.sh    # One-command full test pipeline
├── e2e/app.spec.ts             # Playwright browser E2E suite
├── public/                     # PWA manifest & icons
└── src/
    ├── db/                     # Drizzle schema, SQLite WAL connection & idempotent migrations/seeding
    ├── lib/
    │   ├── auth.ts             # scrypt hashing, sessions, RBAC guards
    │   ├── events.ts           # In-process SSE event bus for live shopping sync
    │   ├── nutrition-api.ts    # UK-first 2-key Open Food Facts + barcode + USDA lookup
    │   ├── recipe-importer.ts  # schema.org/Recipe JSON-LD HTML parser
    │   ├── domain/             # Pure calorie/TDEE/alcohol, fasting, and shopping engines + tests
    │   └── server/             # Hydrated DB services + SQLite integration tests
    ├── components/             # AppShell, FastingBanner, WeightChart, QuickPlateModal, BarcodeScannerModal
    └── app/                    # Today, Schedule, Recipes & Foods, Templates, Shopping, Profile, Admin, Auth & API routes
```

---

## 📜 License

This project is licensed under the **GNU General Public License v3.0 (GPL-3.0-or-later)** — see [LICENSE](./LICENSE) for full details. You are free to run, study, modify, and share this software under the terms of the GPLv3.
