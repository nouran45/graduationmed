import argparse
import os

from dotenv import load_dotenv
from pymongo import ASCENDING


def main() -> None:
    parser = argparse.ArgumentParser(description="Prepare MediCheck checkout indexes.")
    parser.add_argument(
        "--apply",
        action="store_true",
        help="Create indexes on the configured development or staging database.",
    )
    args = parser.parse_args()

    load_dotenv(dotenv_path=".env")
    if not os.getenv("MONGO_URI") or not os.getenv("MONGO_DB_NAME"):
        raise SystemExit("Set MONGO_URI and an explicit development or staging MONGO_DB_NAME.")

    from database import (
        checkout_quotes_collection,
        checkouts_collection,
        client,
        orders_collection,
    )

    specs = [
        (
            checkout_quotes_collection,
            [("expires_at", ASCENDING)],
            {"name": "ttl_checkout_quote", "expireAfterSeconds": 0},
        ),
        (
            checkouts_collection,
            [("checkout_reference", ASCENDING)],
            {"name": "uniq_checkout_reference", "unique": True},
        ),
        (
            checkouts_collection,
            [("customer_id", ASCENDING), ("idempotency_key", ASCENDING)],
            {"name": "uniq_checkout_customer_key", "unique": True},
        ),
        (
            checkouts_collection,
            [("customer_id", ASCENDING), ("cart_revision", ASCENDING)],
            {"name": "uniq_checkout_customer_cart_revision", "unique": True},
        ),
        (
            orders_collection,
            [("checkout_id", ASCENDING), ("pharmacy_id", ASCENDING)],
            {
                "name": "uniq_checkout_pharmacy_order_v2",
                "unique": True,
                "partialFilterExpression": {"schema_version": 2},
            },
        ),
        (
            orders_collection,
            [("order_reference", ASCENDING)],
            {
                "name": "uniq_order_reference_v2",
                "unique": True,
                "partialFilterExpression": {"schema_version": 2},
            },
        ),
        (
            orders_collection,
            [("order_id", ASCENDING)],
            {
                "name": "uniq_order_id",
                "unique": True,
                "partialFilterExpression": {"order_id": {"$type": "string"}},
            },
        ),
        (
            orders_collection,
            [("checkout_id", ASCENDING), ("pharmacy_id", ASCENDING)],
            {
                "name": "uniq_checkout_pharmacy_order_v3",
                "unique": True,
                "partialFilterExpression": {"schema_version": 3},
            },
        ),
                (
            checkouts_collection,
            [("customer_id", 1), ("created_at", -1), ("_id", -1)],
            {"name": "checkout_customer_history"},
        ),
        (
            orders_collection,
            [("branch_id", 1), ("status", 1), ("created_at", -1), ("_id", -1)],
            {
                "name": "order_branch_inbox_v2",
                "partialFilterExpression": {"schema_version": 2},
            },
        ),
        (
            orders_collection,
            [("pharmacy_local_id", 1), ("status", 1), ("created_at", -1)],
            {
                "name": "pharmacy_order_inbox_v3",
                "partialFilterExpression": {"schema_version": 3},
            },
        ),
    ]

    try:
        for collection, keys, options in specs:
            name = options["name"]
            if args.apply:
                collection.create_index(keys, **options)
                print(f"OK: {collection.name}.{name}")
            else:
                print(f"Planned: {collection.name}.{name}")
    finally:
        client.close()


if __name__ == "__main__":
    main()