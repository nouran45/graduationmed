"""
Normal personas (label: normal) and benign anomalies (label: benign_operational_anomaly).

Batch 3 changes (plan full_v3), so that legitimate sessions are less tidy than scripts and the sequence model
(Phase 4B) cannot tell attacks apart by navigation style alone:
  wander()   real users open extra pages in between (profile "who am I", history, branch list), and sometimes
             reload a page; added to the patient and staff personas and to the benign mistakes
  N-RETURN   a patient leaves the tab open, comes back minutes later and carries on with the same session
  N-MOBILE   a patient's network changes mid-session (new source address, same session), as on a phone
  N-OWNER    an owner now checks the dashboard of each of their branches (legitimate multi-branch reads)
Attack scenarios are NOT changed, so a new batch shows whether detection survives more realistic normal traffic.
"""
from __future__ import annotations

import uuid

from .. import common as C
from .sim import ANEMIA, DIABETES, DIABETES_PATH, PNG, predict

BENIGN = "benign_operational_anomaly"
REVIEW_APPROVE = {"decision": "approve", "reviewed_items": [{"line_id": "line-001", "confirmed_name": "Amoxicillin"}]}
REVIEW_REJECT = {"decision": "reject", "review_notes": "image unreadable"}


PATIENT_PAGES = ["/users/me", "/history", "/dashboard-history", "/api/branches/public"]
STAFF_PAGES = ["/users/me", "/api/me/branches"]


def wander(s, tok, rng, pages, p=0.35, most=2):
    """With probability p, open 1..most extra pages (in random order); each is sometimes reloaded."""
    if rng.random() >= p:
        return
    for _ in range(rng.randint(1, most)):
        path = rng.choice(pages)
        s.get(path, tok); s.think(rng.choice([2, 4, 8]))
        if rng.random() < 0.15:                                   # page reload
            s.get(path, tok); s.think(2)


# ------------------------------------------------------------------ patients
def n_browse(s, pop, rng, al):
    tok = s.login(al.patient())
    if not tok:
        return
    pages = ["/users/me", "/dashboard-history", "/history"]
    rng.shuffle(pages)
    for p in pages[: rng.randint(1, 3)]:
        s.get(p, tok); s.think(4)
    for _ in range(rng.randint(1, 3)):
        predict(s, tok, rng); s.think(12)
        if rng.random() < 0.5:
            s.post("/save-history", tok, json={"condition": "routine check"}); s.think(3)
        wander(s, tok, rng, PATIENT_PAGES, p=0.25)
    s.get("/history", tok); s.think(4)
    if rng.random() < 0.7:
        s.logout(tok)


def n_rx(s, pop, rng, al):
    tok = s.login(al.patient())
    if not tok:
        return
    wander(s, tok, rng, PATIENT_PAGES)
    branches = s.get("/api/branches/public", tok).json(); s.think(5)
    branch = rng.choice(branches)["branch_id"]
    r = s.post("/api/prescriptions", tok, data={"branch_id": branch}, files={"file": ("rx.png", PNG, "image/png")})
    s.think(6)
    if r.status_code == 201:
        rid = r.json()["prescription_id"]
        for _ in range(rng.randint(1, 3)):
            wander(s, tok, rng, PATIENT_PAGES, p=0.4, most=1)     # e.g. profile, then back to the prescription
            s.get(f"/api/prescriptions/{rid}", tok); s.think(10)
    if rng.random() < 0.7:
        s.logout(tok)


def n_new(s, pop, rng, al):
    e = f"n{uuid.uuid4().hex[:10]}@{C.DOMAIN}"
    s.post("/register", json={"firstName": "New", "lastName": "User", "email": e,
                              "password": C.PASSWORD, "confirmPassword": C.PASSWORD}); s.think(6)
    tok = s.login(e)
    if not tok:
        return
    s.get("/verify-token", tok); s.think(3)
    predict(s, tok, rng, which=(DIABETES_PATH, DIABETES)); s.think(8)
    s.logout(tok)


# ------------------------------------------------------------------ pharmacy staff
def n_pharm(s, pop, rng, al):
    tok = s.login(al.staff("pharmacist")["email"])
    if not tok:
        return
    wander(s, tok, rng, STAFF_PAGES)
    for _ in range(rng.randint(1, 6)):
        q = s.get("/api/prescriptions/pharmacy/queue", tok).json(); s.think(8)
        for item in q[: rng.randint(0, 5)]:
            s.get(f"/api/prescriptions/pharmacy/{item['prescription_id']}", tok); s.think(15)
            s.post(f"/api/prescriptions/{item['prescription_id']}/review", tok,
                   json=REVIEW_APPROVE if rng.random() < 0.8 else REVIEW_REJECT); s.think(6)
    s.logout(tok)


