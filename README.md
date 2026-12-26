# Famili — Multilingual Voice-First Family Connection Platform

Famili helps families separated by distance, busy schedules, and language barriers stay genuinely connected—supporting **real person-to-person calling** with **Sarvam AI live translation**, **shared family memories**, and a **smart family calendar**.

---

## Core Features

### 1. Multi-User Accounts (Email + Phone Auth)
- Register and sign in using **both Email and Phone Number** plus password (`POST /api/auth/register`, `POST /api/auth/login`).
- Strict per-user data isolation in SQLite (`users`, `family_members`, `reminders`, `memories`, `family_events`, `voice_postcards`, `call_sessions`, `call_turns`).
- Zero fake or seeded placeholder data—every account starts clean with your real family circle.

### 2. Real User-to-User Voice Calling & Live Translation (`/call/[id]`, `/call/live/[callId]`)
- **Incoming Call Pop-Ups**: Calling a family member matches their registered Famili account (by email, phone number, or unique exact name) and rings their screen in real time with **Accept / Decline**.
- **Directional Sarvam AI Translation**:
  - **You speak your language** → Sarvam STT (`saaras:v3`) + Translation (`mayura:v1`) + TTS (`bulbul:v3`) delivers translated audio & captions **only to the receiver** (never echoed back to the speaker).
  - Supports **Hindi, English, Tamil, Telugu, Marathi, Kannada, Bengali, and Gujarati**.
- **Live Media & Document Sharing in Call Chat**:
  - Share **images, videos, audio clips, and documents** (`.pdf`, `.doc`, `.docx`, `.xls`, `.xlsx`, `.txt`, `.csv`) inline during an active call (`POST /api/calls/{id}/attachments`).
  - Tap **Add to Memories** directly on any shared file mid-call, or keep all shared files pre-loaded in the post-call consent modal.
- **Memory-to-Call Loop**: Surfaces your latest consented memory with that person right above live captions (`"Last memory: ..."` + 1-tap **Ask About This**).

### 3. Shared Two-Way Family Memory Journal (`/memories`)
- **Mutual Consent Required**: Memories and summaries are saved only when **both participants** explicitly consent.
- **Shared Two-Way Vault**: Consented memories automatically appear in both the creator's and matched family member's Memory Journals; either side can add photos/videos/audio/documents, react (`❤️`, `🙏`, `😊`), or revoke/delete the entry.
- **Structured Memory Types**:
  - **Story / Blessing** (with key takeaway)
  - **Family Recipe** (auto-extracted ingredients & steps)
  - **Care & Health Note** (action items & follow-ups)
  - **Moment** (general memory + media)
- **Senior "Listen to Memory Book" Mode**: Big **Play Story** button on every card that plays attached audio clips or reads the memory aloud in the user's preferred language via Sarvam `bulbul:v3` TTS.

### 4. Visual Monthly Family Calendar, Auto-Resetting Reminders & Voice Postcards (`/reminders`)
- **Monthly Calendar View**: Shows scheduled calls, completed real calls, custom family events (`birthday`, `anniversary`, `checkup`, `custom`), and opt-in **Indian Festival** nudges (2 days ahead).
- **Smart Auto-Resetting Reminders**: Completing a real call automatically shifts recurring reminders (`daily`, `every_3_days`, `weekly`, `biweekly`, `monthly`) forward from today—preventing nagging right after you just spoke.
- **Busy-Day Rescue (10s Voice Postcards)**: Instead of dismissing a reminder on a busy day, send a 10-second recorded or typed quick note—translated & spoken in your loved one's language on their dashboard while snoozing the reminder `+1 day`.

### 5. AI Family Conversation Assistant (`/assistant` & In-Call Sidebar)
- Generates personalized conversation starters, silence breakers, and gentle check-ins using **Sarvam Chat (`sarvam-105b-conversations`)**, **Gemini (`gemini-2.0-flash`)**, or local fallback templates, with Sarvam `bulbul:v3` **Listen** playback.

### 6. Accessible Senior Mode & Mobile Hotspot Support (`/settings`)
- One-click **Senior Mode** enlarges typography and hit targets, increases contrast, simplifies navigation, and highlights **Read Aloud / Play Story** controls.
- **Automatic Mobile Hotspot Link**: Starting the backend automatically detects your active Wi-Fi/hotspot IPv4 address, prints the Mobile URL (`http://<LAN_IP>:3000`), and configures CORS + Next.js `allowedDevOrigins` + `/api/*` proxying automatically.

---

## Tech Stack

- **Frontend**: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS, Lucide Icons
- **Backend**: Python 3.11+, FastAPI, Uvicorn, Pydantic v2, SQLite
- **Voice & AI (Server-Side)**:
  - Sarvam AI (`saaras:v3` STT, `mayura:v1` Translate, `bulbul:v3` TTS, `sarvam-105b-conversations` Chat)
  - Optional Gemini (`gemini-2.0-flash`)
- **Honest Demo Fallback**: When external API keys are absent, responses explicitly return `mode: "demo"` with browser SpeechSynthesis fallback.

---

## Setup & Running Locally

### 1. Environment Variables
Copy `.env.example` to `.env` in the repository root and set `SARVAM_API_KEY` (and optional `AUTH_SECRET` / `GEMINI_API_KEY`):

```bash
cp .env.example .env
```

### 2. Start Backend (FastAPI)

```powershell
cd backend
uv venv .venv
uv pip install --python .\.venv\Scripts\python.exe -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

On startup, the backend prints both your **Laptop URL** (`http://localhost:3000`) and detected **Mobile URL** (`http://<LAN_IP>:3000`).

### 3. Start Frontend (Next.js)

```powershell
cd frontend
npm install
npm run dev -- -H 0.0.0.0
```

Or launch both together on Windows:

```powershell
.\start.ps1
```

---

## Running Checks & Tests

```powershell
# Backend tests (10 integration & unit tests)
cd backend
.\.venv\Scripts\python.exe -m pytest -v

# Frontend typecheck, lint, and production build
cd frontend
npx tsc --noEmit
npm run lint
npm run build
```
