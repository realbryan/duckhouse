# The Duck House · Poker Stats

A static site that reads the **Logs of Games** tab of the Duck House Google Sheet live in the visitor's browser.
Add a game night to the sheet and the site picks it up (Google refreshes published data within about 5 minutes).

- `config.js` — which sheet and tab to read.
- `data/snapshot.csv` — a saved copy, shown only if the live sheet can't be reached.

The sheet layout the site expects: row 1 has `Names` followed by one player per column; each game night is a
`Buy-In` row (date in column A) followed by a `Pay-Out` row. `Total` rows and blank rows are ignored.
