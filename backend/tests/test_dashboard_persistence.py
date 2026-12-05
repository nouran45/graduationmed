"""Exercise repository history reads using an isolated loopback MongoDB service in CI."""
import os
from uuid import uuid4

import pytest
from pymongo import MongoClient

import app
from routers import diabetes
from tests.conftest import auth
from tests.test_diabetes_v2 import ROOT, lab


@pytest.mark.skipif(os.getenv("DASHBOARD_TEST_MONGO") != "1", reason="requires CI MongoDB service")
def test_saved_lab_survives_reconnect_and_stays_private(client, monkeypatch):
    name = "graduationmed_test_" + uuid4().hex
    patient, _ = auth(client, "report-owner@example.com")
    other, _ = auth(client, "another-patient@example.com")
    uri = "mongodb://127.0.0.1:27017"
    with MongoClient(uri, serverSelectionTimeoutMS=5000) as writer:
        assert writer.admin.command("ping")["ok"] == 1
        monkeypatch.setattr(diabetes, "history_collection", writer[name].history)
        saved = client.post(ROOT + "/laboratory", headers=patient, json=lab())
        assert saved.status_code == 200, saved.text
    with MongoClient(uri, serverSelectionTimeoutMS=5000) as reader:
        try:
            monkeypatch.setattr(app, "history_collection", reader[name].history)
            monkeypatch.setattr(diabetes, "history_collection", reader[name].history)
            for route in ["/dashboard-history", ROOT + "/history"]:
                owner_rows = client.get(route, headers=patient)
                assert owner_rows.status_code == 200
                assert [row["id"] for row in owner_rows.json()] == [saved.json()["id"]]
                assert client.get(route, headers=other).json() == []
                assert client.get(route).status_code == 401
        finally:
            reader.drop_database(name)
