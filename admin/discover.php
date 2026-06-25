<?php
/* admin/discover.php
 * ------------------------------------------------------------------
 * Content-discovery engine for the Author Name admin panel.
 *  - Source adapters (YouTube Data API / channel RSS, Google News RSS)
 *  - Allowlisted, timeout-bounded fetching (no SSRF, no arbitrary URLs)
 *  - Dedupe against the live/draft content + a persistent "rejected" set
 *  - A pending queue that the admin reviews and approves/rejects
 *
 * Pure logic, emits no output. Included by index.php ONLY after the admin
 * session is authenticated. The public website never loads this file.
 * Mapping an approved candidate into a collection is done CLIENT-SIDE
 * (so content.draft.json keeps a single owner: the admin's in-memory DATA).
 * ------------------------------------------------------------------ */
if (!defined('BD_ADMIN')) { http_response_code(403); exit; }

/* ---------- config ---------- */
function bd_cfg(){
  $f = __DIR__.'/config.local.php';
  $c = is_file($f) ? include $f : [];
  if (!is_array($c)) $c = [];
  return array_merge([
    'youtube_api_key'        => '',
    'search_terms'           => ['Author Name'],
    'youtube_channels'       => [],
    'discover_cache_minutes' => 360,
  ], $c);
}

/* ---------- safe HTTP (allowlisted hosts only) ---------- */
function bd_fetch($url){
  $host = strtolower((string)parse_url($url, PHP_URL_HOST));
  $allow = ['www.googleapis.com','googleapis.com','news.google.com','www.youtube.com','youtube.com','i.ytimg.com'];
  $ok = false;
  foreach ($allow as $h) { if ($host === $h || substr($host, -strlen('.'.$h)) === '.'.$h) { $ok = true; break; } }
  if (!$ok) return null;                       // refuse anything not explicitly allowed
  if (function_exists('curl_init')) {
    $ch = curl_init($url);
    curl_setopt_array($ch, [
      CURLOPT_RETURNTRANSFER => true,
      CURLOPT_FOLLOWLOCATION => true,
      CURLOPT_MAXREDIRS      => 4,
      CURLOPT_TIMEOUT        => 12,
      CURLOPT_CONNECTTIMEOUT => 6,
      CURLOPT_USERAGENT      => 'AuthorAdmin/1.0 (+content-discovery)',
      CURLOPT_SSL_VERIFYPEER => true,
    ]);
    $r = curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    return ($r !== false && $code >= 200 && $code < 400) ? $r : null;
  }
  $ctx = stream_context_create(['http'=>['timeout'=>12,'header'=>"User-Agent: AuthorAdmin/1.0\r\n"]]);
  $r = @file_get_contents($url, false, $ctx);
  return $r === false ? null : $r;
}

function bd_clean($s){ return trim(preg_replace('/\s+/', ' ', strip_tags(html_entity_decode((string)$s, ENT_QUOTES|ENT_HTML5, 'UTF-8')))); }
function bd_norm($s){ return preg_replace('/[^a-z0-9]+/', '', strtolower(bd_clean($s))); }

/* ---------- source: YouTube ---------- */
function bd_src_youtube($cfg){
  $out = [];
  $key = trim((string)$cfg['youtube_api_key']);
  // (a) Data API v3 search (needs key)
  if ($key !== '') {
    foreach ((array)$cfg['search_terms'] as $q) {
      $u = 'https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&order=date&maxResults=10&q='.rawurlencode($q).'&key='.rawurlencode($key);
      $j = json_decode((string)bd_fetch($u), true);
      if (!is_array($j) || empty($j['items'])) continue;
      foreach ($j['items'] as $it) {
        $vid = $it['id']['videoId'] ?? '';
        if (!$vid) continue;
        $sn = $it['snippet'] ?? [];
        $out['yt:'.$vid] = [
          'id'=>'yt:'.$vid, 'type'=>'video', 'ytid'=>$vid,
          'title'=>bd_clean($sn['title'] ?? ''),
          'url'=>'https://www.youtube.com/watch?v='.$vid,
          'source'=>bd_clean($sn['channelTitle'] ?? ''),
          'date'=>$sn['publishedAt'] ?? '',
          'thumb'=>$sn['thumbnails']['medium']['url'] ?? ('https://i.ytimg.com/vi/'.$vid.'/hqdefault.jpg'),
        ];
      }
    }
  }
  // (b) keyless per-channel RSS
  foreach ((array)$cfg['youtube_channels'] as $cid) {
    $cid = preg_replace('/[^A-Za-z0-9_\-]/', '', (string)$cid);
    if (!$cid) continue;
    $x = bd_fetch('https://www.youtube.com/feeds/videos.xml?channel_id='.$cid);
    if (!$x) continue;
    $xml = @simplexml_load_string($x);
    if (!$xml) continue;
    $ns = $xml->getNamespaces(true);
    foreach ($xml->entry as $e) {
      $yt = isset($ns['yt']) ? $e->children($ns['yt']) : null;
      $vid = $yt ? (string)$yt->videoId : '';
      if (!$vid) continue;
      $out['yt:'.$vid] = [
        'id'=>'yt:'.$vid, 'type'=>'video', 'ytid'=>$vid,
        'title'=>bd_clean((string)$e->title),
        'url'=>'https://www.youtube.com/watch?v='.$vid,
        'source'=>bd_clean((string)$e->author->name),
        'date'=>(string)$e->published,
        'thumb'=>'https://i.ytimg.com/vi/'.$vid.'/hqdefault.jpg',
      ];
    }
  }
  return array_values($out);
}

