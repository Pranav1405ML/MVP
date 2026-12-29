from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import get_settings
from app.database import (
    build_schema_sql,
    init_db,
    translate_qmarks_to_postgres,
)
from app.main import create_app


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "test_cfm.db"
    monkeypatch.setenv("DATABASE_PATH", str(db_file))
    monkeypatch.setenv("DATABASE_URL", "")
    monkeypatch.setenv("SARVAM_API_KEY", "")
    monkeypatch.setenv("GEMINI_API_KEY", "")
    monkeypatch.setenv("OPENAI_API_KEY", "")
    monkeypatch.setenv("EMAIL_WEBHOOK_URL", "")
    monkeypatch.setenv("EMAIL_WEBHOOK_SECRET", "")
    monkeypatch.setenv("SMTP_USER", "")
    monkeypatch.setenv("SMTP_PASSWORD", "")
    monkeypatch.setenv("AUTH_SECRET", "test-secret-key")
    get_settings.cache_clear()
    init_db(str(db_file))
    app = create_app()
    with TestClient(app) as c:
        yield c
    get_settings.cache_clear()


def _register_user(
    client: TestClient,
    name: str,
    email: str,
    phone: str,
    password: str = "secret123",
) -> dict:
    res = client.post(
        "/api/auth/register",
        json={
            "name": name,
            "email": email,
            "phone": phone,
            "password": password,
            "city": "Bengaluru",
            "preferred_language": "en-IN",
        },
    )
    assert res.status_code == 201
    return res.json()


def test_health_and_unauthenticated_protection(client: TestClient):
    res = client.get("/api/health")
    assert res.status_code == 200
    assert client.get("/api/family").status_code == 401


def test_register_and_login_requires_both_email_and_phone(client: TestClient):
    reg = _register_user(client, "Pratik", "pratik@example.com", "+91 98765 43210")
    assert reg["user"]["email"] == "pratik@example.com"
    assert reg["user"]["phone"] == "919876543210"

    # Duplicate email or phone rejected
    dup = client.post(
        "/api/auth/register",
        json={
            "name": "Other",
            "email": "pratik@example.com",
            "phone": "9999988888",
            "password": "secret123",
        },
    )
    assert dup.status_code == 409

    # Wrong phone with right email + password must fail
    bad_login = client.post(
        "/api/auth/login",
        json={
            "email": "pratik@example.com",
            "phone": "9999988888",
            "password": "secret123",
        },
    )
    assert bad_login.status_code == 401

    # Both matching email + phone + password succeeds
    good_login = client.post(
        "/api/auth/login",
        json={
            "email": "pratik@example.com",
            "phone": "919876543210",
            "password": "secret123",
        },
    )
    assert good_login.status_code == 200
    assert "access_token" in good_login.json()


def test_no_fake_seed_data_and_multiuser_isolation(client: TestClient):
    user_a = _register_user(client, "User A", "a@example.com", "9811111111")
    user_b = _register_user(client, "User B", "b@example.com", "9822222222")
    headers_a = {"Authorization": f"Bearer {user_a['access_token']}"}
    headers_b = {"Authorization": f"Bearer {user_b['access_token']}"}

    # New accounts start completely empty (no fake seeded data)
    assert client.get("/api/family", headers=headers_a).json() == []
    assert client.get("/api/reminders", headers=headers_a).json() == []
    assert client.get("/api/memories", headers=headers_a).json() == []

    created = client.post(
        "/api/family",
        headers=headers_a,
        json={
            "name": "Mom",
            "relationship": "Mother",
            "preferred_language": "hi-IN",
            "location": "Delhi",
            "interests": ["Gardening"],
        },
    )
    assert created.status_code == 201
    member_id = created.json()["id"]

    # User B cannot see or mutate User A's family member
    assert client.get("/api/family", headers=headers_b).json() == []
    assert client.get(f"/api/family/{member_id}", headers=headers_b).status_code == 404
    assert client.delete(f"/api/family/{member_id}", headers=headers_b).status_code == 404


def test_reminders_and_consent_memory_per_user(client: TestClient):
    user = _register_user(client, "Riya", "riya@example.com", "9833333333")
    headers = {"Authorization": f"Bearer {user['access_token']}"}

    member = client.post(
        "/api/family",
        headers=headers,
        json={
            "name": "Nani",
            "relationship": "Grandmother",
            "preferred_language": "ta-IN",
            "interests": ["Coffee"],
        },
    ).json()

    rem = client.post(
        "/api/reminders",
        headers=headers,
        json={
            "member_id": member["id"],
            "title": "Evening check-in",
            "scheduled_for": "2026-12-26T18:00:00+00:00",
            "cadence": "weekly",
        },
    )
    assert rem.status_code == 201
    rem_id = rem.json()["id"]
    assert client.post(f"/api/reminders/{rem_id}/reschedule", headers=headers, json={"days_offset": 2}).status_code == 200
    assert client.post(f"/api/reminders/{rem_id}/complete", headers=headers).json()["status"] == "upcoming"

    denied = client.post(
        "/api/memories",
        headers=headers,
        json={
            "member_id": member["id"],
            "title": "Denied note",
            "notes": "No consent",
            "caller_consent": True,
            "callee_consent": False,
            "generate_ai_summary": True,
        },
    )
    assert denied.status_code == 400

    allowed = client.post(
        "/api/memories",
        headers=headers,
        json={
            "member_id": member["id"],
            "title": "Sunday call",
            "notes": "Talked about filter coffee.",
            "caller_consent": True,
            "callee_consent": True,
            "generate_ai_summary": True,
        },
    )
    assert allowed.status_code == 201
    assert allowed.json()["ai_summary"] is not None


