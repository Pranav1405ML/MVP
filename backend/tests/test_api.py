from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import get_settings
from app.database import init_db
from app.main import create_app


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "test_cfm.db"
    monkeypatch.setenv("DATABASE_PATH", str(db_file))
    monkeypatch.setenv("SARVAM_API_KEY", "")
    monkeypatch.setenv("GEMINI_API_KEY", "")
    monkeypatch.setenv("OPENAI_API_KEY", "")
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
        files=[("files", ("notes.txt", b"hello", "text/plain"))],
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
