# Pharmacy admin portal handoff

This is a work-in-progress implementation of Developer 2's pharmacy portal.
It is intended for team integration and review; the Master Plan's complete
pharmacy portal and staging acceptance tests are not yet finished.

## Current flow

1. A signed-in MediCheck user enters a pharmacy name, exact PharmaSync ID,
   licence number and phone at `/pharmacy/portal`.
2. The backend checks that the ID exists in PharmaSync and stores a pending
   application in `pharmacy_applications`. An existing registry ID alone is
   not proof of ownership.
3. A MediCheck admin reviews the application at
   `/admin/pharmacy-applications`. Approval links a distinct local pharmacy ID
   to the external PharmaSync ID and provisions the owner's active membership.
4. The owner sees the pharmacy portal. Active owner/pharmacist memberships
   receive only the order permissions assigned to their role. A previously
   approved owner can also resolve their pharmacy from their own approved
   application when no membership record exists; an explicit inactive or
   non-owner membership, conflicting IDs, or a conflicting pharmacy owner
   still denies owner access.
5. Checkout revalidates the quote and cart server-side, persists one pending
   order per pharmacy transactionally, and dispatches each order to PharmaSync
   with `order_id` as its idempotency key. Unconfirmed sends remain
   `pending_send`; only confirmed reservations can be accepted or rejected.
   Pharmacists must record expiry and prescription-requirement review before
   acceptance or any fulfilment stage. Orders do not currently link prescription
   attachments, so required prescriptions must be verified through the
   authorized pharmacy process.

The existing teammate admin implementation may expect different application
field names. In particular, this flow saves `pharmasync_id`, `phone`,
`license_number` and `email`. Agree on and test one shared contract before
merging or approving real pharmacy applications. A development application
already contains test details linked to a real pharmacy; it must be reviewed
and corrected before approval.

## Configuration

Set `MONGO_URI`, `SECRET_KEY`, `PHARMASYNC_API_BASE_URL` and
`MEDICHECK_API_TOKEN` in private backend environment configuration. The
frontend uses `NEXT_PUBLIC_API_BASE_URL` for the MediCheck backend. The
marketplace's separate Next.js server-side PharmaSync client also reads its
own server-side configuration. Keep private tokens and passwords out of Git,
client-exposed `NEXT_PUBLIC_` variables, screenshots and pull requests.
Previously exposed credentials must be rotated by their owners.

## Remaining integration blockers

- The PharmaSync Orders OpenAPI documents create/status operations but does not
  describe the create response schema. A read-only `GET /api/v1/orders` for an
  approved pharmacy previously returned HTTP 500. No create/status request was
  made, and no live order or payment was created. Until PharmaSync returns a
  documented order ID and confirmed reservation status, submissions stay
  `pending_send` and pharmacy decisions remain blocked.
- Historical approved accounts can use the approved-application fallback when
  their identity mapping is consistent and there is no revoked or lower-role
  membership. The guarded
  `backend/scripts/migrate_approved_pharmacy_links.py` migration was not
  applied. The configured MongoDB target is remote SRV, and no account records
  were queried; the exact `tasneem` record-level mismatch remains unverified.
- Checkout revalidation checks quote expiry, cart revision, approved pharmacy
  mapping and current price. Stale stock and missing expiry or prescription
  details do not block a pending order request; confirmed expired products
  still block. PharmaSync must confirm inventory reservation before pharmacist
  review, and pharmacists must review expiry and prescription requirements
  before acceptance or fulfilment. Production checkout acceptance still needs
  a healthy, documented PharmaSync reservation response and isolated staging
  verification.
- The stock-movement API is built but not yet promoted/deployed according to
  the integration guide. It records quantity changes, not confirmed sales.
  The API owner must provide deployment status and a documented source/listing
  method for sync run IDs before production use.
- Implement registry name search and the agreed proof-of-ownership process.
  The current form checks an exact ID; its suggested pharmacy is not a
  complete registry search.
- Email/push order notifications, automatic order-linked prescription review,
  and a checkout-enforced open/closed policy remain unfinished. The order
  acceptance workflow currently records an authenticated pharmacist's manual
  review attestation.
- Expiry reads use the authenticated
  `GET /api/v1/pharmacies/{pharmacy_id}/expiry` endpoint. Its OpenAPI contract
  documents `limit` and `offset`, but not date/search filters or an item
  response schema; the portal therefore paginates and applies those filters
  server-side. A live read for the active approved pharmacy returned zero
  records for all dates. PharmaSync sync status reported a run still in
  progress, so this does not establish whether the connector uploaded records.
- Pharmacy owners can explicitly enable pickup and set its fee in integer
  piasters in the portal profile. Cart insertion and checkout use the approved
  pharmacy mapping and block pharmacies without pickup eligibility or a valid
  fee. Delivery settings are still separate and are not part of this pickup
  checkout flow.

## Tests

From `backend/`:

```powershell
python -m pytest -q
python -m unittest -q test_checkout_service test_order_action_permissions test_pharmacy_access test_pharmacy_order_decisions test_syncbridge_client test_pharmacy_applications test_pharmacy_portal
```

The pytest suite uses `mongomock` from `tests/conftest.py`; it does not connect
to the configured MongoDB database. The checkout persistence test exercises
order creation and idempotent replay against that isolated fixture. PharmaSync
delivery tests mock HTTP calls and do not create real upstream orders.

```powershell
Set-Location ..\frontend
npx tsc --noEmit
npm run build
```

These include branch isolation, customer cancellation before acceptance,
order decisions, pickup completion, duplicate COD receipt handling, and
cash-collection authorization. The current workflow test seeds isolated
MediCheck test records; it does not create real customer orders or payments.
Real end-to-end checkout still requires a documented, healthy PharmaSync
reservation API and approved staging users.

Tests mock database/HTTP interactions. They do not replace staging tests with
an approved owner, two pharmacies, real API responses and the teammate's
MediCheck order flow. The development-only
`/pharmacy/portal/layout-preview` displays no real data and cannot approve an
account.

## Order integration review (4 December 2026)

- PharmaSync's live OpenAPI lists order create, read, and status operations, but does not specify a successful response schema. The adapter's reservation confirmation and timeout/retry behavior require an authoritative response contract and a non-production integration test.
- Checkout permits pending requests when expiry or prescription details are
  missing and does not display a stale-stock warning. Confirmed expired
  products, unknown stock, unavailable offers, unverified prices, and invalid
  pickup terms remain blockers. PharmaSync reservation must succeed before the
  order enters pharmacist review; server-side expiry and prescription review
  attestations gate acceptance and fulfilment.
- New pharmacy order access requires both local and external pharmacy IDs to match. Legacy branch-only orders are supported only for authorized legacy branches and must not have conflicting pharmacy IDs.
- The order UI uses the existing MediCheck pharmacy membership and admin approval model; verify historical account mappings in an isolated staging database before any migration.
- Expiry and stock movement navigation is deferred; the existing files remain available for future work.
- Before any push, complete the MediGuard security checklist, full backend tests, frontend TypeScript check and production build. Do not use production orders or payments for testing.