def test_voice_turn_and_websocket(client: TestClient):
    user = _register_user(client, "Kabir", "kabir@example.com", "9844444444")
    headers = {"Authorization": f"Bearer {user['access_token']}"}

    turn = client.post(
        "/api/voice/turn",
        headers=headers,
        json={
            "speaker_role": "caller",
            "speaker_name": "Kabir",
            "text": "Hello!",
            "source_language": "en-IN",
            "target_language": "hi-IN",
            "include_tts": True,
        },
    )
    assert turn.status_code == 200
    assert turn.json()["original_text"] == "Hello!"

    with client.websocket_connect("/ws/call/room-1") as ws1:
        assert ws1.receive_json()["type"] == "room-ready"
        with client.websocket_connect("/ws/call/room-1") as ws2:
            assert ws1.receive_json()["type"] == "peer-joined"
            assert ws2.receive_json()["peer_count"] == 2
            ws1.send_json({"type": "caption", "text": "Hi"})
            assert ws2.receive_json()["text"] == "Hi"


def test_user_to_user_ringing_accept_and_directional_turns(client: TestClient):
    pratik = _register_user(client, "Pratik", "pratik@example.com", "9811111111")
    preeti = _register_user(client, "Preeti", "preeti@example.com", "+91 98222 22222")
    h_pratik = {"Authorization": f"Bearer {pratik['access_token']}"}
    h_preeti = {"Authorization": f"Bearer {preeti['access_token']}"}

    # Pratik adds Preeti using her 10-digit phone number
    mem = client.post(
        "/api/family",
        headers=h_pratik,
        json={
            "name": "Preeti",
            "relationship": "Sister",
            "preferred_language": "hi-IN",
            "phone_hint": "9822222222",
        },
    ).json()

    # Pratik calls Preeti
    started = client.post(
        "/api/calls/start",
        headers=h_pratik,
        json={"member_id": mem["id"]},
    )
    assert started.status_code == 201
    call_data = started.json()
    assert call_data["callee_registered"] is True
    assert call_data["callee_user_id"] == preeti["user"]["id"]
    assert call_data["status"] == "ringing"

    # Preeti sees incoming call popup
    inc = client.get("/api/calls/incoming", headers=h_preeti)
    assert inc.status_code == 200
    assert inc.json()["id"] == call_data["id"]

    # Preeti accepts
    acc = client.post(f"/api/calls/{call_data['id']}/accept", headers=h_preeti)
    assert acc.status_code == 200
    assert acc.json()["status"] == "accepted"

    # No longer ringing in incoming list
    assert client.get("/api/calls/incoming", headers=h_preeti).json() is None

    # Pratik sends a message -> translated for Preeti
    t1 = client.post(
        f"/api/calls/{call_data['id']}/turn",
        headers=h_pratik,
        json={"text": "Did you reach home?"},
    )
    assert t1.status_code == 201
    assert t1.json()["sender_user_id"] == pratik["user"]["id"]

    # Preeti syncs and sees Pratik's turn, then replies
    sync = client.get(f"/api/calls/{call_data['id']}/sync?after_seq=0", headers=h_preeti).json()
    assert len(sync["turns"]) == 1
    last_seq = sync["turns"][0]["seq"]

    t2 = client.post(
        f"/api/calls/{call_data['id']}/turn",
        headers=h_preeti,
        json={"text": "हाँ भैया, मैं घर पहुँच गई।"},
    )
    assert t2.status_code == 201

    sync2 = client.get(
        f"/api/calls/{call_data['id']}/sync?after_seq={last_seq}", headers=h_pratik
    ).json()
    assert len(sync2["turns"]) == 1
    assert sync2["turns"][0]["sender_user_id"] == preeti["user"]["id"]

    # Either user can end the call
    ended = client.post(f"/api/calls/{call_data['id']}/end", headers=h_preeti)
    assert ended.status_code == 200
    assert ended.json()["status"] == "ended"


