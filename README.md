# Lekhak

**A self-hosted, bilingual (Hindi / English) author-portfolio website with a built-in visual CMS.**

Lekhak is a single-page author/portfolio site plus a complete content-management layer you host yourself. There is **no database, no build step, and no framework** — a static front end (HTML + CSS + vanilla JS), a small PHP admin API, and a JSON content store. Drop it on any PHP host and edit the live page in place.

> The name *lekhak* (लेखक) is Hindi for "author / writer."

---

## Features

**Front end**
- Fully **bilingual** — every string has a Hindi and an English form, switched instantly with one toggle (`{hi, en}` content model).
- Light / dark themes and several selectable colour palettes.
- Sections for books, forthcoming titles, films, awards, press reviews, a video wall, a photo gallery, press clippings, a timeline, notes/reflections, and appearances.
- Responsive, accessible (keyboard traps, ARIA, focus management), and fast (lazy images, long-cached versioned assets).
- Self-healing CSS and image loaders so a transient network blip never leaves the page unstyled or with broken images.

**Editing — two surfaces, no rebuild**
- **In-place visual editor** (`?edit=1` after login): click any text to edit it bilingually, drag-drop images onto any slot, crop and upload (auto-converted to WebP + thumbnail), drag to move/resize images on all sides, reorder and show/hide sections.
- **Form admin** (`/admin/`): a structured editor for the same content.
- **Autosave** with a live "saved" indicator, toast confirmations, and optional haptics.
- **Version history** (restore any recent snapshot), one-click **content export/backup**, and a **media library**.
- **Draft → Publish** workflow: edits land in a server-side draft; visitors only see content after you Publish.

**Optional content discovery**
- A pipeline that surfaces new YouTube videos and news mentions for review (keyless RSS mode, or richer with a free YouTube Data API key).

---

## How it works

```
index.html          static shell; bilingual text lives in data-hi / data-en attributes
assets/js/app.js     render engine — reads content.json and builds every section
assets/js/studio.js  the in-place visual editor (only loads for a logged-in admin)
assets/css/style.css  styles + themes/palettes
admin/index.php      auth + JSON API (load / save draft / publish / image upload → WebP)
admin/discover.php   optional YouTube + news discovery
content.json         published content (what visitors see)
content.draft.json   working draft (server-owned; created on first save)
```

The page renders from `content.json`. The admin writes `content.draft.json`; **Publish** copies draft → published. Images are uploaded through the admin, resized to WebP, and referenced by slug.

---

## Requirements

- **PHP 7.4+** with the **GD** extension compiled with **WebP** support (`imagewebp`) — needed only for image uploads through the admin.
- Any static/PHP host (shared cPanel hosting, a VPS, etc.). HTTPS strongly recommended.
- The front end alone (no editing) needs nothing but a static file server.

---

## Quick start

```bash
git clone https://github.com/<you>/lekhak-cms.git
cd lekhak-cms

# 1. seed content so the page has something to show
cp content.sample.json content.json

# 2. configure the admin (creates a gitignored secrets file)
cp admin/config.local.example.php admin/config.local.php
#    set admin_user + admin_salt, then generate a password hash:
php -r "echo hash('sha256','YOUR_SALT'.'YOUR_PASSWORD');"
#    paste the result into admin_pwhash in admin/config.local.php

# 3. serve it (PHP built-in server, for local dev)
php -S localhost:8000
```

Open `http://localhost:8000` for the site, `http://localhost:8000/admin/` to log in, then visit `http://localhost:8000/?edit=1` to edit the page in place.

To deploy, upload the files to your PHP host. `tools/stamp_versions.py` stamps each asset URL with a content hash (`?v=<hash>`) so browsers and CDNs always fetch fresh files after a deploy without anyone clearing their cache:

```bash
python3 tools/stamp_versions.py --apply
```

---

## Security notes

- **`admin/config.local.php` holds your secrets** (admin credentials + any API key). It is **gitignored** — never commit it. Only `config.local.example.php` (placeholders) is tracked.
- The admin password is stored as `sha256(salt + password)`. Use a long random salt and a strong password.
- `admin/.htaccess` blocks direct web access to the config, the draft-discovery internals, and the discovery script. Mutating API calls require a session + CSRF token, with login throttling after repeated failures.
- Always run the admin over **HTTPS**.

---

## Bring your own content

This repository is the **engine only** — it ships with placeholder text and **no images**. Add your own through the admin panel (uploads land in `assets/<section>/` and are gitignored by default so your media never ends up in version control).

Bundled fonts (Mukta, Rozha One, Tiro Devanagari Hindi) are Google Fonts under the SIL Open Font License.

---

## Credits

Built with [Claude Code](https://claude.com/claude-code).

## License

[MIT](LICENSE) © 2026 Akhil Tripathi. Do whatever you like with the code; attribution appreciated.
