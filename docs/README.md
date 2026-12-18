# Trophy web client

A static page version of the Trophy app: no Python, served from GitHub Pages. The Cloudflare
relay in `../worker` stores the game data as generic JSON documents; everything about Trophy
(the data layout, the game rules, the schema migrations) lives here in the page. Every browser
keeps a full copy of the (small) data; changes go to the relay as batches of document writes
and the relay passes them to everyone, so all views stay live like the Django + alive version.

All pages of the Django app are ported: Characters (list and sheet), Overview, Roller,
Bestiary and Equipment, plus the Map, People (supporting characters) and Notes. Overview, Odds and ends, People and Notes are the GM's pages,
shown only in **GM mode** (⋯ menu), a setting of each browser. On the Roller, the browser whose Roll button is clicked rolls the
dice and the relay passes the faces to everyone; Odds and ends rolls are each viewer's own, as before.

## Layout

- `index.html`, `css/app.css` – page and styles (hand-written, matching the DaisyUI look)
- `js/app.js` – start-up, page routing (`?view=character&id=5`), menu, export/import, theme.
  Exports are made for version control: always `trophy-<room>.json`, no time stamp inside,
  keys sorted, so unchanged data exports to an identical file
- `js/data.js` – the local copy of the data, the connection to the room, retries on
  simultaneous changes, the offline outbox, upgrading old data
- `js/model/migrations.js` – the data layout, its version (`DATA_VERSION`) and how to get there
  from older layouts, the previous relay version and Django dumps
