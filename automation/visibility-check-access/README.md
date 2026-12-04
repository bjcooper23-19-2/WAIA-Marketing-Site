# Visibility Check access: current operating guide

The stacked [Stage C retention draft](../../docs/visibility-check-stage-c/README.md) adds dry-run cleanup, individual rights processing, supplier recovery, exact-once anonymous historical counts and separately gated 30-day spreadsheet rotation. Its release and owner procedures are documented there. The reviewed [complete Apps Script manifest](appsscript.json) includes file-specific Drive access for those Google API calls. None of these functions, supplier credentials or rotation permissions is active in production.

The source file on the [Stage B draft branch](../../docs/visibility-check-stage-b/README.md) also contains an inactive replacement-sheet setup and optional sharing/contact handlers. This guide describes the **current deployed version 6** until a separately approved coordinated release. Do not paste or deploy the draft source, run its setup function, or change `SHEET_ID` as part of Stage B review.

The repository source is [Code.gs](Code.gs). The owner deployed Apps Script versions 5 and 6 on 3 December 2026 using the existing deployment. The owner confirmed automatic email delivery and access to the assessment with version 5, and successful delivery from the WAIA address with version 6. Full results and repeat-redemption verification are not separately recorded. GitHub Pages and the dedicated Cloudflare redemption Worker are unchanged.

## Configuration

Keep the existing Requests tab and all columns, including historical Draft created at. Keep SHEET_ID, TALLY_FORM_ID, WEBHOOK_SECRET and PROXY_SECRET unchanged. The existing Tally webhook URL and Worker secrets remain unchanged. The owner reports enabling reCAPTCHA on the existing Tally form. No separate deployment or new Worker is required.

The Apps Script owner's Gmail account must retain `ben@waia.co.uk` as a verified sending alias. Version 6 sends from and replies to that address with display name `Ben Cooper | WAIA`. An unavailable alias can cause sending to fail; follow the uncertain-send recovery procedure below.

## Delivery and recovery

- Eligible requests create a row and a unique seven-day, single-use token. An attempt timestamp is persisted in Notes before Gmail is called. Sent at records Gmail acceptance, not inbox delivery.
- Duplicate response IDs never trigger automatic sending. Existing unused or draft-pending requests block a new request for that address until expiry or redemption. Historical drafts are not automatically sent.
- Limits are 25 attempts globally and one per recipient per rolling 24 hours; recent Sent at timestamps also count. Limit rejections do not create a row or queue a later send. Inspect Tally delivery logs for these cases.
- For uncertain sends, inspect Notes, Sent at, Gmail Sent and Apps Script Executions before manual recovery. Do not automatically replay the webhook or remove attempt markers. A token may remain valid even when Gmail throws or the final ledger write fails.
- If WEBHOOK_SECRET leaks, rotate it in Apps Script and the existing Tally webhook URL. If PROXY_SECRET leaks, rotate it in Apps Script and APPS_SCRIPT_PROXY_SECRET in the Worker and redeploy. Never disclose secrets, token links or personal data in public logs.

## Release verification

Use an inbox you control with no outstanding request. Confirm one row, one email from `ben@waia.co.uk` with the same reply-to address and no draft, Sent at populated, seven-day expiry, opening the link without redemption, Continue marking the token redeemed, assessment results and rejection of a second redemption. Review Tally delivery logs for errors (Apps Script may return HTTP 200 with an error message). If the sender configuration needs rollback, select version 5 in Manage deployments, preserving the deployment URL and automatic-delivery wording. Only restore manual-review wording if reverting to a version that creates drafts.

For future Apps Script updates, save the merged source and use Deploy → Manage deployments → Edit → New version → Deploy on the existing deployment. Run the repository regression suite before release. See [the journey documentation](../../docs/visibility-check.md).
