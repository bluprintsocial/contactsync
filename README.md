# ContactSync

Upload a spreadsheet, choose how names should read, and save everyone to Google Contacts in one go. The list never leaves the browser.

Live at **https://www.bluprint.org.in/contactsync/** (the main BLUPRINT site rewrites `/contactsync/*` to this project).

## How it's built
Plain static files, no build step. Everything lives in `contactsync/`:

| File | What it is |
|---|---|
| `index.html` | The app page |
| `ui.js` | Reading the spreadsheet, formatting names, preview, CSV/vCard export |
| `people-api.js` | Google sign-in and saving to Google Contacts (People API) |
| `config.js` | Google OAuth client ID and defaults |
| `styles.css`, `page.css` | Styles for the app and the text pages |
| `download.html` | Windows download page |
| `privacy.html`, `terms.html` | Privacy policy and terms |

`vercel.json` sends `/` to `/contactsync/` and sets security headers.

## Deploying
1. Import this repo into Vercel (framework: Other, no build command, output directory: root).
2. In the **main site's** Vercel project, the routing rule "ContactSync app" rewrites
   `^/contactsync(/.*)?$` → `https://<this-project>.vercel.app/contactsync$1`. Point it at this project's domain.
3. Google OAuth (Google Cloud project "ContactSync", contactsync-517916, owned by socials.bluprint@gmail.com): the client in `config.js` and `index.html` must list `https://www.bluprint.org.in` and `https://bluprint.org.in`
   as Authorized JavaScript origins. Because users reach the app through bluprint.org.in, nothing changes when the Vercel project moves.

Analytics: the pages load Vercel Web Analytics from `/contactsync/_vercel/insights/`, which the main site forwards here and `vercel.json` maps to this project's own `/_vercel/insights/`. So visits show up in this project's Analytics tab.
