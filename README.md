# Famili — Multilingual Voice-First Family Connection Platform

**Famili** helps families separated by distance, busy schedules, and language barriers stay connected with real person-to-person calling, real-time multilingual voice translation, seamless original-voice switching, shared family memories, automatic check-in nudges, and free Gmail email alerts.

---

## What We Built

### 1. Multi-User Accounts & Family Circle (`/login`, `/welcome`, `/family/new`)
- **Email + Phone Authentication**: Register and sign in with **Email + Phone Number + Password** (`POST /api/auth/register`, `POST /api/auth/login`).
- **Clean Multi-User Isolation**: Zero fake/placeholder seed profiles—every account starts empty and builds its own family circle in SQLite.
- **Account Matching**: Family member cards automatically match registered Famili users by email, phone number, or exact name so you can ring real people directly.

### 2. Real-Time 2-Person Calling (`/call/[id]`, `/call/live/[callId]`)
- **Live Incoming Call Pop-Ups**: Calling a registered family member rings their screen in real time with **Accept / Decline** (plus an optional incoming-call email alert).
- **Continuous Mic Capture & Mute / Unmute**: Once connected, microphone capture starts automatically with voice-activity detection, audio-level feedback, speaker-echo suppression, and one-tap **Mute / Unmute**.
- **Switch Anytime Between Original Voice & Translated Voice**:
  - **Translated Voice (AI)**: Speaks and displays translated captions + audio using Sarvam AI (`saaras:v3` STT → `mayura:v1` Translate → `bulbul:v3` TTS) across **English, Hindi, Tamil, Telugu, Marathi, Kannada, Bengali, and Gujarati**.
  - **Original Voice (No Filter)**: Streams continuous unfiltered live voice like a normal phone call—using direct **WebRTC P2P** (`/ws/call/{room_id}`) with an automatic **HTTP PCM audio relay** (`/api/calls/{id}/audio`) fallback so it still works across restrictive Wi-Fi/hotspot firewalls.
  - **Listener-Driven Translation**: Your voice is only transcribed and translated when your partner has **Translated Voice (AI)** selected. When they switch to **Original Voice**, translation pauses automatically.
- **In-Call File Sharing & Memories**: Share photos, videos, audio clips, and documents (`.pdf`, `.doc`, `.docx`, `.xls`, `.xlsx`, `.txt`, `.csv`) directly inside the call chat (`POST /api/calls/{id}/attachments`) and tap **Add to Memories** mid-call or post-call.
- **Memory-to-Call Loop & AI Prompts**: Surfaces your latest memory with that person (`Last memory` + **Ask About This**) alongside AI conversation starters, silence breakers, and gentle check-in prompts.

### 3. Shared Two-Way Family Memory Journal (`/memories`)
- **Mutual Consent Required**: Call memories and AI summaries are saved only when **both participants** explicitly consent.
- **Synced Two-Way Vault**: Saved memories appear in both users' Memory Journals; either person can attach media, react (`❤️`, `🙏`, `😊`), or delete the entry.
- **Structured Memory Types**: Organize moments as **Story / Blessing**, **Family Recipe**, **Care & Health Note**, or **Moment**.
- **Senior "Listen to Memory Book" Mode**: Prominent **Play Story** button on every card plays attached voice notes or reads the memory aloud in the user's preferred language via Sarvam `bulbul:v3`.

### 4. Smart Family Calendar, Auto Check-Ins & Voice Postcards (`/reminders`)
- **Automatic Family-Wide Check-In Reminders**: Checks **every** added family member against their check-in frequency (default 3–4 days since last contact), automatically creates overdue check-in reminders when you visit the Dashboard/Calendar/Reminders, and runs a periodic background sweep every hour.
- **Check-In Digest Emails**: Sends a single email digest listing all overdue family members (with a 24-hour cooldown per member, plus a manual **Check All Family & Email Due** trigger on `/reminders`).
- **Auto-Resetting Recurring Reminders**: Finishing a real call automatically pushes recurring reminders forward from today so you aren't nagged right after catching up.
- **Visual Monthly Calendar**: Displays upcoming scheduled calls, completed real calls, custom family events (`birthday`, `anniversary`, `checkup`, `custom`), and opt-in **Indian Festival** reminders (2 days ahead).
- **10-Second Voice Postcards**: On busy days, record or type a quick translated audio postcard instead of dismissing a reminder—delivered to their dashboard while snoozing the reminder `+1 day`.

