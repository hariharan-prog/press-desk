# PressDesk — Daily ePaper Harvester & Newsstand

Monorepo combining:
1. **`bot/`** — Python harvester that collects daily regional newspaper PDFs from `https://dailyepaper.in/`, prevents duplicate downloads via `state.json`, writes PDFs into `web/public/downloads/<Language>/<PaperName>/<PaperName>_YYYY-MM-DD.pdf`, and auto-updates `web/public/data/manifest.json`.
2. **`web/`** — Next.js (App Router) + TypeScript + Tailwind CSS v4 newsstand displaying **64 Indian regional newspapers** across **11 languages**, with dual modes (**Complete Daily ePaper PDF** and **Categorized Online News**).

## Quick Start

### 1. Run the Web Newsstand
```bash
cd web
npm install
npm run dev
```
Open http://localhost:3000. Even before running the harvester, the app loads the full 64-paper catalog and categorized sample stories.

### 2. Run the Python Harvester Bot
```bash
cd bot
python -m pip install -r requirements.txt

# Dry run (inspect links without downloading)
python main.py --language English --limit 3 --dry-run

# Harvest a single edition and update manifest.json
python main.py --paper the-hindu

# Rebuild manifest.json from local PDFs only
python main.py --manifest-only
```

### 3. Manifest Bridge
Every time a newspaper finishes downloading, `bot/manifest_builder.py` atomically regenerates:
```
web/public/data/manifest.json
```
Click the **Sync** icon in the web navbar (or refresh the page) to pick up newly harvested PDFs immediately.

### 4. GitHub Actions Schedule
The workflow file lives at `bot/.github/workflows/daily_epaper.yml` (scheduled at **07:30 AM IST / 02:00 UTC** and **08:30 AM IST / 03:00 UTC** backup).
> To enable automatic scheduled runs in GitHub, copy or move `daily_epaper.yml` to `.github/workflows/daily_epaper.yml` at the root of your repository.

## Responsible Use Note
Always review the terms of service and copyright policies of newspaper publishers and source sites before automating downloads or redistributing print PDFs.