def test_memory_media_upload_serve_and_delete(client: TestClient):
    user = _register_user(client, "Ananya", "ananya@example.com", "9855555555")
    headers = {"Authorization": f"Bearer {user['access_token']}"}

    member = client.post(
        "/api/family",
        headers=headers,
        json={
            "name": "Dadi",
            "relationship": "Grandmother",
            "preferred_language": "hi-IN",
            "interests": ["Cooking"],
        },
    ).json()

    # Reject unsupported file type
    bad = client.post(
        "/api/memories/media",
        headers=headers,
        files=[("files", ("program.exe", b"MZ", "application/x-msdownload"))],
    )
    assert bad.status_code == 400

    # Upload a tiny PNG image
    png_bytes = (
        b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
        b"\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc\xf8\x0f\x00"
        b"\x00\x01\x01\x00\x05\x18\xd8N\x00\x00\x00\x00IEND\xaeB`\x82"
    )
    up = client.post(
        "/api/memories/media",
        headers=headers,
        files=[("files", ("family.png", png_bytes, "image/png"))],
    )
    assert up.status_code == 201
    media = up.json()
    assert len(media) == 1
    assert media[0]["media_type"] == "image"

    # File is served back
    fetched = client.get(media[0]["url"])
    assert fetched.status_code == 200
    assert fetched.content == png_bytes

    # Attach to a consented memory
    mem = client.post(
        "/api/memories",
        headers=headers,
        json={
            "member_id": member["id"],
            "title": "Diwali dinner",
            "notes": "Took a photo together.",
            "caller_consent": True,
            "callee_consent": True,
            "media": media,
        },
    )
    assert mem.status_code == 201
    assert len(mem.json()["media"]) == 1

    # Deleting the memory removes the uploaded file too
    deleted = client.delete(f"/api/memories/{mem.json()['id']}", headers=headers)
    assert deleted.status_code == 200
    assert client.get(media[0]["url"]).status_code == 404


def test_shared_vault_structured_types_latest_and_listen(client: TestClient):
    pratik = _register_user(client, "Pratik", "pratik2@example.com", "9811111112")
    preeti = _register_user(client, "Preeti", "preeti2@example.com", "9822222223")
    h_pratik = {"Authorization": f"Bearer {pratik['access_token']}"}
    h_preeti = {"Authorization": f"Bearer {preeti['access_token']}"}

    mem_card = client.post(
        "/api/family",
        headers=h_pratik,
        json={
            "name": "Preeti",
            "relationship": "Sister",
            "preferred_language": "hi-IN",
            "phone_hint": "9822222223",
        },
    ).json()

    created = client.post(
        "/api/memories",
        headers=h_pratik,
        json={
            "member_id": mem_card["id"],
            "title": "Maa's Gajar Halwa Recipe",
            "notes": "2 cups grated carrots\n1 spoon ghee\nSlow roast carrots in ghee before adding milk.",
            "memory_type": "recipe",
            "caller_consent": True,
            "callee_consent": True,
            "generate_ai_summary": True,
        },
    )
    assert created.status_code == 201
    entry = created.json()
    assert entry["memory_type"] == "recipe"
    assert entry["shared_user_id"] == preeti["user"]["id"]
    assert "ingredients" in entry["structured_data"]

    # Shared memory appears in Preeti's Memory Journal too
    preeti_list = client.get("/api/memories", headers=h_preeti).json()
    assert len(preeti_list) == 1
    assert preeti_list[0]["id"] == entry["id"]

    # Latest memory loop returns it for Pratik
    latest = client.get(
        f"/api/memories/latest?member_id={mem_card['id']}", headers=h_pratik
    ).json()
    assert latest["latest"]["id"] == entry["id"]

    # Preeti can react and listen
    reacted = client.post(
        f"/api/memories/{entry['id']}/react",
        headers=h_preeti,
        json={"emoji": "❤️"},
    )
    assert reacted.status_code == 200
    assert len(reacted.json()["reactions"]) == 1

    listen = client.post(f"/api/memories/{entry['id']}/listen", headers=h_preeti)
    assert listen.status_code == 200
    assert listen.json()["language"] == "en-IN"

    # Either participant can revoke/delete the shared memory
    assert client.delete(f"/api/memories/{entry['id']}", headers=h_preeti).status_code == 200
    assert client.get("/api/memories", headers=h_pratik).json() == []


def test_calendar_events_auto_reset_and_voice_postcards(client: TestClient):
    pratik = _register_user(client, "Pratik", "pratik3@example.com", "9811111113")
    preeti = _register_user(client, "Preeti", "preeti3@example.com", "9822222224")
    h_pratik = {"Authorization": f"Bearer {pratik['access_token']}"}
    h_preeti = {"Authorization": f"Bearer {preeti['access_token']}"}

    mem_card = client.post(
        "/api/family",
        headers=h_pratik,
        json={
            "name": "Preeti",
            "relationship": "Sister",
            "preferred_language": "hi-IN",
            "phone_hint": "9822222224",
        },
    ).json()

    # Create a recurring reminder due right now
    rem = client.post(
        "/api/reminders",
        headers=h_pratik,
        json={
            "member_id": mem_card["id"],
            "title": "Check in with Preeti",
            "scheduled_for": "2026-12-26T10:00:00+00:00",
            "cadence": "every_3_days",
        },
    ).json()

    # Send a Busy-Day Voice Postcard instead of dismissing -> snoozes reminder + delivers to Preeti
    pcd = client.post(
        "/api/postcards",
        headers=h_pratik,
        json={
            "member_id": mem_card["id"],
            "reminder_id": rem["id"],
            "text": "Stuck in lab, calling tomorrow!",
        },
    )
    assert pcd.status_code == 201
    assert pcd.json()["recipient_user_id"] == preeti["user"]["id"]

    preeti_cards = client.get("/api/postcards", headers=h_preeti).json()
    assert len(preeti_cards) == 1
    assert preeti_cards[0]["is_read"] is False
    assert (
        client.post(
            f"/api/postcards/{preeti_cards[0]['id']}/read", headers=h_preeti
        ).json()["is_read"]
        is True
    )

    # Create a family event & complete a real call -> auto-resets recurring reminder
    evt = client.post(
        "/api/reminders/events",
        headers=h_pratik,
        json={
            "member_id": mem_card["id"],
            "title": "Preeti Birthday",
            "event_date": "2026-12-27",
            "event_type": "birthday",
        },
    )
    assert evt.status_code == 201

    call = client.post(
        "/api/calls/start", headers=h_pratik, json={"member_id": mem_card["id"]}
    ).json()
    client.post(f"/api/calls/{call['id']}/accept", headers=h_preeti)
    client.post(f"/api/calls/{call['id']}/end", headers=h_pratik)

    # Verify calendar aggregates reminder, completed call, birthday event, and Christmas festival
    cal = client.get("/api/reminders/calendar?month=2026-12", headers=h_pratik).json()
    kinds = {item["kind"] for item in cal["items"]}
    assert "completed_call" in kinds
    assert "event" in kinds
    assert "festival" in kinds


