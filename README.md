# Zwift User Data Extractor

This project allows you to extract user data from Zwift and optionally upload it to Google Sheets. It processes Zwift user IDs to generate CSV files with user information.

## Browser Extension (prototype)

The extension supports Firefox, Chrome, and Microsoft Edge. It lets you add ZwiftRacing rider IDs or profile URLs, assign teams, clear the whole rider roster at once, choose a rolling power-data lookback from 1 to 365 days (90 days by default), choose which profile and power fields to include (with W/kg and watts selectable independently), fetch rider power profiles, and download a CSV or shareable PNG comparison table. Clearing riders removes their fetched data but keeps field settings and team colors. You can also copy the PNG directly to the clipboard to paste it into another app. Refetch rider data after changing the lookback. Custom periods use the best dated efforts returned by ZwiftRacing; if those records are unavailable, the extension reports an error rather than substituting 90-day data. Results are grouped by team in the order teams first appear in the roster, with a per-team average row. When exactly two teams are shown, the first-added team is home and a signed percentage shows how much better or worse its average is than the other team's; positive means home is better, with weight desirability accounted for. This comparison is omitted for one or more than two teams. Power fields are ordered with all W/kg fields before watts. Team section colors can be selected from the inline swatches or entered as a hex value; the first two named teams default to `#e68744` and `#47351f`. The PNG colors each field from red (worst) to green (best), reverses that scale for weight, colors team averages against one another, separates team sections, and adds a divider above each team average. It does not import Ladder signups yet.

The extension sends entered rider IDs to the ZwiftRacing API and uses the browser's signed-in session for those requests. It does not read or store cookie values. Fetched rider profiles, roster details, and display preferences are stored in browser extension local storage. Sign in to [ZwiftRacing](https://www.zwiftracing.app) in the same browser profile before fetching rider data.

See the extension's [privacy policy](PRIVACY.md). The 128×128 store icon is included at `extension/icons/icon128.png`.
Store listing copy and per-browser submission notes are in [STORE_SUBMISSIONS.md](STORE_SUBMISSIONS.md).

To package all browser versions, run `npm run package:extensions` from the repository root. The ZIP files are written to `dist/extension-packages/`:

- `firefox.zip`
- `chrome.zip`
- `edge.zip`

