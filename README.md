# Hotline Service

A self-hosted multilingual SIP hotline system powered by **Node.js**, **Drachtio**, **FreeSWITCH**, **Whisper ASR**, and **local LLM** post-processing.

It answers incoming SIP calls, routes callers either directly to a primary-language line (`PRIMARY_NUMBER`) or through an interactive DTMF language selection menu (`MULTILINGUAL_NUMBER`), records 16 kHz mono WAV audio, transcribes speech via `whisper.cpp`, optionally proofreads or translates transcripts into the primary language via an OpenAI-compatible LLM server, sends HTML email digests, and provides a real-time web dashboard with Excel export and printable reports.

## Features

- **Dual-Line Language Routing**:
  - Direct extension (`PRIMARY_NUMBER`, e.g. `911`) records in `PRIMARY_LANGUAGE` (defaults to `en`) and bypasses translation.
  - Multilingual extension (`MULTILINGUAL_NUMBER`, e.g. `912`) plays a DTMF menu (`1`–`8`) supporting up to 9 languages and translates foreign calls into `PRIMARY_LANGUAGE`.
- **Audio Preprocessing**: Normalizes recordings to 16 kHz mono PCM WAV via `ffmpeg`, filters out silent/empty calls, and trims dead air.
- **Sequential Transcription Queue**: Crash-resilient background queue (`node:sqlite`) with Whisper hallucination filtering and live SSE progress timers.
- **LLM Proofreading & Translation**: Proofreads primary-language transcripts and translates foreign-language transcripts with script-artifact validation retries.
- **Real-Time Web Dashboard**: Built with Express 5, Eta templates, Tailwind CSS, Server-Sent Events (`/api/events`), dark/light theme toggle, and modular `EN` / `RU` UI localization.
- **Flexible Email Notifications, Exports & Printing**:
  - Periodic batch alerts (`BATCH_NOTIFY_ENABLED`) every `BATCH_NOTIFY_INTERVAL_MINUTES` minutes when new calls arrive.
  - Scheduled morning summary (`DIGEST_ENABLED`) at `DIGEST_TIME` for the previous day.
  - On-demand `.xlsx` (ExcelJS) spreadsheet export and browser-native printable reports (`/print`) supporting all Unicode scripts.

## Screenshots
<img width="1710" height="907" alt="scr1" src="https://github.com/user-attachments/assets/f3918864-3f20-4290-88af-dd0e8d783b24" />
<img width="1700" height="893" alt="scr3" src="https://github.com/user-attachments/assets/755d2c5c-ebbd-47af-b247-61c72b9509d5" />
<img width="1708" height="897" alt="scr2" src="https://github.com/user-attachments/assets/43597fab-0765-49d8-8866-99411031edbb" />

## Project Structure

```text
├── server.js                  # Application entry point (HTTPS/HTTP + service startup)
├── core/
│   ├── config.js              # Environment-driven configuration & language metadata
│   ├── db.js                  # SQLite schema initialization and migrations
│   ├── events.js              # SSE broadcaster for live calls and Whisper jobs
│   ├── export.js              # Export formatting helpers and facade
│   ├── exportExcel.js         # Excel (.xlsx) report generator
│   ├── health.js              # Service health monitor & /api/health endpoint
│   ├── i18n.js                # UI localization loader
│   ├── logger.js              # Scoped timestamped console logger
│   └── locales/               # Modular translation dictionaries (en.js, ru.js)
├── calls/
│   ├── handlers.js            # HTTP route handlers
│   ├── mutations.js           # SQLite write operations
│   ├── queries.js             # SQLite read/search/pagination queries
│   └── routes.js              # Express route definitions
├── sip/
│   ├── engine.js              # Drachtio SRF & FreeSWITCH MRF call lifecycle
│   ├── helpers.js             # SIP header parsers & safe WAV playback
│   └── ivr.js                 # DTMF language selection, greetings, and recording beep
├── transcription/
│   ├── audio.js               # ffmpeg normalization, volume check & silence trimming
│   ├── queue.js               # Sequential ASR/LLM worker queue & crash recovery
│   ├── spellcheck.js          # OpenAI-compatible LLM spellchecker & translator
│   └── whisper.js             # Whisper HTTP client & hallucination stripper
├── notifications/
│   ├── mailer.js              # Nodemailer SMTP transport & dual-mode scheduler
│   └── mailTemplate.js        # Responsive HTML email digest builder
├── audio/                     # WAV prompts (beep.wav, lang_3_menu.wav, <lang>_signal.wav)
├── views/                     # Eta HTML layouts, pages, and partials
└── public/                    # Static assets, audio records, and modular client JS
```

