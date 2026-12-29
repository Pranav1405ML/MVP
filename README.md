# Famili — Multilingual Voice-First Family Connection Platform

**Live Demo:** [https://mvp-alpha-three-91.vercel.app/](https://mvp-alpha-three-91.vercel.app/)

**Famili** (*Call Family More — Sarvam Year-End Hackathon*) helps families separated by distance, busy schedules, and language barriers stay connected with real person-to-person calling, real-time multilingual voice translation, shared family memories, a personal cross-family AI assistant, smart check-in reminders, voice postcards, and multiplayer family mini games.

---

## Sarvam AI Integrations

| Sarvam Product | Model / Endpoint | Where It Is Used |
|---|---|---|
| **Saaras** (Speech-to-Text) | `saaras:v3` (`POST /speech-to-text`) | Live calling mic transcription and voice input in the Family Assistant (`backend/app/services/sarvam.py`) |
| **Mayura** (Translation) | `mayura:v1` (`POST /translate`) | Real-time call translation, Call Prompts, Voice Postcards, and Memories **Play Story** across 8 Indian languages (`backend/app/services/sarvam.py`, `postcards.py`, `memories.py`, `assistant.py`) |
| **Bulbul** (Text-to-Speech) | `bulbul:v3` (`POST /text-to-speech`) | Live translated voice playback, Assistant **Listen** button, Voice Postcards, and Memories **Play Story** audio (`backend/app/services/sarvam.py`, `postcards.py`, `memories.py`) |
| **Sarvam 105B** (Chat) | `sarvam-105b-conversations` (`POST /v2/chat/completions`) | Personal Family Assistant multi-turn chat, natural-language reminder creation, conversation starters, and mutual-consent memory summaries (`backend/app/services/assistant.py`) |

Supported Indian languages: **English (`en-IN`), Hindi (`hi-IN`), Tamil (`ta-IN`), Telugu (`te-IN`), Marathi (`mr-IN`), Kannada (`kn-IN`), Bengali (`bn-IN`), and Gujarati (`gu-IN`)**.

When `SARVAM_API_KEY` (or optional `GEMINI_API_KEY`) is omitted, endpoints gracefully fall back to clearly labeled `mode: "demo"` responses so the app remains testable offline/locally.

---

## Features

### 1. Multi-User Accounts & Family Circle (`/login`, `/welcome`, `/family/new`, `/family/[id]/edit`)
- **Email + Phone Authentication**: Register and sign in using **Email + Phone Number + Password** (`POST /api/auth/register`, `POST /api/auth/login`).
- **Per-User Data Isolation**: Every new account starts clean (no fake seeded data), stored in SQLite.
- **Smart Account Matching**: Links family member cards to registered Famili accounts by email, phone number, or unique name (`backend/app/services/matching.py`) for live calling and game invites.

### 2. Real-Time 2-Person Calling (`/call/[id]`, `/call/live/[callId]`, `/join/[roomId]`)
- **Incoming Call Pop-Ups**: Rings matched family members live via `IncomingCallBanner` with **Accept / Decline** (plus an optional incoming-call Gmail alert).
- **Continuous Mic Capture & Mute / Unmute**: Auto-listens on connect with voice-activity detection, live level meter, speaker-echo suppression, and one-tap **Mute / Unmute**.
- **Original Voice vs. Translated Voice Switcher**:
  - **Translated Voice (AI)**: Runs **Saaras (`saaras:v3`) → Mayura (`mayura:v1`) → Bulbul (`bulbul:v3`)** in real time.
  - **Original Voice (No Filter)**: Continuous unfiltered voice via direct **WebRTC P2P** (`/ws/call/{room_id}`) with automatic **HTTP PCM audio relay** (`/api/calls/{id}/audio`) fallback across strict Wi-Fi/hotspot networks.
  - **Listener-Driven Translation**: Voice is transcribed and translated only when the listener selects **Translated Voice (AI)**.
- **In-Call Media Sharing & Memory Loop**: Share images, videos, audio clips, and documents (`.pdf`, `.doc`, `.docx`, `.xls`, `.xlsx`, `.txt`, `.csv`) inline and save them to Memories (**Add to Memories**), while surfacing your latest memory with that person (**Last memory** + **Ask About This**).

### 3. Shared Two-Way Family Memory Vault (`/memories`)
- **Mutual Consent Required**: Call memories and AI summaries are saved only when **both participants** explicitly consent.
- **Two-Way Synced Vault**: Saved memories appear in both users' journals; either side can upload photos, videos, audio clips, or documents (`POST /api/memories/media`, `backend/app/services/media.py`), react (`❤️`, `🙏`, `😊`), or delete.
- **Structured Memory Types**: **Story / Blessing**, **Family Recipe**, **Care & Health Note**, and **Moment**.
- **Senior "Play Story" Mode**: One-tap audio playback via attached voice notes or **Mayura + Bulbul** TTS in the user's preferred language.

### 4. Personal Family Assistant (`/assistant`)
- **Private ChatGPT-Style Threads**: Saved personal chat threads (`assistant_threads`, `assistant_messages`) with auto-titling, inline rename, delete, voice mic input (**Saaras**), and TTS **Listen** playback (**Bulbul**).
- **Cross-Family Context**: Grounded across your family members, consented memories, upcoming reminders, calendar events, and voice postcards with strict per-user isolation.
- **Creates Reminders from Chat**: Ask *"Remind me to call Mom tomorrow at 7pm weekly"* to schedule a real reminder directly in your planner.
- **Quick Call Prompts**: Dedicated **Call Prompts** tab for 1-tap icebreakers and check-in suggestions translated via **Mayura**.

### 5. Smart Family Planner, Auto Check-Ins & Voice Postcards (`/reminders`)
- **Family-Wide Auto Check-Ins**: Evaluates each family member against their check-in cadence, creates overdue reminders automatically, and runs an hourly background sweep (`backend/app/services/checkins.py`).
- **Digest & Test Emails**: Sends Gmail SMTP digests of overdue check-ins (24h cooldown, plus manual **Check All Family & Email Due** trigger).
- **Auto-Resetting Reminders & Calendar**: Finishing a real call pushes recurring reminders forward from today; monthly calendar shows scheduled calls, completed calls, family events, and opt-in Indian festivals.
- **10-Second Voice Postcards**: Send a quick translated voice note (`VoicePostcardModal`, `backend/app/routers/postcards.py`) instead of dismissing a reminder on busy days.

### 6. Multiplayer Family Mini Games (`/games`, `/games/[gameId]`)
- **5 Built-In Games**:
  - **Scribble** (`ScribbleBoard.tsx`) — rotating drawer picks 1 of 3 words and draws on a live-synced HTML5 canvas while family members guess.
  - **Guess the Word** (`GuessWordBoard.tsx`) — taboo-style clues with forbidden-word checking and 1-click **Translate Clue**.
  - **Wordle** (`WordleBoard.tsx`) — simultaneous 2+ player race on the same 5-letter word with live emoji progress grids.
  - **Riddler** & **Puzzler** (`PuzzleRaceBoard.tsx`) — timed family riddles, word scrambles, emoji phrases, and classic sayings.
- **Call-Style Invite Pop-Ups & Missed Inbox**: Invited family members receive an instant pop-up (`IncomingGameBanner`); missed invites wait in the **Game Invites** inbox while the room is open.
- **2+ Players or Solo Test Mode**: Invite multiple family members or click **Play Solo (Test Mode)** on a single account.

### 7. Senior Accessibility & Free Gmail SMTP (`/settings`)
- **Senior Mode & High Contrast**: Enlarges buttons and text, simplifies navigation, and keeps **Assistant** and **Play Story** easy to access.
- **Gmail SMTP Integration**: Supports `smtp.gmail.com` (`465` SSL or `587` STARTTLS) via a Google App Password for welcome emails, call alerts, postcards, shared memories, and check-in digests (`backend/app/services/email.py`).

---

## Project Structure

```text
MVP/
├── .env.example
├── .gitignore
├── README.md
├── start.ps1
├── backend/
│   ├── requirements.txt
│   ├── app/
│   │   ├── main.py, config.py, database.py, models.py, auth.py
│   │   ├── routers/
│   │   │   ├── auth.py, family.py, calls.py, ws.py
│   │   │   ├── voice.py, assistant.py, memories.py
│   │   │   ├── reminders.py, postcards.py, games.py, system.py
│   │   └── services/
│   │       ├── sarvam.py, assistant.py, checkins.py
│   │       ├── email.py, games.py, matching.py, media.py
│   └── tests/
│       └── test_api.py              # 16 pytest tests
└── frontend/
    ├── next.config.ts, package.json, tsconfig.json, eslint.config.mjs
    ├── public/images/
    │   ├── auth-welcome.jpg, empty-family.jpg, empty-memories.jpg
    │   ├── hero-family.jpg, memories-banner.jpg
    └── src/
        ├── app/
        │   ├── page.tsx, layout.tsx, globals.css
        │   ├── login/, welcome/, settings/
        │   ├── family/new/, family/[id]/edit/
        │   ├── call/[id]/, call/live/[callId]/, join/[roomId]/
        │   ├── assistant/, memories/, reminders/
        │   └── games/, games/[gameId]/
        ├── components/
        │   ├── AppContext.tsx, AppShell.tsx, ModeBadge.tsx
        │   ├── FamilyAvatar.tsx, FamilyCard.tsx, FamilyForm.tsx
        │   ├── FamiliIllustrations.tsx, IncomingCallBanner.tsx, IncomingGameBanner.tsx
        │   ├── LiveCallRoom.tsx, VoiceCallWorkspace.tsx, VoicePostcardModal.tsx
        │   └── games/ (ScribbleBoard, GuessWordBoard, WordleBoard, PuzzleRaceBoard)
        └── lib/
            └── api.ts, languages.ts, realtimeVoice.ts, speech.ts, types.ts
```

---

## Tech Stack

- **Frontend**: Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS v4, Lucide Icons
- **Backend**: Python 3.11+, FastAPI, Uvicorn (`[standard]` + `websockets`), Pydantic v2, SQLite
- **Voice & AI (Server-Side)**: Sarvam AI (`saaras:v3`, `mayura:v1`, `bulbul:v3`, `sarvam-105b-conversations`), optional Gemini (`gemini-2.0-flash`), plus `mode: "demo"` fallback
- **Real-Time Transport**: WebSockets (`/ws/call/{room_id}`), WebRTC P2P audio, and HTTP PCM audio relay fallback

---

## Local Development Setup

### 1. Environment Variables
```powershell
Copy-Item .env.example .env
```
Key variables in `.env`:
- `SARVAM_API_KEY` — enables live Saaras, Mayura, Bulbul, and Sarvam 105B
- `AUTH_SECRET` — secret key for auth tokens
- `GEMINI_API_KEY` / `OPENAI_API_KEY` — optional LLM overrides
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM_NAME`, `SMTP_FROM_EMAIL`, `APP_BASE_URL` — optional Gmail App Password SMTP settings
- `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_WS_URL` — backend URLs for the frontend

### 2. Backend (FastAPI)
```powershell
cd backend
uv venv .venv
uv pip install --python .\.venv\Scripts\python.exe -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

### 3. Frontend (Next.js)
```powershell
cd frontend
npm install
npm run dev -- -H 0.0.0.0
```

Or launch both together on Windows with `.\start.ps1`.

---

## Deployment (Vercel Frontend + Render Backend)

- **Live Frontend**: [https://mvp-alpha-three-91.vercel.app/](https://mvp-alpha-three-91.vercel.app/)
- **Backend on Render** (`backend/` root directory):
  - Build: `pip install -r requirements.txt`
  - Start: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
  - Env: `AUTH_SECRET`, `SARVAM_API_KEY`, `APP_BASE_URL=https://mvp-alpha-three-91.vercel.app`, optional SMTP vars, and optional `DATABASE_PATH` on a Persistent Disk so SQLite and uploaded `memory_media` persist across restarts.
  - Keep free-tier awake by pinging `GET /api/health` every 10 minutes.
- **Frontend on Vercel** (`frontend/` root directory):
  - Env: `NEXT_PUBLIC_API_URL` and `BACKEND_URL` set to your Render backend URL (enables same-origin `/api/*` rewrites and `wss://` WebSockets).

---

## Running Checks & Tests

```powershell
# Backend test suite (16 tests)
cd backend
.\.venv\Scripts\python.exe -m pytest -v

# Frontend typecheck, lint, and production build
cd frontend
npx tsc --noEmit
npm run lint
npm run build
```
