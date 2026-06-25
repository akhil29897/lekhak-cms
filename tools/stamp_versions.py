#!/usr/bin/env python3
"""
stamp_versions.py - stamp content-hash ?v= versions into index.html.

Why: browsers/Cloudflare key their cache on the full URL. If the ?v= changes
whenever a file's CONTENTS change, every visitor automatically fetches the new
file after a deploy - no manual version bumping, no Cloudflare purge, and no
end-user cache clearing, ever. If contents are unchanged, the hash is identical,
so there's no needless re-download.

Run this as the LAST step before every deploy:
  python3 tools/stamp_versions.py          # dry run: show what would change
  python3 tools/stamp_versions.py --apply  # rewrite index.html
"""
import hashlib, re, sys, pathlib

SITE = pathlib.Path(__file__).resolve().parent.parent
IDX  = SITE / "index.html"
# Every versioned asset referenced from index.html (one hash per file, so only
# files that actually changed get a new URL).
ASSETS = [
    "assets/fonts/fonts.css",
    "assets/css/style.css",
    "assets/js/app.js",
    "assets/js/studio.js",
]

def main():
    apply = "--apply" in sys.argv
    html = IDX.read_text(encoding="utf-8")
    changes = []
    for rel in ASSETS:
        f = SITE / rel
        if not f.is_file():
            print(f"  skip (missing file)      : {rel}"); continue
        h = hashlib.md5(f.read_bytes()).hexdigest()[:10]
        pat = re.compile(re.escape(rel) + r"\?v=([A-Za-z0-9]+)")
        refs = pat.findall(html)
        if not refs:
            print(f"  skip (not referenced)    : {rel}"); continue
        if all(v == h for v in refs):
            print(f"  unchanged                : {rel}?v={h}  ({len(refs)} refs)")
        else:
            html = pat.sub(f"{rel}?v={h}", html)
            changes.append(rel)
            print(f"  STAMP {refs[0]:>12} -> {h} : {rel}  ({len(refs)} refs updated together)")
    if changes and apply:
        IDX.write_text(html, encoding="utf-8")
        print(f"\nAPPLIED to index.html ({len(changes)} asset(s) re-versioned).")
    elif changes:
        print(f"\nDRY RUN: {len(changes)} asset(s) would change. Re-run with --apply to write.")
    else:
        print("\nNothing to change (all hashes current).")

if __name__ == "__main__":
    main()