## Documentation

Detailed server setup and systemd service guides are available in the **[Project Wiki](../../wiki)**:

1. **[Telephony Setup (Drachtio & FreeSWITCH)](../../wiki/Telephony%E2%80%90Setup)** — Building from source, SIP profiles, ACLs, and systemd units.
2. **[AI Services (Whisper & LLM)](../../wiki/AI%E2%80%90Services)** — Setting up `whisper.service` and `llama.service` with `EnvironmentFile`.
3. **[Application Deployment & SSL](../../wiki/App%E2%80%90Deployment)** — Node.js 22+ via `nvm`, TLS certificates, `.env` configuration, and `hotline.service`.

## Prerequisites

- **Node.js** `>= 22.13.0` (uses built-in `node:sqlite` and `process.loadEnvFile`)
- **Drachtio Server** & **FreeSWITCH** (`mod_event_socket`)
- **ffmpeg** available in `PATH`
- **whisper.cpp** HTTP server (`/inference`, `/health`, `/v1/models`)
- _(Optional)_ **llama.cpp** or any OpenAI-compatible `/v1/chat/completions` server

## Quick Start

1. **Install dependencies**:

   ```bash
   npm install
   ```

2. **Create `.env` from the example template**:

   ```bash
   cp .env.example .env
   ```

3. **Provide audio prompts** in `./audio/`:
   - `beep.wav` — recording start tone played right before recording begins
   - `lang_menu.wav` — DTMF language prompt for the multilingual extension
   - `<lang>_signal.wav` — per-language greeting/confirmation prompt (e.g., `en_signal.wav`, `ru_signal.wav`)

4. **Start the service**:
   ```bash
   npm start
   ```
   For development with auto-reload:
   ```bash
   npm run dev
   ```

## Key Environment Variables

| Variable                        | Default                 | Description                                                                                 |
| :------------------------------ | :---------------------- | :------------------------------------------------------------------------------------------ |
| `WEB_PORT`                      | `443`                   | Web server port (automatically starts HTTP->HTTPS redirect on port 80 when set to `443`).   |
| `APP_HOST`                      | `127.0.0.1`             | Hostname or IP used to construct the default `APP_BASE_URL`.                                |
| `COMPANY_NAME`                  | `Corporate Hotline`     | Organization label used in web UI alt-text, email headers, and LLM prompts.                 |
| `PRIMARY_LANGUAGE`              | `en`                    | Primary system language (`en`, `ru`, etc.). Calls on `PRIMARY_NUMBER` bypass translation.   |
| `PRIMARY_NUMBER`                | `911`                   | Direct SIP extension routed to `PRIMARY_LANGUAGE`.                                          |
| `MULTILINGUAL_NUMBER`           | `912`                   | SIP extension playing the DTMF language selection menu (`1`–`8`).                           |
| `WHISPER_URL`                   | `http://127.0.0.1:8081` | Base URL of the `whisper.cpp` HTTP server.                                                  |
| `WHISPER_LANGUAGE`              | `PRIMARY_LANGUAGE`      | Fallback recognition language when a call's language is unspecified (e.g. crash recovery).  |
| `LLM_ENABLED`                   | `false`                 | Enables LLM proofreading and foreign-language translation.                                  |
| `LLM_URL`                       | `http://127.0.0.1:8080` | Base URL of the OpenAI-compatible LLM server.                                               |
| `SMTP_ENABLED`                  | `false`                 | Master switch for outbound SMTP email notifications.                                        |
| `BATCH_NOTIFY_ENABLED`          | `true`                  | Sends newly transcribed calls every `BATCH_NOTIFY_INTERVAL_MINUTES` minutes when available. |
| `BATCH_NOTIFY_INTERVAL_MINUTES` | `15`                    | Polling interval in minutes for periodic batch email alerts.                                |
| `DIGEST_ENABLED`                | `false`                 | Enables the daily morning summary email covering the previous day.                          |
| `DIGEST_TIME`                   | `08:00`                 | Local server time (`HH:MM`) for the daily morning summary email.                            |
| `DIGEST_SEND_EMPTY`             | `false`                 | Whether to send the daily morning summary when zero calls were received.                    |

## Adding a New UI Language

1. Copy `core/locales/en.js` to `core/locales/<code>.js` (for example, `de.js`) and translate the values.
2. Register the new dictionary in `DICTIONARIES` and `SUPPORTED_UI_LANGUAGES` inside `core/i18n.js`.

## License

Copyright 2026 Sergey Sergeev. Licensed under the [Apache License, Version 2.0](LICENSE).
