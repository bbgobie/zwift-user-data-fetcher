# Privacy Policy

- **Effective date:** December 15, 2026
- **Applies to:** Zwift Racing Power Field browser extension, version 0.1.3, for Firefox, Chrome, and Microsoft Edge.

## Summary

The extension does not send data to its developer, operate a collection server, or use analytics, advertising, or tracking. When you choose to fetch rider data, the extension sends the rider IDs to the ZwiftRacing API and uses the browser's existing ZwiftRacing session if available.

## Information the extension processes

The extension processes rider IDs you enter, rider profile and power data returned by ZwiftRacing (which may include names, weight, FTP, and power measurements), team assignments, selected fields, the selected power-data lookback period, and team colors. Rider profile data may relate to identifiable people.

## Network requests and authentication

When you request rider data, the extension sends the requested rider ID to the ZwiftRacing API at `https://api.zwiftracing.app/` to retrieve profile and power information. Requests use the browser's existing ZwiftRacing session when available. The extension does not read, extract, or store cookie values; the browser may attach applicable session credentials to requests.

ZwiftRacing receives these requests and handles them under its own privacy practices. The extension does not send this information to its developer or another service.

## Local storage and retention

The extension stores the roster and fetched rider data, field selections, selected power-data lookback period, and team color preferences in the browser's extension-local storage. It uses this local data to display comparisons. When fetching, it sends the requested rider IDs and any browser-managed session credentials to the API; it does not transmit stored profiles or preferences to the developer or other services.

You can remove riders from the extension, clear its stored data through your browser, or uninstall it. CSV and PNG exports are generated locally when you choose to download them or copy a PNG; copying writes the image to your clipboard, and the extension does not read clipboard contents.

## Permissions

- **Storage:** saves the roster, fetched data, and display preferences in the browser.
- **Clipboard write:** copies the generated PNG to the clipboard only when you choose **Copy PNG**.
- **ZwiftRacing API access:** fetches the rider profile and power information you request.

## Contact

For questions about this policy, use the project's [GitHub Issues](https://github.com/bbgobie/zwift-user-data-fetcher/issues). Please do not post rider IDs, authentication details, or other personal information in a public issue.

This policy may be updated when the extension's data practices change. Updates will be published at this location with a revised effective date.