### 5. Free Gmail Email Notifications & Senior Accessibility (`/settings`)
- **Free SMTP Delivery**: Supports Gmail App Passwords (`smtp.gmail.com` on port `465` SSL or `587` STARTTLS) for welcome emails, incoming call alerts, voice postcards, shared memories, manual reminder emails, and overdue check-in digests—with a **Send Test Email** button in Settings.
- **Senior Mode & High Contrast**: Enlarges typography and touch targets, increases contrast, simplifies navigation, and keeps voice controls prominent.
- **Auto Hotspot Detection**: Backend startup prints both your **Laptop URL** (`http://localhost:3000`) and detected **Mobile URL** (`http://<LAN_IP>:3000`) and automatically allows that LAN origin in CORS and Next.js.

---

## How to Use Famili

### Quick 2-Minute Two-Person Demo Flow
1. **Create two accounts** (for example, on your laptop and a second browser window or phone):
   - Open `/login` → **Create Account** with **Name, Email, Phone Number, Password**, and preferred language (e.g., Pratik in **English**, Preeti/Mom in **Hindi**).
2. **Add each other under Family** (`/family/new`):
   - Enter their **Name**, **Relationship**, **Language**, matching **Email / Phone Number**, and check-in cadence (e.g., **Every 3 days**).
3. **Start a call**:
   - Click **Call Now** on their profile card. The second account receives a live **Incoming Call** popup (and an email if SMTP is configured) → click **Accept**.
4. **Talk live & toggle voice modes**:
   - Speak naturally right after connecting—your voice captures continuously, and **Mute / Unmute** pauses or resumes your mic anytime.
   - Use **Translated Voice (AI)** to hear Sarvam AI's translated audio & live captions in your language, or switch to **Original Voice (No Filter)** to hear each other's continuous unfiltered voice directly.
   - Use **Attach** to share an image, video, or PDF in call chat and click **Add to Memories** if you'd like to keep it.
5. **Save a consented memory & check reminders**:
   - End the call → check both consent boxes to save the conversation/media to the **Shared Memory Journal** (`/memories`), where both accounts can view or play it with **Play Story**.
   - Open `/reminders` to switch between **Calendar** and **List** views, send a **Voice Postcard**, or click **Check All Family & Email Due** to trigger overdue check-in reminders across all added family members.

---

## Setup & Running Locally

### 1. Configure Environment Variables
Copy `.env.example` to `.env` in the repository root:

```powershell
Copy-Item .env.example .env
```

Key variables in `.env`:
- `SARVAM_API_KEY`: Enables live Sarvam AI STT (`saaras:v3`), Translate (`mayura:v1`), TTS (`bulbul:v3`), and Chat (`sarvam-105b-conversations`). When omitted, endpoints transparently report `mode: "demo"` and use browser `speechSynthesis` fallback.
- `GEMINI_API_KEY` *(optional)*: Fallback LLM if preferred over Sarvam Chat for assistant prompts/summaries.
- `SMTP_HOST` (or `SMTP_SERVER`), `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` *(optional)*: Enable free email delivery via your own Gmail account using a Google **App Password** (Port `465` for SSL or `587` for STARTTLS).

### 2. Start Backend (FastAPI)

```powershell
cd backend
uv venv .venv
uv pip install --python .\.venv\Scripts\python.exe -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

### 3. Start Frontend (Next.js)

```powershell
cd frontend
npm install
npm run dev -- -H 0.0.0.0
```

Or start both together on Windows using:

```powershell
.\start.ps1
```

> **Note on Mobile Hotspot & Browser Mic Access:** Modern browsers only enable microphone capture (`navigator.mediaDevices.getUserMedia`) on `localhost` or `HTTPS`. When testing from a phone over a plain HTTP LAN IP (`http://<LAN_IP>:3000`), receiving audio (Original & Translated Voice), text messaging, and file sharing all work out of the box; enabling phone mic capture requires HTTPS or Chrome's insecure-origin flag for your LAN IP.

---

## Running Checks & Tests

```powershell
# Backend test suite (13 tests)
cd backend
.\.venv\Scripts\python.exe -m pytest -v

# Frontend typecheck, lint, and production build
cd frontend
npx tsc --noEmit
npm run lint
npm run build
```
