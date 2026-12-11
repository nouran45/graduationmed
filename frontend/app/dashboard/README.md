# Patient dashboard

The dashboard reads the signed-in profile and saved assessments. The screening map and overview use the latest supported results from the last 30 days. The overview preserves recorded heart risk levels, including Very High and Very Low. Medi uses six animated PNG poses. An elevated result or a diabetes result requiring clinical review takes priority over greetings and inactivity. Completing the laboratory form confirms that the record was saved.

Medical records displays confirmed laboratory measurements. The upload workflow discards the original report after extraction. Prescription uploads and placed orders have separate authenticated views. These views can open independently of assessment history.

Run the backend tests from backend with python -m pytest. From frontend run npm run typecheck, npm run test:dashboard and npm run build. For a release, sign in on a staging deployment with two synthetic patients and persistent storage. Save a laboratory assessment with the first account, restart the backend, verify the saved result, and verify that the second account cannot see it.
