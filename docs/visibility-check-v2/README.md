# Visibility Check v2 review evidence

**Risk: Protected.** This changes a customer-facing access and private-result journey. The user problem is that the seven-question check gave a broad visibility pattern without enough detail on outcomes, evidence, capacity and management action. The owner supplied the ten-area scope; the value of the revised result in real buyer conversations remains to be tested. The smallest useful intervention is a replacement static assessment and result, leaving the existing Tally, sender, token authority, Worker, analytics and enquiry routing in place. Success is a manager receiving a result that accurately reflects their answers and supports a specific next conversation, without sending those answers to WAIA.

## Review images

| Route                  | Desktop                       | Mobile                           |
| ---------------------- | ----------------------------- | -------------------------------- |
| Public landing         | [1440px](landing-1440.jpg)    | [390px](landing-390.jpg)         |
| Assessment, first step | [1440px](assessment-1440.jpg) | [390px](assessment-390.jpg)      |
| Results, mixed answers | [1440px](results-1440.jpg)    | [390px](results-390.jpg)         |
| Inactive access link   | —                             | [390px](access-inactive-390.jpg) |

## Result combinations

The focused test command, `node --test scripts/visibility-check.test.mjs scripts/visibility-check-access.test.mjs scripts/visibility-check-redemption-proxy.test.mjs`, passed all 35 tests. The result test covers all 186,624 supported answer combinations, invalid values, contradictions, all-positive, all-unclear and applicable not-applicable responses. Every finding is tied to an answer marked partly visible or unclear.

## Assessment interaction and accessibility

Local Chrome checks covered unanswered-field validation and focus, forward and back navigation with choices preserved, all four progress states, both optional notes, and result rendering. Radio controls worked with Space and arrow keys; the selected control had a 3px focus outline. The mobile menu opened and closed with Escape. A reduced-motion context loaded the journey. At 390px and 320px there was no horizontal overflow or page script error. An actual screen-reader pass and browser zoom remain outstanding.

## Access compatibility and failure paths

The existing token and redemption scripts were left intact. Access tests cover valid, invalid, expired, already-used and retryable failure paths, including the 96-character token format and single-use redemption. In Chrome, a valid-format link made no redemption request on load; a negative response showed the inactive state, and a simulated 502 left Continue enabled for retry. Previously issued production links were not used in local QA.

## Privacy and enquiry

Network inspection showed completed answers and both private notes only in same-tab `sessionStorage` and rendered text. The existing Cloudflare beacon sent page paths without assessment content. The assessment and result scripts contain no fetch, beacon or local-storage write. The result CTA carried no answers or notes, and its existing `/go/visibility-check/` handoff reached `/see-waia/`.

## Print output

The [sample print result](results-print.pdf) is three A4 pages. The first and last pages were rendered and inspected; the ten-area summary, findings, actions, capabilities and private notes are present. Navigation and the enquiry CTA are hidden in print. The print-pagination issue found in the first export was corrected and the PDF regenerated.

## Repository checks

`git diff --check` passed. The changed-file list has no Tally configuration, Apps Script, Sheet schema, Worker, redemption API, analytics preferences or supplier configuration. The full repository suite reported **82 passed and two existing Pricing tests failed**. Neither `pricing/index.html` nor `scripts/pricing-commercial.test.mjs` differs from `origin/main`; the assertions expect commercial wording absent from current main. These failures are outside this PR's scope.

## Remaining release verification

Owner review of the questions, result interpretation and desktop/mobile presentation is required. A real Tally request and email delivery, redemption with a previously issued production link, actual screen-reader pass, browser zoom, and live Cloudflare reporting remain production checks. No live request was submitted during this implementation. Merge and deployment require separate explicit approval.

**Delivery learning:** Protected; human supervision effort not yet known. The local browser pass found and corrected a hidden-button rule and print-pagination issue. No escaped defect is known.