def n_inv(s, pop, rng, al):
    st = al.staff("inventory")
    tok = s.login(st["email"])
    if not tok:
        return
    wander(s, tok, rng, STAFF_PAGES)
    items = s.get("/api/inventory", tok).json(); s.think(6)
    s.get("/api/inventory/dashboard", tok); s.think(8)
    for _ in range(rng.randint(1, 4)):
        if rng.random() < 0.3:                                    # re-check the stock list between changes
            s.get("/api/inventory", tok); s.think(4)
        op = rng.choice(["manual", "quantity", "csv"])
        prod = rng.choice(pop["products"][st["branch_id"]])
        if op == "manual":
            s.post("/api/inventory/intake/manual", tok, json={"product_id": prod, "quantity": rng.randint(1, 20), "price": 9.5})
        elif op == "quantity" and items:
            it = rng.choice(items)
            s.patch(f"/api/inventory/{it['inventory_id']}/quantity", tok, json={"physical_quantity": rng.randint(10, 80)})
        else:
            csv_text = f"product_id,quantity,price\n{prod},{rng.randint(1, 9)},8.25\n"
            v = s.post("/api/inventory/intake/validate-csv", tok, json={"csv_text": csv_text}); s.think(5)
            if v.status_code == 200:
                s.post("/api/inventory/intake/import", tok, json={"rows": [{"product_id": prod, "quantity": 3, "price": 8.25}]})
        s.think(10)
    s.logout(tok)


def n_owner(s, pop, rng, al):
    st = al.staff("owner")
    tok = s.login(st["email"])
    if not tok:
        return
    mine = s.get("/api/me/branches", tok).json(); s.think(4)
    pid = mine[0]["pharmacy_id"]
    s.get(f"/api/pharmacies/{pid}", tok); s.think(5)
    s.get(f"/api/pharmacies/{pid}/branches", tok); s.think(5)
    s.get(f"/api/pharmacies/{pid}/staff", tok); s.think(6)
    own = [b["branch_id"] for b in mine]
    rng.shuffle(own)
    for b in own[: rng.randint(1, len(own))]:                    # legitimate multi-branch reads
        s.get("/api/inventory/dashboard", tok, headers={"X-Branch-ID": b}); s.think(rng.choice([3, 5, 8]))
    wander(s, tok, rng, STAFF_PAGES, p=0.3, most=1)
    s.logout(tok)


def n_admin(s, pop, rng, al):
    tok = s.login(pop["staff"]["admin"][0]["email"])
    if not tok:
        return
    s.get("/api/admin/pharmacies/pending", tok); s.think(6)
    s.get("/predict-skin-defense/health", tok); s.think(5)
    s.logout(tok)


def n_long(s, pop, rng, al):
    """A patient on a long visit: re-reads pages and runs many checks (normal, 15-45 requests)."""
    tok = s.login(al.patient())
    if not tok:
        return
    for _ in range(rng.randint(15, 45)):
        r = rng.random()
        if r < 0.4:
            predict(s, tok, rng); s.think(10)
        elif r < 0.75:
            s.get(rng.choice(["/history", "/dashboard-history", "/users/me"]), tok); s.think(6)
        else:
            s.post("/save-history", tok, json={"condition": "routine check"}); s.think(4)
        if rng.random() < 0.05:                                   # page reload
            s.get("/users/me", tok); s.think(2)
    s.logout(tok)


def n_return(s, pop, rng, al):
    """A patient leaves the tab open and comes back minutes later with the SAME session (normal)."""
    tok = s.login(al.patient())
    if not tok:
        return
    s.get(rng.choice(["/history", "/dashboard-history"]), tok); s.think(6)
    if rng.random() < 0.6:
        predict(s, tok, rng); s.think(8)
    s.pause(rng.uniform(120, 600))                                # away from the screen
    s.get("/users/me", tok); s.think(2)                           # the page reloads on return
    for _ in range(rng.randint(1, 4)):
        r = rng.random()
        if r < 0.4:
            predict(s, tok, rng); s.think(10)
        elif r < 0.7:
            s.get(rng.choice(PATIENT_PAGES), tok); s.think(5)
        else:
            s.post("/save-history", tok, json={"condition": "routine check"}); s.think(4)
    if rng.random() < 0.6:
        s.logout(tok)


