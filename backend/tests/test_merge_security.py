"""
Checks added when the admin console, Super Admin and pharmacy roles were merged into the
secured app (December 2026). They protect the points that broke in that merge:

* super_admin is a platform administrator for every admin check, and is recorded as such
* every admin-console decision is an ADMIN-01 security event
* suspending an account ends its access at once
* platform roles are recorded in events as they are (not rewritten to "patient")
* the admin console and the public pharmacy list are in the event registry
* failed logins never write the e-mail address to the server log
"""
import logging

import pytest

import database
from tests.conftest import PASSWORD, auth, last_request_events, login, register, stored_events, types


def set_role(email, role):
    database.users.update_one({"email": email}, {"$set": {"role": role}})


def relog(client, email):
    r = login(client, email)
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def admin_decisions(resp):
    return [e for e in last_request_events(resp) if e["event_type"].startswith("admin.access.")]


def test_super_admin_passes_every_admin_check_and_is_recorded(client):
    auth(client, "boss@x.com")
    set_role("boss@x.com", "super_admin")
    h = relog(client, "boss@x.com")

    for path in ("/api/security/events?limit=1", "/api/admin/pharmacies", "/admin/overview", "/users"):
        r = client.get(path, headers=h)
        assert r.status_code == 200, (path, r.status_code)
        decision = admin_decisions(r)[0]
        assert decision["event_type"] == "admin.access.allowed"
        assert decision["rule_id"] in ("ADMIN-01", "PHARM-01")      # pharmacy admin routes report PHARM-01
        assert decision["target_relation"] == "platform_admin"
        assert decision["actor_role"] == "super_admin"


def test_admin_console_refuses_non_admins_with_an_admin01_event(client):
    h, _ = auth(client, "p@x.com")
    r = client.get("/admin/overview", headers=h)
    assert r.status_code == 403
    decision = admin_decisions(r)[0]
    assert decision["event_type"] == "admin.access.denied" and decision["target_relation"] == "non_admin"


def test_only_super_admin_manages_administrators(client):
    auth(client, "adm@x.com")
    set_role("adm@x.com", "admin")
    h = relog(client, "adm@x.com")
    r = client.post("/admin/administrators", headers=h, json={
        "email": "new@x.com", "firstName": "N", "password": PASSWORD})
    assert r.status_code == 403
    assert "admin_not_super_admin" in [e["target_relation"] for e in admin_decisions(r)]

    auth(client, "boss@x.com")
    set_role("boss@x.com", "super_admin")
    boss = relog(client, "boss@x.com")
    weak = client.post("/admin/administrators", headers=boss, json={
        "email": "new@x.com", "firstName": "N", "password": "Pw-1"})
    assert weak.status_code == 400                              # same password policy as /register
    ok = client.post("/admin/administrators", headers=boss, json={
        "email": "new@x.com", "firstName": "N", "password": PASSWORD})
    assert ok.status_code == 200
    assert "admin.user.created" in types(last_request_events(ok))


def test_suspending_a_user_ends_their_access_at_once(client):
    victim_h, victim_id = auth(client, "v@x.com")
    assert client.get("/users/me", headers=victim_h).status_code == 200

    auth(client, "adm@x.com")
    set_role("adm@x.com", "admin")
    adm = relog(client, "adm@x.com")
    r = client.post(f"/admin/users/{victim_id}/status", headers=adm, json={"action": "suspend", "reason": "abuse"})
    assert r.status_code == 200
    ev = [e for e in last_request_events(r) if e["event_type"] == "admin.user.status_changed"][0]
    assert ev["details"]["decision"] == "suspend" and ev["details"]["sessions_revoked"] >= 1

    assert client.get("/users/me", headers=victim_h).status_code == 401     # old token no longer works
    assert login(client, "v@x.com").status_code == 403                      # and no new login

    client.post(f"/admin/users/{victim_id}/status", headers=adm, json={"action": "reactivate"})
    assert login(client, "v@x.com").status_code == 200