- `js/model/rules.js` – every game operation (ported from the Django app's `alive_hooks.py`)
- `js/model/view.js` – reading the documents (`get`, `all`, `childrenOf`)
- `js/model/undo.js` – undo/redo at the document level (see below)
- `js/transport.js` – the relay client, copied from vod-js
- `js/ui.js` – edit-field behaviour, markdown, small helpers, and the dice: draw any die that gets
  rolled with `rolledDie()`, so it turns over to its new face like all the others
- `js/views/characters.js` – character list and sheet
- `js/model/hearthfire.js` – the Fort Duhrin (Hearthfire) text at the bottom of the sheet, as in the
  Django app; each character stores only its marked boxes and the shopkeeper's secret
- `js/views/ledger.js` – the ledger dialogs of Ruin, Burdens and Coin (see below)
- `js/views/overview.js` – read-only table of all characters (column groups fold per viewer)
- `js/views/roller.js` – shared dice mat, per-character sections, roll reference
- `js/views/bestiary.js` – shared monster boxes, with field locks like the sheet
- `js/views/map.js` – the campaign map (`img/map.webp`) for everyone; in GM mode, labels in the
  style of the map's town signs, each with a line to a place: + Label, then click the place;
  drag a label or its place to move it, click a label to rename or remove it. Zoom with the browser
- `js/views/equipment.js` – Odds and ends (GM mode): 2d6 rolls on the equipment tables, and a
  Person of Interest (name, appearance and manner, a roll each on `lists/person_of_interest.md`)
- `js/views/people.js` – supporting characters (GM mode): generated Look (three descriptors) and
  Equipment (one roll on each equipment table) as comma-separated lists, then freely edited;
  the die buttons add one more. Cards open and close (closed: name and title), search per viewer
- `js/views/notes.js` – the GM's notes: title and description, cards that open and close
  (closed: title), search over both
- `js/views/records.js` – shared parts of People and Notes: locking text fields, descriptions in
  markdown (shown formatted, edited on click, like the sheet's notes), open/closed cards (each
  viewer's own, kept for the tab), search
- `js/lists.js` – loads `lists/`: descriptors and the d6/d6 tables (named in `TABLES` there,
  since GitHub Pages cannot list a folder)
- `lists/` – copy of `trophy/lists/` (the page fetches these; GitHub Pages only serves this folder)
- `vendor/` – third-party code, nothing loads from a CDN:
  lit-html 3.3.3 (built from the lit repo sources), marked 18.4.2 (built from its v18.4.2 sources
  with esbuild), DOMPurify 3.5.1 (its dist/purify.es.mjs). `index.html` sets a Content-Security-Policy:
  only the page's own scripts run, whatever is written into notes

## Ledgers

Ruin, Burdens and Coin are each the sum of a ledger: lines of a whole number (+2, −1) and what
it was for. Click the Ruin boxes, the Burdens number or the Coin amount on the sheet to open
its ledger. A new line goes at the top (the amount is +1 unless changed; Enter adds it), the
lines below can be edited or removed (with Undo). Ruin and Burdens always start from a
"+1 Initial" line. None of them can go below its minimum (Ruin 1, Burdens and Coin 0): a line, an edit, a
removal or an undo that would take it lower is refused with a message. Nothing changes these by itself any more: adding a Power or a piece of equipment does
not raise Ruin or Burdens, so add a line for it. Each line is its own document, so two
people adding lines at the same moment never clash.

When the page upgraded to ledgers (data version 3), each character got one "Before the
ledger" line for whatever its Ruin, Burdens and Coin were then (above the +1 Initial; data
version 4 gave Burdens that line too).

## Campaigns and links

The relay's secret (`key=`) is the game master's: with it the page can create a campaign,
import data and restore backups. Each campaign also has its own link without the secret,
`?relay=…#room=NAME--SECRETPART`, for its players: anyone with it can play that campaign
(edit, roll, export) but can't create others, import or restore. In the ⋯ menu, "Copy
campaign link" copies it, and "New campaign…" (only with the secret) asks for a name, adds a
random part after two hyphens, copies the players' link and opens the new campaign. Exports
are named after the part before the two hyphens, so they can go into version control as they
are. To shut a link off, export, make a new campaign and import there. Older links of the form
`?relay=…&room=NAME#key=…` keep working unchanged; a room in the `?` part counts only together
with the key, so a campaign link without the key always has the room after the `#`, which never
leaves the browser.

## Undo

↶ ↷ in the top bar, or Ctrl/⌘+Z and Ctrl/⌘+Shift+Z (Ctrl+Y) when the cursor is not in a text
field; inside a field the keys keep doing the browser's own undo of the typing. Each tab undoes
its own changes, one action at a time (the last 50; a reload starts afresh): field saves,
adds, removals, deletes, flags and counters. Roller dice are left out. Deleting a character,
monster or person no longer asks; the message after it has an Undo button.

Undo puts back only what is still as this tab left it: a field someone else has changed since
is kept (the message says so), a record someone has edited since is not removed, and a field
someone is editing right now is not touched. Upgrades and imports clear the history.

## Changing the data layout

1. In `js/model/migrations.js`, add step N+1 to `STEPS`: a function from the version-N
   documents (`{key: data}`) to the new ones. Raise `DATA_VERSION`. Describe the new layout
   in the comment at the top.
2. Change the rules and views to the new layout.
3. Add a test in `../test/model.test.mjs` (e.g. upgrade the real dump and check the result).
4. Publish the page. The first page with the new code to open a room upgrades it (the relay
   keeps a backup); pages with older code ask to be reloaded. The worker does not change.

Keep every step: a room left unopened for a long time upgrades through all of them.
`package.json` here only tells Node that these files are modules, for the tests.

## Run locally

The dev server stands in for both GitHub Pages and the Cloudflare relay, using Node's
built-in SQLite:

    cd dev && npm install && node server.mjs --seed ../trophy-db.json

Then open http://localhost:8787/?relay=localhost:8787#room=test&key=dev in two browsers.
`--memory` keeps the database in memory only; otherwise it is saved in `dev/dev-<room>.sqlite`.

To try bad connections, start it with `--chaos` and open
http://localhost:8787/__chaos?do=freeze (connections go silent without closing, like a phone
that lost its network) or `?do=drop` (all connections cut). Stopping the server tests an outage.

## When the connection breaks

- The status in the top bar shows Connected / Saving… / Reconnecting…; a banner explains an
  outage and has a "Retry now" button.
- A connection that goes silent is noticed within about 15 seconds (sooner when you edit
  something); a cut connection is back within a few seconds once the network is.
- Text edits made while disconnected (fields, list item names, new list items) are kept, also
  over a page reload, and sent when the connection is back. Clicks (Ruin, checkboxes, +/−)
  need the connection and say so.
- If connecting fails, the page says why: wrong secret, wrong address, the relay and page
  being different versions, or a network that blocks WebSockets.

**Plan B for game night:** if the internet at the table fails, export the data, run the dev
server on a laptop (`node server.mjs --seed exported.json`), and have everyone open
`http://LAPTOP-IP:8787/?relay=http://LAPTOP-IP:8787#room=test&key=dev` on the same Wi-Fi.
Afterwards export from there and import back into the Cloudflare room.

## Publish on GitHub Pages

In the repository settings, under Pages, choose "Deploy from a branch", branch `main`,
folder `/docs`. The empty `.nojekyll` file makes Pages serve every file as it is.
