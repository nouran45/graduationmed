import mongomock
from services.pharmacy_order_scope import pharmacy_order_scope

def test_new_order_requires_both_pharmacy_ids_to_match():
    orders = mongomock.MongoClient().db.orders
    orders.insert_many([
        {"_id": 1, "schema_version": 3, "pharmacy_local_id": "local-a", "pharmacy_id": "sync-a"},
        {"_id": 2, "schema_version": 3, "pharmacy_local_id": "local-a", "pharmacy_id": "sync-b"},
        {"_id": 3, "schema_version": 3, "pharmacy_local_id": "local-b", "pharmacy_id": "sync-a"},
    ])
    assert [x["_id"] for x in orders.find(pharmacy_order_scope("local-a", "sync-a"))] == [1]
    assert list(orders.find(pharmacy_order_scope("local-b", "sync-b"))) == []

def test_legacy_branch_must_not_override_conflicting_pharmacy_ids():
    orders = mongomock.MongoClient().db.orders
    orders.insert_many([
        {"_id": 1, "schema_version": 2, "branch_id": "branch-a"},
        {"_id": 2, "schema_version": 2, "branch_id": "branch-a", "pharmacy_id": "sync-b"},
        {"_id": 3, "schema_version": 2, "branch_id": "branch-a", "pharmacy_local_id": "local-b"},
        {"_id": 4, "schema_version": 2, "branch_id": "branch-a", "pharmacy_id": "local-a"},
    ])
    assert [x["_id"] for x in orders.find(pharmacy_order_scope("local-a", "sync-a", ["branch-a"]))] == [1, 4]
