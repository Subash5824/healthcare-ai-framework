"""Negation-aware urgent symptom screening against Supabase active rules."""

import re
from typing import Any

from supabase import Client

NEGATION_WORDS = {"no", "not", "without", "denies", "deny", "never", "none"}


def _is_negated(text_lower: str, match_start: int) -> bool:
    """Check up to 3 words immediately preceding a pattern match for negation."""
    prefix = text_lower[:match_start]
    words = re.findall(r"[a-z]+", prefix)[-3:]
    if any(w in NEGATION_WORDS for w in words):
        return True
    if "no longer" in " ".join(words):
        return True
    return False


def run_urgent_check(supabase: Client, text: str) -> dict[str, Any]:
    """Screen symptom text against active Supabase urgent rules with 3-word negation window."""
    response = supabase.table("rules").select("pattern, severity").eq("active", True).execute()
    rules = response.data or []

    text_lower = text.lower()
    negated_matches: list[dict[str, Any]] = []

    for rule in rules:
        raw_pattern = str(rule.get("pattern", "")).strip()
        if not raw_pattern:
            continue
        pat_lower = raw_pattern.lower()

        matches = list(re.finditer(re.escape(pat_lower), text_lower))
        if not matches:
            continue

        has_non_negated = any(not _is_negated(text_lower, m.start()) for m in matches)
        if has_non_negated:
            return {
                "urgent": True,
                "matched_pattern": raw_pattern,
                "negated": False,
            }

        negated_matches.append({"pattern": raw_pattern, "negated": True})

    return {
        "urgent": False,
        "matched_pattern": None,
        "negated_matches": negated_matches,
    }
