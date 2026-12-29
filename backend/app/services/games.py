from __future__ import annotations

import copy
import random
import re
from typing import Any, Dict, List, Optional

from ..database import utc_now_iso
from ..models import GameType

SCRIBBLE_WORDS: List[str] = [
    "mango",
    "peacock",
    "cricket",
    "rickshaw",
    "umbrella",
    "teapot",
    "lantern",
    "diwali",
    "guitar",
    "elephant",
    "bicycle",
    "rainbow",
    "mountain",
    "sailboat",
    "butterfly",
    "sunflower",
    "coconut",
    "temple",
    "kite",
    "train",
    "camera",
    "popcorn",
    "birthday",
    "bridge",
    "candles",
    "pineapple",
    "snowman",
    "airplane",
    "dolphin",
    "backpack",
]

GUESS_WORD_CARDS: List[Dict[str, Any]] = [
    {"word": "monsoon", "forbidden": ["rain", "clouds", "umbrella"], "category": "Weather"},
    {"word": "diwali", "forbidden": ["lights", "lamps", "crackers"], "category": "Festival"},
    {"word": "biryani", "forbidden": ["rice", "spices", "pot"], "category": "Food"},
    {"word": "cricket", "forbidden": ["bat", "ball", "wicket"], "category": "Sport"},
    {"word": "rickshaw", "forbidden": ["auto", "three", "wheels"], "category": "Travel"},
    {"word": "chai", "forbidden": ["tea", "milk", "cup"], "category": "Drink"},
    {"word": "wedding", "forbidden": ["bride", "groom", "marriage"], "category": "Family"},
    {"word": "library", "forbidden": ["books", "read", "quiet"], "category": "Place"},
    {"word": "sunrise", "forbidden": ["morning", "sun", "east"], "category": "Nature"},
    {"word": "guitar", "forbidden": ["strings", "music", "play"], "category": "Music"},
    {"word": "samosa", "forbidden": ["triangle", "potato", "fried"], "category": "Snack"},
    {"word": "passport", "forbidden": ["travel", "airport", "visa"], "category": "Travel"},
    {"word": "garden", "forbidden": ["flowers", "plants", "soil"], "category": "Home"},
    {"word": "train", "forbidden": ["railway", "track", "station"], "category": "Travel"},
    {"word": "kitchen", "forbidden": ["cook", "food", "stove"], "category": "Home"},
    {"word": "rainbow", "forbidden": ["colors", "sky", "rain"], "category": "Nature"},
]

WORDLE_WORDS: List[str] = [
    "MANGO",
    "SMILE",
    "HEART",
    "SPICE",
    "LOTUS",
    "HOUSE",
    "TRAIN",
    "CLOUD",
    "MUSIC",
    "LIGHT",
    "EARTH",
    "HONEY",
    "STONE",
    "PLANT",
    "WATER",
    "BREAD",
    "TABLE",
    "APPLE",
    "CHAIR",
    "SUGAR",
    "SWEET",
    "GREEN",
    "HAPPY",
    "PEACE",
    "STORY",
    "LAUGH",
    "DREAM",
    "OCEAN",
    "RIVER",
    "BEACH",
    "FRUIT",
    "FLAME",
    "GRAPE",
    "PIANO",
    "TIGER",
    "BLOOM",
    "CHARM",
    "DANCE",
    "FLUTE",
    "SPARK",
]

