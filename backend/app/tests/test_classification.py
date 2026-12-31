from __future__ import annotations

import pytest

from app.core.config import Settings
from app.services.extraction_service import AnalysisPipelineService
from app.services.llm_service import LLMService


def _make_deterministic_pipeline() -> AnalysisPipelineService:
    """Force deterministic mode so unit tests never consume live API quota or require network."""
    return AnalysisPipelineService(
        llm_service=LLMService(config=Settings(llm_provider="demo", enable_demo_fallback_when_no_key=True))
    )


@pytest.mark.asyncio
async def test_clear_requirements():
    """TEST 1: Named pages and contact form are Confirmed."""
    text = "We need a website with a homepage, menu page and contact form."
    pipeline = _make_deterministic_pipeline()
    res = await pipeline.analyze(text)

    confirmed = [r for r in res.records if r.classification == "Confirmed"]
    descs = {r.description.lower() for r in confirmed}
    assert "home page" in descs
    assert "menu page" in descs
    assert "contact form" in descs
    assert all(r.quote and r.quote in text for r in confirmed)


@pytest.mark.asyncio
async def test_tentative_requirement():
    """TEST 2: Tentative online ordering is Unclear and NOT in deliverables checklist."""
    text = "We need a home page. Maybe customers can order online later."
    pipeline = _make_deterministic_pipeline()
    res = await pipeline.analyze(text)

    ordering = [r for r in res.records if "order" in r.description.lower()]
    assert ordering
    assert all(r.classification == "Unclear" for r in ordering)
    assert all(r.is_tentative for r in ordering)
    assert all("order" not in item.label.lower() for item in res.deliverables_checklist)


@pytest.mark.asyncio
async def test_explicit_exclusion():
    """TEST 3: 'No login required.' is a Confirmed exclusion, never a deliverable."""
    text = "We need a home page. No login required."
    pipeline = _make_deterministic_pipeline()
    res = await pipeline.analyze(text)

    exclusions = [r for r in res.records if r.requirement_type == "exclusion"]
    assert exclusions
    assert all(r.classification == "Confirmed" for r in exclusions)
    assert any("login" in e.label.lower() for e in res.exclusions_list)
    assert all("login" not in d.label.lower() for d in res.deliverables_checklist)


@pytest.mark.asyncio
async def test_contradiction_retains_both_quotes():
    """TEST 4: Conflicting page counts retain both quotes and stay Unclear."""
    text = "Build five pages. Actually, make it one page."
    pipeline = _make_deterministic_pipeline()
    res = await pipeline.analyze(text)

    conflicts = [r for r in res.records if r.is_conflict]
    assert len(conflicts) == 1
    conflict = conflicts[0]
    assert conflict.classification == "Unclear"
    assert len(conflict.evidence) >= 2
    assert all(span.quote in text for span in conflict.evidence)


@pytest.mark.asyncio
async def test_mixed_requirement_login_and_missing_auth():
    """TEST 5: Login is Confirmed; authentication method remains Missing."""
    text = "We need a website where users can log in using an account."
    pipeline = _make_deterministic_pipeline()
    res = await pipeline.analyze(text)

    login_records = [
        r for r in res.records if r.classification == "Confirmed" and "login" in r.description.lower()
    ]
    missing_auth = [
        r for r in res.records if r.classification == "Missing" and "auth" in r.description.lower()
    ]
    assert login_records
    assert missing_auth


@pytest.mark.asyncio
async def test_missing_responsibility():
    """TEST 6: Content-writing responsibility raised as Missing without invented quote."""
    text = "We need a website with a homepage and contact form."
    pipeline = _make_deterministic_pipeline()
    res = await pipeline.analyze(text)

    content_missing = [
        r
        for r in res.records
        if r.classification == "Missing"
        and any(k in r.description.lower() for k in ("content", "text", "copy"))
    ]
    assert content_missing
    assert all(r.quote is None and r.evidence == [] for r in content_missing)


@pytest.mark.asyncio
async def test_subjective_language_flagged():
    """TEST 7: Vague terms like 'modern' and 'user-friendly' flagged as Unclear."""
    text = "We need a modern and user-friendly website."
    pipeline = _make_deterministic_pipeline()
    res = await pipeline.analyze(text)

    exprs = {vt.expression.lower() for vt in res.vague_terms}
    assert any("modern" in e for e in exprs)
    assert any("user-friendly" in e for e in exprs)
    assert any(r.classification == "Unclear" for r in res.records)


@pytest.mark.asyncio
async def test_multiple_requirements_in_one_sentence():
    """TEST 10: Long multi-requirement request is split atomically."""
    text = (
        "Hi! We need a modern website for our bakery with a home page, a menu page "
        "and a contact form. Maybe customers can order online later. We want it live "
        "before Diwali. No login needed. We'll send the photos."
    )
    pipeline = _make_deterministic_pipeline()
    res = await pipeline.analyze(text)

    assert res.summary.confirmed_count >= 5
    assert res.summary.unclear_count >= 3
    assert res.summary.missing_count >= 2
    assert res.consistency.passed is True
    assert res.project_brief.confirmed_deliverables
    assert res.project_brief.confirmed_exclusions
    assert res.project_brief.client_responsibilities
    assert res.clarification_questions
