# Famili — Multilingual Voice-First Family Connection Platform

**Famili** helps families separated by distance, busy schedules, and language barriers stay connected with real person-to-person calling, real-time multilingual voice translation, shared family memories, a personal cross-family AI assistant, smart check-in reminders, and multiplayer family mini games.

---

## What We Built

### 1. Multi-User Accounts & Family Circle (`/login`, `/welcome`, `/family/new`)
- **Email + Phone Authentication**: Register and sign in using **Email + Phone Number + Password** (`POST /api/auth/register`, `POST /api/auth/login`).
- **Per-User Data Isolation**: Clean empty state for every new user (zero fake placeholder data), stored in SQLite.
- **Smart Account Matching**: Links family member cards to registered Famili accounts by email, phone number, or unique name for live calling and game invites.

### 2. Real-Time 2-Person Calling (`/call/[id]`, `/call/live/[callId]`)
- **Incoming Call Pop-Ups**: Rings matched family members live with **Accept / Decline** (plus an optional incoming-call Gmail alert).
- **Continuous Mic Capture & Mute / Unmute**: Automatically starts listening on connect with voice-activity detection, live level meter, speaker-echo suppression, and one-tap **Mute / Unmute**.
- **Original Voice vs. Translated Voice Switcher**:
  - **Translated Voice (AI)**: Sarvam AI (`saaras:v3` STT → `mayura:v1` Translate → `bulbul:v3` TTS) across **English, Hindi, Tamil, Telugu, Marathi, Kannada, Bengali, and Gujarati**.
  - **Original Voice (No Filter)**: Continuous unfiltered voice like a normal phone call—via direct **WebRTC P2P** (`/ws/call/{room_id}`) with an automatic **HTTP PCM audio relay** (`/api/calls/{id}/audio`) fallback across strict Wi-Fi/hotspot networks.
  - **Listener-Driven Translation**: Your voice is only transcribed and translated when your partner has **Translated Voice (AI)** selected.
- **In-Call Media Sharing & Memory Loop**: Share images, videos, audio clips, and documents (`.pdf`, `.doc`, `.docx`, `.xls`, `.xlsx`, `.txt`, `.csv`) inline and save them to Memories (`Add to Memories`), while surfacing your latest memory with that person (`Last memory` + **Ask About This**).

### 3. Shared Two-Way Family Memory Journal (`/memories`)
- **Mutual Consent Required**: Call memories and AI summaries are saved only when **both participants** consent.
- **Two-Way Synced Vault**: Saved memories appear in both users' Memory Journals; either side can add photos/videos/audio/documents, react (`❤️`, `🙏`, `😊`), or delete.
- **Structured Memory Types**: **Story / Blessing**, **Family Recipe**, **Care & Health Note**, and **Moment**.
- **Senior "Play Story" Mode**: One-tap audio playback via attached voice notes or Sarvam `bulbul:v3` TTS in the user's preferred language.

### 4. Personal Family Assistant (`/assistant`)
- **Private ChatGPT-Style Conversations**: Each user keeps separate saved personal chat threads (`assistant_threads`, `assistant_messages`) with auto-titling, inline rename, delete, voice mic input, and TTS **Listen** playback.
- **Cross-Family Context**: Every reply is grounded across **all** of your added family members, consented memories, upcoming reminders, calendar events, and voice postcards—with strict privacy isolation per user.
- **Creates Reminders on Request**: Ask *"Remind me to call Mom tomorrow at 7pm weekly"* and the Assistant schedules a real reminder directly in your Planner.
- **Quick Call Prompts**: Includes a dedicated **Call Prompts** tab for 1-tap icebreakers and check-in suggestions.

### 5. Smart Family Planner, Auto Check-Ins & Voice Postcards (`/reminders`)
- **Family-Wide Auto Check-Ins**: Evaluates every added family member against their check-in cadence (e.g., every 3–4 days), creates overdue reminders automatically, and runs an hourly background sweep.
- **Digest & Test Emails**: Sends a Gmail SMTP digest of overdue family members (24h cooldown, plus manual **Check All Family & Email Due** trigger).
- **Auto-Resetting Reminders & Calendar**: Finishing a real call pushes recurring reminders forward from today; monthly calendar shows scheduled calls, completed calls, family events, and opt-in Indian festivals.
- **10-Second Voice Postcards**: Send a quick translated voice note instead of dismissing a reminder on busy days.

