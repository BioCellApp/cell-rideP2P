# RideP2P

Peer-to-peer ridesharing application built on the **Bio.Cell** SCXML state-machine framework.

- Zero-commission driver/passenger matching
- Ed25519 identity with on-device voiceprint LSH deduplication
- P2P + Relay signaling over TCP/WebSocket
- Offline-friendly Leaflet maps with bidirectional WGS-84 ↔ GCJ-02 coordinate conversion

## Project Structure

- `app/` — Client-side SCXML state machines, Protobuf definitions, UI layouts, and local app server scripts (`run`, `run.bat`, `run.ps1`).
- `RelayServer/` — Signaling relay and reputation/identity persistence SCXML services (`run`, `run.bat`, `run.ps1`).
- `client/` — Vue 3 + Vuetify + Vite + Capacitor frontend shell and OTA packaging scripts.
- `lib/` — Shared SCXML modules (`Cell`, `Database`, `FileIO`, `Identity`, `Ota`, `P2PNetwork`, `Relay`, `Reputation`, `Safety`, `SQLite`, `Storage`, `STT`, `TCPsocket`, `Timer`, `Voiceprint`, `VuetifyKits`, `Websocket`, push adapters, etc.).

## Prerequisites

- **Node.js 20+** and **npm** (for `client/` build and Capacitor integration)
- **Bio.Cell runtime binary** (`bin/ConsoleApp` / `bin/ConsoleApp.exe` and platform native modules) to run `app/` and `RelayServer/` SCXML services
- Public npm dependencies (installed automatically by `npm install` in `client/`):
  - `capacitor-plugin-cell`
  - `@biocellframework/cell-client`
  - `@biocellframework/cell-ui`
  - Source repository: https://github.com/Cell-Woworld/capacitor-plugin-cell

## Quick Start

### Client (Web / Capacitor)

```bash
cd client
npm install
npm run dev      # development server
npm run build    # production build + OTA seed archive
```

### RelayServer

Requires `bin/ConsoleApp` (listens on TCP port `8161` by default):

- Windows (PowerShell): `./RelayServer/run.ps1`
- Linux / macOS: `./RelayServer/run`

### App Server

Requires `bin/ConsoleApp` (listens on WebSocket port `8888` by default):

- Windows (PowerShell): `./app/run.ps1`
- Linux / macOS: `./app/run`

## Configuration

- `app/Global_Const.json` — Client runtime config (`RELAY_SERVER_LIST` defaulting to `127.0.0.1:8161`, `OTA_URL_LIST`, `PROMO_VIDEO_URL`, `VOICEPRINT_MODEL_URL`, `WHISPER_MODEL_URL`).
- `RelayServer/Global_Const.json` — Relay config (`relay_list`, `OTA_URL`, `production_mode`, and APNs fields `apns_key_id`, `apns_team_id`, `apns_topic`, `apns_p8_path`).
- `RelayServer/Private_Const.json` *(optional, untracked)* — Local private overrides, e.g. `{ "APNS_MOCK": true }` to mock APNs in development.

## License

Licensed under the [MIT License](./LICENSE).
