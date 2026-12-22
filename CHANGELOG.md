# Changelog

All notable changes to **Hotline Service** are documented in this file.

## - 2026-12-22

### Fixed
- **Email Google Translate Link**: Constructed Google Translate URLs via `URL` and `URLSearchParams` in `notifications/mailTemplate.js`, fixing malformed links and supporting both English (`Original (XX):`) and Russian (`Оригинал (XX):`) transcript headers.
- **Language Detection Fallback in Email Template**: Added audio filename language extraction (`inferLangFromAudioFile`) when building email digest translation buttons.

## - 2026-12-20

### Fixed
- **Long Recording Transcription Timeout**: Replaced Node.js `fetch` (Undici) with native `node:http` / `node:https` requests in `transcription/whisper.js` and `transcription/spellcheck.js` to bypass the default 5-minute `headersTimeout` when processing recordings up to 10 minutes on CPU.
- **LLM Dynamic Timeout Scaling**: Increased minimum dynamic LLM request timeout to 180 seconds (`180s–900s`) for long transcripts.

## - 2026-12-20

### Security
- **File Action Rate Limiting**: Added `express-rate-limit` middleware to `/calls/:id/delete` and `/calls/:id/download` routes in `calls/routes.js` to prevent filesystem DoS abuse.
- **Dependency Overrides**: Added `overrides` in `package.json` (`unzipper@^0.12.5`, `uuid@^11.1.1`, `glob@^14.0.6`) to resolve transitive Dependabot advisories in `exceljs`.

## - 2026-12-20

### Added
- **Dual-Line SIP & IVR Routing**: Direct primary-language extension (`PRIMARY_NUMBER`) and interactive DTMF language selection menu (`MULTILINGUAL_NUMBER`).
- **Audio Preprocessing Pipeline**: Automatic 16 kHz mono PCM WAV conversion, volume/silence filtering, and dead-air trimming via `ffmpeg`.
- **Sequential ASR & LLM Queue**: Crash-resilient SQLite background worker with `whisper.cpp` transcription, hallucination stripping, and OpenAI-compatible LLM proofreading and translation.
- **Real-Time Web Dashboard**: Express 5 + Eta + Tailwind CSS interface with Server-Sent Events (`/api/events`), dark/light theme toggle, exclusive audio playback, fixed-height rows (`54px`) with `scrollbar-gutter: stable`, 7-slot non-shifting footer pagination, dynamic version display from `package.json`, and modular `EN` / `RU` localization.
- **Notifications & Reporting**: Dual-mode SMTP email scheduler (periodic batch alerts + scheduled daily summary), `.xlsx` Excel export, and browser-native printable reports (`/print`).
