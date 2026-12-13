"""
Log in as one account and call the portal endpoints directly (no browser).

  python test_portal_login.py nono@gmail.com YourPassword
  python test_portal_login.py nono@gmail.com YourPassword http://127.0.0.1:8000

The backend (uvicorn) must be running. Prints the HTTP status for each call.
"""
import json
import sys

import requests

if len(sys.argv) < 3:
    sys.exit(__doc__)
email, password = sys.argv[1], sys.argv[2]
base = (sys.argv[3] if len(sys.argv) > 3 else "http://127.0.0.1:8000").rstrip("/")


def show(label, r):
    body = r.text.strip().replace("\n", " ")
    print(f"{label:<34} {r.status_code}  {body[:300]}")


r = requests.post(f"{base}/login", json={"email": email, "password": password}, timeout=20)
show("POST /login", r)
if r.status_code != 200:
    sys.exit("Login failed: fix this first.")
data = r.json()
headers = {"Authorization": f"Bearer {data['access_token']}"}
print("logged in as:", data["user"]["email"], "| role:", data["user"]["role"], "| redirectTo:", data["redirectTo"], "\n")

me = requests.get(f"{base}/users/me", headers=headers, timeout=20)
show("GET /users/me", me)
for path in ("/api/pharmacy-applications/me",
             "/api/pharmacy-applications/accessible",
             "/api/pharmacy-portal/sync-status",
             "/api/pharmacy-portal/categories",
             "/api/pharmacy-portal/inventory?limit=1"):
    show("GET " + path, requests.get(base + path, headers=headers, timeout=30))

app = requests.get(f"{base}/api/pharmacy-applications/me", headers=headers, timeout=20).json() or {}
pid = app.get("pharmasync_id")
if pid:
    show("GET /api/pharmacy/orders?limit=1",
         requests.get(f"{base}/api/pharmacy/orders?limit=1", headers={**headers, "X-Pharmacy-ID": pid}, timeout=30))