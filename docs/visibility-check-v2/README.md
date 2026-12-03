# Visibility Check v2 review evidence

**Risk: Protected.** This changes a customer-facing access and private-result journey. The user problem is that the seven-question check gave a broad visibility pattern without enough detail on outcomes, evidence, capacity and management action. The owner supplied the ten-area scope; the value of the revised result in real buyer conversations remains to be tested. The smallest useful intervention is a replacement static assessment and result, leaving the existing Tally, sender, token authority, Worker, analytics and enquiry routing in place. Success is a manager receiving a result that accurately reflects their answers and supports a specific next conversation, without sending those answers to WAIA.

## Review images

| Route                  | Desktop                       | Mobile                                                                    |
| ---------------------- | ----------------------------- | ------------------------------------------------------------------------- |
| Public landing         | [1440px](landing-1440.jpg)    | [390px](landing-390.jpg)                                                  |
| Assessment, first step | [1440px](assessment-1440.jpg) | [390px](assessment-390.jpg)                                               |
| Results, mixed answers | [1440px](results-1440.jpg)    | [390px](results-390.jpg)                                                  |
| No current AI use      | —                             | [assessment](assessment-no-use-390.jpg), [result](results-no-use-390.jpg) |
| Inactive access link   | —                             | [390px](access-inactive-390.jpg)                                          |

## Final editorial and presentation pass

The owner accepted the questions' structure, result logic and visual direction, then requested a bounded language and density pass. The landing, access, assessment, result and CTA copy now uses more natural UK English and direct wording. Answer categories, interpretation branches, finding order, privacy statements and handoff destinations are unchanged. The assessment and result display headings are about 27% smaller, with shorter section gaps. Body text, radio labels and touch targets remain readable. No global typography or unrelated page changed.

The final screenshots above were regenerated after this pass. At 390px, the first assessment step went from 3,265px to 3,018px tall and the mixed result from 4,380px to 3,648px; at 1440px, they went from 2,744px to 2,403px and 3,640px to 3,077px respectively. These are page-height comparisons from the same full-page Chrome capture settings, not a measure of task completion speed.

## Result combinations

The focused test command, `node --test scripts/visibility-check.test.mjs scripts/visibility-check-access.test.mjs scripts/visibility-check-redemption-proxy.test.mjs`, passed all 37 tests. The result test covers all 186,624 supported active-use answer combinations, confirmed no-use, invalid values, contradictions, all-positive, all-unclear and applicable not-applicable responses. Every finding is tied to an answer marked partly visible or unclear. Conclusion tests check combined information, review and evidence gaps, outcome and evidence gaps, known tools with untraced tasks, and uncertain tools with known tasks. A confirmed no-use response ends after the first question and marks the other nine areas not assessed; uncertainty about use continues through the assessment.

## Assessment interaction and accessibility

Local Chrome checks covered unanswered-field validation and focus, forward and back navigation with choices preserved, all four progress states, both optional notes, the no-use short path, result rendering and disclosure controls. Radio controls worked with Space and arrow keys; the selected control had a 3px focus outline. The mobile menu opened and closed with Escape. A reduced-motion context loaded the journey. At 390px and 320px there was no horizontal overflow or page script error. The final assessment and no-use result were checked in native Chrome at 200% zoom; a keyboard Tab and Return completed the short path, and Chrome's accessibility tree exposed headings, progress, question groups, radio choices, summary and CTA. The mixed result was also checked at a 720px CSS viewport, equivalent to 200% zoom on a 1440px layout. Playwright accessibility snapshots covered the form and result disclosures. The available tooling cannot capture or assess VoiceOver speech, so an actual listening pass remains a manual check.

## Access compatibility and failure paths

The token rules and redemption flow are unchanged; only access display messages were edited. Access tests cover valid, invalid, expired, already-used and retryable failure paths, including the 96-character token format and single-use redemption. In Chrome, a valid-format link made no redemption request on load; a negative response showed the inactive state, and a simulated 502 left Continue enabled for retry. Previously issued production links were not used in local QA.

## Privacy and enquiry

Network inspection showed completed answers and both private notes only in same-tab `sessionStorage` and rendered text. The existing Cloudflare beacon sent page paths without assessment content. The assessment and result scripts contain no fetch, beacon or local-storage write. The result CTA carried no answers or notes, and its existing `/go/visibility-check/` handoff reached `/see-waia/`.

## Print output

The final [sample print result](results-print.pdf) is three A4 pages. All three pages were rendered and inspected after the typography pass. The governing conclusion, ten-area summary, paired findings and actions, relevant capabilities, all ten selected answers and both private notes are present and readable. The browser opens both disclosures for printing and restores their previous state afterwards. Navigation and the enquiry CTA are hidden in print.

## Repository checks

`git diff --check` passed. The branch diff against `main` has no Tally configuration, Apps Script, Sheet schema, Worker, redemption API, analytics preferences, supplier configuration, Pricing page or Pricing test changes. The earlier two Pricing failures were reproduced independently against unchanged old `main`; the separate [Pricing baseline record](pricing-main-baseline.md) records the evidence. PR #124 corrected those tests on `main`, incorporated here at `a7e38c0`. The full repository command `node --test scripts/*.test.mjs` passed **86/86 tests** after the final editorial pass.

## Remaining release verification

Owner review of the final editorial and presentation pass is required. A real Tally request and email delivery, redemption with a previously issued production link, a VoiceOver listening pass, and live Cloudflare reporting remain acceptance checks. Production access verification remains explicitly post-publication. No live request was submitted during this implementation. Merge and deployment require separate explicit approval.

**Delivery learning:** Protected; one owner review has directed targeted rework. The local browser passes found and corrected a hidden-button rule and print-pagination issue. No escaped defect is known.
