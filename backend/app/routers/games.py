from __future__ import annotations

import json
from typing import List

from fastapi import APIRouter, Depends, HTTPException

from ..auth import get_current_user
from ..database import get_connection, new_id, utc_now_iso
from ..models import (
    GameActionRequest,
    GameCreateRequest,
    GameInviteView,
    GamePlayerView,
    GameRestartRequest,
    GameSessionView,
    UserProfile,
)
from ..services.games import apply_game_action, initialize_round_state, sanitize_state_for_user
from ..services.matching import find_matching_user

router = APIRouter(prefix="/api/games", tags=["games"])

GAME_LABELS = {
    "scribble": "Scribble",
    "guess_word": "Guess the Word",
    "wordle": "Wordle",
    "riddler": "Riddler",
    "puzzler": "Puzzler",
}


def _row_to_invite_view(conn, row) -> GameInviteView:
    sess = conn.execute(
        "SELECT title, status FROM game_sessions WHERE id = ?", (row["game_id"],)
    ).fetchone()
    cnt_row = conn.execute(
        "SELECT COUNT(*) AS cnt FROM game_players WHERE game_id = ?", (row["game_id"],)
    ).fetchone()
    return GameInviteView(
        id=row["id"],
        game_id=row["game_id"],
        member_id=row["member_id"],
        inviter_user_id=row["inviter_user_id"],
        inviter_name=row["inviter_name"],
        invitee_user_id=row["invitee_user_id"],
        invitee_name=row["invitee_name"],
        game_type=row["game_type"],
        game_title=sess["title"] if sess else GAME_LABELS.get(row["game_type"], "Game"),
        game_status=sess["status"] if sess else "waiting",
        player_count=int(cnt_row["cnt"]) if cnt_row else 1,
        status=row["status"],
        created_at=row["created_at"],
        updated_at=row["updated_at"],
    )


def _build_session_view(conn, game_row, viewer_user_id: str) -> GameSessionView:
    player_rows = conn.execute(
        """
        SELECT * FROM game_players
        WHERE game_id = ?
        ORDER BY CASE WHEN user_id = ? THEN 0 ELSE 1 END, joined_at ASC, user_id ASC
        """,
        (game_row["id"], game_row["host_user_id"]),
    ).fetchall()
    invite_rows = conn.execute(
        "SELECT * FROM game_invites WHERE game_id = ? ORDER BY created_at ASC, id ASC",
        (game_row["id"],),
    ).fetchall()
    raw_state = json.loads(game_row["state_json"] or "{}")
    safe_state = sanitize_state_for_user(
        game_type=game_row["game_type"],
        status=game_row["status"],
        state=raw_state,
        viewer_user_id=viewer_user_id,
    )
    return GameSessionView(
        id=game_row["id"],
        room_id=game_row["room_id"],
        game_type=game_row["game_type"],
        title=game_row["title"],
        host_user_id=game_row["host_user_id"],
        host_name=game_row["host_name"],
        status=game_row["status"],
        rounds_total=int(game_row["rounds_total"]),
        current_round=int(game_row["current_round"]),
        version=int(game_row["version"]),
        players=[
            GamePlayerView(
                user_id=p["user_id"],
                user_name=p["user_name"],
                preferred_language=p["preferred_language"],
                score=int(p["score"]),
                joined_at=p["joined_at"],
            )
            for p in player_rows
        ],
        invites=[_row_to_invite_view(conn, inv) for inv in invite_rows],
        state=safe_state,
        created_at=game_row["created_at"],
        updated_at=game_row["updated_at"],
    )


def _require_participant_or_invitee(conn, game_id: str, user_id: str):
    game_row = conn.execute(
        "SELECT * FROM game_sessions WHERE id = ?", (game_id,)
    ).fetchone()
    if game_row is None:
        raise HTTPException(status_code=404, detail="Game room not found")

    is_player = conn.execute(
        "SELECT 1 FROM game_players WHERE game_id = ? AND user_id = ?",
        (game_id, user_id),
    ).fetchone()
    is_invited = conn.execute(
        "SELECT 1 FROM game_invites WHERE game_id = ? AND invitee_user_id = ?",
        (game_id, user_id),
    ).fetchone()
    if not is_player and not is_invited:
        raise HTTPException(status_code=403, detail="Not invited to this game")
    return game_row


