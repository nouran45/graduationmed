from datetime import datetime, timezone

from bson import ObjectId

from database import orders_collection
from tests.conftest import auth
from tests.test_authorization import setup_pharmacy


def test_pharmacy_inbox_is_scoped_to_authorized_branch(client):
    owner_a, _ = auth(client, "inbox-owner-a@example.com")
    owner_b, _ = auth(client, "inbox-owner-b@example.com")
    customer, customer_id = auth(client, "inbox-customer@example.com")

    _, branch_a = setup_pharmacy(client, owner_a, name="Inbox Pharmacy A")
    _, branch_b = setup_pharmacy(client, owner_b, name="Inbox Pharmacy B")

    reference_a = f"MC-{ObjectId()}"
    reference_b = f"MC-{ObjectId()}"

    for branch_id, reference in (
        (branch_a, reference_a),
        (branch_b, reference_b),
    ):
        orders_collection.insert_one({
            "schema_version": 2,
            "branch_id": branch_id,
            "customer_id": ObjectId(customer_id),
            "order_reference": reference,
            "status": "pending_pharmacy",
            "created_at": datetime.now(timezone.utc),
            "fulfilment_method": "pickup",
            "payment_method": "cod",
            "currency": "EGP",
            "total_piastres": 4200,
            "lines": [{
                "product_id": "123",
                "product_name": "Inbox test item",
                "quantity": 1,
            }],
        })

    inbox = "/api/pharmacy/orders"
    for headers, own_reference, other_reference in (
        (owner_a, reference_a, reference_b),
        (owner_b, reference_b, reference_a),
    ):
        response = client.get(inbox, headers=headers)
        assert response.status_code == 200, response.text
        assert [order["order_reference"] for order in response.json()] == [own_reference]

        detail = client.get(f"{inbox}/{own_reference}", headers=headers)
        assert detail.status_code == 200, detail.text
        assert "customer_id" not in detail.json()
        assert client.get(f"{inbox}/{other_reference}", headers=headers).status_code == 404

    assert client.get(inbox, headers=customer).status_code == 403
    assert client.get(
        inbox, headers={**owner_a, "X-Branch-ID": branch_b}
    ).status_code == 403