RIDDLER_CARDS: List[Dict[str, Any]] = [
    {
        "riddle": "I have keys that open no locks, space without rooms, and you can enter yet never go inside. What am I?",
        "answer": "keyboard",
        "aliases": ["a keyboard"],
        "hint": "You type on it every day.",
    },
    {
        "riddle": "The more you take away from me, the bigger I grow. What am I?",
        "answer": "hole",
        "aliases": ["a hole", "pit"],
        "hint": "Dig in the garden to make one.",
    },
    {
        "riddle": "I speak without a mouth and hear without ears. I have no body, yet come alive in valleys. What am I?",
        "answer": "echo",
        "aliases": ["an echo"],
        "hint": "Shout at a mountain and I repeat you.",
    },
    {
        "riddle": "I have cities with no houses, mountains with no trees, and water with no fish. What am I?",
        "answer": "map",
        "aliases": ["a map", "atlas"],
        "hint": "Helps you navigate on a road trip.",
    },
    {
        "riddle": "What has to be broken before you can use it?",
        "answer": "egg",
        "aliases": ["an egg", "eggs"],
        "hint": "Used in omelettes and baking cakes.",
    },
    {
        "riddle": "I am tall when I am young and short when I am old. What am I?",
        "answer": "candle",
        "aliases": ["a candle"],
        "hint": "Lit on birthdays and during Diwali.",
    },
    {
        "riddle": "What has hands and a face, yet cannot clap or smile?",
        "answer": "clock",
        "aliases": ["a clock", "watch", "a watch"],
        "hint": "Hangs on the wall to tell time.",
    },
    {
        "riddle": "What goes up as soon as the rain comes down?",
        "answer": "umbrella",
        "aliases": ["an umbrella"],
        "hint": "Keeps you dry in the monsoon.",
    },
    {
        "riddle": "What has many teeth, yet cannot bite anything?",
        "answer": "comb",
        "aliases": ["a comb"],
        "hint": "Used every morning on your hair.",
    },
    {
        "riddle": "What gets wetter the more it dries?",
        "answer": "towel",
        "aliases": ["a towel"],
        "hint": "Used after a shower or washing hands.",
    },
    {
        "riddle": "What belongs to you, yet everyone else uses it far more than you do?",
        "answer": "name",
        "aliases": ["your name", "my name"],
        "hint": "People call you by it.",
    },
    {
        "riddle": "I run all day without legs, never walk, and have a bed yet never sleep. What am I?",
        "answer": "river",
        "aliases": ["a river"],
        "hint": "Flows down from the mountains to the sea.",
    },
]

PUZZLER_CARDS: List[Dict[str, Any]] = [
    {
        "kind": "scramble",
        "category": "Fruit",
        "prompt": "Unscramble this sweet summer fruit:",
        "scrambled": "G A O N M",
        "answer": "mango",
        "aliases": [],
        "hint": "Called the king of fruits in India.",
    },
    {
        "kind": "emoji",
        "category": "Monsoon Mood",
        "prompt": "Decode this cozy rainy-evening combo:",
        "scrambled": "☕ + 🌧️",
        "answer": "chai",
        "aliases": ["tea", "masala chai", "hot tea", "chai in rain"],
        "hint": "Steaming hot spiced tea enjoyed when it pours.",
    },
    {
        "kind": "saying",
        "category": "Family Saying",
        "prompt": "Fill in the missing word: Home is where the _____ is.",
        "scrambled": "_ _ _ _ _",
        "answer": "heart",
        "aliases": [],
        "hint": "Beats inside your chest.",
    },
    {
        "kind": "scramble",
        "category": "Festival",
        "prompt": "Unscramble this joyful festival of lights:",
        "scrambled": "I L W A I D",
        "answer": "diwali",
        "aliases": ["deepavali"],
        "hint": "Celebrated with diyas and sweets.",
    },
    {
        "kind": "emoji",
        "category": "Celebration",
        "prompt": "Decode the special day from these clues:",
        "scrambled": "🎂 + 🕯️ + 🎁",
        "answer": "birthday",
        "aliases": ["birthday party"],
        "hint": "Happens once every year for each family member.",
    },
    {
        "kind": "saying",
        "category": "Everyday Wisdom",
        "prompt": "Fill in the missing word: Early to bed and early to _____.",
        "scrambled": "_ _ _ _",
        "answer": "rise",
        "aliases": [],
        "hint": "Means waking up in the morning.",
    },
    {
        "kind": "scramble",
        "category": "Bird",
        "prompt": "Unscramble India's national bird:",
        "scrambled": "C K P O A E C",
        "answer": "peacock",
        "aliases": [],
        "hint": "Dances in the rain with colorful feathers.",
    },
    {
        "kind": "emoji",
        "category": "Morning Walk",
        "prompt": "Decode this peaceful place:",
        "scrambled": "🌳 + 🌺 + 🦋",
        "answer": "garden",
        "aliases": ["park"],
        "hint": "Full of plants, blooms, and butterflies.",
    },
    {
        "kind": "saying",
        "category": "FamilySaying",
        "prompt": "Fill in the missing word: A picture is worth a thousand _____.",
        "scrambled": "_ _ _ _ _",
        "answer": "words",
        "aliases": [],
        "hint": "Plural of word.",
    },
    {
        "kind": "scramble",
        "category": "Kitchen",
        "prompt": "Unscramble this crispy Indian snack:",
        "scrambled": "A S O M A S",
        "answer": "samosa",
        "aliases": [],
        "hint": "Golden triangle stuffed with spiced potatoes.",
    },
]