The packaging script requires the `zip` command-line utility. To publish a release, merge the changes to `main`, then push a version tag matching the extension manifest (for example, `git tag -a v0.1.3 -m "Zwift Racing Power Field 0.1.3" && git push origin v0.1.3`). GitHub Actions runs the extension tests, builds the browser ZIPs, attaches them to a draft release, and publishes it. Download the matching ZIP from the [latest release](https://github.com/bbgobie/zwift-user-data-fetcher/releases/latest).

For manual installation, extract the ZIP and load the extracted folder as an unpacked extension with **Developer mode** enabled. See the [developer-mode installation guide](docs/extension-developer-mode.md) for browser-specific steps. Chromium-based builds require Chrome/Edge 122 or later.

To try the Firefox source locally:

1. Open Firefox and navigate to `about:debugging`.
2. Select **This Firefox**, then **Load Temporary Add-on…**.
3. Select `extension/manifest.json`.

Temporary add-ons are for development and are removed when Firefox restarts. Signed browser-store releases are needed for straightforward installation and sharing.

## License

The original project source is licensed under GNU GPL version 3 only; see [LICENSE](LICENSE). Third-party dependencies and external services retain their own licenses and terms.

## Prerequisites

- **Node.js**: You need Node.js installed on your computer. If you don't have it, download and install it from [nodejs.org](https://nodejs.org/). Choose the LTS (Long Term Support) version for stability.
  - On macOS, you can also install it using Homebrew: `brew install node`.
- Basic knowledge of using a terminal/command line.

## Installation

1. Clone or download this repository to your computer.
2. Open a terminal and navigate to the project folder (e.g., `cd /path/to/GetUserData`).
3. Install the required dependencies by running:
   ```
   npm install
   ```
   This will install packages like `googleapis` and `csv-parse`.

## Configuration

### Environment Variables

1. Copy the example environment file: Create a file named `.env` in the project root.
2. Set the following variables in `.env`:
   - `SPREADSHEET_ID`: The ID of your Google Sheet (from the URL, between `/d/` and `/edit`).
   - Optional: `ZWIFTPOWER_COOKIES` or `ZWIFTPOWER_COOKIE_FILE` for ZwiftPower cookies.
   - Optional: `ZWIFTRACING_COOKIES` or `ZWIFTRACING_COOKIE_FILE` for ZwiftRacing cookies.

**Security Note**: Never commit your `.env` file or cookie files to version control. Add them to `.gitignore`.

### Google Sheets Setup (Optional, for uploading data)

If you want to upload the extracted data to Google Sheets:

1. Go to the [Google Cloud Console](https://console.developers.google.com) and create or select a project.
2. Enable the **Google Sheets API** (and optionally **Google Drive API** if the script needs to create files).
3. In **IAM & Admin** → **Service Accounts**, create a new service account with the **Editor** role (or minimum required permissions).
4. Create a JSON key for the service account and download it (e.g., `google-credentials.json`).
5. Place the JSON file in the project root.
6. Set the credentials in your `.env`:
   - Either `GOOGLE_APPLICATION_CREDENTIALS=/full/path/to/google-credentials.json`
   - Or `SERVICE_ACCOUNT_KEY` with the JSON contents.
7. Create a Google Sheet, get its ID from the URL, and set `SPREADSHEET_ID`.
8. Share the spreadsheet with the service account email (looks like `...@<project>.iam.gserviceaccount.com`) and grant **Editor** access.

### Cookies for ZwiftPower and ZwiftRacing

If you want the ZwiftPower-specific power profile data or richer ZwiftRacing profile information, the script works best with valid session cookies.

The simplest setup is to create a plain-text file in the project root:

- [zwiftpower_cookies.txt](zwiftpower_cookies.txt) for ZwiftPower
- [zwiftracing_cookies.txt](zwiftracing_cookies.txt) for ZwiftRacing

Supported contents in those files:

- A browser-style cookie header, for example:
  `phpbb3_lswlk_sid=abc123; sessionid=xyz789`
- A single raw cookie value such as `abc123`
- A serialized cookie jar / JSON export from a browser or prior run

Examples:

- Put this in [zwiftpower_cookies.txt](zwiftpower_cookies.txt):
  `phpbb3_lswlk_sid=abc123; sessionid=xyz789`
- Put this in [zwiftracing_cookies.txt](zwiftracing_cookies.txt):
  `__Secure-next-auth.session-token=...; __Host-next-auth.csrf-token=...`

If you prefer to use environment variables instead of files, you can still set:

- `ZWIFTPOWER_COOKIES` for a raw cookie string or header
- `ZWIFTPOWER_COOKIE_FILE` for a file path
- `ZWIFTRACING_COOKIES` or `ZWIFTRACING_COOKIE_FILE` for the ZwiftRacing cookie input

## Usage

### Extracting User Data

Run the script with one or more Zwift user IDs:

```
node get-user-data.js [user_id1] [user_id2] ...
```

The script will process the IDs and generate a CSV file in the `output/` folder.

### Uploading to Google Sheets

After extracting data:

1. Ensure dependencies are installed (`npm install`).
2. Run:
   ```
   node write_to_sheets.js
   ```

## Examples

- Single user:

  ```
  node get-user-data.js 123456
  ```

- Multiple users:
  ```
  node get-user-data.js 123456 234567 345678
  ```

The program generates a single CSV file with all results in the `output/` folder.

## Additional Notes

- The CSV file will be named something like `zwift_data_[timestamp].csv`.
- If uploading to Sheets fails, check your credentials and permissions.
- For help, refer to the scripts or open an issue in the repository.