### 6. Multiplayer Family Mini Games (`/games`, `/games/[gameId]`)
- **5 Built-In Games**:
  - **Scribble**: Rotating Drawer picks 1 of 3 words, draws on a touch/mouse HTML5 canvas synced live, while family members race to guess.
  - **Guess the Word**: Taboo-style clue giving with forbidden-word checking and optional 1-click **Translate Clue**.
  - **Wordle**: Simultaneous 2+ player race on the same 5-letter secret word with live family emoji progress grids (`🟩🟨⬜`).
  - **Riddler**: Timed multiplayer family riddle showdown with progressive hints.
  - **Puzzler**: Fast-paced word scrambles, emoji phrase decoding, and classic sayings.
- **Call-Style Invite Pop-Ups & Missed Inbox**: Invited family members receive an instant screen pop-up (`IncomingGameBanner`); dismissing or missing it keeps the invite waiting in the **Game Invites** inbox on `/games` while the room is open.
- **2+ Players or Solo Test Mode**: Invite 1, 2, or more family members, or click **Play Solo (Test Mode)** to test any game immediately on a single account.

### 7. Senior Accessibility & Free Gmail SMTP (`/settings`)
- **Senior Mode & High Contrast**: Enlarges buttons and text, simplifies navigation, and keeps **Assistant** and **Play Story** easy to access.
- **Gmail SMTP Integration**: Supports `smtp.gmail.com` (`465` SSL or `587` STARTTLS) using a Google App Password for welcome emails, call alerts, postcards, shared memories, and check-in digests.

---

## Tech Stack

- **Frontend**: Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS v4, Lucide Icons
- **Backend**: Python 3.11+, FastAPI, Uvicorn (`[standard]` + `websockets`), Pydantic v2, SQLite
- **Voice & AI (Server-Side)**: Sarvam AI (`saaras:v3` STT, `mayura:v1` Translate, `bulbul:v3` TTS, `sarvam-105b-conversations` Chat), optional Gemini (`gemini-2.0-flash`), plus clearly labeled `mode: "demo"` fallback when API keys are omitted.

---

## Local Development Setup

### 1. Environment Variables
```powershell
Copy-Item .env.example .env
```
Set `SARVAM_API_KEY`, `AUTH_SECRET`, and (optionally) Gmail SMTP variables (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`) in `.env`.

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

Or launch both together on Windows using `.\start.ps1` (uses `.\venv\Scripts\python.exe` or `.\.venv\Scripts\python.exe` matching your local venv).

---

## Production Deployment (Vercel Frontend + Render Backend)

### 1. Deploy Backend (`backend/`) on Render
Create a **Web Service** from `Pranav1405ML/MVP` (`main` branch):
- **Root Directory**: `backend`
- **Runtime**: `Python 3`
- **Build Command**: `pip install -r requirements.txt`
- **Start Command**: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- **Environment Variables**:
  - `AUTH_SECRET` = strong random secret
  - `DATABASE_URL` = Supabase PostgreSQL connection string (`postgresql://...?sslmode=require`) *(keeps accounts, memories, reminders, chats, and games persistent across Render restarts; omit locally to use SQLite)*
  - `SARVAM_API_KEY` = your Sarvam key *(optional for demo mode)*
  - `APP_BASE_URL` = `https://your-vercel-app.vercel.app`
  - `EMAIL_WEBHOOK_URL` + `EMAIL_WEBHOOK_SECRET` = Google Apps Script Web App URL + optional shared secret *(sends free via Gmail over HTTPS port 443 on Render free tier)*
  - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` *(optional Gmail App Password for local dev)*
- **Prevent Render Free-Tier Sleep**: Point a free external monitor (such as `cron-job.org` or `UptimeRobot`) to `GET https://your-render-service.onrender.com/api/health` every **10 minutes** (read-only health check, zero side effects).

### 2. Deploy Frontend (`frontend/`) on Vercel
Import `Pranav1405ML/MVP` (`main` branch) on Vercel:
- **Root Directory**: `frontend`
- **Framework Preset**: `Next.js` *(default build/install/output settings)*
- **Environment Variables**:
  - `NEXT_PUBLIC_API_URL` = `https://your-render-service.onrender.com` *(no trailing slash; automatically enables HTTPS + `wss://` WebSockets for calls and games)*
  - `BACKEND_URL` = `https://your-render-service.onrender.com` *(enables same-origin `/api/*` rewrites)*

---

## Running Checks & Tests

```powershell
# Backend test suite (17 tests)
cd backend
.\.venv\Scripts\python.exe -m pytest -v

# Frontend typecheck, lint, and production build
cd frontend
npx tsc --noEmit
npm run lint
npm run build
```