def _normalize_guess(text: str) -> str:
    cleaned = re.sub(r"[^a-z0-9\s]", "", (text or "").lower()).strip()
    cleaned = re.sub(r"^(?:a|an|the)\s+", "", cleaned).strip()
    cleaned = re.sub(r"\s+", " ", cleaned)
    return cleaned


def _mask_word(word: str, reveal_count: int = 0) -> str:
    if not word:
        return ""
    chars = list(word.upper())
    out = []
    for idx, ch in enumerate(chars):
        if ch == " ":
            out.append("  ")
        elif reveal_count >= 1 and idx == 0:
            out.append(ch)
        elif reveal_count >= 2 and idx == len(chars) - 1 and len(chars) > 3:
            out.append(ch)
        else:
            out.append("_")
    return " ".join(out)


def _pick_scribble_choices(used_words: List[str]) -> List[str]:
    pool = [w for w in SCRIBBLE_WORDS if w not in used_words]
    if len(pool) < 3:
        pool = list(SCRIBBLE_WORDS)
    return random.sample(pool, 3)


def _pick_card(bank: List[Dict[str, Any]], used_indices: List[int]) -> tuple[Dict[str, Any], int]:
    available = [i for i in range(len(bank)) if i not in used_indices]
    if not available:
        available = list(range(len(bank)))
    idx = random.choice(available)
    return bank[idx], idx


def _evaluate_wordle(guess: str, secret: str) -> List[str]:
    result = ["absent"] * 5
    secret_chars = list(secret)
    guess_chars = list(guess)

    for i in range(5):
        if guess_chars[i] == secret_chars[i]:
            result[i] = "correct"
            secret_chars[i] = "*"
            guess_chars[i] = "#"

    for i in range(5):
        if result[i] == "correct":
            continue
        if guess_chars[i] in secret_chars:
            result[i] = "present"
            secret_chars[secret_chars.index(guess_chars[i])] = "*"

    return result


