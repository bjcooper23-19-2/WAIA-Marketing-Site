# Visibility Check access: current operating guide

The repository source is [Code.gs](Code.gs). The owner deployed Apps Script version 5 on 3 December 2026 using the existing deployment. Live delivery and redemption verification remain outstanding. GitHub Pages and the dedicated Cloudflare redemption Worker are unchanged.

## Configuration

Keep the existing Requests tab and all columns, including historical Draft created at. Keep SHEET_ID, TALLY_FORM_ID, WEBHOOK_SECRET and PROXY_SECRET unchanged. The existing Tally webhook URL and Worker secrets remain unchanged. The owner reports enabling reCAPTCHA on the existing Tally form. No separate deployment or new Worker is required.

## Delivery and recovery

- Eligible requests create a row and a unique seven-day, single-use token. An attempt timestamp is persisted in Notes before Gmail is called. Sent at records Gmail acceptance, not inbox delivery.
- Duplicate response IDs never trigger automatic sending. Existing unused or draft-pending requests block a new request for that address until expiry or redemption. Historical drafts are not automatically sent.
- Limits are 25 attempts globally and one per recipient per rolling 24 hours; recent Sent at timestamps also count. Limit rejections do not create a row or queue a later send. Inspect Tally delivery logs for these cases.
- For uncertain sends, inspect Notes, Sent at, Gmail Sent and Apps Script Executions before manual recovery. Do not automatically replay the webhook or remove attempt markers. A token may remain valid even when Gmail throws or the final ledger write fails.
- If WEBHOOK_SECRET leaks, rotate it in Apps Script and the existing Tally webhook URL. If PROXY_SECRET leaks, rotate it in Apps Script and APPS_SCRIPT_PROXY_SECRET in the Worker and redeploy. Never disclose secrets, token links or personal data in public logs.

## Release verification

Use an inbox you control with no outstanding request. Confirm one row, one email and no draft, Sent at populated, seven-day expiry, opening the link without redemption, Continue marking the token redeemed, assessment results and rejection of a second redemption. Review Tally delivery logs for errors (Apps Script may return HTTP 200 with an error message). If the live script needs rollback, select the previous version in Manage deployments, preserving the deployment URL, and restore the manual-review customer wording.

For future Apps Script updates, save the merged source and use Deploy → Manage deployments → Edit → New version → Deploy on the existing deployment. Run the repository regression suite before release. See [the journey documentation](../../docs/visibility-check.md).
