# Browser store submission kit

Prepared for extension version 0.1.3 on December 15, 2026.

## Shared listing copy

- **Name:** Zwift Racing Power Field
- **Short description (from `manifest.json`):** Compare rider weight, FTP, and power by team. Set a 1-365 day lookback, choose W/kg or watts, and export or copy PNG.
**Code license:** GNU General Public License v3.0 only (`GPL-3.0-only`); each browser ZIP includes `LICENSE`.

**Detailed description** (also satisfies Edge's 250-character minimum):

> Compare rider profiles and power data across teams with Zwift Racing Power Field. Add riders by ZwiftRacing ID or profile URL, assign teams, choose a rolling power-data period from 1 to 365 days, and select the fields you want to compare—including weight, FTP, W/kg, and watts across multiple power durations. Fetch profiles using your existing ZwiftRacing sign-in, review riders grouped in the order teams were first added, and compare team averages. When exactly two teams are shown, a signed percentage indicates how much better or worse the first-added (home) team's average is than the second team's. Export the selected comparison to CSV or PNG, or copy the PNG to the clipboard for sharing. Your roster, fetched profiles, metric selections, lookback period, and team colors are stored locally in your browser. When you fetch, the extension sends requested rider IDs to the ZwiftRacing API; it does not send data to the extension developer.

**Single-purpose description:** Compare ZwiftRacing rider profiles and power data between teams, then export a team-by-team summary.

**Category:** Choose the closest available sports or productivity category in each store's dashboard; categories are not read from the manifest.

**Support URL:** https://github.com/bbgobie/zwift-user-data-fetcher/issues

**Privacy policy URL:** After publishing [PRIVACY.md](PRIVACY.md) to a public branch, use its public GitHub URL, for example `https://github.com/bbgobie/zwift-user-data-fetcher/blob/main/PRIVACY.md`. Verify the page is public and opens without signing in before submitting.

## Reviewer and certification notes

> The extension requires a ZwiftRacing sign-in in the same browser profile. Sign in at https://www.zwiftracing.app, open the extension, add rider IDs or profile URLs that are accessible to the signed-in account, assign teams, and select **Fetch power data**. Verify that riders are grouped by team, team averages are shown, the signed home-versus-away difference appears only for exactly two teams, CSV and PNG exports can be downloaded, and **Copy PNG** copies the graphic to the clipboard. Requests go to the ZwiftRacing API; the extension does not execute remotely hosted code.

No test credentials are included here. If reviewers need a test account or specific rider IDs, provide them only in the store's private reviewer/certification fields, not in this public repository.

## Edge Add-ons

- Upload `dist/extension-packages/edge.zip` through Microsoft Partner Center.
- The manifest supplies the extension name and short description. To change either after upload, update the manifest and re-upload the package.
- Enter the detailed description above in the listing form. Edge requires 250–10,000 characters.
- Upload the 1:1 PNG logo for each language. Use [edge-logo-300.png](store-assets/edge-logo-300.png), rendered from the vector source at Microsoft's recommended 300×300 size. The extension ZIP also includes its 128×128 toolbar icon.
- Category is required. Website and support contact are optional; the repository and support URL above can be used.
- Complete the privacy form: single purpose, permission justifications, remote-code declaration (**No**), data-use disclosures, and privacy-policy URL.
- Screenshots are optional for Edge; if supplied, use 640×480 or 1280×800 (up to six). [comparison-screenshot.png](store-assets/comparison-screenshot.png) is a 1280×800 sample-data image. Promotional tiles and video are optional.
- Paste the reviewer notes above into **Notes for certification**. Supply any required test access privately.

## Chrome Web Store

- Upload `dist/extension-packages/chrome.zip`.
- `name`, `version`, `description` (maximum 132 characters), and `icons` come from the manifest/package. They are not editable as listing fields after upload; correct the manifest and upload a higher version to change them.
- Enter the detailed description, category, privacy declarations, permission justifications, and privacy-policy URL in the dashboard.
- The store requires the 128×128 PNG icon in the ZIP and at least one 640×400 or 1280×800 screenshot. [comparison-screenshot.png](store-assets/comparison-screenshot.png) is ready to upload; it contains fictional sample riders. Screenshots are separate listing uploads; optional promotional tiles are not required.
- Optional promotional assets are ready: [small tile, 440×280](store-assets/chrome-small-promo-440x280.png) and [marquee tile, 1400×560](store-assets/chrome-marquee-promo-1400x560.png).
- Test instructions are a separate dashboard field when needed; use the reviewer notes above.

## Firefox Add-ons (AMO)

- Upload `dist/extension-packages/firefox.zip`.
- Complete the AMO listing fields for name, summary, detailed description, category, support contact, license, privacy policy, and reviewer notes. Do not assume AMO copies the listing text from the manifest.
- Select **GNU General Public License v3.0 only** for the AMO license field.
- The manifest already declares the required data-collection categories. Make the public privacy-policy URL available before submission.
- The extension source is readable and not minified or obfuscated, so a separate source-code package is not currently expected.

## Permission and data-use explanations

- **`storage`:** saves the user's roster, fetched profiles, selected metrics, power-data lookback period, and team colors in extension-local storage.
- **`clipboardWrite`:** writes the generated PNG to the clipboard only after the user selects **Copy PNG**; the extension does not read clipboard contents.
- **ZwiftRacing API host access:** retrieves rider profile and power data only when the user requests it. The browser may attach the user's existing ZwiftRacing session; the extension does not read or store cookie values.
- **Remote code:** No. The extension fetches JSON data, not executable scripts.
- Disclosures and certifications must match the [privacy policy](PRIVACY.md), including the rider IDs and browser-managed session information sent to ZwiftRacing.

## Official submission guidance

- [Microsoft Edge extension submission](https://learn.microsoft.com/en-us/microsoft-edge/extensions/publish/publish-extension)
- [Chrome Web Store publishing](https://developer.chrome.com/docs/webstore/publish/)
- [Chrome Web Store listing assets](https://developer.chrome.com/docs/webstore/cws-dashboard-listing)
- [Firefox Add-on submission](https://extensionworkshop.com/documentation/publish/submitting-an-add-on/)