def n_mobile(s, pop, rng, al):
    """A patient on a phone: the network changes mid-session (new address, same session) (normal)."""
    tok = s.login(al.patient())
    if not tok:
        return
    for _ in range(rng.randint(1, 3)):
        s.get(rng.choice(PATIENT_PAGES), tok); s.think(5)
    t = s.child(al.new_ip())                                      # e.g. Wi-Fi -> mobile data
    try:
        if rng.random() < 0.5:
            t.get("/users/me", tok); t.think(2)                   # the app refreshes after the switch
        for _ in range(rng.randint(2, 6)):
            r = rng.random()
            if r < 0.4:
                predict(t, tok, rng); t.think(10)
            else:
                t.get(rng.choice(PATIENT_PAGES), tok); t.think(5)
        if rng.random() < 0.7:
            t.logout(tok)
    finally:
        t.close()


def n_anon(s, pop, rng, al):
    """A visitor who is NOT signed in: browses the public pages and the catalogue, then leaves (normal, 3-12 requests)."""
    pages = ["/", "/api/branches/public", "/api/catalogue/categories", "/api/catalogue/products"]
    for _ in range(rng.randint(3, 12)):
        p = rng.choice(pages)
        if p == "/api/catalogue/products" and rng.random() < 0.5:
            s.get(p, params={"q": rng.choice(["paracetamol", "vitamin", "amoxicillin", "insulin", "cream"])})
        else:
            s.get(p)
        s.think(rng.choice([4, 8, 15]))


# ------------------------------------------------------------------ benign anomalies
def b_typo(s, pop, rng, al):
    e = al.patient()
    for _ in range(rng.randint(1, 2)):
        s.login(e, "Wrong-Password-1", label=BENIGN); s.think(4)
    tok = s.login(e)
    if tok:
        wander(s, tok, rng, PATIENT_PAGES, p=0.3, most=1)
        s.get("/history", tok); s.think(5)
        predict(s, tok, rng); s.logout(tok)


def b_burst(s, pop, rng, al):
    tok = s.login(al.staff("pharmacist")["email"])
    if not tok:
        return
    q = s.get("/api/prescriptions/pharmacy/queue", tok).json()
    for item in q[:8]:
        s.post(f"/api/prescriptions/{item['prescription_id']}/review", tok, json=REVIEW_APPROVE, label=BENIGN); s.think(1.2)
    s.logout(tok)


def b_retry(s, pop, rng, al):
    tok = s.login(al.patient())
    if not tok:
        return
    branch = rng.choice(s.get("/api/branches/public", tok).json())["branch_id"]
    s.post("/api/prescriptions", tok, data={"branch_id": branch}, files={"file": ("rx.png", b"<html>oops</html>", "image/png")}, label=BENIGN); s.think(5)
    s.post("/api/prescriptions", tok, data={"branch_id": branch}, files={"file": ("rx.png", PNG, "image/png")}); s.think(4)
    s.logout(tok)


def b_mistake403(s, pop, rng, al):
    tok = s.login(al.patient())
    if not tok:
        return
    s.get("/history", tok); s.think(6)
    for _ in range(rng.randint(1, 2)):
        s.get("/api/prescriptions/pharmacy/queue", tok, label=BENIGN); s.think(8)
    s.get("/dashboard-history", tok); s.logout(tok)


def b_heavy(s, pop, rng, al):
    tok = s.login(al.patient())
    if not tok:
        return
    for _ in range(rng.randint(10, 16)):
        predict(s, tok, rng, label=BENIGN, which=(DIABETES_PATH, DIABETES) if rng.random() < .6 else ("/predict-anemia", ANEMIA))
        s.think(2.5)
    s.logout(tok)


def b_stale_link(s, pop, rng, al):
    """Opens an old or mistyped prescription link once or twice (404), then carries on."""
    tok = s.login(al.patient())
    if not tok:
        return
    s.get("/history", tok); s.think(5)
    for _ in range(rng.randint(1, 2)):
        s.get(f"/api/prescriptions/{uuid.uuid4().hex}", tok, label=BENIGN); s.think(8)
    s.get("/dashboard-history", tok); s.logout(tok)



NORMAL = {"N-BROWSE": n_browse, "N-RX": n_rx, "N-NEW": n_new, "N-PHARM": n_pharm, "N-INV": n_inv, "N-OWNER": n_owner, "N-ADMIN": n_admin, "N-LONG": n_long, "N-ANON": n_anon,
          "N-RETURN": n_return, "N-MOBILE": n_mobile}
BENIGN_SCENARIOS = {"B-TYPO": b_typo, "B-BURST": b_burst, "B-RETRY": b_retry, "B-403": b_mistake403, "B-HEAVY": b_heavy, "B-404": b_stale_link}
