"""Idempotent delivery of persisted checkout orders to PharmaSync."""
from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone
from typing import Any
from uuid import uuid4

from database import orders_collection
from services.syncbridge_client import SyncBridgeClient, SyncBridgeError

logger = logging.getLogger(__name__)
STALE_SEND_AFTER = timedelta(minutes=2)
MAX_RETRY_DELAY = timedelta(minutes=15)


def _pharmasync_payload(order: dict[str, Any]) -> dict[str, Any]:
    items = []
    for line in order["lines"]:
        product_id = line["product_id"]
        if not isinstance(product_id, str) or not product_id.isdecimal():
            raise ValueError("invalid_product_id")
        items.append({
            "product_id": int(product_id),
            "quantity_packs": line["quantity"],
        })

    customer = order.get("customer") or {}
    payload: dict[str, Any] = {
        "idempotency_key": order["order_id"],
        "pharmacy_id": order["pharmacy_id"],
        "contact_name": customer.get("name", "Customer"),
        "contact_phone": customer.get("contact_phone"),
        "items": items,
    }
    if order.get("fulfilment_method") == "delivery":
        address = order.get("delivery_address")
        if not isinstance(address, str) or not address.strip():
            raise ValueError("missing_delivery_address")
        payload["delivery_address"] = address.strip()
    if not isinstance(payload["contact_phone"], str) or not payload["contact_phone"].strip():
        raise ValueError("missing_contact_phone")
    return payload


def dispatch_pending_order(order_id: str, *, now: datetime | None = None) -> str:
    now = now or datetime.now(timezone.utc)
    stale_before = now - STALE_SEND_AFTER
    lock_id = uuid4().hex
    claim = {
        "order_id": order_id,
        "status": "pending_pharmacy",
        "$or": [
            {
                "$and": [
                    {"fulfilment.status": "pending_send"},
                    {"$or": [
                        {"fulfilment.next_retry_at": {"$lte": now}},
                        {"fulfilment.next_retry_at": {"$exists": False}},
                    ]},
                ]
            },
            {
                "$and": [
                    {"fulfilment.status": "sending"},
                    {"fulfilment.started_at": {"$lt": stale_before}},
                ]
            },
        ],
    }
    order = orders_collection.find_one_and_update(
        claim,
        {
            "$set": {
                "fulfilment.status": "sending",
                "fulfilment.lock_id": lock_id,
                "fulfilment.started_at": now,
            },
            "$inc": {"fulfilment.attempts": 1},
        },
        return_document=True,
    )
    if order is None:
        current = orders_collection.find_one(
            {"order_id": order_id},
            {"fulfilment.status": 1},
        )
        return (current or {}).get("fulfilment", {}).get("status", "missing")

    attempts = order.get("fulfilment", {}).get("attempts", 1)
    try:
        result = SyncBridgeClient.from_environment().create_order(
            _pharmasync_payload(order)
        )
    except (SyncBridgeError, ValueError) as exc:
        delay_seconds = min(30 * (2 ** min(max(attempts - 1, 0), 5)), int(MAX_RETRY_DELAY.total_seconds()))
        if isinstance(exc, SyncBridgeError) and exc.status_code:
            error_code = f"http_{exc.status_code}"
        elif isinstance(exc, ValueError) and str(exc) in {
            "invalid_product_id",
            "missing_contact_phone",
            "missing_delivery_address",
        }:
            error_code = str(exc)
        else:
            error_code = "upstream_unavailable"
        orders_collection.update_one(
            {"order_id": order_id, "fulfilment.lock_id": lock_id},
            {
                "$set": {
                    "fulfilment.status": "pending_send",
                    "fulfilment.last_error_code": error_code,
                    "fulfilment.next_retry_at": now + timedelta(seconds=delay_seconds),
                    "updated_at": now,
                },
                "$unset": {"fulfilment.lock_id": "", "fulfilment.started_at": ""},
            },
        )
        logger.warning("PharmaSync order delivery deferred (%s).", error_code)
        return "pending_send"

    changes = {
        "fulfilment.status": "reserved",
        "fulfilment.external_order_id": result["order_id"],
        "fulfilment.upstream_status": result["status"],
        "fulfilment.reserved_at": now,
        "updated_at": now,
    }
    updated = orders_collection.update_one(
        {"order_id": order_id, "fulfilment.lock_id": lock_id},
        {
            "$set": changes,
            "$unset": {
                "fulfilment.lock_id": "",
                "fulfilment.started_at": "",
                "fulfilment.next_retry_at": "",
                "fulfilment.last_error_code": "",
            },
        },
    )
    if updated.matched_count != 1:
        logger.error("PharmaSync accepted order delivery but the local order lock was lost.")
        return "sending"
    orders_collection.update_one(
        {
            "order_id": order_id,
            "status": {"$in": ["cancelled", "rejected"]},
        },
        {
            "$set": {
                "fulfilment.remote_status_target": "cancelled",
                "fulfilment.remote_status_sync": "pending",
                "fulfilment.remote_status_next_retry_at": now,
            }
        },
    )
    return "reserved"


