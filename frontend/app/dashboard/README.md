# Patient dashboard

Routes: `/dashboard`, `/dashboard/assessments`, `/dashboard/orders`, `/dashboard/prescriptions`.

The shared UI is `frontend/app/dashboard/Dashboard.tsx`. Styling is in `dashboard.module.css`. The route page files simply re-export the shared UI. It uses the existing green/navy brand colors and no new packages.

## Real data

- Profile and screenings: `/users/me` and `/dashboard-history` through `lib/patient-dashboard/api.ts`, now using the shared authenticated client.
- Cart: existing `getCart()` calls `/api/cart`; management links to the existing cart page. This is not placed-order history. No patient order-history endpoint exists in the current application.
- Prescriptions: existing `getPrescription()` calls `/api/prescriptions/{id}`. Ownership is checked by the backend. Upload and full-detail links use existing pages. There is no patient prescription-list endpoint yet, so users need their upload confirmation ID.
- No MongoDB credentials or PharmaSync token are sent to the browser. No new backend routes, mock patient data, or health scores were added.

## Companion behavior

`lib/patient-dashboard/health.ts` selects the most recent result per supported type (diabetes, heart, kidney, anemia) within 30 days, excluding future dates. It reads only explicit `prediction.risk_level`: low, moderate, high (optional ' risk' suffix). Failed predictions and unknown risk values do not count as low risk. Older/missing/unsupported data stays neutral. Any moderate/high supported recent result selects gentle motion. If all available supported recent results have explicit low labels, encouraging motion is used. This 30-day rule is a UI policy, not a clinical validity period.

This is a visual response to a limited set of screenings, not overall health, diagnosis, severity, or an instruction to rest. Confidence percentages are not used. Missing tests and habits are not treated as healthy. No patient control can change the result or animation state; controls only pause, wave, and hide.

`components/patient-dashboard/Companion.tsx` renders the existing GLB transparently in a bottom lane. Encouraging mode adds small hops and lateral movement; gentle mode uses the existing Rest clip; neutral uses Idle. Reduced-motion preference stops automatic motion; hidden browser tabs pause rendering. It offers a still preview and retry if WebGL/model loading fails. It remains a 3D model, not an animated image.

## Known limits and next steps

- Existing model quality is unchanged. Rest is standing, not a seated bed pose. A properly authored sitting clip, bed placement, and improved rig/model are still needed for the requested bed scene. Lateral movement is stylized gliding/hopping, not a rigged walk cycle.
- Health-dependent motion uses the existing screening labels and must not be described as a validated overall-health algorithm. No habits endpoint is present.
- Only one character model is available. Three-character selection is not implemented.
- Add patient-scoped list endpoints and tests before enabling full order/prescription history.
- Record dates currently come from the backend's formatted date field; an ISO timestamp should replace it for unambiguous ordering and freshness.
- The assessment history can show recorded medical data; do not log its responses or persist them in browser storage.

## Local verification

From frontend run `npx tsc --noEmit` and `npm run build`. Start the backend and `npm run dev`, sign in, and visit `/dashboard`. Check sidebar routes, mobile navigation, search/filter, expandable input/output, cart, owned and unowned prescription IDs, logout, companion pause/hide/wave, reduced motion, missing model fallback, and backend errors. Existing package audit findings remain separate work.

Installation backs up overwritten files alongside the staged package; it does not commit or push.

## Compact overview revision
The marketing banner is replaced by Overview.tsx: body screening selector, actual record calendar, monthly assessment counts, and input coverage. Charts show record activity, not invented vitals or organ health percentages. Sage now lives in an inline corner on a visible baseline, not a fixed overlay. Clicking calendar dates filters the visible record list.
