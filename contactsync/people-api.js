/* ContactSync — Google People API client (browser only, no server).
   Used only when CONTACTSYNC_CONFIG.GOOGLE_CLIENT_ID is set; otherwise the app runs in demo mode.

   Name handling ("Keep my format exactly"):
   Google composes a contact's display name from names[0].honorificPrefix / givenName / middleName /
   familyName / honorificSuffix, and Android may re-order given/family based on the phone's
   "name format" setting. Writing the full formatted string into givenName and leaving every other
   name field empty means there is nothing to re-order: Google, Android, iOS and WhatsApp all show the
   string exactly as built. unstructuredName is deliberately NOT used, because Google re-parses it.

   Docs: https://developers.google.com/people/api/rest/v1/people */
(() => {
  'use strict';
  const SCOPE = 'https://www.googleapis.com/auth/contacts openid email';
  const SHEETS_SCOPE = 'https://www.googleapis.com/auth/spreadsheets.readonly';
  const BASE = 'https://people.googleapis.com/v1';
  const tokens = {};   // scope -> { token, exp }
  let email = '', chooseAccount = false;

  function loadGIS() {
    if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
      s.onload = () => res(); s.onerror = () => rej(new Error('Could not load Google sign-in.'));
      document.head.appendChild(s);
    });
  }

  /* Call straight from a click so the Google pop-up isn't blocked. */
  async function signIn(clientId, scope) {
    scope = scope || SCOPE;
    const t = tokens[scope];
    if (t && Date.now() < t.exp - 60000) return t.token;
    await loadGIS();
    return new Promise((resolve, reject) => {
      const client = google.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope,
        include_granted_scopes: true,
        callback: r => {
          if (r.error) return reject(new Error(r.error === 'access_denied' ? 'Google sign-in was cancelled, or this account is not on the test-user list yet.' : (r.error_description || 'Google sign-in was cancelled.')));
          const needed = scope.split(' ').filter(x => x.includes('/'));
          if (!google.accounts.oauth2.hasGrantedAllScopes(r, ...needed)) return reject(new Error('ContactSync needs the permission you left unticked. Try again and tick every box.'));
          tokens[scope] = { token: r.access_token, exp: Date.now() + (Number(r.expires_in) || 3600) * 1000 };
          resolve(r.access_token);
        },
        error_callback: e => {
          const k = e && e.type;
          reject(new Error(k === 'popup_failed_to_open' ? 'Your browser blocked the Google sign-in window. Allow pop-ups for this site and try again.'
            : k === 'popup_closed' ? 'The Google window was closed before sign-in finished.' : ((e && e.message) || 'Google sign-in was closed.')));
        }
      });
      const req = {};
      if (chooseAccount) req.prompt = 'select_account'; else if (email) req.login_hint = email;
      chooseAccount = false;
      client.requestAccessToken(req);
    });
  }

  /* Which Google account the contacts go to. */
  async function whoAmI(tok) {
    try {
      const r = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: 'Bearer ' + tok } });
      const d = await r.json();
      email = d.email || email;
    } catch (e) { /* not essential */ }
    return email;
  }
  function signOut() {
    const t = tokens[SCOPE];
    try { if (t && window.google) google.accounts.oauth2.revoke(t.token, () => {}); } catch (e) { /* ignore */ }
    Object.keys(tokens).forEach(k => delete tokens[k]);
    email = ''; chooseAccount = true;
  }
  const currentEmail = () => email;

  /* Private Google Sheets: read rows with the user's own access (read-only). */
  async function readSheet(tok, id, gid) {
    const get = async url => {
      const r = await fetch(url, { headers: { Authorization: 'Bearer ' + tok } });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { const e = new Error((d.error && d.error.message) || 'Google returned ' + r.status); e.status = r.status; throw e; }
      return d;
    };
    const meta = await get(`https://sheets.googleapis.com/v4/spreadsheets/${id}?fields=properties.title,sheets.properties(title,sheetId)`);
    const tabs = (meta.sheets || []).map(x => x.properties);
    if (!tabs.length) throw new Error('That spreadsheet has no tabs.');
    const out = [];
    for (const t of tabs) {
      const range = encodeURIComponent("'" + t.title.replace(/'/g, "''") + "'");
      const v = await get(`https://sheets.googleapis.com/v4/spreadsheets/${id}/values/${range}?valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=FORMATTED_STRING`);
      out.push({ name: t.title, gid: String(t.sheetId), rows: v.values || [] });
    }
    return { title: (meta.properties && meta.properties.title) || 'Google Sheet', tabs: out };
  }

  /* fetch with retry on 429 / 5xx (exponential backoff) */
  async function call(tok, path, opts = {}, attempt = 0) {
    const res = await fetch(BASE + path, {
      method: opts.method || 'GET',
      headers: Object.assign({ Authorization: 'Bearer ' + tok }, opts.body ? { 'Content-Type': 'application/json' } : {}),
      body: opts.body ? JSON.stringify(opts.body) : undefined
    });
    if ((res.status === 429 || res.status >= 500) && attempt < 5) {
      await new Promise(r => setTimeout(r, Math.min(16000, 1000 * 2 ** attempt)));
      return call(tok, path, opts, attempt + 1);
    }
    const data = res.status === 204 ? {} : await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((data.error && data.error.message) || 'Google returned ' + res.status);
    return data;
  }

  const digits = s => '+' + String(s || '').replace(/\D/g, '');

  /* Map of E.164 phone -> { resourceName, etag, name } for every existing contact. */
  async function readPhoneIndex(tok, onProgress) {
    const idx = {}; let pageToken = '', n = 0;
    do {
      const q = `/people/me/connections?personFields=names,phoneNumbers,metadata&pageSize=1000${pageToken ? '&pageToken=' + pageToken : ''}`;
      const d = await call(tok, q);
      (d.connections || []).forEach(p => {
        n++;
        const name = (p.names && p.names[0] && p.names[0].displayName) || '';
        (p.phoneNumbers || []).forEach(ph => {
          const k = ph.canonicalForm || digits(ph.value);
          if (!idx[k]) idx[k] = { resourceName: p.resourceName, etag: p.etag, name };
        });
      });
      pageToken = d.nextPageToken || '';
      if (onProgress) onProgress(n);
    } while (pageToken);
    return idx;
  }

  async function ensureGroup(tok, name) {
    const list = await call(tok, '/contactGroups?pageSize=1000&groupFields=name,groupType');
    const hit = (list.contactGroups || []).find(g => (g.groupType === 'USER_CONTACT_GROUP' || !g.groupType) && (g.name === name || g.formattedName === name));
    if (hit) return hit.resourceName;
    const g = await call(tok, '/contactGroups', { method: 'POST', body: { contactGroup: { name } } });
    return g.resourceName;
  }

  /* contact = object built by app.js contactFrom() */
  function toPerson(c, groupResource) {
    const p = {
      names: [{ givenName: c.given || c.display, familyName: c.family || '' }],
      phoneNumbers: c.phones.map(x => ({ value: x.value, type: x.type })),
    };
    if (c.emails.length) p.emailAddresses = c.emails.map(v => ({ value: v, type: 'work' }));
    if (c.company || c.title) p.organizations = [{ name: c.company || undefined, title: c.title || undefined }];
    if (c.nickname) p.nicknames = [{ value: c.nickname }];
    if (c.address) p.addresses = [{ formattedValue: c.address, type: 'home' }];
    if (c.website) p.urls = [{ value: c.website }];
    if (c.birthday) p.birthdays = [{ text: c.birthday }];
    if (c.notes.length) p.biographies = [{ value: c.notes.join('\n'), contentType: 'TEXT_PLAIN' }];
    if (c.custom.length) p.userDefined = c.custom.map(f => ({ key: f.key, value: f.value }));
    if (groupResource) p.memberships = [{ contactGroupMembership: { contactGroupResourceName: groupResource } }];
    return p;
  }

  /* Up to 200 per request (People API limit). Returns one result per contact, in order. */
  async function batchCreate(tok, contacts, groupResource) {
    const out = [];
    for (let i = 0; i < contacts.length; i += 200) {
      const chunk = contacts.slice(i, i + 200);
      try {
        const d = await call(tok, '/people:batchCreateContacts', {
          method: 'POST',
          body: { contacts: chunk.map(c => ({ contactPerson: toPerson(c, groupResource) })), readMask: 'names' }
        });
        (d.createdPeople || []).forEach((r, k) => {
          out.push(r.person ? { ok: true, resourceName: r.person.resourceName } : { ok: false, error: (r.status && r.status.message) || 'Not created' });
        });
        while (out.length < i + chunk.length) out.push({ ok: false, error: 'Google did not confirm this contact' });
      } catch (e) {
        chunk.forEach(() => out.push({ ok: false, error: e.message }));
      }
    }
    return out;
  }

  /* items: [{ existing: {resourceName, etag}, contact }] — up to 200 per request */
  async function batchUpdate(tok, items, groupResource) {
    const out = [];
    const fields = 'names,phoneNumbers,emailAddresses,organizations,nicknames,addresses,urls,birthdays,biographies,userDefined,memberships';
    for (let i = 0; i < items.length; i += 200) {
      const chunk = items.slice(i, i + 200);
      const contacts = {};
      chunk.forEach(it => { contacts[it.existing.resourceName] = Object.assign({ etag: it.existing.etag }, toPerson(it.contact, groupResource)); });
      try {
        const d = await call(tok, '/people:batchUpdateContacts', { method: 'POST', body: { contacts, updateMask: fields, readMask: 'names' } });
        const res = d.updateResult || {};
        chunk.forEach(it => { const r = res[it.existing.resourceName]; out.push(r && r.person ? { ok: true } : { ok: false, error: (r && r.status && r.status.message) || 'Not updated' }); });
      } catch (e) { chunk.forEach(() => out.push({ ok: false, error: e.message })); }
    }
    return out;
  }

  /* Up to 500 per request. */
  async function batchDelete(tok, resourceNames) {
    for (let i = 0; i < resourceNames.length; i += 500) {
      await call(tok, '/people:batchDeleteContacts', { method: 'POST', body: { resourceNames: resourceNames.slice(i, i + 500) } });
    }
  }

  window.ContactSyncPeople = { signIn, whoAmI, signOut, currentEmail, readSheet, SHEETS_SCOPE, readPhoneIndex, ensureGroup, batchCreate, batchUpdate, batchDelete, toPerson };
})();