def test_call_chat_document_and_image_attachments_saved_to_memories(client: TestClient):
    pratik = _register_user(client, "Pratik", "pratik4@example.com", "9811111114")
    preeti = _register_user(client, "Preeti", "preeti4@example.com", "9822222225")
    h_pratik = {"Authorization": f"Bearer {pratik['access_token']}"}
    h_preeti = {"Authorization": f"Bearer {preeti['access_token']}"}

    mem_card = client.post(
        "/api/family",
        headers=h_pratik,
        json={
            "name": "Preeti",
            "relationship": "Sister",
            "preferred_language": "hi-IN",
            "phone_hint": "9822222225",
        },
    ).json()

    call = client.post(
        "/api/calls/start", headers=h_pratik, json={"member_id": mem_card["id"]}
    ).json()
    client.post(f"/api/calls/{call['id']}/accept", headers=h_preeti)

    # Upload a PDF document during the active call
    up = client.post(
        f"/api/calls/{call['id']}/attachments",
        headers=h_pratik,
        files=[("files", ("prescription.pdf", b"%PDF-1.4 sample", "application/pdf"))],
    )
    assert up.status_code == 201
    attachments = up.json()
    assert attachments[0]["media_type"] == "document"

    # Send attachment-only turn (no text needed)
    turn = client.post(
        f"/api/calls/{call['id']}/turn",
        headers=h_pratik,
        json={"text": "", "attachments": attachments},
    )
    assert turn.status_code == 201
    assert len(turn.json()["attachments"]) == 1

    # Preeti receives the document in call sync
    sync = client.get(
        f"/api/calls/{call['id']}/sync?after_seq=0", headers=h_preeti
    ).json()
    assert len(sync["turns"]) == 1
    assert sync["turns"][0]["attachments"][0]["filename"] == "prescription.pdf"

    # Save the shared document directly into Memories -> visible to both users
    saved_mem = client.post(
        "/api/memories",
        headers=h_pratik,
        json={
            "member_id": mem_card["id"],
            "title": "Doctor Prescription",
            "notes": "Shared during our call.",
            "memory_type": "care_note",
            "media": attachments,
            "caller_consent": True,
            "callee_consent": True,
        },
    )
    assert saved_mem.status_code == 201
    assert saved_mem.json()["media"][0]["media_type"] == "document"
    assert len(client.get("/api/memories", headers=h_preeti).json()) == 1


def test_smtp_email_honesty_and_mocked_delivery(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
):
    user = _register_user(client, "Pratik", "pratik5@example.com", "9811111115")
    headers = {"Authorization": f"Bearer {user['access_token']}"}

    # Without SMTP creds, test-email honestly reports unconfigured (never fakes sent=True)
    status_unconf = client.get("/api/system/status").json()
    assert status_unconf["email_live"] is False
    res_unconf = client.post("/api/settings/test-email", headers=headers).json()
    assert res_unconf["sent"] is False
    assert res_unconf["mode"] == "unconfigured"

    # Configure free SMTP creds & mock smtplib.SMTP to verify live send path
    sent_messages = []

    class FakeSMTP:
        def __init__(self, host, port, timeout=15):
            self.host = host
            self.port = port

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def ehlo(self):
            pass

        def starttls(self, context=None):
            pass

        def login(self, user_arg, password_arg):
            assert user_arg == "familyhost@gmail.com"
            assert password_arg == "app-pass-1234"

        def send_message(self, msg):
            sent_messages.append((msg["To"], msg["Subject"]))

    monkeypatch.setenv("SMTP_HOST", "smtp.gmail.com")
    monkeypatch.setenv("SMTP_PORT", "587")
    monkeypatch.setenv("SMTP_USER", "familyhost@gmail.com")
    monkeypatch.setenv("SMTP_PASSWORD", "app-pass-1234")
    get_settings.cache_clear()
    monkeypatch.setattr("app.services.email.smtplib.SMTP", FakeSMTP)

    assert client.get("/api/system/status").json()["email_live"] is True
    res_live = client.post("/api/settings/test-email", headers=headers).json()
    assert res_live["sent"] is True
    assert res_live["mode"] == "live"
    assert ("pratik5@example.com", "Famili — Test Email Confirmed") in sent_messages

    # Also test reminder email endpoint
    member = client.post(
        "/api/family",
        headers=headers,
        json={"name": "Maa", "relationship": "Mother", "preferred_language": "hi-IN"},
    ).json()
    rem = client.post(
        "/api/reminders",
        headers=headers,
        json={
            "member_id": member["id"],
            "title": "Evening tea call",
            "scheduled_for": "2026-12-28T17:00:00+00:00",
            "cadence": "weekly",
        },
    ).json()
    rem_email = client.post(f"/api/reminders/{rem['id']}/email", headers=headers).json()
    assert rem_email["sent"] is True
    assert any("Evening tea call" in subj for _, subj in sent_messages)


