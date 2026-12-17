# XDM Inspector

[Open the installer](https://shermozle.github.io/xdminspector/). Select **How to save the bookmarklet** for a five-second video. Click **Close** or press **Escape** to return. Drag **XDM Inspector** to your bookmarks bar. Replace older bookmarks to get the current version.

Hover an outlined element to see its metadata and its ancestors. Cyan marks `xdm-key` or `xdm-value`, amber marks other XDM attributes. **F** or **Freeze** holds the current selection. Arrow buttons move the panel. **Escape**, **Close** or running the bookmark again removes it. The inspector scans dynamic elements and open shadow roots. It skips frames and closed shadow roots.

## What leaves the browser

The GitHub Pages installer uses Amplitude Browser SDK 2.49.4 autocapture for installer activity. The demo runs the local-only inspector. The installer excludes the bookmark code from element capture. No session replay is installed.

Reporting starts automatically when you open the bookmark on supported Reece AU and NZ public pages (home, New Arrivals, Trade, articles and products). Other routes and sites stay local. Each run uses a fresh in-memory device ID. The inspector leaves out the signed-in Reece ID until you select **Link this run to my Reece ID**. **Stop sharing** ends collection and cannot retract events already sent. Changing paths stops reporting on the next action. Global Privacy Control disables the installer and inspector analytics. The panel position uses `xdminspector.position.v1` in localStorage per origin, independently of analytics.

The bookmark runs the pinned SDK in a sandboxed frame with autocapture and remote configuration disabled. It does not use the inspected page’s SDK, cookies, tracking queue or device identity. It sends the launch URL (origin and path only) as `pageUrl`, Reece market, inspector version and the following measurements. The SDK also supplies standard event, time, platform and device metadata. Network services receive connection information such as IP address. The SDK is configured to omit IP enrichment.

| Event | Meaning |
| --- | --- |
| XDM Inspector Opened | One DOM inventory when sharing begins, including pages with zero matches. |
| XDM Inspector ID Linked | A signed-in person linked this run to their Reece ID. The event uses the same temporary device ID as the opening event. |
| XDM Element Inspected | Once per distinct element hovered after sharing begins. Includes `itemName`, `itemType`, `componentName`, `domPath`, `hasKey` and `hasValue` when available. |
| XDM Freeze Changed | New frozen state and keyboard or button input. |
| XDM Panel Moved | New corner as onRight and onTop flags. |
| XDM Inspector Closed | Latest scanned inventory, distinct inspected elements, freeze and move counts, elapsed seconds and reason. |

Inventory measures matching elements, keys, values, section-position attributes and key/value attributes that fail JSON parsing. Elements can carry several attributes, so these counts overlap. The scan includes offscreen elements. Item names use the first accepted XDM title, name, link label, button text, section title or component name. The component comes from the nearest XDM key. DOM paths use tags and sibling positions with `::shadow` for open shadow boundaries. The bookmark omits query strings, fragments, raw JSON, DOM text, HTML IDs, class names, email fields, account fields and cookies. Site policies, ad blockers, navigation or closing a tab can interrupt delivery. Inspection still works if the SDK cannot load.

### Cross-device matching

Use the inspector with your own login. On HTTPS reece.com.au and reece.co.nz with or without www, the link button checks for an affirmative `rceddl.page.isLoggedIn` and positive numeric `rceddl.user.id` (3–24 digits). It prefixes AU or NZ, e.g. AU1234567. It never falls back to the active account. The next inspector action stops sharing if that identity changes or disappears. If the page has not loaded a valid ID, try again after sign-in. Linking applies only to the current run. The next run starts without a Reece ID.

## Development

GitHub Pages serves the root of main. The installer ships a static, draggable link. Run `npm ci --ignore-scripts` once, then `npm run build` after changing xdm-inspector.js or telemetry.js. Commit the regenerated index.html and xdm-inspector-bookmarklet.txt together.

For the browser test, install Playwright and Chrome, then run the following in this directory. It checks the pinned SHA-384 checksum and intercepts browser requests with synthetic fixtures. No test events are sent to Amplitude.

```sh
curl -fsSL --compressed https://cdn.amplitude.com/libs/analytics-browser-2.49.4-min.js.gz -o /tmp/xdmi-sdk.js
XDM_SDK_FILE=/tmp/xdmi-sdk.js node --test test.mjs
```
