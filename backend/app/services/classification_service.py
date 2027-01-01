from __future__ import annotations

import re
from app.models.schemas import EvidenceSpan, RequirementRecord, VagueTermFlag


NEGATION_PATTERNS = [
    re.compile(r"\bno\s+[a-z][a-z\s-]{1,40}?\s+(?:needed|required|necessary)\b", re.IGNORECASE),
    re.compile(r"\bwithout\s+(?:a\s+|an\s+|any\s+)?[a-z][a-z\s-]{1,35}\b", re.IGNORECASE),
    re.compile(r"\bdo\s+not\s+(?:need|want|include|add)\b", re.IGNORECASE),
    re.compile(r"\bdon'?t\s+(?:need|want|include|add)\b", re.IGNORECASE),
    re.compile(r"\bnot\s+(?:needed|required|included)\b", re.IGNORECASE),
    re.compile(r"\bno\s+login\b", re.IGNORECASE),
    re.compile(r"\bno\s+accounts?\b", re.IGNORECASE),
    re.compile(r"\bno\s+payments?\b", re.IGNORECASE),
]

TENTATIVE_PATTERNS = [
    re.compile(r"\bmaybe\b", re.IGNORECASE),
    re.compile(r"\bperhaps\b", re.IGNORECASE),
    re.compile(r"\bpossibly\b", re.IGNORECASE),
    re.compile(r"\bmight\b", re.IGNORECASE),
    re.compile(r"\blater\b", re.IGNORECASE),
    re.compile(r"\bphase\s*2\b", re.IGNORECASE),
    re.compile(r"\bnot\s+sure\b", re.IGNORECASE),
    re.compile(r"\bpotentially\b", re.IGNORECASE),
    re.compile(r"\bconsidering\b", re.IGNORECASE),
    re.compile(r"\bthinking\s+about\b", re.IGNORECASE),
    re.compile(r"\bcould\s+add\b", re.IGNORECASE),
]

VAGUE_TERM_CATALOG: dict[str, tuple[str, str]] = {
    "modern": (
        "Visual style is subjective and varies widely across brands and audiences.",
        "Share 2–3 reference websites or brand guidelines defining the desired look.",
    ),
    "simple": (
        "\"Simple\" can refer to minimal page count, reduced features, or restrained visual design.",
        "Confirm which features and pages are intentionally omitted versus simplified in layout.",
    ),
    "user-friendly": (
        "Usability cannot be verified without identifying target users and key tasks.",
        "Specify the primary user flows, device priorities, and accessibility expectations.",
    ),
    "fast": (
        "Performance expectations lack measurable thresholds or hosting assumptions.",
        "Define target load times, expected traffic volume, or Core Web Vitals targets.",
    ),
    "scalable": (
        "Scalability implies different architecture choices for hundreds vs. millions of users.",
        "State expected user count, growth horizon, and data volume.",
    ),
    "affordable": (
        "\"Affordable\" has no defined budget ceiling or cost trade-offs.",
        "Provide a target budget range or priority list for trade-offs.",
    ),
    "professional": (
        "Tone and polish are subjective across industries (corporate, editorial, playful).",
        "Identify reference brands or visual tone guidelines to follow.",
    ),
    "easy to use": (
        "Ease of use depends on user technical familiarity and content workflows.",
        "Clarify who the end users are and whether any onboarding or admin editing is required.",
    ),
    "clean": (
        "\"Clean\" design varies from stark minimalism to structured editorial layouts.",
        "Provide visual references specifying whitespace, typography, and density preferences.",
    ),
    "intuitive": (
        "Intuitiveness is subjective unless tied to specific user journeys.",
        "Specify the top user tasks that must be completed with minimal friction.",
    ),
    "attractive": (
        "\"Attractive\" is subjective and depends on audience and brand positioning.",
        "Share visual references, mood boards, or brand guidelines.",
    ),
    "premium": (
        "\"Premium\" can imply custom editorial design, photography, motion, or typography.",
        "Clarify what visual polish or brand references define a premium result.",
    ),
}


def _matches_any(text: str, patterns: list[re.Pattern[str]]) -> bool:
    return any(p.search(text) for p in patterns)


def _normalize_id(index: int) -> str:
    return f"REQ-{index:03d}"