def test_auto_checkins_across_all_family_members_and_digest_email(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
):
    from datetime import datetime, timedelta, timezone

    user = _register_user(client, "Pratik", "pratik6@example.com", "9811111116")
    headers = {"Authorization": f"Bearer {user['access_token']}"}

    four_days_ago = (datetime.now(timezone.utc) - timedelta(days=4)).isoformat()
    five_days_ago = (datetime.now(timezone.utc) - timedelta(days=5)).isoformat()
    one_day_ago = (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()

    # Add 3 family members: 2 overdue (4d and 5d with goal 3d), 1 recent (1d)
    mom = client.post(
        "/api/family",
        headers=headers,
        json={
            "name": "Maa",
            "relationship": "Mother",
            "preferred_language": "hi-IN",
            "check_in_frequency_days": 3,
            "last_contact_at": four_days_ago,
        },
    ).json()
    dadi = client.post(
        "/api/family",
        headers=headers,
        json={
            "name": "Dadi",
            "relationship": "Grandmother",
            "preferred_language": "ta-IN",
            "check_in_frequency_days": 4,
            "last_contact_at": five_days_ago,
        },
    ).json()
    sis = client.post(
        "/api/family",
        headers=headers,
        json={
            "name": "Preeti",
            "relationship": "Sister",
            "preferred_language": "en-IN",
            "check_in_frequency_days": 3,
            "last_contact_at": one_day_ago,
        },
    ).json()

    assert mom["checkin_due"] is True
    assert dadi["checkin_due"] is True
    assert sis["checkin_due"] is False

    # Opening reminders auto-creates check-in reminders for ALL overdue members
    rems = client.get("/api/reminders", headers=headers).json()
    rem_member_ids = {r["member_id"] for r in rems}
    assert mom["id"] in rem_member_ids
    assert dadi["id"] in rem_member_ids
    assert sis["id"] not in rem_member_ids

    # Running check-ins emails a digest covering all overdue members
    sent_messages = []

    class FakeSMTP:
        def __init__(self, host, port, timeout=15):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def ehlo(self):
            pass

        def starttls(self, context=None):
            pass

        def login(self, u, p):
            pass

        def send_message(self, msg):
            sent_messages.append((msg["To"], msg["Subject"]))

    monkeypatch.setenv("SMTP_HOST", "smtp.gmail.com")
    monkeypatch.setenv("SMTP_PORT", "587")
    monkeypatch.setenv("SMTP_USER", "host@gmail.com")
    monkeypatch.setenv("SMTP_PASSWORD", "app-pass")
    get_settings.cache_clear()
    monkeypatch.setattr("app.services.email.smtplib.SMTP", FakeSMTP)

    run_res = client.post("/api/reminders/check-ins/run", headers=headers).json()
    assert run_res["checked_members"] == 3
    assert len(run_res["due_members"]) == 2
    assert run_res["email_result"]["sent"] is True
    assert any("2 family members" in subj for _, subj in sent_messages)


def test_raw_audio_relay_for_original_voice(client: TestClient):
    pratik = _register_user(client, "Pratik", "pratik_audio@example.com", "9811111191")
    preeti = _register_user(client, "Preeti", "preeti_audio@example.com", "9822222291")
    h_pratik = {"Authorization": f"Bearer {pratik['access_token']}"}
    h_preeti = {"Authorization": f"Bearer {preeti['access_token']}"}

    mem_card = client.post(
        "/api/family",
        headers=h_pratik,
        json={
            "name": "Preeti",
            "relationship": "Sister",
            "preferred_language": "hi-IN",
            "phone_hint": "9822222291",
        },
    ).json()

    call = client.post(
        "/api/calls/start", headers=h_pratik, json={"member_id": mem_card["id"]}
    ).json()
    client.post(f"/api/calls/{call['id']}/accept", headers=h_preeti)

    push_1 = client.post(
        f"/api/calls/{call['id']}/audio",
        headers=h_pratik,
        json={"audio_base64": "UklGRg==", "mime_type": "audio/wav"},
    )
    assert push_1.status_code == 200
    assert push_1.json()["seq"] == 1

    # Sender does not receive their own raw chunk back
    pratik_pull = client.get(
        f"/api/calls/{call['id']}/audio?after_seq=0", headers=h_pratik
    ).json()
    assert pratik_pull["latest_seq"] == 1
    assert pratik_pull["chunks"] == []

    # Callee receives the sender's continuous original voice chunk
    preeti_pull = client.get(
        f"/api/calls/{call['id']}/audio?after_seq=0", headers=h_preeti
    ).json()
    assert preeti_pull["latest_seq"] == 1
    assert len(preeti_pull["chunks"]) == 1
    assert preeti_pull["chunks"][0]["audio_base64"] == "UklGRg=="

    # Switching listen mode updates session state for the other participant
    updated_callee = client.put(
        f"/api/calls/{call['id']}/listen-mode",
        headers=h_preeti,
        json={"listen_mode": "original"},
    ).json()
    assert updated_callee["callee_listen_mode"] == "original"
    assert updated_callee["caller_listen_mode"] == "translated"

    synced_caller = client.get(
        f"/api/calls/{call['id']}/sync?after_seq=0", headers=h_pratik
    ).json()
    assert synced_caller["session"]["callee_listen_mode"] == "original"


def test_assistant_personal_threads_cross_family_context_and_isolation(client: TestClient):
    pratik = _register_user(client, "Pratik", "pratik_ai@example.com", "9811111199")
    preeti = _register_user(client, "Preeti", "preeti_ai@example.com", "9822222299")
    h_pratik = {"Authorization": f"Bearer {pratik['access_token']}"}
    h_preeti = {"Authorization": f"Bearer {preeti['access_token']}"}

    mom = client.post(
        "/api/family",
        headers=h_pratik,
        json={
            "name": "Sunita",
            "relationship": "Mom",
            "preferred_language": "hi-IN",
            "interests": ["Gardening", "Aloo Paratha"],
        },
    ).json()
    dad = client.post(
        "/api/family",
        headers=h_pratik,
        json={
            "name": "Rajesh",
            "relationship": "Dad",
            "preferred_language": "mr-IN",
            "interests": ["Morning walks", "Cricket"],
        },
    ).json()

    client.post(
        "/api/memories",
        headers=h_pratik,
        json={
            "member_id": mom["id"],
            "title": "Mom's Mango Pickle Recipe",
            "notes": "Use mustard oil and sun-dry raw mangoes for 3 days.",
            "memory_type": "recipe",
            "caller_consent": True,
            "callee_consent": True,
        },
    )

    # Create a personal chat thread and ask across ALL family members
    t1 = client.post(
        "/api/assistant/threads",
        headers=h_pratik,
        json={"title": ""},
    )
    assert t1.status_code == 201
    thread_id = t1.json()["id"]

    msg_res = client.post(
        f"/api/assistant/threads/{thread_id}/messages",
        headers=h_pratik,
        json={"content": "What recipe memories do we have for Mom and how is Dad doing?"},
    )
    assert msg_res.status_code == 201
    body = msg_res.json()
    assert body["thread"]["title"] != "New Family Chat"
    assert "Mango Pickle" in body["assistant_message"]["content"]
    ref_names = {m["name"] for m in body["assistant_message"]["referenced_members"]}
    assert "Sunita" in ref_names
    action_types = {a["type"] for a in body["assistant_message"]["suggested_actions"]}
    assert "memories" in action_types or "call" in action_types

    # Assistant can create real reminders in Planner when asked
    rem_msg = client.post(
        f"/api/assistant/threads/{thread_id}/messages",
        headers=h_pratik,
        json={"content": "Remind me to call Mom tomorrow at 7pm weekly"},
    )
    assert rem_msg.status_code == 201
    rem_body = rem_msg.json()
    created_rems = rem_body["assistant_message"]["created_reminders"]
    assert len(created_rems) == 1
    assert created_rems[0]["member_id"] == mom["id"]
    assert created_rems[0]["cadence"] == "weekly"
    assert "T19:00" in created_rems[0]["scheduled_for"]

    all_rems = client.get("/api/reminders", headers=h_pratik).json()
    assert any(r["id"] == created_rems[0]["id"] for r in all_rems)
    # Preeti does NOT receive Pratik's assistant-created reminder
    assert client.get("/api/reminders", headers=h_preeti).json() == []

    # Rename and verify thread list
    renamed = client.put(
        f"/api/assistant/threads/{thread_id}",
        headers=h_pratik,
        json={"title": "Family Recipes & Check-ins"},
    )
    assert renamed.status_code == 200
    assert renamed.json()["title"] == "Family Recipes & Check-ins"
    assert len(client.get("/api/assistant/threads", headers=h_pratik).json()) == 1

    # Strict multi-user privacy: Preeti cannot see or access Pratik's thread or family context
    assert client.get("/api/assistant/threads", headers=h_preeti).json() == []
    assert (
        client.get(f"/api/assistant/threads/{thread_id}", headers=h_preeti).status_code
        == 404
    )
    assert (
        client.post(
            f"/api/assistant/threads/{thread_id}/messages",
            headers=h_preeti,
            json={"content": "Tell me about Sunita"},
        ).status_code
        == 404
    )

    # Preeti's own assistant thread knows zero of Pratik's private circle
    t_preeti = client.post(
        "/api/assistant/threads", headers=h_preeti, json={"title": "My Chat"}
    ).json()
    preeti_reply = client.post(
        f"/api/assistant/threads/{t_preeti['id']}/messages",
        headers=h_preeti,
        json={"content": "Tell me about Sunita's recipe"},
    ).json()
    assert "Mango Pickle" not in preeti_reply["assistant_message"]["content"]

    # Delete Pratik's thread
    del_res = client.delete(
        f"/api/assistant/threads/{thread_id}", headers=h_pratik
    )
    assert del_res.status_code == 200
    assert client.get("/api/assistant/threads", headers=h_pratik).json() == []


def test_multiplayer_games_invites_missed_inbox_and_all_five_games(client: TestClient):
    pratik = _register_user(client, "Pratik", "pratik_g@example.com", "9811111901")
    preeti = _register_user(client, "Preeti", "preeti_g@example.com", "9822222901")
    mom = _register_user(client, "Sunita", "mom_g@example.com", "9833333901")
    h_pratik = {"Authorization": f"Bearer {pratik['access_token']}"}
    h_preeti = {"Authorization": f"Bearer {preeti['access_token']}"}
    h_mom = {"Authorization": f"Bearer {mom['access_token']}"}

    c_preeti = client.post(
        "/api/family",
        headers=h_pratik,
        json={"name": "Preeti", "relationship": "Sister", "preferred_language": "hi-IN", "phone_hint": "9822222901"},
    ).json()
    c_mom = client.post(
        "/api/family",
        headers=h_pratik,
        json={"name": "Sunita", "relationship": "Mom", "preferred_language": "hi-IN", "phone_hint": "9833333901"},
    ).json()

    # 1. Create a 3-player Scribble room & send invites to both Preeti and Mom
    created = client.post(
        "/api/games",
        headers=h_pratik,
        json={
            "game_type": "scribble",
            "member_ids": [c_preeti["id"], c_mom["id"]],
            "rounds_total": 2,
        },
    )
    assert created.status_code == 201
    game_id = created.json()["id"]

    # Both invitees see the pending popup invite
    preeti_popups = client.get("/api/games/invites/pending", headers=h_preeti).json()
    assert len(preeti_popups) == 1
    assert preeti_popups[0]["game_id"] == game_id

    # Preeti dismisses the popup ("missed/later") -> removed from popup, kept in /invites inbox
    client.post(f"/api/games/invites/{preeti_popups[0]['id']}/dismiss", headers=h_preeti)
    assert client.get("/api/games/invites/pending", headers=h_preeti).json() == []
    missed = client.get("/api/games/invites", headers=h_preeti).json()
    assert len(missed) == 1 and missed[0]["game_id"] == game_id

    # Both Preeti and Mom join (3 players total)
    client.post(f"/api/games/{game_id}/join", headers=h_preeti)
    joined_mom = client.post(f"/api/games/{game_id}/join", headers=h_mom).json()
    assert len(joined_mom["players"]) == 3

    # Start Scribble: Drawer chooses a word, secret is hidden from Guessers
    started = client.post(f"/api/games/{game_id}/start", headers=h_pratik).json()
    assert started["status"] == "active"
    drawer_choices = started["state"]["word_choices"]
    assert len(drawer_choices) == 3
    preeti_view = client.get(f"/api/games/{game_id}/sync", headers=h_preeti).json()
    assert preeti_view["state"]["secret_word"] is None
    assert preeti_view["state"]["word_choices"] == []

    picked_word = drawer_choices[0]
    client.post(
        f"/api/games/{game_id}/action",
        headers=h_pratik,
        json={"action": "choose_word", "payload": {"word": picked_word}},
    )
    client.post(
        f"/api/games/{game_id}/action",
        headers=h_pratik,
        json={"action": "draw_stroke", "payload": {"stroke": {"color": "#2B221D", "width": 4, "points": [[10, 10], [50, 50]]}}},
    )
    # Preeti & Mom guess correctly -> advances round_end & awards points
    client.post(
        f"/api/games/{game_id}/action",
        headers=h_preeti,
        json={"action": "submit_guess", "payload": {"guess": picked_word}},
    )
    after_all = client.post(
        f"/api/games/{game_id}/action",
        headers=h_mom,
        json={"action": "submit_guess", "payload": {"guess": picked_word}},
    ).json()
    assert after_all["state"]["phase"] == "round_end"
    assert any(p["score"] > 0 for p in after_all["players"])

    # 2. Switch same group to Guess the Word (forbidden word validation + clueing)
    gw = client.post(
        f"/api/games/{game_id}/restart",
        headers=h_pratik,
        json={"game_type": "guess_word", "rounds_total": 1},
    ).json()
    target = gw["state"]["target_word"]
    forbidden_word = gw["state"]["forbidden"][0]
    assert client.get(f"/api/games/{game_id}/sync", headers=h_preeti).json()["state"]["target_word"] is None
    bad_clue = client.post(
        f"/api/games/{game_id}/action",
        headers=h_pratik,
        json={"action": "submit_clue", "payload": {"clue": f"It has {forbidden_word}"}},
    )
    assert bad_clue.status_code == 400
    ok_clue = client.post(
        f"/api/games/{game_id}/action",
        headers=h_pratik,
        json={"action": "submit_clue", "payload": {"clue": "A lovely family clue"}},
    )
    assert ok_clue.status_code == 200
    gw_solved = client.post(
        f"/api/games/{game_id}/action",
        headers=h_preeti,
        json={"action": "submit_guess", "payload": {"guess": target}},
    ).json()
    assert preeti["user"]["id"] in gw_solved["state"]["solved_user_ids"]

    # 3. Switch to Wordle -> secret hidden while playing, tile marks returned
    wd = client.post(
        f"/api/games/{game_id}/restart",
        headers=h_pratik,
        json={"game_type": "wordle", "rounds_total": 1},
    ).json()
    assert wd["state"]["secret_word"] is None
    guess_res = client.post(
        f"/api/games/{game_id}/action",
        headers=h_pratik,
        json={"action": "submit_guess", "payload": {"word": "HEART"}},
    )
    assert guess_res.status_code == 200
    assert len(guess_res.json()["state"]["my_board"]["guesses"]) == 1
    assert len(guess_res.json()["state"]["my_board"]["guesses"][0]["marks"]) == 5

    # 4. Switch to Riddler -> reveal hint & solve
    rd = client.post(
        f"/api/games/{game_id}/restart",
        headers=h_pratik,
        json={"game_type": "riddler", "rounds_total": 1},
    ).json()
    assert rd["state"]["answer"] is None
    hint_res = client.post(
        f"/api/games/{game_id}/action",
        headers=h_preeti,
        json={"action": "reveal_hint", "payload": {}},
    ).json()
    assert hint_res["state"]["hint_revealed"] is True
    assert hint_res["state"]["hint"]

    # 5. Switch to Puzzler -> prompt + scrambled visible, answer hidden
    pz = client.post(
        f"/api/games/{game_id}/restart",
        headers=h_pratik,
        json={"game_type": "puzzler", "rounds_total": 1},
    ).json()
    assert pz["state"]["answer"] is None
    assert pz["state"]["prompt"]
    assert pz["state"]["scrambled"]


def test_solo_game_mode_for_testing_all_games(client: TestClient):
    solo_user = _register_user(client, "SoloTester", "solo_g@example.com", "9844444901")
    h_solo = {"Authorization": f"Bearer {solo_user['access_token']}"}

    # Start Scribble directly in Solo mode (empty member_ids -> starts active immediately)
    solo_game = client.post(
        "/api/games",
        headers=h_solo,
        json={"game_type": "scribble", "member_ids": [], "rounds_total": 2},
    )
    assert solo_game.status_code == 201
    sg = solo_game.json()
    assert sg["status"] == "active"
    assert len(sg["players"]) == 1

    word = sg["state"]["word_choices"][0]
    client.post(
        f"/api/games/{sg['id']}/action",
        headers=h_solo,
        json={"action": "choose_word", "payload": {"word": word}},
    )
    # Solo player can test guessing their own Scribble drawing
    solved = client.post(
        f"/api/games/{sg['id']}/action",
        headers=h_solo,
        json={"action": "submit_guess", "payload": {"guess": word}},
    ).json()
    assert solved["state"]["phase"] == "round_end"
    assert solved["players"][0]["score"] > 0

    # Solo restart into Guess the Word also allows self-testing guess
    gw_solo = client.post(
        f"/api/games/{sg['id']}/restart",
        headers=h_solo,
        json={"game_type": "guess_word", "rounds_total": 1},
    ).json()
    target = gw_solo["state"]["target_word"]
    gw_solved = client.post(
        f"/api/games/{sg['id']}/action",
        headers=h_solo,
        json={"action": "submit_guess", "payload": {"guess": target}},
    ).json()
    assert gw_solved["state"]["phase"] == "round_end"


def test_https_webhook_email_delivery_and_postgres_helpers(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
):
    # Verify PostgreSQL SQL translation and DDL output
    assert (
        translate_qmarks_to_postgres("SELECT * FROM users WHERE email = ? AND note = 'ok?'")
        == "SELECT * FROM users WHERE email = %s AND note = 'ok?'"
    )
    pg_ddl = build_schema_sql(postgres=True)
    assert "BIGSERIAL PRIMARY KEY" in pg_ddl
    assert "AUTOINCREMENT" not in pg_ddl

    user = _register_user(client, "Pratik", "pratik_hook@example.com", "9855555901")
    headers = {"Authorization": f"Bearer {user['access_token']}"}

    posted = []

    class FakeResp:
        def raise_for_status(self):
            pass

        def json(self):
            return {"ok": True}

    class FakeClient:
        def __init__(self, timeout=15.0, follow_redirects=False):
            self.follow_redirects = follow_redirects

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url, json=None):
            posted.append((url, json, self.follow_redirects))
            return FakeResp()

    monkeypatch.setenv("EMAIL_WEBHOOK_URL", "https://script.google.com/macros/s/test/exec")
    monkeypatch.setenv("EMAIL_WEBHOOK_SECRET", "my-webhook-secret")
    get_settings.cache_clear()
    monkeypatch.setattr("app.services.email.httpx.Client", FakeClient)

    assert client.get("/api/system/status").json()["email_live"] is True
    res = client.post("/api/settings/test-email", headers=headers).json()
    assert res["sent"] is True
    assert res["mode"] == "live"
    assert "webhook" in res["note"].lower()
    assert len(posted) == 1
    assert posted[0][0] == "https://script.google.com/macros/s/test/exec"
    assert posted[0][1]["to"] == "pratik_hook@example.com"
    assert posted[0][1]["secret"] == "my-webhook-secret"
    assert posted[0][2] is True
