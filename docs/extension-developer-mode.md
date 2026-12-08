# Install the extension in developer mode

Use the ZIP for your browser from the [latest GitHub release](https://github.com/bbgobie/zwift-user-data-fetcher/releases/latest):

- Chrome: `chrome.zip`
- Microsoft Edge: `edge.zip`
- Firefox: `firefox.zip`

Download the ZIP for your browser and extract it. The extracted folder should contain `manifest.json`. Do not try to load the ZIP file directly.

Before fetching rider data, sign in to [ZwiftRacing](https://www.zwiftracing.app) in the same browser profile where you install the extension.

## Chrome

1. Open `chrome://extensions`.
2. Turn on **Developer mode**.
3. Select **Load unpacked**.
4. Choose the extracted folder containing `manifest.json`.
5. Pin **Zwift Racing Power Field** from the Extensions menu if you want quick access.

Keep the extracted folder in place while using the extension. To update it, download and extract the newer release, remove the old extension from `chrome://extensions`, then load the new folder.

## Microsoft Edge

1. Open `edge://extensions`.
2. Turn on **Developer mode**.
3. Select **Load unpacked**.
4. Choose the extracted folder containing `manifest.json`.
5. Pin **Zwift Racing Power Field** from the Extensions menu if you want quick access.

Keep the extracted folder in place while using the extension. To update it, download and extract the newer release, remove the old extension from `edge://extensions`, then load the new folder.

## Firefox

1. Extract `firefox.zip`.
2. Open `about:debugging#/runtime/this-firefox`.
3. Select **Load Temporary Add-on…**.
4. Choose `manifest.json` inside the extracted folder.

Firefox temporary add-ons are removed when Firefox closes. Load the add-on again after restarting Firefox. For a persistent installation, use the signed Firefox Add-ons release when available.

## Notes

- These are direct developer-mode installs, not browser-store installations. Your browser may show a warning because the extension was not installed from its store.
- Chrome and Edge packages require version 122 or later.
- The extension stores its roster, fetched rider profiles, and display preferences in the browser. See the [privacy policy](../PRIVACY.md) for details.