def initialize_round_state(
    game_type: GameType,
    round_num: int,
    players: List[Dict[str, Any]],
    prev_state: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    prev = prev_state or {}
    used_words = list(prev.get("used_words", []))
    used_indices = list(prev.get("used_indices", []))

    if game_type == "scribble":
        drawer = players[(round_num - 1) % len(players)]
        choices = _pick_scribble_choices(used_words)
        return {
            "phase": "choosing",
            "drawer_id": drawer["user_id"],
            "drawer_name": drawer["user_name"],
            "word_choices": choices,
            "secret_word": None,
            "strokes": [],
            "hint_level": 0,
            "solved_user_ids": [],
            "feed": [],
            "used_words": used_words,
        }

    if game_type == "guess_word":
        giver = players[(round_num - 1) % len(players)]
        card, idx = _pick_card(GUESS_WORD_CARDS, used_indices)
        used_indices.append(idx)
        return {
            "phase": "clueing",
            "giver_id": giver["user_id"],
            "giver_name": giver["user_name"],
            "target_word": card["word"],
            "forbidden": list(card["forbidden"]),
            "category": card["category"],
            "clues": [],
            "solved_user_ids": [],
            "feed": [],
            "used_indices": used_indices,
        }

    if game_type == "wordle":
        pool = [w for w in WORDLE_WORDS if w not in used_words] or list(WORDLE_WORDS)
        secret = random.choice(pool)
        used_words.append(secret)
        boards = {
            p["user_id"]: {
                "guesses": [],
                "solved": False,
                "finished": False,
                "score_awarded": 0,
            }
            for p in players
        }
        return {
            "phase": "playing",
            "secret_word": secret,
            "boards": boards,
            "used_words": used_words,
        }

    if game_type == "riddler":
        card, idx = _pick_card(RIDDLER_CARDS, used_indices)
        used_indices.append(idx)
        return {
            "phase": "playing",
            "riddle": card["riddle"],
            "answer": card["answer"],
            "aliases": list(card.get("aliases", [])),
            "hint": card["hint"],
            "hint_revealed": False,
            "solved_user_ids": [],
            "feed": [],
            "used_indices": used_indices,
        }

    # puzzler
    card, idx = _pick_card(PUZZLER_CARDS, used_indices)
    used_indices.append(idx)
    return {
        "kind": card["kind"],
        "category": card["category"],
        "prompt": card["prompt"],
        "scrambled": card["scrambled"],
        "answer": card["answer"],
        "aliases": list(card.get("aliases", [])),
        "hint": card["hint"],
        "hint_revealed": False,
        "phase": "playing",
        "solved_user_ids": [],
        "feed": [],
        "used_indices": used_indices,
    }


def apply_game_action(
    game_type: GameType,
    status: str,
    current_round: int,
    rounds_total: int,
    host_user_id: str,
    actor: Dict[str, Any],
    players: List[Dict[str, Any]],
    state: Dict[str, Any],
    action: str,
    payload: Dict[str, Any],
) -> Dict[str, Any]:
    """Mutate a deep copy of round state and return {status, current_round, state, score_deltas}."""
    if status != "active":
        raise ValueError("Game is not currently active.")

    st = copy.deepcopy(state)
    score_deltas: Dict[str, int] = {}
    uid = actor["user_id"]
    uname = actor["user_name"]
    now = utc_now_iso()

    def add_score(target_uid: str, delta: int) -> None:
        if delta > 0:
            score_deltas[target_uid] = score_deltas.get(target_uid, 0) + delta

    if action == "next_round":
        is_host = uid == host_user_id
        can_advance = is_host or st.get("phase") == "round_end"
        if not can_advance:
            raise ValueError("Only the host can skip an active round.")
        if current_round >= rounds_total:
            return {
                "status": "finished",
                "current_round": current_round,
                "state": st,
                "score_deltas": {},
            }
        next_rnd = current_round + 1
        new_st = initialize_round_state(game_type, next_rnd, players, prev_state=st)
        return {
            "status": "active",
            "current_round": next_rnd,
            "state": new_st,
            "score_deltas": {},
        }

    # --- 1. SCRIBBLE ---
    if game_type == "scribble":
        if action == "choose_word":
            if uid != st.get("drawer_id"):
                raise ValueError("Only the current drawer can pick the word.")
            word = str(payload.get("word") or "").strip().lower()
            choices = st.get("word_choices") or []
            if word not in choices:
                raise ValueError("Please select one of the provided word choices.")
            st["secret_word"] = word
            st["used_words"] = list(dict.fromkeys([*st.get("used_words", []), word]))
            st["phase"] = "drawing"
            return {"status": status, "current_round": current_round, "state": st, "score_deltas": score_deltas}

        if action == "draw_stroke":
            if uid != st.get("drawer_id") or st.get("phase") != "drawing":
                raise ValueError("Only the drawer can draw during the drawing phase.")
            stroke = payload.get("stroke")
            if isinstance(stroke, dict) and isinstance(stroke.get("points"), list):
                strokes = st.setdefault("strokes", [])
                if len(strokes) < 500:
                    strokes.append(
                        {
                            "color": str(stroke.get("color") or "#2B221D")[:24],
                            "width": max(1, min(28, int(stroke.get("width") or 4))),
                            "points": stroke["points"][:400],
                        }
                    )
            return {"status": status, "current_round": current_round, "state": st, "score_deltas": score_deltas}

        if action == "clear_canvas":
            if uid != st.get("drawer_id"):
                raise ValueError("Only the drawer can clear the canvas.")
            st["strokes"] = []
            return {"status": status, "current_round": current_round, "state": st, "score_deltas": score_deltas}

        if action == "reveal_hint":
            if uid not in (st.get("drawer_id"), host_user_id):
                raise ValueError("Only the drawer or host can reveal a hint.")
            st["hint_level"] = min(2, int(st.get("hint_level") or 0) + 1)
            return {"status": status, "current_round": current_round, "state": st, "score_deltas": score_deltas}

        if action == "submit_guess":
            if st.get("phase") != "drawing":
                raise ValueError("Wait for the drawer to pick a word.")
            if uid == st.get("drawer_id") and len(players) > 1:
                raise ValueError("The drawer cannot guess their own drawing.")
            guess = str(payload.get("guess") or "").strip()
            if not guess:
                raise ValueError("Enter a guess first.")
            secret = _normalize_guess(st.get("secret_word") or "")
            is_correct = _normalize_guess(guess) == secret and bool(secret)
            solved = st.setdefault("solved_user_ids", [])
            feed = st.setdefault("feed", [])
            if is_correct:
                if uid not in solved:
                    pts = max(40, 100 - len(solved) * 20)
                    solved.append(uid)
                    add_score(uid, pts)
                    add_score(st["drawer_id"], 35)
                    feed.append(
                        {
                            "user_id": uid,
                            "user_name": uname,
                            "text": f"{uname} guessed the word! (+{pts})",
                            "correct": True,
                            "created_at": now,
                        }
                    )
                guessers_count = max(1, len(players) - 1)
                if len(solved) >= guessers_count:
                    st["phase"] = "round_end"
            else:
                feed.append(
                    {
                        "user_id": uid,
                        "user_name": uname,
                        "text": guess,
                        "correct": False,
                        "created_at": now,
                    }
                )
            st["feed"] = feed[-40:]
            return {"status": status, "current_round": current_round, "state": st, "score_deltas": score_deltas}

        raise ValueError(f"Unsupported Scribble action: {action}")

    # --- 2. GUESS THE WORD ---
    if game_type == "guess_word":
        if action == "submit_clue":
            if uid != st.get("giver_id"):
                raise ValueError("Only the clue giver can send clues this round.")
            clue = str(payload.get("clue") or "").strip()
            if not clue:
                raise ValueError("Please enter a clue.")
            clue_norm = _normalize_guess(clue)
            target_norm = _normalize_guess(st.get("target_word") or "")
            forbidden_norms = [_normalize_guess(f) for f in st.get("forbidden", [])]
            for bad in [target_norm, *forbidden_norms]:
                if bad and re.search(rf"\b{re.escape(bad)}\b", clue_norm):
                    raise ValueError(f"Clue cannot include forbidden/target word '{bad}'.")
            clues = st.setdefault("clues", [])
            clues.append({"user_name": uname, "text": clue, "created_at": now})
            st["phase"] = "guessing"
            return {"status": status, "current_round": current_round, "state": st, "score_deltas": score_deltas}

        if action == "submit_guess":
            if st.get("phase") not in ("guessing", "clueing"):
                raise ValueError("Round already finished.")
            if uid == st.get("giver_id") and len(players) > 1:
                raise ValueError("The clue giver cannot guess.")
            guess = str(payload.get("guess") or "").strip()
            if not guess:
                raise ValueError("Enter a guess.")
            target_norm = _normalize_guess(st.get("target_word") or "")
            is_correct = _normalize_guess(guess) == target_norm and bool(target_norm)
            solved = st.setdefault("solved_user_ids", [])
            feed = st.setdefault("feed", [])
            if is_correct:
                if uid not in solved:
                    pts = max(40, 100 - len(solved) * 25)
                    solved.append(uid)
                    add_score(uid, pts)
                    if len(solved) == 1:
                        add_score(st["giver_id"], 50)
                    feed.append(
                        {
                            "user_id": uid,
                            "user_name": uname,
                            "text": f"{uname} solved it! (+{pts})",
                            "correct": True,
                            "created_at": now,
                        }
                    )
                guessers_count = max(1, len(players) - 1)
                if len(solved) >= guessers_count:
                    st["phase"] = "round_end"
            else:
                feed.append(
                    {
                        "user_id": uid,
                        "user_name": uname,
                        "text": guess,
                        "correct": False,
                        "created_at": now,
                    }
                )
            st["feed"] = feed[-40:]
            return {"status": status, "current_round": current_round, "state": st, "score_deltas": score_deltas}

        raise ValueError(f"Unsupported Guess the Word action: {action}")

    # --- 3. WORDLE ---
    if game_type == "wordle":
        if action == "submit_guess":
            if st.get("phase") != "playing":
                raise ValueError("Wordle round is already complete.")
            word = re.sub(r"[^A-Za-z]", "", str(payload.get("word") or "")).upper()
            if len(word) != 5:
                raise ValueError("Enter a 5-letter word.")
            boards = st.setdefault("boards", {})
            board = boards.setdefault(
                uid, {"guesses": [], "solved": False, "finished": False, "score_awarded": 0}
            )
            if board.get("finished"):
                raise ValueError("You have already finished this round.")

            secret = str(st.get("secret_word") or "MANGO").upper()
            marks = _evaluate_wordle(word, secret)
            board["guesses"].append({"word": word, "marks": marks})
            solved = word == secret
            attempt_num = len(board["guesses"])
            if solved:
                pts = max(45, 120 - (attempt_num - 1) * 15)
                board["solved"] = True
                board["finished"] = True
                board["score_awarded"] = pts
                add_score(uid, pts)
            elif attempt_num >= 6:
                board["finished"] = True

            if all(boards.get(p["user_id"], {}).get("finished") for p in players):
                st["phase"] = "round_end"
            return {"status": status, "current_round": current_round, "state": st, "score_deltas": score_deltas}

        raise ValueError(f"Unsupported Wordle action: {action}")

    # --- 4. RIDDLER & 5. PUZZLER ---
    if game_type in ("riddler", "puzzler"):
        if action == "reveal_hint":
            st["hint_revealed"] = True
            return {"status": status, "current_round": current_round, "state": st, "score_deltas": score_deltas}

        if action == "submit_guess":
            if st.get("phase") != "playing":
                raise ValueError("Round already finished.")
            guess = str(payload.get("guess") or "").strip()
            if not guess:
                raise ValueError("Enter an answer.")
            accepted = [
                _normalize_guess(st.get("answer") or ""),
                *[_normalize_guess(a) for a in st.get("aliases", [])],
            ]
            guess_norm = _normalize_guess(guess)
            is_correct = bool(guess_norm) and guess_norm in accepted
            solved = st.setdefault("solved_user_ids", [])
            feed = st.setdefault("feed", [])
            if is_correct:
                if uid not in solved:
                    pts = max(35, 100 - len(solved) * 25)
                    solved.append(uid)
                    add_score(uid, pts)
                    feed.append(
                        {
                            "user_id": uid,
                            "user_name": uname,
                            "text": f"{uname} got it right! (+{pts})",
                            "correct": True,
                            "created_at": now,
                        }
                    )
                if len(solved) >= len(players):
                    st["phase"] = "round_end"
            else:
                feed.append(
                    {
                        "user_id": uid,
                        "user_name": uname,
                        "text": guess,
                        "correct": False,
                        "created_at": now,
                    }
                )
            st["feed"] = feed[-40:]
            return {"status": status, "current_round": current_round, "state": st, "score_deltas": score_deltas}

        raise ValueError(f"Unsupported {game_type} action: {action}")

    raise ValueError(f"Unknown game type: {game_type}")


def sanitize_state_for_user(
    game_type: GameType,
    status: str,
    state: Dict[str, Any],
    viewer_user_id: str,
) -> Dict[str, Any]:
    """Return a viewer-safe state view so secret answers never leak prematurely."""
    if not state:
        return {}

    reveal_all = status == "finished" or state.get("phase") == "round_end"

    if game_type == "scribble":
        is_drawer = viewer_user_id == state.get("drawer_id")
        secret = state.get("secret_word") or ""
        return {
            "phase": state.get("phase"),
            "drawer_id": state.get("drawer_id"),
            "drawer_name": state.get("drawer_name"),
            "word_choices": state.get("word_choices", []) if is_drawer else [],
            "secret_word": secret if (is_drawer or reveal_all) else None,
            "masked_word": _mask_word(secret, int(state.get("hint_level") or 0)) if secret else "",
            "word_length": len(secret),
            "strokes": state.get("strokes", []),
            "hint_level": state.get("hint_level", 0),
            "solved_user_ids": state.get("solved_user_ids", []),
            "feed": state.get("feed", []),
        }

    if game_type == "guess_word":
        is_giver = viewer_user_id == state.get("giver_id")
        target = state.get("target_word") or ""
        return {
            "phase": state.get("phase"),
            "giver_id": state.get("giver_id"),
            "giver_name": state.get("giver_name"),
            "category": state.get("category"),
            "target_word": target if (is_giver or reveal_all) else None,
            "forbidden": state.get("forbidden", []) if (is_giver or reveal_all) else [],
            "masked_word": _mask_word(target, 0) if target else "",
            "word_length": len(target),
            "clues": state.get("clues", []),
            "solved_user_ids": state.get("solved_user_ids", []),
            "feed": state.get("feed", []),
        }

    if game_type == "wordle":
        boards = state.get("boards", {})
        viewer_board = boards.get(
            viewer_user_id, {"guesses": [], "solved": False, "finished": False, "score_awarded": 0}
        )
        progress = {}
        for p_uid, b in boards.items():
            progress[p_uid] = {
                "emoji_rows": [g["marks"] for g in b.get("guesses", [])],
                "guesses_used": len(b.get("guesses", [])),
                "solved": bool(b.get("solved")),
                "finished": bool(b.get("finished")),
                "score_awarded": int(b.get("score_awarded") or 0),
            }
        return {
            "phase": state.get("phase"),
            "secret_word": state.get("secret_word") if reveal_all else None,
            "my_board": viewer_board,
            "progress": progress,
        }

    if game_type == "riddler":
        answer = state.get("answer") or ""
        return {
            "phase": state.get("phase"),
            "riddle": state.get("riddle"),
            "answer": answer if reveal_all else None,
            "answer_length": len(answer),
            "masked_word": _mask_word(answer, 1 if state.get("hint_revealed") else 0),
            "hint": state.get("hint") if (state.get("hint_revealed") or reveal_all) else None,
            "hint_revealed": bool(state.get("hint_revealed")),
            "solved_user_ids": state.get("solved_user_ids", []),
            "feed": state.get("feed", []),
        }

    # puzzler
    answer = state.get("answer") or ""
    return {
        "kind": state.get("kind"),
        "category": state.get("category"),
        "prompt": state.get("prompt"),
        "scrambled": state.get("scrambled"),
        "phase": state.get("phase"),
        "answer": answer if reveal_all else None,
        "answer_length": len(answer),
        "hint": state.get("hint") if (state.get("hint_revealed") or reveal_all) else None,
        "hint_revealed": bool(state.get("hint_revealed")),
        "solved_user_ids": state.get("solved_user_ids", []),
        "feed": state.get("feed", []),
    }
