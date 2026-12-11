from bson import ObjectId

from database import db, users
from tests.conftest import auth


def test_pharmacy_application_requires_shared_valid_session(client):
    assert client.get("/api/pharmacy-applications/me").status_code == 401
    assert client.get(
        "/api/pharmacy-applications/me",
        headers={"Authorization": "Bearer invalid"},
    ).status_code == 401

    headers, _ = auth(client, "portal-session@example.com")
    response = client.get("/api/pharmacy-applications/me", headers=headers)
    assert response.status_code == 200
    assert response.json() is None

    assert client.post("/logout", headers=headers).status_code == 200
    assert client.get("/api/pharmacy-applications/me", headers=headers).status_code == 401


def test_pending_application_is_visible_only_to_its_signed_in_user(client):
    owner_headers, owner_id = auth(client, "pending-owner@example.com")
    other_headers, _ = auth(client, "pending-other@example.com")
    db["pharmacy_applications"].insert_one({
        "application_id": "pending-test",
        "user_id": owner_id,
        "pharmacy_name": "Pending Test",
        "pharmasync_id": "pending-pharmacy",
        "license_number": "TEST-LIC",
        "phone": "01000000",
        "email": "pending-owner@example.com",
        "status": "pending",
    })

    owner_response = client.get("/api/pharmacy-applications/me", headers=owner_headers)
    other_response = client.get("/api/pharmacy-applications/me", headers=other_headers)
    assert owner_response.status_code == 200
    assert owner_response.json()["status"] == "pending"
    assert other_response.status_code == 200
    assert other_response.json() is None


def test_approved_pharmacy_access_uses_only_each_session_link(client, monkeypatch):
    owner_a, user_a = auth(client, "approved-a@example.com")
    owner_b, user_b = auth(client, "approved-b@example.com")
    for user_id, email, pharmacy_id in (
        (user_a, "approved-a@example.com", "pharmacy-a"),
        (user_b, "approved-b@example.com", "pharmacy-b"),
    ):
        users.update_one(
            {"_id": ObjectId(user_id)},
            {"$set": {"role": "pharmacy_owner", "pharmasync_id": pharmacy_id}},
        )
        db["pharmacy_applications"].insert_one({
            "application_id": f"approved-{pharmacy_id}",
            "user_id": user_id,
            "pharmacy_name": pharmacy_id,
            "pharmasync_id": pharmacy_id,
            "status": "approved",
        })

    from routers import pharmacy_portal

    sync = type("Sync", (), {"pharmacy_inventory": lambda self, pharmacy_id, **kwargs: {"pharmacy_id": pharmacy_id}})()
    monkeypatch.setattr(pharmacy_portal, "sync_client", lambda: sync)

    result_a = client.get("/api/pharmacy-portal/inventory", headers=owner_a)
    attempted_override = client.get(
        "/api/pharmacy-portal/inventory?pharmacy_id=pharmacy-a",
        headers=owner_b,
    )
    assert result_a.status_code == attempted_override.status_code == 200
    assert result_a.json()["pharmacy_id"] == "pharmacy-a"
    assert attempted_override.json()["pharmacy_id"] == "pharmacy-b"


def test_active_pharmacist_membership_can_read_approved_inventory(client, monkeypatch):
    pharmacist_headers, pharmacist_id = auth(client, "inventory-pharmacist@example.com")
    local_id = "local-inventory-pharmacy"
    external_id = "sync-inventory-pharmacy"

    users.update_one(
        {"_id": ObjectId(pharmacist_id)},
        {"$set": {
            "role": "pharmacy_owner",
            "pharmacy_id": local_id,
            "pharmasync_id": external_id,
        }},
    )
    db["pharmacies"].insert_one({
        "id": local_id,
        "pharmasync_id": external_id,
        "owner_user_id": pharmacist_id,
        "verification_status": "approved",
    })
    db["pharmacy_applications"].insert_one({
        "application_id": "approved-inventory-pharmacy",
        "user_id": pharmacist_id,
        "pharmacy_id": local_id,
        "pharmasync_id": external_id,
        "pharmacy_name": "Inventory Pharmacy",
        "status": "approved",
    })
    db["pharmacy_staff"].insert_one({
        "user_id": ObjectId(pharmacist_id),
        "pharmacy_id": local_id,
        "staff_role": "pharmacist",
        "active": True,
    })

    from routers import pharmacy_portal

    monkeypatch.setattr(
        pharmacy_portal,
        "sync_client",
        lambda: type("Sync", (), {
            "pharmacy_inventory": lambda self, pharmacy_id, **_kwargs: {
                "pharmacy_id": pharmacy_id,
            },
        })(),
    )
    response = client.get(
        "/api/pharmacy-portal/inventory",
        headers=pharmacist_headers,
    )

    assert response.status_code == 200, response.text
    assert response.json()["pharmacy_id"] == external_id
