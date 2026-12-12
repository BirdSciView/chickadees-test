# Chickadee Field App - GitHub Pages edition

The app is now two pieces:

```
   phones / laptops  ---->  GitHub Pages            (the app itself: page, icons, offline support)
          |
          +--------------->  Google Apps Script     (the data service: checks the PIN, reads/writes your Sheet)
                                      |
                                      +---------->  your Google Sheet (unchanged)
```

You need: a GitHub account, the Google account that owns your Sheet, and about 30-45 minutes.

---

## Part 1 - The data service (Apps Script)

1. Open your Google Sheet -> **Extensions -> Apps Script**.
2. Replace everything in `Code.gs` with the new `Code.gs`.
3. Near the top, set `SPREADSHEET_ID` (the long text in your Sheet's address, between `/d/` and `/edit`).
4. Click the gear (**Project Settings**) -> **Script properties** -> **Add script property**:
   name `PI_PIN`, value your PIN (the PIN pad takes 4 digits). **Never put your real PIN in a file you upload to GitHub.**
5. Back in the editor choose the function `checkSetup` and click **Run** (approve the permissions the first time).
   The log should say **Setup looks good.**
6. **Deploy -> New deployment** -> gear -> **Web app**
   - Execute as: **Me**
   - Who has access: **Anyone**
   - **Deploy**, then copy the **Web app URL** (it ends in `/exec`).
7. Test it: open that URL with `?api=ping` on the end in a browser. You should see `{"ok":true,...}`.

> **Use "New deployment", not "edit existing".** Your old address keeps running the old version, so you have a working fallback while you test.

## Part 2 - The web page (GitHub Pages)

1. On github.com: **New repository**. Name it e.g. `chickadees`. Choose **Public** (free GitHub Pages needs a public repository).
2. **Add file -> Upload files**. Drag in *everything* from the zip: `index.html`, `config.js`, `sw.js`, `manifest.webmanifest`, `.nojekyll` and the whole `icons` folder. **Commit**.
3. Open `config.js` in the repository, click the pencil, paste your Web app URL between the quotes, **Commit**.
4. **Settings -> Pages -> Source: Deploy from a branch -> `main` / `(root)` -> Save.**
   After about a minute your app is at `https://<your-username>.github.io/<repository-name>/`.

## Part 3 - Test it before you trust it

1. Open the address. The map loads and the badge says **Online**.
2. As an observer add a sighting. In the Sheet it appears with `Approved = No`.
3. Tap the role badge, enter the PIN, add a sighting. It appears with `Approved = Yes`.
4. Use **Review** to approve the observer's sighting.
5. On a phone: open the address, then **Add to Home Screen** (iPhone: Safari Share button; Android: Chrome menu -> Install app).
6. Put the phone in airplane mode and open the app from the home screen. It opens with an "Offline - showing the data saved on this device" bar. Add a sighting, turn airplane mode off, and watch it appear in the Sheet.
7. Enter a wrong PIN five times: PIN checks pause for 15 minutes.

## In the field

- **Before a trip**, open the app with signal and pan/zoom over each site on the map. Map tiles you have looked at are kept (up to about 800), so the basemap works offline for those areas. Areas you never viewed will be blank offline.
- **Offline**, record as usual. The badge shows `Offline (n queued)`. Everything sends itself when a connection returns; keep the app open for a few seconds.
- **Do not leave unsent sightings for days.** iPhones can clear web data for sites that are not on the home screen after about a week unused. Install it to the home screen, and sync before you leave a site with signal.
- **Class link:** add `?class=1` to the address (`https://<you>.github.io/chickadees/?class=1`) and the simplified student view opens.
- A sighting saved offline by a PI keeps its PI approval; the PI session is recorded with it when it is saved.

## Updating

| What changed | What to do |
|---|---|
| `index.html`, `config.js`, icons | Upload the new file to the repository (Add file -> Upload files -> Commit). Live in about a minute. Phones pick it up the next time they open the app online (a message says a new version was downloaded). |
| `Code.gs` | Paste it in, then **Deploy -> Manage deployments -> pencil -> Version: New version -> Deploy**. The address stays the same. |
| A phone seems stuck on an old version | Open `sw.js`, change `VERSION = 'v1'` to `'v2'`, commit. |

## Security - please read

- The PIN is checked on the server. A correct PIN gives a signed session that lasts 14 days. Deleting, editing, banding, approving and saving surveys all require that session; anyone else is refused by the server (not just hidden in the page).
- **Five wrong PINs pause all PIN checks for 15 minutes** (for everyone). If someone locks you out, run `resetPinLockout` from the Apps Script editor.
- If a PIN may have leaked: run `revokeAllPiSessions` (signs every device out) and change the `PI_PIN` script property.
- **The data address is public.** It sits in `config.js` in a public repository, and the Web app has to allow "Anyone". Anyone who finds it can *read* the observations (band numbers, locations, initials, notes) and can *add* sightings, which arrive as "awaiting approval" and stay out of Rank and Association. They cannot approve, edit or delete. Use group codes, never student names. If that is not acceptable for your school, keep using the Apps Script-hosted version instead.
- A 4-digit PIN with the lock-out above is reasonable for this, but it is not strong. Do not reuse a PIN you use elsewhere.

## Keeping the old version as a fallback

- Your **old deployment** (old address) keeps working exactly as before as long as you do not edit it. Both versions use the same Sheet; the new `Approved` and `ClientId` columns are harmless to the old one.
- The new `index.html` also works when served by Apps Script: add it to the Apps Script project as an HTML file named `index`, and the new deployment will serve it at its own address too (without offline start or home-screen install, which need a normal web address).
- **Important:** if you paste the new `Code.gs` and then *edit your existing deployment to the new version*, the old page stops working (its function names are now private on purpose). That is why Part 1 says "New deployment".

## Troubleshooting

| You see | Likely cause / fix |
|---|---|
| Badge says Offline right after opening, with signal | `config.js` still has the placeholder, or the address is wrong. Open the address with `?api=ping` in a browser. |
| "The app is not connected to its data yet" | Same: set `apiUrl` in `config.js`. |
| "unexpected reply ... over its usage limit" | Apps Script limits (about 30 simultaneous calls). Wait a minute; sync resumes. |
| Works on a laptop, fails on some phones | Re-check the deployment: Execute as **Me**, access **Anyone**, and after any Code.gs change **New version**. |
| "PI session expired or missing" | Tap the role badge and enter the PIN again. |
| "Too many wrong PINs" | Wait 15 minutes, or run `resetPinLockout`. |
| New page not showing | Reload once with signal; or bump `VERSION` in `sw.js`. |

## What changed in `Code.gs`

- Every function except the entry points is private (name ends in `_`), so a browser cannot call them directly.
- One allow-listed entry point (`api` / `doPost`) with per-function PI checks and signed, expiring session tokens.
- Approval is decided by the server from the session, never from what the page claims.
- Each new sighting, bird and survey carries an ID, so a retry after a lost reply never creates a duplicate row.
- The page file is optional: with no `index` file the script just answers as a data service.
