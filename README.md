# XDM Inspector

[Install or try the demo](https://shermozle.github.io/xdminspector/). Choose a mode and drag **XDM Inspector** to your bookmarks bar. Existing bookmarks keep their original code until you replace them. The raw [bookmark URL](xdm-inspector-bookmarklet.txt) is always local-only.

Hover an outlined element to see its metadata and its ancestors. Cyan marks `xdm-key` or `xdm-value`, amber marks other XDM attributes. **F** or **Freeze** holds the current selection. Arrow buttons move the panel. **Escape**, **Close** or running the bookmark again removes it. The inspector scans dynamic elements and open shadow roots. It skips frames and closed shadow roots.

## What leaves the browser

The GitHub Pages installer uses Amplitude Browser SDK 2.49.4 autocapture for installer activity. The demo runs the local-only inspector. The installer excludes the bookmark code and mode selector from element capture. No session replay is installed.

| Bookmark choice | Behaviour each time you open it |
| --- | --- |
| Keep inspections local | Makes no analytics requests. |
| Share usage statistics | Sends the events below to Amplitude with a fresh in-memory device identity. |
| Share usage and link my signed-in Reece ID | Adds a country-prefixed Amplitude user ID when the signed-in checks below pass. Otherwise sends usage only. |

The panel shows sharing status. **Stop sharing** ends collection for that run. It cannot retract events already sent. For future runs, replace the bookmark. Global Privacy Control disables the installer and inspector analytics. The panel position uses `xdminspector.position.v1` in localStorage per origin, independently of analytics.

The bookmark runs the pinned SDK in a sandboxed frame with autocapture and remote configuration disabled. It does not use the inspected page’s SDK, cookies, tracking queue or device identity. It sends a site category (Reece, Actrol, Metalflex or other), Reece market if applicable, inspector version and the following measurements. The SDK also supplies standard event, time, platform and device metadata. Network services receive connection information such as IP address. The SDK is configured to omit IP enrichment.

| Event | Meaning |
| --- | --- |
| XDM Inspector Opened | One initial DOM inventory, including pages with zero matches. |
| XDM Element Inspected | First distinct XDM hover per run, with hasKey and hasValue flags. |
| XDM Freeze Changed | New frozen state and keyboard or button input. |
| XDM Panel Moved | New corner as onRight and onTop flags. |
| XDM Inspector Closed | Latest scanned inventory, distinct inspected elements, freeze and move counts, elapsed seconds and reason. |

Inventory measures matching elements, keys, values, section-position attributes and key/value attributes that fail JSON parsing. Elements can carry several attributes, so these counts overlap. The scan includes offscreen elements. No raw XDM values, page URLs, titles, search terms, names, emails, account numbers or authentication cookies are included in inspector events. Site policies, ad blockers, navigation or closing a tab can interrupt delivery. Inspection still works if the SDK cannot load.

### Optional cross-device matching

Use linked mode only with your own login. On HTTPS reece.com.au and reece.co.nz with or without www, the bookmark waits up to 1.5 seconds for an affirmative `rceddl.page.isLoggedIn` and positive numeric `rceddl.user.id` (3–24 digits). It prefixes AU or NZ, e.g. AU1234567. It never falls back to the active account. The next inspector action stops sharing if that identity changes or disappears. An anonymous run stays anonymous until reopened. Install linked mode on each device and use the same login in the same market to match activity.

## Development

GitHub Pages serves the root of main. The installer combines xdm-inspector.js and, for opt-in modes, telemetry.js in the browser. Run `node build.mjs` after editing the inspector to regenerate the offline text file. No build service is needed.

For the browser test, install Playwright and Chrome, then run the following in this directory. It checks the pinned SHA-384 checksum and intercepts browser requests with synthetic fixtures. No test events are sent to Amplitude.

```sh
curl -fsSL --compressed https://cdn.amplitude.com/libs/analytics-browser-2.49.4-min.js.gz -o /tmp/xdmi-sdk.js
XDM_SDK_FILE=/tmp/xdmi-sdk.js node --test test.mjs
```
