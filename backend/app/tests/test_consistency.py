from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.models.schemas import (
    DeliverableItem,
    ProjectBrief,
    RawExtractedRecord,
    RawExtractionPayload,
    RequirementRecord,
)
from app.services.consistency_service import validate_consistency
from app.services.extraction_service import AnalysisPipelineService
from app.services.llm_service import LLMService, LLMTimeoutError


def test_consistency_catches_excluded_item_in_checklist():
    text = "We need a home page. No login required."
    records = [
        RequirementRecord(
            id="REQ-001",
            description="No login required",
            quote="No login required",
            evidence=[],
            classification="Confirmed",
            reason="Explicit exclusion",
            requirement_type="exclusion",
        )
    ]
    brief = ProjectBrief(confirmed_exclusions=["No login required"])
    checklist = [
        DeliverableItem(
            id="DEL-001",
            label="No login required",
            source_record_id="REQ-001",
            evidence_quote="No login required",
        )
    ]
    exclusions = [
        DeliverableItem(
            id="EXC-001",
            label="No login required",
            source_record_id="REQ-001",
            evidence_quote="No login required",
        )
    ]
    report = validate_consistency(text, records, brief, checklist, exclusions, [])
    assert report.passed is False
    failed_names = {c.check_name for c in report.checks if not c.passed}
    assert "Exclusions separated from deliverables" in failed_names


def test_api_timeout_returns_error_not_false_success(monkeypatch):
    """TEST 9: Simulated LLM timeout returns HTTP 504 with clear error."""

    async def fake_extract(self, request_text: str, retry_feedback=None):
        raise LLMTimeoutError("Simulated AI provider timeout.")

    monkeypatch.setattr(LLMService, "extract_requirements", fake_extract)

    client = TestClient(app)
    response = client.post(
        "/api/analyze",
        json={"request_text": "We need a website with a home page."},
    )
    assert response.status_code == 504
    assert "timeout" in response.json()["detail"].lower()


@pytest.mark.asyncio
async def test_retry_once_on_fabricated_quote():
    """Pipeline retries once when live LLM returns an unverified quote."""
    calls = 0

    class MockLLM(LLMService):
        async def extract_requirements(self, request_text: str, retry_feedback=None):
            nonlocal calls
            calls += 1
            if calls == 1:
                return (
                    RawExtractionPayload(
                        records=[
                            RawExtractedRecord(
                                id="REQ-001",
                                description="Home page",
                                quote="completely fabricated quote",
                                classification="Confirmed",
                                reason="Bad quote on attempt 1",
                                requirement_type="deliverable",
                            )
                        ]
                    ),
                    "openai",
                    "mock-model",
                    False,
                )
            return (
                RawExtractionPayload(
                    records=[
                        RawExtractedRecord(
                            id="REQ-001",
                            description="Home page",
                            quote="a home page",
                            classification="Confirmed",
                            reason="Corrected verbatim quote on attempt 2",
                            requirement_type="deliverable",
                        )
                    ]
                ),
                "openai",
                "mock-model",
                False,
            )

    pipeline = AnalysisPipelineService(llm_service=MockLLM())
    res = await pipeline.analyze("We need a home page and a contact form.")
    assert calls == 2
    assert res.rejected_records == []
    assert any(r.quote == "a home page" for r in res.records)


def test_health_endpoint():
    client = TestClient(app)
    response = client.get("/api/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["mode"] in ("demo", "live")


def test_empty_request_validation():
    client = TestClient(app)
    response = client.post("/api/analyze", json={"request_text": "   "})
    assert response.status_code == 422
