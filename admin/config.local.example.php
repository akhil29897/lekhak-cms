<?php
/* config.local.example.php
 * Copy this file to config.local.php and fill in your own values.
 *
 *   cp admin/config.local.example.php admin/config.local.php
 *
 * config.local.php is gitignored and must NEVER be committed to a public repo.
 * It is read by admin/index.php (login) and admin/discover.php (optional discovery).
 * Direct web access to it is blocked by admin/.htaccess.
 */
return [
  // ---- Admin login ----
  'admin_user'   => 'admin',

  // Any long random string.
  'admin_salt'   => 'change-this-to-a-long-random-string',

  // Password hash = sha256(admin_salt . password). Generate it with:
  //   php -r "echo hash('sha256','change-this-to-a-long-random-string'.'your-password');"
  // then paste the result here. Login fails while this is empty.
  'admin_pwhash' => '',

  // ---- Optional: content-discovery pipeline (YouTube + news) ----
  // YouTube Data API v3 key. Leave '' for keyless mode (channel RSS + news only).
  'youtube_api_key' => '',
  'search_terms'    => ['Your Name', 'Your Book Title'],
  'youtube_channels'=> [],   // optional UC... channel IDs to watch
  'discover_cache_minutes' => 360,
];