def retry_pending_orders(*, limit: int = 20) -> int:
    now = datetime.now(timezone.utc)
    due = orders_collection.find(
        {
            "status": "pending_pharmacy",
            "$or": [
                {
                    "$and": [
                        {"fulfilment.status": "pending_send"},
                        {"$or": [
                            {"fulfilment.next_retry_at": {"$lte": now}},
                            {"fulfilment.next_retry_at": {"$exists": False}},
                        ]},
                    ]
                },
                {
                    "$and": [
                        {"fulfilment.status": "sending"},
                        {"fulfilment.started_at": {"$lt": now - STALE_SEND_AFTER}},
                    ]
                },
            ],
        },
        {"order_id": 1},
    ).sort("created_at", 1).limit(limit)

    attempted = 0
    for order in due:
        attempted += 1
        try:
            dispatch_pending_order(order["order_id"], now=now)
        except Exception:
            logger.exception("Unexpected failure retrying a pending pharmacy order.")
    return attempted


def retry_pending_order_statuses(*, limit: int = 20) -> int:
    now = datetime.now(timezone.utc)
    due = orders_collection.find(
        {
            "fulfilment.external_order_id": {"$type": "int"},
            "$or": [
                {
                    "$and": [
                        {"fulfilment.remote_status_sync": "pending"},
                        {"$or": [
                            {"fulfilment.remote_status_next_retry_at": {"$lte": now}},
                            {"fulfilment.remote_status_next_retry_at": {"$exists": False}},
                        ]},
                    ]
                },
                {
                    "$and": [
                        {"fulfilment.remote_status_sync": "sending"},
                        {"fulfilment.remote_status_started_at": {"$lt": now - STALE_SEND_AFTER}},
                    ]
                },
            ],
        },
        {"order_id": 1},
    ).sort("updated_at", 1).limit(limit)

    attempted = 0
    for order in due:
        attempted += 1
        order_id = order.get("order_id")
        if not isinstance(order_id, str):
            continue
        lock_id = uuid4().hex
        claimed = orders_collection.find_one_and_update(
            {
                "order_id": order_id,
                "$or": [
                    {
                        "$and": [
                            {"fulfilment.remote_status_sync": "pending"},
                            {"$or": [
                                {"fulfilment.remote_status_next_retry_at": {"$lte": now}},
                                {"fulfilment.remote_status_next_retry_at": {"$exists": False}},
                            ]},
                        ]
                    },
                    {
                        "$and": [
                            {"fulfilment.remote_status_sync": "sending"},
                            {"fulfilment.remote_status_started_at": {"$lt": now - STALE_SEND_AFTER}},
                        ]
                    },
                ],
            },
            {
                "$set": {
                    "fulfilment.remote_status_sync": "sending",
                    "fulfilment.remote_status_lock_id": lock_id,
                    "fulfilment.remote_status_started_at": now,
                },
                "$inc": {"fulfilment.remote_status_attempts": 1},
            },
            return_document=True,
        )
        if claimed is None:
            continue

        target = claimed.get("fulfilment", {}).get("remote_status_target")
        external_id = claimed.get("fulfilment", {}).get("external_order_id")
        attempts = claimed.get("fulfilment", {}).get("remote_status_attempts", 1)
        try:
            if target not in {"confirmed", "cancelled", "completed"}:
                raise ValueError("invalid_remote_status")
            SyncBridgeClient.from_environment().change_order_status(external_id, target)
        except (SyncBridgeError, ValueError) as exc:
            delay_seconds = min(
                30 * (2 ** min(max(attempts - 1, 0), 5)),
                int(MAX_RETRY_DELAY.total_seconds()),
            )
            error_code = (
                f"http_{exc.status_code}"
                if isinstance(exc, SyncBridgeError) and exc.status_code
                else str(exc) if isinstance(exc, ValueError) and str(exc) == "invalid_remote_status"
                else "upstream_unavailable"
            )
            orders_collection.update_one(
                {
                    "order_id": order_id,
                    "fulfilment.remote_status_lock_id": lock_id,
                    "fulfilment.remote_status_target": target,
                },
                {
                    "$set": {
                        "fulfilment.remote_status_sync": "pending",
                        "fulfilment.remote_status_last_error_code": error_code,
                        "fulfilment.remote_status_next_retry_at": now + timedelta(seconds=delay_seconds),
                    },
                    "$unset": {
                        "fulfilment.remote_status_lock_id": "",
                        "fulfilment.remote_status_started_at": "",
                    },
                },
            )
            logger.warning("PharmaSync order status update deferred (%s).", error_code)
            continue

        orders_collection.update_one(
            {
                "order_id": order_id,
                "fulfilment.remote_status_lock_id": lock_id,
                "fulfilment.remote_status_target": target,
            },
            {
                "$set": {
                    "fulfilment.remote_status_sync": "synced",
                    "fulfilment.remote_status_synced_at": now,
                },
                "$unset": {
                    "fulfilment.remote_status_lock_id": "",
                    "fulfilment.remote_status_started_at": "",
                    "fulfilment.remote_status_next_retry_at": "",
                    "fulfilment.remote_status_last_error_code": "",
                },
            },
        )
    return attempted
