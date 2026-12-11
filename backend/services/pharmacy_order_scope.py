"""Build order filters from a server-authorized pharmacy identity."""

def pharmacy_order_scope(local_id: str, external_id: str, branch_ids=()) -> dict:
    # New orders carry both IDs. Require both, never either: conflicting IDs
    # must not grant two pharmacies access to the same order.
    alternatives = [{"schema_version": 3, "pharmacy_local_id": local_id, "pharmacy_id": external_id}]
    if branch_ids:
        # Old branch-only records may lack pharmacy IDs. If IDs do exist they
        # must agree with the selected pharmacy; a branch alone cannot override.
        alternatives.append({
            "schema_version": 2,
            "branch_id": {"$in": list(branch_ids)},
            "$and": [
                {"$or": [{"pharmacy_local_id": {"$exists": False}}, {"pharmacy_local_id": local_id}]},
                {"$or": [{"pharmacy_id": {"$exists": False}}, {"pharmacy_id": {"$in": [local_id, external_id]}}]},
            ],
        })
    return {"$or": alternatives}
