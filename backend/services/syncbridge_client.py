"""Server-side, read-only access to SyncBridge pharmacy data.

Keep the MediCheck token on the server. Expiry filters are applied locally
because the documented upstream read endpoint only supports pagination.
"""
import os
from datetime import date, datetime, timedelta
from pathlib import Path
from urllib.parse import quote, urlencode, urlsplit
from zoneinfo import ZoneInfo

import requests
from dotenv import dotenv_values


PHARMASYNC_TIMEZONE = ZoneInfo("Africa/Cairo")


class SyncBridgeError(RuntimeError):
    """The service could not be reached or returned an invalid response."""

    def __init__(self, message: str, status_code: int | None = None):
        super().__init__(message)
        self.status_code = status_code


class SyncBridgeClient:
    def __init__(self, base_url: str, token: str, session=None):
        parsed = urlsplit(base_url)
        if parsed.scheme != "https" or not parsed.netloc or parsed.username or parsed.password or parsed.query or parsed.fragment:
            raise ValueError("SyncBridge base URL must be an HTTPS URL")
        if not token or not token.strip():
            raise ValueError("SyncBridge MediCheck token is required")
        self.base_url = base_url.rstrip("/")
        self._token = token
        self._session = session or requests.Session()

    @classmethod
    def from_environment(cls):
        local = dotenv_values(Path(__file__).resolve().parents[1] / ".env.local")
        return cls(
            os.getenv("PHARMASYNC_API_BASE_URL") or local.get("PHARMASYNC_API_BASE_URL") or "https://pharmasync.duckdns.org",
            os.getenv("MEDICHECK_API_TOKEN") or local.get("MEDICHECK_API_TOKEN") or "",
        )

    def _get(self, path: str):
        try:
            response = self._session.get(
                f"{self.base_url}{path}",
                headers={"X-MediCheck-Token": self._token, "Accept": "application/json"},
                timeout=(3.05, 15),
                allow_redirects=False,
            )
            if not 200 <= response.status_code < 300:
                raise SyncBridgeError(f"SyncBridge request failed (HTTP {response.status_code})", status_code=response.status_code)
            return response.json()
        except (requests.RequestException, ValueError) as exc:
            raise SyncBridgeError("SyncBridge request failed or returned invalid JSON") from exc

    def _post(self, path: str, payload: dict):
        try:
            response = self._session.post(
                f"{self.base_url}{path}",
                headers={"X-MediCheck-Token": self._token, "Accept": "application/json"},
                json=payload,
                timeout=(3.05, 15),
                allow_redirects=False,
            )
            if not 200 <= response.status_code < 300:
                raise SyncBridgeError(
                    f"SyncBridge request failed (HTTP {response.status_code})",
                    status_code=response.status_code,
                )
            return response.json()
        except (requests.RequestException, ValueError) as exc:
            raise SyncBridgeError("SyncBridge request failed or returned invalid JSON") from exc

    @staticmethod
    def _pharmacy_id(pharmacy_id: str) -> str:
        if not isinstance(pharmacy_id, str) or not pharmacy_id.strip():
            raise ValueError("A pharmacy ID is required")
        return quote(pharmacy_id.strip(), safe="")

    def pharmacy_inventory(self, pharmacy_id: str, *, limit: int = 100, offset: int = 0, query: str = "", availability: str = ""):
        params = {"limit": limit, "offset": offset}
        if query:
            params["q"] = query
        if availability:
            params["availability"] = availability
        return self._get(f"/api/v1/pharmacies/{self._pharmacy_id(pharmacy_id)}/inventory?{urlencode(params)}")

    def pharmacy_categories(self, pharmacy_id: str, *, limit: int = 500, offset: int = 0):
        return self._get(f"/api/v1/categories?{urlencode({'pharmacy_id': pharmacy_id, 'limit': limit, 'offset': offset})}")

    def pharmacy_category_products(self, pharmacy_id: str, *, category_key: str, limit: int, offset: int, query: str = "", availability: str = ""):
        params = {"pharmacy_id": pharmacy_id, "category_key": category_key, "limit": limit, "offset": offset}
        if query:
            params["q"] = query
        if availability:
            params["availability"] = availability
        return self._get(f"/api/v1/products?{urlencode(params)}")

    def pharmacy_expiry(self, pharmacy_id: str, *, period: str = "", from_date: str = "", to_date: str = "", q: str = "", category_id: int | None = None, product_id: int | None = None, limit: int = 50, offset: int = 0):
        encoded_id = self._pharmacy_id(pharmacy_id)
        path = f"/api/v1/pharmacies/{encoded_id}/expiry"
        upstream_limit = 500
        needs_filtering = bool(period or from_date or to_date or q or category_id or product_id)

        if not needs_filtering:
            page = self._expiry_page(path, pharmacy_id, upstream_limit, offset)
            return {
                **page,
                "total_records": page["total"],
                "items": page["items"][:limit],
                "limit": limit,
                "offset": offset,
            }

        first_page = self._expiry_page(path, pharmacy_id, upstream_limit, 0)
        total_records = first_page["total"]
        records = list(first_page["items"])
        while len(records) < total_records:
            if len(records) > 1_000_000:
                raise SyncBridgeError("PharmaSync expiry pagination exceeded its supported range")
            page = self._expiry_page(path, pharmacy_id, upstream_limit, len(records))
            if page["total"] != total_records:
                raise SyncBridgeError("PharmaSync expiry results changed during pagination")
            if not page["items"]:
                raise SyncBridgeError("PharmaSync expiry pagination ended before all records were read")
            records.extend(page["items"])

        filtered = [
            item for item in records
            if self._matches_expiry_filters(
                item,
                period=period,
                from_date=from_date,
                to_date=to_date,
                query=q,
                category_id=category_id,
                product_id=product_id,
            )
        ]
        return {
            "pharmacy_id": pharmacy_id,
            "total": len(filtered),
            "total_records": total_records,
            "limit": limit,
            "offset": offset,
            "items": filtered[offset:offset + limit],
        }

    def _expiry_page(self, path: str, pharmacy_id: str, limit: int, offset: int) -> dict:
        payload = self._get(f"{path}?{urlencode({'limit': limit, 'offset': offset})}")
        if (
            not isinstance(payload, dict)
            or not isinstance(payload.get("items"), list)
            or not isinstance(payload.get("total"), int)
            or payload["total"] < 0
        ):
            raise SyncBridgeError("PharmaSync returned an invalid expiry response")
        response_pharmacy_id = payload.get("pharmacy_id")
        if response_pharmacy_id is not None and str(response_pharmacy_id) != pharmacy_id:
            raise SyncBridgeError("PharmaSync returned expiry records for a different pharmacy")
        if any(not isinstance(item, dict) for item in payload["items"]):
            raise SyncBridgeError("PharmaSync returned an invalid expiry record")
        if any(self._expiry_record_date(item) is None for item in payload["items"]):
            raise SyncBridgeError("PharmaSync returned an expiry record without a valid expiry date")
        if any(
            item.get("pharmacy_id") is not None
            and str(item["pharmacy_id"]) != pharmacy_id
            for item in payload["items"]
        ):
            raise SyncBridgeError("PharmaSync returned expiry records for a different pharmacy")
        return payload

    @staticmethod
    def _expiry_record_date(item: dict) -> date | None:
        value = item.get("expiry_date")
        if isinstance(value, datetime):
            if value.tzinfo is not None:
                return value.astimezone(PHARMASYNC_TIMEZONE).date()
            return value.date()
        if isinstance(value, date):
            return value
        if not isinstance(value, str) or not value.strip():
            return None
        try:
            parsed_datetime = datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError:
            try:
                return date.fromisoformat(value[:10])
            except ValueError:
                return None
        if "T" not in value and " " not in value:
            return parsed_datetime.date()
        if parsed_datetime.tzinfo is not None:
            return parsed_datetime.astimezone(PHARMASYNC_TIMEZONE).date()
        return parsed_datetime.date()

    @classmethod
    def _matches_expiry_filters(
        cls,
        item: dict,
        *,
        period: str,
        from_date: str,
        to_date: str,
        query: str,
        category_id: int | None,
        product_id: int | None,
    ) -> bool:
        expiry_date = cls._expiry_record_date(item)
        today = datetime.now(PHARMASYNC_TIMEZONE).date()
        if period == "expired" and (expiry_date is None or expiry_date >= today):
            return False
        if period == "next_7_days" and (
            expiry_date is None or not today <= expiry_date <= today + timedelta(days=7)
        ):
            return False
        if period == "current_month" and (
            expiry_date is None
            or expiry_date.year != today.year
            or expiry_date.month != today.month
        ):
            return False
        if from_date:
            start = date.fromisoformat(from_date)
            if expiry_date is None or expiry_date < start:
                return False
        if to_date:
            end = date.fromisoformat(to_date)
            if expiry_date is None or expiry_date > end:
                return False
        if product_id is not None and str(item.get("product_id")) != str(product_id):
            return False
        if category_id is not None:
            category = item.get("category")
            record_category_id = item.get("category_id")
            if isinstance(category, dict):
                record_category_id = category.get("id", record_category_id)
            if str(record_category_id) != str(category_id):
                return False
        if query:
            needle = query.casefold().strip()
            searchable = (
                item.get("product_name"),
                item.get("product_name_ar"),
                item.get("barcode"),
                item.get("category_name"),
            )
            if not any(needle in str(value).casefold() for value in searchable if value is not None):
                return False
        return True

    def pharmacy_sync_status(self, pharmacy_id: str):
        return self._get(f"/api/v1/pharmacies/{self._pharmacy_id(pharmacy_id)}/sync-status")

    def create_order(self, payload: dict) -> dict:
        result = self._post("/api/v1/orders", payload)
        if (
            not isinstance(result, dict)
            or type(result.get("order_id")) is not int
            or result.get("status") not in {"reserved", "confirmed"}
        ):
            raise SyncBridgeError("PharmaSync order response did not confirm a reservation")
        return {"order_id": result["order_id"], "status": result["status"]}

    def change_order_status(self, order_id: int, status: str):
        if type(order_id) is not int or order_id < 1:
            raise ValueError("A valid PharmaSync order ID is required")
        if status not in {"confirmed", "cancelled", "completed"}:
            raise ValueError("Unsupported PharmaSync order status")
        result = self._post(
            f"/api/v1/orders/{order_id}/status",
            {"status": status},
        )
        if not isinstance(result, dict) or result.get("status") != status:
            raise SyncBridgeError("PharmaSync did not confirm the requested order status")
        return result

    def stock_changes(self, run_id: int, pharmacy_id: str):
        admin_token = os.getenv("PHARMASYNC_ADMIN_TOKEN") or dotenv_values(
            Path(__file__).resolve().parents[1] / ".env.local"
        ).get("PHARMASYNC_ADMIN_TOKEN") or ""
        if not admin_token.strip():
            raise SyncBridgeError("Stock movement service is not configured")
        try:
            response = self._session.get(
                f"{self.base_url}/api/v1/admin/sync-runs/{run_id}/stock-changes",
                headers={"X-Admin-Token": admin_token, "Accept": "application/json"},
                timeout=(3.05, 15),
                allow_redirects=False,
            )
            if not 200 <= response.status_code < 300:
                raise SyncBridgeError(
                    f"Stock movement request failed (HTTP {response.status_code})",
                    status_code=response.status_code,
                )
            rows = response.json()
            if not isinstance(rows, list):
                raise SyncBridgeError("Stock movement response was invalid")
            return [
                row for row in rows
                if isinstance(row, dict) and str(row.get("pharmacy_id")) == pharmacy_id
            ]
        except (requests.RequestException, ValueError) as exc:
            raise SyncBridgeError("Stock movement request failed or returned invalid JSON") from exc