def test_an_inactive_account_cannot_use_an_existing_token(client):
    h, _ = auth(client, "r@x.com")
    database.users.update_one({"email": "r@x.com"}, {"$set": {"account_status": "rejected"}})
    r = client.get("/users/me", headers=h)
    assert r.status_code == 401
    assert "auth.token.invalid" in types(last_request_events(r))


def test_platform_roles_are_recorded_as_they_are(client):
    auth(client, "owner@x.com")
    set_role("owner@x.com", "pharmacy_owner")
    h = relog(client, "owner@x.com")
    r = client.get("/users/me", headers=h)
    assert {e["actor_role"] for e in last_request_events(r) if e.get("actor_id")} == {"pharmacy_owner"}

    auth(client, "odd@x.com")
    set_role("odd@x.com", "made_up_role")
    r = client.get("/users/me", headers=relog(client, "odd@x.com"))
    assert {e["actor_role"] for e in last_request_events(r) if e.get("actor_id")} == {"unknown"}


def test_role_api_cannot_change_a_super_admin(client):
    auth(client, "boss@x.com")
    set_role("boss@x.com", "super_admin")
    boss_id = str(database.users.find_one({"email": "boss@x.com"})["_id"])
    auth(client, "adm@x.com")
    set_role("adm@x.com", "admin")
    adm = relog(client, "adm@x.com")
    r = client.patch(f"/api/admin/users/{boss_id}/role", headers=adm, json={"role": "patient"})
    assert r.status_code == 403
    assert database.users.find_one({"email": "boss@x.com"})["role"] == "super_admin"


def test_super_admin_bootstrap(monkeypatch):
    import app as app_module
    monkeypatch.setenv("SUPERADMIN_EMAIL", "Root@X.com")
    monkeypatch.setenv("SUPERADMIN_PASSWORD", "short")
    with pytest.raises(RuntimeError):
        app_module.create_initial_super_admin()               # weak password: refuse, like a weak SECRET_KEY
    assert database.users.find_one({"email": "root@x.com"}) is None

    monkeypatch.setenv("SUPERADMIN_PASSWORD", PASSWORD)
    monkeypatch.setenv("SUPERADMIN_EMAIL", "root@server.local")   # reserved domain: /login would refuse it
    with pytest.raises(RuntimeError):
        app_module.create_initial_super_admin()

    monkeypatch.setenv("SUPERADMIN_EMAIL", "Root@X.com")
    app_module.create_initial_super_admin()
    app_module.create_initial_super_admin()                   # second run: no duplicate, no change
    rows = list(database.users.find({"email": "root@x.com"}))
    assert len(rows) == 1 and rows[0]["role"] == "super_admin"


def test_public_pharmacy_list_is_open_and_registered(client):
    database.db["pharmacy_integrations"].insert_many([
        {"status": "active", "pharmacy_name": "B", "pharmasync_pharmacy_id": 2, "city": "Cairo"},
        {"status": "active", "pharmacy_name": "A", "pharmasync_pharmacy_id": 1},
        {"status": "suspended", "pharmacy_name": "C", "pharmasync_pharmacy_id": 3},
    ])
    r = client.get("/public/pharmacies")
    assert r.status_code == 200
    assert [p["name"] for p in r.json()["pharmacies"]] == ["A", "B"]
    http = [e for e in last_request_events(r) if e["source"] == "middleware"][0]
    assert http["endpoint_template"] == "/public/pharmacies" and http["service_name"] == "public_pharmacy_listing"


def test_failed_login_does_not_log_the_email(client, caplog):
    register(client, "secret.person@x.com")
    with caplog.at_level(logging.WARNING):
        client.post("/login", json={"email": "secret.person@x.com", "password": "Wrong-Password-123"})
    assert "secret.person" not in caplog.text