@router.get("", response_model=List[GameSessionView])
def list_my_games(
    current_user: UserProfile = Depends(get_current_user),
) -> List[GameSessionView]:
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT DISTINCT gs.*
            FROM game_sessions gs
            JOIN game_players gp ON gp.game_id = gs.id
            WHERE gp.user_id = ?
            ORDER BY gs.updated_at DESC
            LIMIT 20
            """,
            (current_user.id,),
        ).fetchall()
        return [_build_session_view(conn, r, current_user.id) for r in rows]


@router.get("/invites/pending", response_model=List[GameInviteView])
def list_pending_popup_invites(
    current_user: UserProfile = Depends(get_current_user),
) -> List[GameInviteView]:
    """Return un-dismissed invites for active/waiting games to trigger screen popups."""
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT gi.*
            FROM game_invites gi
            JOIN game_sessions gs ON gs.id = gi.game_id
            WHERE gi.invitee_user_id = ?
              AND gi.status = 'pending'
              AND gs.status IN ('waiting', 'active')
            ORDER BY gi.created_at DESC
            """,
            (current_user.id,),
        ).fetchall()
        return [_row_to_invite_view(conn, r) for r in rows]


@router.get("/invites", response_model=List[GameInviteView])
def list_all_missed_and_open_invites(
    current_user: UserProfile = Depends(get_current_user),
) -> List[GameInviteView]:
    """Return pending and dismissed invites for open games so missed popups stay joinable."""
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT gi.*
            FROM game_invites gi
            JOIN game_sessions gs ON gs.id = gi.game_id
            WHERE gi.invitee_user_id = ?
              AND gi.status IN ('pending', 'dismissed')
              AND gs.status IN ('waiting', 'active')
            ORDER BY gi.created_at DESC
            """,
            (current_user.id,),
        ).fetchall()
        return [_row_to_invite_view(conn, r) for r in rows]


@router.post("", response_model=GameSessionView, status_code=201)
def create_game_and_invite(
    payload: GameCreateRequest,
    current_user: UserProfile = Depends(get_current_user),
) -> GameSessionView:
    now = utc_now_iso()
    game_id = new_id("game")
    room_id = f"game-{game_id}"

    with get_connection() as conn:
        is_solo = len(payload.member_ids) == 0
        matched_targets = []
        seen_uids = set()
        for member_id in payload.member_ids:
            m_row = conn.execute(
                "SELECT * FROM family_members WHERE id = ? AND user_id = ?",
                (member_id, current_user.id),
            ).fetchone()
            if m_row is None:
                continue
            matched = find_matching_user(conn, current_user.id, m_row)
            if matched and matched["id"] not in seen_uids:
                seen_uids.add(matched["id"])
                matched_targets.append((member_id, matched))

        if not is_solo and not matched_targets:
            raise HTTPException(
                status_code=400,
                detail="Select at least one family member with a registered Famili account (matching email or phone).",
            )

        host_player = {
            "user_id": current_user.id,
            "user_name": current_user.name,
            "preferred_language": current_user.preferred_language,
        }
        initial_status = "active" if is_solo else "waiting"
        initial_round = 1 if is_solo else 0
        init_state = (
            initialize_round_state(payload.game_type, 1, [host_player])
            if is_solo
            else {}
        )
        default_title = (
            f"{GAME_LABELS[payload.game_type]} (Solo)"
            if is_solo
            else f"{GAME_LABELS[payload.game_type]} with Family"
        )
        title = payload.title.strip() or default_title
        conn.execute(
            """
            INSERT INTO game_sessions (
                id, room_id, game_type, title, host_user_id, host_name,
                status, rounds_total, current_round, state_json, version, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
            """,
            (
                game_id,
                room_id,
                payload.game_type,
                title,
                current_user.id,
                current_user.name,
                initial_status,
                payload.rounds_total,
                initial_round,
                json.dumps(init_state),
                now,
                now,
            ),
        )
        conn.execute(
            """
            INSERT INTO game_players (game_id, user_id, user_name, preferred_language, score, joined_at)
            VALUES (?, ?, ?, ?, 0, ?)
            """,
            (game_id, current_user.id, current_user.name, current_user.preferred_language, now),
        )

        for member_id, matched in matched_targets:
            inv_id = new_id("ginv")
            conn.execute(
                """
                INSERT INTO game_invites (
                    id, game_id, member_id, inviter_user_id, inviter_name,
                    invitee_user_id, invitee_name, game_type, status, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)
                """,
                (
                    inv_id,
                    game_id,
                    member_id,
                    current_user.id,
                    current_user.name,
                    matched["id"],
                    matched["name"],
                    payload.game_type,
                    now,
                    now,
                ),
            )

        row = conn.execute("SELECT * FROM game_sessions WHERE id = ?", (game_id,)).fetchone()
        return _build_session_view(conn, row, current_user.id)


@router.get("/{game_id}", response_model=GameSessionView)
@router.get("/{game_id}/sync", response_model=GameSessionView)
def get_game_session(
    game_id: str,
    current_user: UserProfile = Depends(get_current_user),
) -> GameSessionView:
    with get_connection() as conn:
        row = _require_participant_or_invitee(conn, game_id, current_user.id)
        return _build_session_view(conn, row, current_user.id)


@router.post("/{game_id}/join", response_model=GameSessionView)
def join_game(
    game_id: str,
    current_user: UserProfile = Depends(get_current_user),
) -> GameSessionView:
    now = utc_now_iso()
    with get_connection() as conn:
        row = _require_participant_or_invitee(conn, game_id, current_user.id)
        if row["status"] == "finished":
            raise HTTPException(status_code=400, detail="This game has already finished")

        existing = conn.execute(
            "SELECT 1 FROM game_players WHERE game_id = ? AND user_id = ?",
            (game_id, current_user.id),
        ).fetchone()
        if not existing:
            conn.execute(
                """
                INSERT INTO game_players (game_id, user_id, user_name, preferred_language, score, joined_at)
                VALUES (?, ?, ?, ?, 0, ?)
                """,
                (game_id, current_user.id, current_user.name, current_user.preferred_language, now),
            )
            # If Wordle is already active and someone joins late, seed an empty board cleanly
            if row["game_type"] == "wordle" and row["status"] == "active":
                st = json.loads(row["state_json"] or "{}")
                boards = st.setdefault("boards", {})
                if current_user.id not in boards:
                    boards[current_user.id] = {
                        "guesses": [],
                        "solved": False,
                        "finished": False,
                        "score_awarded": 0,
                    }
                    conn.execute(
                        "UPDATE game_sessions SET state_json = ?, version = version + 1, updated_at = ? WHERE id = ?",
                        (json.dumps(st), now, game_id),
                    )

        conn.execute(
            """
            UPDATE game_invites
            SET status = 'accepted', updated_at = ?
            WHERE game_id = ? AND invitee_user_id = ?
            """,
            (now, game_id, current_user.id),
        )
        conn.execute(
            "UPDATE game_sessions SET version = version + 1, updated_at = ? WHERE id = ?",
            (now, game_id),
        )
        updated = conn.execute("SELECT * FROM game_sessions WHERE id = ?", (game_id,)).fetchone()
        return _build_session_view(conn, updated, current_user.id)


@router.post("/invites/{invite_id}/dismiss", response_model=GameInviteView)
def dismiss_invite(
    invite_id: str,
    current_user: UserProfile = Depends(get_current_user),
) -> GameInviteView:
    now = utc_now_iso()
    with get_connection() as conn:
        row = conn.execute(
            "SELECT * FROM game_invites WHERE id = ? AND invitee_user_id = ?",
            (invite_id, current_user.id),
        ).fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail="Invite not found")
        conn.execute(
            "UPDATE game_invites SET status = 'dismissed', updated_at = ? WHERE id = ?",
            (now, invite_id),
        )
        updated = conn.execute("SELECT * FROM game_invites WHERE id = ?", (invite_id,)).fetchone()
        return _row_to_invite_view(conn, updated)


@router.post("/invites/{invite_id}/decline", response_model=GameInviteView)
def decline_invite(
    invite_id: str,
    current_user: UserProfile = Depends(get_current_user),
) -> GameInviteView:
    now = utc_now_iso()
    with get_connection() as conn:
        row = conn.execute(
            "SELECT * FROM game_invites WHERE id = ? AND invitee_user_id = ?",
            (invite_id, current_user.id),
        ).fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail="Invite not found")
        conn.execute(
            "UPDATE game_invites SET status = 'declined', updated_at = ? WHERE id = ?",
            (now, invite_id),
        )
        updated = conn.execute("SELECT * FROM game_invites WHERE id = ?", (invite_id,)).fetchone()
        return _row_to_invite_view(conn, updated)


@router.post("/{game_id}/start", response_model=GameSessionView)
def start_game(
    game_id: str,
    current_user: UserProfile = Depends(get_current_user),
) -> GameSessionView:
    now = utc_now_iso()
    with get_connection() as conn:
        row = _require_participant_or_invitee(conn, game_id, current_user.id)
        if row["host_user_id"] != current_user.id:
            raise HTTPException(status_code=403, detail="Only the host can start the game")
        if row["status"] != "waiting":
            return _build_session_view(conn, row, current_user.id)

        player_rows = conn.execute(
            """
            SELECT * FROM game_players
            WHERE game_id = ?
            ORDER BY CASE WHEN user_id = ? THEN 0 ELSE 1 END, joined_at ASC, user_id ASC
            """,
            (game_id, row["host_user_id"]),
        ).fetchall()
        if len(player_rows) < 1:
            raise HTTPException(
                status_code=400,
                detail="Need at least 1 player to start.",
            )

        players = [dict(p) for p in player_rows]
        init_state = initialize_round_state(row["game_type"], 1, players)
        conn.execute(
            """
            UPDATE game_sessions
            SET status = 'active', current_round = 1, state_json = ?, version = version + 1, updated_at = ?
            WHERE id = ?
            """,
            (json.dumps(init_state), now, game_id),
        )
        updated = conn.execute("SELECT * FROM game_sessions WHERE id = ?", (game_id,)).fetchone()
        return _build_session_view(conn, updated, current_user.id)


@router.post("/{game_id}/action", response_model=GameSessionView)
def perform_game_action(
    game_id: str,
    payload: GameActionRequest,
    current_user: UserProfile = Depends(get_current_user),
) -> GameSessionView:
    now = utc_now_iso()
    with get_connection() as conn:
        row = _require_participant_or_invitee(conn, game_id, current_user.id)
        player_rows = conn.execute(
            """
            SELECT * FROM game_players
            WHERE game_id = ?
            ORDER BY CASE WHEN user_id = ? THEN 0 ELSE 1 END, joined_at ASC, user_id ASC
            """,
            (game_id, row["host_user_id"]),
        ).fetchall()
        actor = next((dict(p) for p in player_rows if p["user_id"] == current_user.id), None)
        if actor is None:
            raise HTTPException(status_code=403, detail="Join the game before playing")

        players = [dict(p) for p in player_rows]
        raw_state = json.loads(row["state_json"] or "{}")
        try:
            outcome = apply_game_action(
                game_type=row["game_type"],
                status=row["status"],
                current_round=int(row["current_round"]),
                rounds_total=int(row["rounds_total"]),
                host_user_id=row["host_user_id"],
                actor=actor,
                players=players,
                state=raw_state,
                action=payload.action,
                payload=payload.payload,
            )
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

        for target_uid, delta in outcome["score_deltas"].items():
            conn.execute(
                "UPDATE game_players SET score = score + ? WHERE game_id = ? AND user_id = ?",
                (delta, game_id, target_uid),
            )

        conn.execute(
            """
            UPDATE game_sessions
            SET status = ?, current_round = ?, state_json = ?, version = version + 1, updated_at = ?
            WHERE id = ?
            """,
            (
                outcome["status"],
                outcome["current_round"],
                json.dumps(outcome["state"]),
                now,
                game_id,
            ),
        )
        updated = conn.execute("SELECT * FROM game_sessions WHERE id = ?", (game_id,)).fetchone()
        return _build_session_view(conn, updated, current_user.id)


@router.post("/{game_id}/restart", response_model=GameSessionView)
def restart_or_switch_game(
    game_id: str,
    payload: GameRestartRequest,
    current_user: UserProfile = Depends(get_current_user),
) -> GameSessionView:
    now = utc_now_iso()
    with get_connection() as conn:
        row = _require_participant_or_invitee(conn, game_id, current_user.id)
        if row["host_user_id"] != current_user.id:
            raise HTTPException(status_code=403, detail="Only the host can restart or switch games")
        player_rows = conn.execute(
            """
            SELECT * FROM game_players
            WHERE game_id = ?
            ORDER BY CASE WHEN user_id = ? THEN 0 ELSE 1 END, joined_at ASC, user_id ASC
            """,
            (game_id, row["host_user_id"]),
        ).fetchall()
        if len(player_rows) < 1:
            raise HTTPException(status_code=400, detail="Need at least 1 player to start")

        next_type = payload.game_type or row["game_type"]
        players = [dict(p) for p in player_rows]
        init_state = initialize_round_state(next_type, 1, players)
        suffix = "(Solo)" if len(players) == 1 else "with Family"
        conn.execute("UPDATE game_players SET score = 0 WHERE game_id = ?", (game_id,))
        conn.execute(
            """
            UPDATE game_sessions
            SET game_type = ?, title = ?, status = 'active', rounds_total = ?, current_round = 1,
                state_json = ?, version = version + 1, updated_at = ?
            WHERE id = ?
            """,
            (
                next_type,
                f"{GAME_LABELS[next_type]} {suffix}",
                payload.rounds_total,
                json.dumps(init_state),
                now,
                game_id,
            ),
        )
        updated = conn.execute("SELECT * FROM game_sessions WHERE id = ?", (game_id,)).fetchone()
        return _build_session_view(conn, updated, current_user.id)
