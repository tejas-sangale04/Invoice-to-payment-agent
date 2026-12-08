import logging

from fastapi import BackgroundTasks, HTTPException
from google.cloud import firestore

from app.models.invoice import Invoice, InvoiceStatus, MatchIssueKind
from app.pipeline.match import normalize_po_number
from app.pipeline.status import transition
from app.services import invoices as svc
from app.services.tasks import enqueue_processing

logger = logging.getLogger(__name__)

REVALIDATABLE = frozenset(
    {
        InvoiceStatus.needs_review,
        InvoiceStatus.on_hold,
    }
)


def is_eligible_for_revalidation(
    invoice: Invoice,
    po_number: str,
) -> bool:
    if invoice.status not in REVALIDATABLE:
        return False

    if invoice.duplicate_of or invoice.ledger_key:
        return False

    if invoice.approved_by or invoice.rejected_by:
        return False

    if invoice.extracted is None:
        return False

    if invoice.validation_issues:
        return False

    if invoice.match_result is None:
        return False

    extracted_po = normalize_po_number(invoice.extracted.po_number)

    matched_po = invoice.match_result.matched_po
    target_po = normalize_po_number(po_number)

    if not target_po:
        return False

    if target_po not in {extracted_po, matched_po}:
        return False

    issues = {issue.kind for issue in invoice.match_result.issues}

    if issues & {
        MatchIssueKind.duplicate,
        MatchIssueKind.possible_duplicate,
        MatchIssueKind.supplier,
    }:
        return False

    return bool(
        issues
        & {
            MatchIssueKind.no_po,
            MatchIssueKind.quantity,
        }
    )


def revalidate_pending_invoices(
    db: firestore.Client,
    po_number: str,
    background: BackgroundTasks,
) -> None:
    logger.info(
        "Checking pending invoices for %s",
        po_number,
    )

    try:
        docs = (
            db.collection("invoices")
            .where(
                filter=firestore.FieldFilter(
                    "status",
                    "in",
                    [status.value for status in REVALIDATABLE],
                )
            )
            .stream()
        )

        for doc in docs:
            try:
                invoice = Invoice(**doc.to_dict())

                if not is_eligible_for_revalidation(invoice, po_number):
                    continue

                svc.reprocess(
                    db,
                    invoice.invoice_id,
                    "system:auto-revalidation",
                )

                try:
                    enqueue_processing(
                        invoice.invoice_id,
                        background,
                    )
                except Exception:
                    logger.exception(
                        "Could not queue invoice %s",
                        invoice.invoice_id,
                    )

                    transition(
                        db,
                        invoice.invoice_id,
                        InvoiceStatus.failed,
                        actor="system:auto-revalidation",
                        action="queue_failed",
                        details="Automatic revalidation could not be queued.",
                        expected_from=InvoiceStatus.received,
                    )
                    continue

                logger.info(
                    "Automatic revalidation queued for %s",
                    invoice.invoice_id,
                )

            except HTTPException as exc:
                logger.warning(
                    "Revalidation skipped for %s: %s",
                    doc.id,
                    exc.detail,
                )

            except Exception:
                logger.exception(
                    "Revalidation failed for %s",
                    doc.id,
                )

    except Exception:
        logger.exception(
            "Could not find pending invoices for %s",
            po_number,
        )
