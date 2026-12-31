from __future__ import annotations

import re
from app.models.schemas import RawExtractedRecord, RawExtractionPayload, RawVagueTerm


def _find_verbatim(text: str, pattern: str) -> str | None:
    match = re.search(pattern, text, re.IGNORECASE)
    return text[match.start() : match.end()] if match else None


def run_deterministic_demo_extraction(request_text: str) -> RawExtractionPayload:
    """Deterministic demo extractor used ONLY when Demo Mode is explicitly active.

    Never invents quotes: every Confirmed/Unclear record pulls an exact regex
    substring directly from request_text.
    """
    records: list[RawExtractedRecord] = []
    vague_terms: list[RawVagueTerm] = []
    idx = 1

    def next_id() -> str:
        nonlocal idx
        val = f"REQ-{idx:03d}"
        idx += 1
        return val

    # 1. Detect bakery / general named website deliverables.
    deliverable_patterns: list[tuple[str, str]] = [
        (r"\b(?:a\s+)?home\s*page\b", "Home page"),
        (r"\b(?:a\s+)?menu\s+page\b", "Menu page"),
        (r"\b(?:an?\s+)?about\s+(?:us\s+)?page\b", "About page"),
        (r"\b(?:a\s+)?services?\s+page\b", "Services page"),
        (r"\b(?:a\s+)?pricing\s+page\b", "Pricing page"),
        (r"\b(?:a\s+)?portfolio\s+page\b", "Portfolio page"),
        (r"\b(?:a\s+)?blog(?:\s+page)?\b", "Blog section"),
        (r"\b(?:a\s+)?gallery(?:\s+page)?\b", "Gallery page"),
        (r"\b(?:a\s+)?contact\s+form\b", "Contact form"),
        (r"\b(?:a\s+)?booking\s+form\b", "Booking form"),
        (r"\b(?:a\s+)?contact\s+page\b", "Contact page"),
        (r"\b(?:a\s+)?dashboard\b", "Dashboard"),
    ]
    for pattern, desc in deliverable_patterns:
        quote = _find_verbatim(request_text, pattern)
        if quote:
            records.append(
                RawExtractedRecord(
                    id=next_id(),
                    description=desc,
                    quote=quote,
                    classification="Confirmed",
                    reason="Explicitly named deliverable in the client request.",
                    requirement_type="deliverable",
                )
            )

    # 2. Detect explicit contradiction on page count (e.g., "five pages" vs "one page").
    five_p = _find_verbatim(request_text, r"\b(?:five|5|four|4|six|6|ten|10|three|3)\s+pages\b")
    one_p = _find_verbatim(request_text, r"\b(?:actually,?\s*)?(?:make\s+it\s+|just\s+)?(?:one|1|single)\s+page\b")
    if five_p and one_p and five_p.lower() != one_p.lower():
        records.append(
            RawExtractedRecord(
                id=next_id(),
                description="Page count scope",
                quote=five_p,
                secondary_quotes=[one_p],
                classification="Unclear",
                reason="Request contains two conflicting statements about the number of pages.",
                clarification_needed="Your request mentions both multiple pages and a single page. Which page count should we plan for?",
                priority="HIGH",
                requirement_type="deliverable",
                is_conflict=True,
            )
        )

    # 3. Detect explicit exclusions (e.g., "No login needed").
    excl_patterns: list[tuple[str, str]] = [
        (r"\bno\s+(?:user\s+)?log\s*in(?:\s+(?:needed|required|necessary))?\b", "No user login"),
        (r"\bno\s+accounts?(?:\s+(?:needed|required|necessary))?\b", "No user accounts"),
        (r"\bno\s+payments?(?:\s+(?:needed|required|necessary))?\b", "No payment processing"),
        (r"\bwithout\s+(?:a\s+)?log\s*in\b", "No user login"),
    ]
    matched_excl_login = False
    for pattern, desc in excl_patterns:
        quote = _find_verbatim(request_text, pattern)
        if quote:
            if "login" in desc.lower():
                matched_excl_login = True
            records.append(
                RawExtractedRecord(
                    id=next_id(),
                    description=desc,
                    quote=quote,
                    classification="Confirmed",
                    reason="Explicitly excluded by the client in the request.",
                    requirement_type="exclusion",
                )
            )

    # 4. Positive user login feature (only when not negated).
    if not matched_excl_login:
        login_quote = _find_verbatim(
            request_text,
            r"\busers?\s+(?:can|should|will|need\s+to)\s+(?:log\s*in|sign\s*in)[^.]*",
        )
        if login_quote:
            records.append(
                RawExtractedRecord(
                    id=next_id(),
                    description="User login capability",
                    quote=login_quote.strip(),
                    classification="Confirmed",
                    reason="User login capability is explicitly requested.",
                    requirement_type="feature",
                )
            )

    # 5. Client responsibilities.
    resp_patterns: list[tuple[str, str]] = [
        (
            r"\bwe(?:'ll|\s+will)\s+(?:send|provide|supply)\s+the\s+(?:photos?|photographs?|images?|pictures?)\b",
            "Client provides photographs",
        ),
        (
            r"\bwe(?:'ll|\s+will)\s+(?:send|provide|supply)\s+the\s+logo\b",
            "Client provides logo",
        ),
        (
            r"\bwe(?:'ll|\s+will)\s+(?:write|send|provide|supply)\s+the\s+(?:text|copy|content)\b",
            "Client provides page text/content",
        ),
    ]
    for pattern, desc in resp_patterns:
        quote = _find_verbatim(request_text, pattern)
        if quote:
            records.append(
                RawExtractedRecord(
                    id=next_id(),
                    description=desc,
                    quote=quote,
                    classification="Confirmed",
                    reason="Client explicitly stated this responsibility.",
                    requirement_type="responsibility",
                )
            )

    # 6. Tentative features.
    tentative_patterns: list[tuple[str, str, str]] = [
        (
            r"\bmaybe\s+customers?\s+can\s+order\s+online(?:\s+later)?\b",
            "Online ordering",
            "Should online ordering be included in this project, or left for a later phase?",
        ),
        (
            r"\bmaybe\s+(?:add\s+)?payment(?:s|\s+functionality)?(?:\s+later)?\b",
            "Payment functionality",
            "Should payment functionality be part of this initial scope or deferred to a future phase?",
        ),
        (
            r"\b(?:maybe|perhaps|possibly|might)\s+[^.!?\n]{3,65}",
            "Tentative additional feature",
            "Should this tentatively mentioned item be included in the current scope or deferred?",
        ),
    ]
    seen_tentative_spans: list[str] = []
    for pattern, desc, question in tentative_patterns:
        quote = _find_verbatim(request_text, pattern)
        if quote and not any(q.lower() in quote.lower() or quote.lower() in q.lower() for q in seen_tentative_spans):
            seen_tentative_spans.append(quote)
            records.append(
                RawExtractedRecord(
                    id=next_id(),
                    description=desc,
                    quote=quote.strip().rstrip(".,;"),
                    classification="Unclear",
                    reason="Tentative wording with no confirmed scope or phase commitment.",
                    clarification_needed=question,
                    priority="HIGH",
                    requirement_type="feature",
                    is_tentative=True,
                )
            )

    # 7. Ambiguous deadlines (e.g., "before Diwali", "ASAP", "next month").
    deadline_patterns: list[tuple[str, str]] = [
        (r"\bbefore\s+(?:diwali|christmas|easter|new\s+year|launch)\b", "Launch deadline lacks an exact calendar date and year."),
        (r"\b(?:asap|as\s+soon\s+as\s+possible|soon|next\s+month|next\s+week)\b", "Relative or urgent timeline without a specific date."),
    ]
    for pattern, reason in deadline_patterns:
        quote = _find_verbatim(request_text, pattern)
        if quote:
            records.append(
                RawExtractedRecord(
                    id=next_id(),
                    description="Launch date",
                    quote=quote,
                    classification="Unclear",
                    reason=reason,
                    clarification_needed="What exact calendar date should the project be live?",
                    priority="HIGH",
                    requirement_type="deadline",
                )
            )
            break

    # 8. Vague visual / quality terms.
    vague_checks: list[tuple[str, str, str, str]] = [
        (
            r"\bmodern\s+(?:website|site|design|look|app)\b",
            "Visual style",
            "\"Modern\" is subjective and can mean very different aesthetics.",
            "Could you share two or three reference websites whose look you consider \"modern\"?",
        ),
        (
            r"\bmodern\b",
            "Visual style",
            "\"Modern\" is subjective and varies widely between brands.",
            "Could you share two or three reference websites whose look you consider \"modern\"?",
        ),
        (
            r"\buser-friendly\b",
            "Usability expectation",
            "\"User-friendly\" is subjective without concrete user flows or criteria.",
            "Which primary user tasks must feel effortless, and what devices should be prioritized?",
        ),
        (
            r"\bsimple\b",
            "Simplicity expectation",
            "\"Simple\" can mean minimal pages, fewer features, or restrained visual design.",
            "Should simplicity mean fewer features/pages, a minimal visual layout, or both?",
        ),
        (
            r"\bfast\b",
            "Performance expectation",
            "\"Fast\" lacks a measurable target or hosting budget.",
            "Are there specific page-load speed or traffic targets we should design for?",
        ),
        (
            r"\bscalable\b",
            "Scalability expectation",
            "\"Scalable\" means different architectures depending on expected traffic and data.",
            "What expected user count or traffic volume should the architecture support?",
        ),
    ]
    flagged_exprs: set[str] = set()
    for pattern, desc, why, decision in vague_checks:
        quote = _find_verbatim(request_text, pattern)
        if not quote:
            continue
        key = quote.lower().split()[0]
        if key in flagged_exprs:
            continue
        flagged_exprs.add(key)
        records.append(
            RawExtractedRecord(
                id=next_id(),
                description=desc,
                quote=quote,
                classification="Unclear",
                reason=why,
                clarification_needed=decision,
                priority="LOW",
                requirement_type="preference",
            )
        )
        vague_terms.append(
            RawVagueTerm(
                expression=quote,
                why_ambiguous=why,
                decision_needed=decision,
                quote=quote,
            )
        )

    # 9. Extract project objective only if a clear bakery/business site statement is present.
    obj_quote = _find_verbatim(request_text, r"\bwebsite\s+for\s+(?:our\s+|my\s+)?[a-z][a-z\s]{2,35}")
    objective = None
    if obj_quote:
        objective = f"Build a {obj_quote.strip()}"

    # 10. If no specific deliverable matched at all, capture a fallback honest notice record if "website" is mentioned.
    if not records:
        web_q = _find_verbatim(request_text, r"\b(?:website|web\s+app|application|app|platform|portal|landing\s+page)\b")
        if web_q:
            records.append(
                RawExtractedRecord(
                    id=next_id(),
                    description="General software/web project request",
                    quote=web_q,
                    classification="Unclear",
                    reason="A general project type is mentioned without concrete deliverables or scope.",
                    clarification_needed="Which specific pages, screens, or features must be included in the initial scope?",
                    priority="HIGH",
                    requirement_type="deliverable",
                )
            )

    return RawExtractionPayload(
        project_objective=objective,
        project_objective_quote=obj_quote,
        records=records,
        vague_terms=vague_terms,
    )
