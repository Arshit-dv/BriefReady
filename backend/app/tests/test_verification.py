from __future__ import annotations

from app.models.schemas import RawExtractedRecord, RawExtractionPayload
from app.services.verification_service import locate_exact_substring, verify_extraction


def test_exact_substring_locator_preserves_offsets():
    text = "We need a website with a homepage, menu page and contact form."
    span = locate_exact_substring(text, "menu page")
    assert span is not None
    start, end = span
    assert text[start:end] == "menu page"


def test_fabricated_quote_is_rejected():
    """TEST 8: Fabricated quote that does not exist in input must be rejected."""
    text = "We need a website with a home page and a contact form."
    payload = RawExtractionPayload(
        records=[
            RawExtractedRecord(
                id="REQ-001",
                description="Home page",
                quote="a home page",
                classification="Confirmed",
                reason="Explicitly requested.",
                requirement_type="deliverable",
            ),
            RawExtractedRecord(
                id="REQ-002",
                description="Mobile app",
                quote="and an iOS mobile app",
                classification="Confirmed",
                reason="Fabricated by model.",
                requirement_type="deliverable",
            ),
        ]
    )

    result = verify_extraction(text, payload)
    assert len(result.verified_records) == 1
    assert result.verified_records[0].id == "REQ-001"
    assert len(result.rejected_records) == 1
    assert result.rejected_records[0].id == "REQ-002"
    assert result.has_quote_failures is True


def test_missing_record_never_carries_quote():
    text = "We need a website with a home page."
    payload = RawExtractionPayload(
        records=[
            RawExtractedRecord(
                id="REQ-001",
                description="Content writing responsibility",
                quote="invented quote",
                classification="Missing",
                reason="Not mentioned.",
                priority="HIGH",
                requirement_type="responsibility",
            )
        ]
    )

    result = verify_extraction(text, payload)
    assert len(result.verified_records) == 1
    rec = result.verified_records[0]
    assert rec.classification == "Missing"
    assert rec.quote is None
    assert rec.evidence == []
    assert rec.verification_status == "not_applicable"