/* ---------- source: News (Google News RSS, keyless) ---------- */
function bd_src_news($cfg){
  $out = [];
  foreach ((array)$cfg['search_terms'] as $q) {
    $u = 'https://news.google.com/rss/search?q='.rawurlencode('"'.$q.'"').'&hl=hi-IN&gl=IN&ceid=IN:hi';
    $x = bd_fetch($u);
    if (!$x) continue;
    $xml = @simplexml_load_string($x);
    if (!$xml || !isset($xml->channel->item)) continue;
    foreach ($xml->channel->item as $it) {
      $link = (string)$it->link;
      if (!$link) continue;
      $k = 'news:'.substr(md5($link), 0, 12);
      $out[$k] = [
        'id'=>$k, 'type'=>'press',
        'title'=>bd_clean((string)$it->title),
        'url'=>$link,
        'source'=>bd_clean((string)$it->source),
        'date'=>(string)$it->pubDate,
        'thumb'=>'',
      ];
    }
  }
  return array_values($out);
}

/* ---------- dedupe keys from existing content ---------- */
function bd_existing_keys($content){
  $k = [];
  foreach (($content['videos'] ?? []) as $v)      { if (!empty($v['id']))   $k['yt:'.$v['id']] = true; }
  foreach (($content['notes'] ?? []) as $n)       { if (!empty($n['src']))  $k['url:'.bd_norm($n['src'])] = true; }
  foreach (($content['appearances'] ?? []) as $a) { if (!empty($a['link'])) $k['url:'.bd_norm($a['link'])] = true; }
  return $k;
}

/* ---------- pending store ---------- */
function bd_pending_path(){ return __DIR__.'/_pending.json'; }
function bd_pending_load(){
  $f = bd_pending_path();
  $d = is_file($f) ? json_decode((string)file_get_contents($f), true) : null;
  if (!is_array($d)) $d = [];
  return array_merge(['candidates'=>[], 'rejected'=>[], 'lastRun'=>''], $d);
}
function bd_pending_save($p){
  file_put_contents(bd_pending_path(), json_encode($p, JSON_UNESCAPED_UNICODE|JSON_PRETTY_PRINT|JSON_UNESCAPED_SLASHES), LOCK_EX);
}

/* ---------- discovery run ---------- */
function bd_discover($content){
  $cfg   = bd_cfg();
  $cands = array_merge(bd_src_youtube($cfg), bd_src_news($cfg));
  $exist = bd_existing_keys($content);
  $p     = bd_pending_load();
  $rej   = array_flip($p['rejected']);
  $have  = [];
  foreach ($p['candidates'] as $c) { $have[$c['id']] = true; }
  $added = 0;
  foreach ($cands as $c) {
    $urlkey = 'url:'.bd_norm($c['url']);
    if (isset($exist[$c['id']]) || isset($exist[$urlkey])) continue; // already on the site
    if (isset($rej[$c['id']]))  continue;                            // previously rejected
    if (isset($have[$c['id']]))  continue;                           // already queued
    $c['status'] = 'new';
    $p['candidates'][] = $c;
    $have[$c['id']] = true;
    $added++;
  }
  $p['lastRun'] = gmdate('c');
  bd_pending_save($p);
  return [
    'added'   => $added,
    'total'   => count($p['candidates']),
    'lastRun' => $p['lastRun'],
    'youtube' => trim((string)$cfg['youtube_api_key']) !== '' || !empty($cfg['youtube_channels']),
  ];
}

/* ---------- mutate pending (consume on approve / reject) ---------- */
function bd_pending_update($id, $action){
  $p = bd_pending_load();
  $p['candidates'] = array_values(array_filter($p['candidates'], function($c) use ($id){ return ($c['id'] ?? '') !== $id; }));
  if ($action === 'reject' && $id && !in_array($id, $p['rejected'], true)) $p['rejected'][] = $id;
  bd_pending_save($p);
  return ['ok'=>true, 'total'=>count($p['candidates'])];
}
