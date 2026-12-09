# xdminspector

A standalone bookmarklet that highlights HTML elements carrying XDM attributes and exposes their metadata on hover.

## Install

Visit https://shermozle.github.io/xdminspector/ and drag **XDM Inspector** to your bookmarks bar. Alternatively, copy the complete contents of `xdm-inspector-bookmarklet.txt` into a bookmark URL.

Open the page you want to inspect and click the bookmark. Cyan outlines identify `xdm-key` / `xdm-value` elements; amber outlines identify other XDM attributes. The panel displays JSON and ancestor metadata. Press **F** or click **Freeze** to freeze/unfreeze the current details. The shortcut ignores typing fields, held-key repeats and modified browser shortcuts. Use the **←/→** and **↑/↓** buttons to move the panel to any of the four corners; their directions update with its position. Close, Escape or running the bookmark again removes the inspector.

If you already installed the bookmarklet, replace the saved bookmark with the updated version from the installer.

The installer includes a local demo. The bookmarklet runs entirely within the current page, with no external libraries or network requests. Only the panel corner is saved in localStorage (`xdminspector.position.v1`), separately for each site origin, and restored when you reopen the inspector—even after a page reload. If storage is unavailable or the saved value is invalid, it opens in the top-right corner and the controls still work. It supports dynamic elements and open shadow roots; it does not inspect iframe documents or closed shadow roots. A site's security policy may prevent bookmarklet execution.

## Files

- `index.html`: self-contained installer and demo
- `xdm-inspector.js`: readable bookmarklet source
- `xdm-inspector-bookmarklet.txt`: URL-encoded bookmarklet

GitHub Pages serves the root of the `main` branch. No build service or dependencies are required.
