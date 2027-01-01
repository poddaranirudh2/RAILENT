# Railent — Offline-First Indian Railways Companion PWA

**Railent** is a zero-build, offline-first Progressive Web App (PWA) inspired by the dark-mode interface of *"Where is My Train"*. It pairs a live/simulated route timeline for **`12343 Darjeeling Mail (SDAH → HDB)`** with distance-driven (delay-proof) station trivia, digital vintage-ink passport stamps, GPS Haversine tracking, and live train status via the CORS-enabled Loko API.

## Quick Local Launch

Because Service Workers (`sw.js`) and Web App Manifests (`manifest.json`) require `http://localhost` or `https://` (not `file://`), serve the folder with any static server:

### Option 1: `npx serve`
```bash
npx serve .
```
Then open the printed `http://localhost:3000` URL in Chrome, Edge, or a mobile device on the same network.

### Option 2: VS Code Live Server
1. Open this folder in **VS Code**.
2. Install/enable the **Live Server** extension (`ritwickdey.LiveServer`).
3. Right-click `index.html` and select **Open with Live Server**.

### Option 3: Python Built-in HTTP Server
```bash
python -m http.server 8080
```
Open `http://localhost:8080`.

## Project Structure
- `index.html` — Mobile-first app shell and all four views (Home/Search, Route, Passport, Play)
- `css/styles.css` — Dark-mode railway UI tokens & animations
- `js/data.js` — Train metadata & 11-station dataset keyed by `station_code`
- `js/geo.js` — Haversine distance utility & `navigator.geolocation.watchPosition` helper
- `js/api.js` — Loko Live Status & Facts API client with `localStorage` caching & offline fallback
- `js/app.js` — Timeline rendering, Simulator slider, Auto-Cruise, delay parsing, Trivia modal, and Passport stamps
- `sw.js` — Offline-first Service Worker caching the app shell
- `manifest.json` — Standalone PWA manifest with embedded SVG icons

## Data Attribution
Live train status and facts are powered by **Loko** (`https://loko.devh.in`).
