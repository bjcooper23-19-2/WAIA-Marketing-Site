# Visibility Check access: current operating guide

The stacked [Stage C operating record](../../docs/visibility-check-stage-c/README.md) is the current release guide. It covers dry-run cleanup, individual rights processing, supplier recovery, whole-site historical counts and separately gated spreadsheet rotation. The reviewed [Apps Script manifest](appsscript.json) now records the existing public web app configuration, Drive v3 and Sheets v4 advanced services, and file-specific Drive scope. Rotation remains disabled for launch.

The owner reports that the replacement spreadsheet is active and the existing Apps Script deployment now runs the reviewed Stage C code from `fae852c`; fictional access, email, redemption, targeted Tally/Gmail deletion and request erasure were successful. The final approved wording identifiers in this branch still require a new version of that **existing** deployment during the coordinated release. Sharing and contact remain disabled, daily cleanup is not yet installed, deletion was reset to dry-run, and rotation must stay disabled. See the Stage C record before changing Script Properties.

The repository source is [Code.gs](Code.gs). The owner deployed Apps Script versions 5 and 6 on 3 December 2026 using the existing deployment, then updated that deployment during the fictional Stage C checks. The branded sending configuration is retained. GitHub Pages and the dedicated Cloudflare redemption Worker have not yet been updated for the voluntary actions.

## Configuration

Keep the Requests columns, including historical Draft created at. Keep the owner-confirmed replacement `SHEET_ID` and `SETUP_SHEET_ID`, original `LEGACY_SHEET_ID`, `TALLY_FORM_ID`, `WEBHOOK_SECRET` and `PROXY_SECRET` unchanged. The existing Tally webhook URL and Worker secrets remain unchanged. The owner reports enabling reCAPTCHA on the existing Tally form. No separate deployment or new Worker is required.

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