def enforce_classification_rules(
    original_text: str,
    records: list[RequirementRecord],
    vague_terms: list[VagueTermFlag],
) -> tuple[list[RequirementRecord], list[VagueTermFlag]]:
    """Apply deterministic classification guardrails on top of LLM proposals.

    Rules enforced:
    1. Explicit negations remain Confirmed exclusions (never positive deliverables).
    2. Tentative wording is forced to Unclear (never Confirmed).
    3. Conflicts stay Unclear with all verified quotes retained.
    4. Contextually significant vague terms are captured without unnecessary noise.
    5. Key domain-relevant Missing decisions are checked when absent from the request.
    """
    updated: list[RequirementRecord] = []
    next_index = 1

    for rec in records:
        quote_text = rec.quote or ""
        combined_text = " ".join(
            [quote_text, *(e.quote for e in rec.evidence)]
        ).strip()

        # Rule 1: Missing records must never hold quotes.
        if rec.classification == "Missing":
            updated.append(
                rec.model_copy(
                    update={
                        "quote": None,
                        "evidence": [],
                        "is_conflict": False,
                        "is_tentative": False,
                        "priority": rec.priority or "MEDIUM",
                        "verification_status": "not_applicable",
                    }
                )
            )
            next_index += 1
            continue

        # Rule 1b: Guard against duplicate/short vague-only quotes marked Confirmed as deliverable.
        if (
            rec.classification == "Confirmed"
            and rec.requirement_type == "deliverable"
            and quote_text.strip().lower() in ("website", "good website", "app", "modern website")
        ):
            updated.append(
                rec.model_copy(
                    update={
                        "classification": "Unclear",
                        "priority": "HIGH",
                        "reason": "Too underspecified to commit as a confirmed deliverable without concrete scope.",
                        "clarification_needed": "Which specific pages, screens, or features should be delivered?",
                    }
                )
            )
            next_index += 1
            continue

        # Rule 2: Contradictions must stay Unclear and preserve multiple quotes.
        if rec.is_conflict or len(rec.evidence) > 1:
            updated.append(
                rec.model_copy(
                    update={
                        "classification": "Unclear",
                        "is_conflict": True,
                        "priority": rec.priority or "HIGH",
                        "clarification_needed": rec.clarification_needed
                        or f"Please clarify the conflicting statements regarding: {rec.description}.",
                    }
                )
            )
            next_index += 1
            continue

        # Rule 3: Tentative wording MUST be Unclear (never a Confirmed deliverable).
        if rec.is_tentative or _matches_any(combined_text, TENTATIVE_PATTERNS):
            updated.append(
                rec.model_copy(
                    update={
                        "classification": "Unclear",
                        "is_tentative": True,
                        "priority": rec.priority or "HIGH",
                        "clarification_needed": rec.clarification_needed
                        or f"Should '{rec.description}' be included in this phase or deferred?",
                    }
                )
            )
            next_index += 1
            continue

        # Rule 4: Explicit negations MUST remain Confirmed exclusions.
        if _matches_any(combined_text, NEGATION_PATTERNS) or rec.requirement_type == "exclusion":
            updated.append(
                rec.model_copy(
                    update={
                        "classification": "Confirmed",
                        "requirement_type": "exclusion",
                        "is_tentative": False,
                        "is_conflict": False,
                        "priority": None,
                        "clarification_needed": None,
                    }
                )
            )
            next_index += 1
            continue

        # Rule 5: Confirmed items with unclarified subjective vague term inside a preference -> Unclear.
        lower_q = combined_text.lower()
        contains_vague_pref = rec.requirement_type == "preference" and any(
            re.search(rf"\b{re.escape(term)}\b", lower_q) for term in VAGUE_TERM_CATALOG
        )
        if contains_vague_pref and rec.classification == "Confirmed":
            updated.append(
                rec.model_copy(
                    update={
                        "classification": "Unclear",
                        "priority": rec.priority or "LOW",
                        "reason": "Contains subjective visual or quality wording that requires concrete reference.",
                        "clarification_needed": rec.clarification_needed
                        or "Could you share examples or criteria defining this preference?",
                    }
                )
            )
            next_index += 1
            continue

        # Normalize Confirmed items so they have no stray clarification priority.
        if rec.classification == "Confirmed":
            updated.append(
                rec.model_copy(
                    update={
                        "priority": None,
                        "clarification_needed": None,
                    }
                )
            )
        else:
            updated.append(
                rec.model_copy(
                    update={
                        "priority": rec.priority or "MEDIUM",
                    }
                )
            )
        next_index += 1

    # Rule 6: Detect any catalog vague terms present in original_text not already flagged.
    existing_ranges = {
        (vt.char_start, vt.char_end) for vt in vague_terms if vt.char_start is not None
    }
    existing_exprs = {vt.expression.lower() for vt in vague_terms}
    enriched_vague = list(vague_terms)
    vt_counter = len(enriched_vague) + 1

    for term, (why, decision) in VAGUE_TERM_CATALOG.items():
        if term in existing_exprs:
            continue
        match = re.search(rf"\b{re.escape(term)}\b", original_text, re.IGNORECASE)
        if not match:
            continue
        span = (match.start(), match.end())
        if span in existing_ranges:
            continue
        matched_text = original_text[match.start() : match.end()]
        linked_id = next(
            (
                r.id
                for r in updated
                if r.classification == "Unclear"
                and r.quote
                and term in r.quote.lower()
            ),
            None,
        )
        enriched_vague.append(
            VagueTermFlag(
                id=f"VAG-{vt_counter:03d}",
                expression=matched_text,
                why_ambiguous=why,
                decision_needed=decision,
                char_start=match.start(),
                char_end=match.end(),
                linked_record_id=linked_id,
            )
        )
        existing_ranges.add(span)
        existing_exprs.add(term)
        vt_counter += 1

    # Link existing vague terms to matching Unclear records where possible.
    for idx, vt in enumerate(enriched_vague):
        if vt.linked_record_id:
            continue
        term_lower = vt.expression.lower()
        linked_id = next(
            (
                r.id
                for r in updated
                if r.classification == "Unclear"
                and r.quote
                and term_lower in r.quote.lower()
            ),
            None,
        )
        if linked_id:
            enriched_vague[idx] = vt.model_copy(update={"linked_record_id": linked_id})

    # Rule 7: Ensure critical missing decisions are not overlooked when relevant deliverables exist.
    lower_orig = original_text.lower()
    existing_missing_desc = " ".join(
        r.description.lower() for r in updated if r.classification == "Missing"
    )
    existing_all_desc = " ".join(r.description.lower() for r in updated)

    def _has_missing_topic(keywords: tuple[str, ...]) -> bool:
        return any(k in existing_missing_desc for k in keywords)

    def _add_missing(
        desc: str,
        reason: str,
        question: str,
        priority: str,
        req_type: str = "decision",
    ) -> None:
        nonlocal next_index
        # Pick unique REQ ID.
        used_ids = {r.id for r in updated}
        candidate = _normalize_id(next_index)
        while candidate in used_ids:
            next_index += 1
            candidate = _normalize_id(next_index)
        updated.append(
            RequirementRecord(
                id=candidate,
                description=desc,
                quote=None,
                evidence=[],
                classification="Missing",
                reason=reason,
                clarification_needed=question,
                priority=priority,  # type: ignore[arg-type]
                requirement_type=req_type,  # type: ignore[arg-type]
                is_conflict=False,
                is_tentative=False,
                verification_status="not_applicable",
            )
        )
        next_index += 1

    mentions_website = any(
        w in lower_orig for w in ("website", "web site", "home page", "homepage", "landing page", "menu page")
    )
    mentions_content_owner = any(
        w in lower_orig
        for w in (
            "write the text",
            "write the copy",
            "provide the text",
            "provide the copy",
            "we'll send the text",
            "we will send the text",
            "we'll provide the content",
            "we will provide the content",
            "send the content",
            "copywriter",
        )
    )
    if mentions_website and not mentions_content_owner and not _has_missing_topic(("content", "copy", "text")):
        _add_missing(
            "Page text and content writing responsibility",
            "The request does not specify who will write the copy/text for the pages.",
            "Who will write and supply the text content for the pages?",
            "HIGH",
            "responsibility",
        )

    mentions_contact_form = "contact form" in lower_orig
    mentions_form_details = any(
        w in lower_orig for w in ("fields", "email address", "send submissions", "go to", "inbox", "crm")
    )
    if (
        mentions_contact_form
        and not mentions_form_details
        and not _has_missing_topic(("form field", "contact form", "destination", "submissions"))
    ):
        _add_missing(
            "Contact form fields and submission destination",
            "A contact form is requested without specifying required fields or where submissions should be delivered.",
            "Which fields should the contact form collect, and where should submissions be sent?",
            "MEDIUM",
            "decision",
        )

    mentions_login_positive = (
        ("log in" in lower_orig or "login" in lower_orig or "sign in" in lower_orig)
        and not _matches_any(lower_orig, [re.compile(r"\bno\s+(?:user\s+)?log\s*in\b", re.IGNORECASE)])
        and not _matches_any(lower_orig, [re.compile(r"\bwithout\s+(?:a\s+)?log\s*in\b", re.IGNORECASE)])
    )
    mentions_auth_method = any(
        w in lower_orig for w in ("google", "oauth", "sso", "magic link", "otp", "password", "email/password", "github")
    )
    if (
        mentions_login_positive
        and not mentions_auth_method
        and not _has_missing_topic(("authentication", "auth method", "login method", "sign-in"))
        and "authentication" not in existing_all_desc
    ):
        _add_missing(
            "Authentication method for user login",
            "User login is requested, but the authentication mechanism is not specified.",
            "Which authentication method should users use to log in (e.g., email/password, magic link, or social sign-in)?",
            "MEDIUM",
            "decision",
        )

    mentions_hosting = any(w in lower_orig for w in ("domain", "hosting", "hosted", "deploy on", "vercel", "aws", "netlify"))
    if mentions_website and not mentions_hosting and not _has_missing_topic(("domain", "hosting")):
        _add_missing(
            "Domain and hosting ownership",
            "The request does not state who will purchase, configure, and maintain the domain and hosting.",
            "Who will handle the domain name and hosting setup?",
            "MEDIUM",
            "responsibility",
        )

    # Contextual e-commerce missing decisions (only when commerce/ordering is explicitly mentioned).
    mentions_ecommerce = any(
        w in lower_orig
        for w in ("e-commerce", "ecommerce", "online store", "checkout", "shopping cart", "order online", "sell products")
    )
    mentions_payment_provider = any(
        w in lower_orig for w in ("stripe", "razorpay", "paypal", "upi", "cod", "cash on delivery", "payment gateway", "no payment")
    )
    if mentions_ecommerce and not mentions_payment_provider and not _has_missing_topic(("payment", "gateway", "checkout")):
        _add_missing(
            "Payment provider and accepted methods",
            "Online purchasing/commerce is mentioned without specifying a payment gateway or accepted payment methods.",
            "Which payment provider and payment methods should be supported (e.g., Stripe, Razorpay, cards, UPI, or cash on delivery)?",
            "HIGH",
            "decision",
        )

    mentions_shipping = any(
        w in lower_orig for w in ("shipping", "delivery zone", "fulfilment", "fulfillment", "courier", "pickup only", "digital only")
    )
    if mentions_ecommerce and not mentions_shipping and not _has_missing_topic(("shipping", "fulfilment", "fulfillment", "delivery")):
        _add_missing(
            "Shipping, delivery zones, and fulfilment workflow",
            "An e-commerce or ordering request does not specify shipping regions, rates, or fulfilment handling.",
            "What shipping regions, delivery options, and fulfilment workflow should be supported?",
            "HIGH",
            "decision",
        )

    # Contextual mobile app missing decisions (only when a mobile app is requested).
    mentions_mobile = any(w in lower_orig for w in ("mobile app", "ios app", "android app", "app for customers"))
    mentions_platform = any(w in lower_orig for w in ("ios", "android", "iphone", "play store", "app store", "react native", "flutter"))
    if mentions_mobile and not mentions_platform and not _has_missing_topic(("platform", "ios", "android")):
        _add_missing(
            "Target mobile platforms (iOS / Android)",
            "A mobile app is requested without specifying whether it targets iOS, Android, or both.",
            "Should the mobile app target iOS, Android, or both platforms?",
            "HIGH",
            "decision",
        )

    return updated, enriched_vague
