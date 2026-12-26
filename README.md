# Call Family More — Resolution 06

A warm, multilingual, voice-first hackathon MVP that helps students, working adults, and elderly family members stay meaningfully connected across distances and Indian languages.

## Features Built

1. **Welcome & Onboarding (`/welcome`)**: Personalize your caller profile, choose your preferred language, toggle Accessible Senior Mode, or jump straight into the 2-minute demo flow.
2. **Family Dashboard (`/`)**: Friendly profile cards with custom SVG illustrations, preferred language badges, last interaction summary, upcoming call reminder banner, and prominent **Call Now** actions.
3. **Add & Edit Family Members (`/family/new`, `/family/[id]/edit`)**: Manage loved ones, preferred languages (`en-IN`, `hi-IN`, `ta-IN`, `te-IN`, `mr-IN`, `kn-IN`, `bn-IN`, `gu-IN`), interests, care notes, and check-in goals.
4. **Multilingual Voice Calling (`/call/[id]`)**:
   - Dual participant language selectors.
   - Live translated bilingual captions with honest `Demo Mode` vs `Live Sarvam AI` indicators.
   - WebRTC peer-to-peer audio + FastAPI WebSocket signaling (`/ws/call/{room_id}`) with a **Copy 2-Tab Call Link** button.
   - Microphone capture (`MediaRecorder` -> `/api/voice/stt`), text input fallback, and a **Play Demo Turn** stepper for reliable live demos.
   - Embedded **AI Conversation Assistant** drawer right inside the call.
   - Post-call **Mutual Consent Memory Prompt** before summarizing or saving anything.
5. **AI Family Conversation Assistant (`/assistant`)**: Interest-aware conversation starters, awkward-silence breakers, and gentle check-ins in both the caller's and family member's language.
6. **Smart Call Reminders (`/reminders`)**: One-time and recurring reminders (`daily`, `every_3_days`, `weekly`, `biweekly`, `monthly`) with warm messages, **+2 Days** reschedule, **Done**, **Dismiss**, and **Delete** controls.
7. **Consent-Based Family Memory Journal (`/memories`)**: Timeline of saved moments, filterable by family member, with strict server-side enforcement requiring both `caller_consent` and `callee_consent` before generating summaries or saving entries.
8. **Settings & Accessible Senior Mode (`/settings`)**: One-click Senior Mode (larger typography, extra-large hit targets, simplified navigation, high contrast, and Read Aloud voice cues) plus integration transparency.

---

## Architecture & Stack

- **Frontend**: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS, Lucide Icons
- **Backend**: Python 3.11+, FastAPI, Uvicorn, Pydantic v2, SQLite (seeded automatically on first boot)
- **Voice AI (Server-Side)**: Sarvam AI REST integration (`saaras:v3` STT, `mayura:v1` Translation, `bulbul:v3` TTS)
- **Optional LLM**: Gemini (`gemini-2.0-flash`) for conversation starters & consented summaries
- **Real-Time Signaling**: FastAPI WebSocket room manager + browser WebRTC `RTCPeerConnection`

---

## Setup Instructions

### 1. Environment Variables

Copy `.env.example` to `.env` in the repository root:

```bash
cp .env.example .env
```

All API keys are optional. Leave `SARVAM_API_KEY` and `GEMINI_API_KEY` blank to run in **Demo Mode**.

### 2. Run the Backend (FastAPI)

```powershell
cd backend
# If .venv does not exist yet:
uv venv .venv
uv pip install --python .\.venv\Scripts\python.exe -r requirements.txt

# Start FastAPI on port 8000
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

### 3. Run the Frontend (Next.js)

In a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### One-Command Launch (Windows PowerShell)

```powershell
.\start.ps1
```

---

## Live Integrations vs. Demo Mode Transparency

| Capability | When Live Keys Are Configured | When Keys Are Omitted (Demo Mode) |
|---|---|---|
| **Speech-to-Text** | Calls Sarvam AI `/speech-to-text` (`saaras:v3`) on server | Captures mic audio locally and returns a clearly labeled simulated sample transcript |
| **Translation** | Calls Sarvam AI `/translate` (`mayura:v1`) across Indian languages | Uses realistic curated bilingual pairs + clearly labeled `[Demo ... Translation]` fallback |
| **Text-to-Speech** | Calls Sarvam AI `/text-to-speech` (`bulbul:v3`) and plays returned audio | Uses browser Web Speech API (`speechSynthesis`) as a clearly labeled Demo fallback |
| **AI Assistant & Memory Summary** | Calls Gemini (`gemini-2.0-flash`) when `GEMINI_API_KEY` is set | Generates warm interest-aware templates locally (`mode: "demo"`) |
| **WebRTC & Persistence** | Always live via local FastAPI WebSocket signaling + SQLite database | Same live WebRTC signaling & SQLite database |

Every response from the backend carries `mode: "live" | "demo"` and the UI displays an unmistakable **Demo Mode (Simulated)** or **Live Sarvam AI** badge so simulated interactions are never presented as live API calls.

---

## 2-Minute Hackathon Presentation Flow

1. **0:00 – 0:25 | Dashboard & Warm Reminder**: Open `/` as **Aarav (Bengaluru)**. Point out the warm cream/coral UI, sample Indian family profiles, and the reminder nudge: *"It's been 4 days since you spoke with Maa. Ask how her terrace jasmine plants are blooming!"*
2. **0:25 – 0:55 | Bilingual Voice Call**: Click **Demo: Call Maa (Sunita)**. Show Aarav (`English`) ↔ Maa (`Hindi`) language selectors and live WebRTC room status. Click **Play Demo Turn 1/4** and **2/4** (or speak into the mic) to show English ↔ Hindi translated captions + voice playback.
3. **0:55 – 1:25 | AI Conversation Assistant**: In the right panel, switch to **Silence Helper** or **Starters**, showing a prompt tailored to Maa's saved interest (*Terrace gardening*) in both English and Hindi. Click **Say This** to send it straight into the call.
4. **1:25 – 1:45 | Consent-First Memory Journal**: Click **End Call**. Show the **Save a Family Memory?** dialog requiring explicit consent checkboxes from **both** Aarav and Maa before generating a short summary. Save it and view it on `/memories`.
5. **1:45 – 2:00 | Accessible Senior Mode**: Toggle **Senior Mode** in the top bar (or visit `/settings`) to show enlarged buttons, high-contrast navy-on-cream styling, simplified navigation, and **Read Aloud** accessibility for elderly parents.
