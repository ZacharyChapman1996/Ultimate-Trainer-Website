# Website acquisition and conversion measurement

## What the website emits

The shared `assets/js/attribution.js` script is loaded by the Home, Pro Tier, Contact and Privacy pages. It pushes events to the existing Google Tag Manager (GTM) data layer.

| Event | Meaning | Important limitation |
| --- | --- | --- |
| `ut_page_view` | A visitor loaded a site page | Not a unique visitor or person count |
| `ut_acquisition_touch` | A UTM campaign or external referral was observed | Source attribution is browser-local and can be cleared |
| `ut_download_click` | A visitor clicked an enabled Windows download link | Does not prove the file downloaded or installed |
| `ut_download_ready` | The page resolved the official installer link | Does not prove a click or download |
| `ut_pro_plan_interest` | A visitor opened the information dialog for a Pro plan | Not a checkout or purchase |
| `ut_contact_intent` | A visitor clicked a contact email link | Does not prove an email was sent |

## Attribution fields

- `touch_source`, `touch_medium`, `touch_campaign`, `touch_content`, `touch_term`
- `touch_referral_code` (from the allowlisted `ref`, `referral` or `ref_code` query parameter)
- `referrer_domain` (hostname only)
- `attribution_first_source/medium/campaign/referral_code`
- `attribution_last_source/medium/campaign/referral_code`
- `page_name` and `page_path` (path only)

First-touch and most-recent-touch campaign labels are stored in local storage for at most 90 days. No visitor ID, fingerprint, advertising click ID, full URL, email address, message body, payment data, username or hardware identifier is generated or sent by this script. Campaign values are length-limited and restricted to a conservative character set. Do not put personal information in UTM parameters.

## GTM configuration required

The code pushes events to GTM; it does not configure the GTM container or create a GA4 property. To make reports appear:

1. Open the GTM container `GTM-MNF9F2WN`.
2. Confirm the intended GA4 property and Google tag are configured. Do not create a second property/tag if one already exists.
3. Create Custom Event triggers for each `ut_*` event above.
4. Map the event fields in the table to GA4 event parameters using Data Layer Variables.
5. Register useful custom dimensions in GA4 for `touch_source`, `touch_medium`, `touch_campaign`, `page_name`, `download_location`, `plan_key` and `contact_type` where applicable.
6. Preview the container and verify events and parameters before publishing the container.
7. Use GA4 acquisition reports to compare first-user source and session source; use event counts to compare download intent and Pro Tier interest. Do not label clicks as installs or purchases.

The GTM container is managed outside this repository. The source changes here do not publish or modify its configuration. No GA4 Measurement ID, API credential or service-account key is stored in this repository.

## What is needed to complete end-to-end attribution

Website events can show visitor → page → download-click intent. They cannot, by themselves, prove installer download completion, first app launch, trial activation or paid conversion. GitHub release asset download totals are not user-level campaign attribution.

To connect website campaigns to app installs, a future explicit handoff is needed (for example, a user-consented short attribution code carried through the installer/app launch, or an approved aggregate export from GA4 reconciled with app launch cohorts). Do not infer install attribution from page clicks.

Paid conversion must continue to be reconciled against Stripe invoice/payment/refund records and the installation-to-customer association in the Premium backend. A Pro plan information click is not a payment.

## Validation checklist

- Open the website with `?utm_source=test&utm_medium=referral&utm_campaign=qa`.
- In GTM Preview, verify `ut_page_view` and `ut_acquisition_touch` with the expected sanitized campaign fields.
- Click each enabled Windows download CTA and verify `ut_download_click` includes its location.
- Open `premium.html`, select each plan card, and verify `ut_pro_plan_interest` reports only the plan key.
- Click each contact email link and verify the contact category only; no email body or address is sent in the event.
- Reload without UTM parameters and confirm first-touch fields remain available while last-touch remains unchanged.
- Clear site local storage and confirm the browser attribution record resets.
- Test the pages with local storage blocked; the page should still function and event tracking should degrade without breaking navigation or downloads.
