<?php
$_secure=(!empty($_SERVER['HTTPS'])&&$_SERVER['HTTPS']!=='off')||(($_SERVER['SERVER_PORT']??'')==='443');
session_set_cookie_params(['lifetime'=>0,'path'=>'/','secure'=>$_secure,'httponly'=>true,'samesite'=>'Lax']);
session_start();
$CFG = is_file(__DIR__.'/config.local.php') ? (include __DIR__.'/config.local.php') : [];
if(!is_array($CFG)) $CFG=[];
$USER   = $CFG['admin_user']   ?? 'admin';
$SALT   = $CFG['admin_salt']   ?? '';
$PWHASH = $CFG['admin_pwhash'] ?? '';
$ROOT=dirname(__DIR__);
$PUB=$ROOT.'/content.json';
$DRAFT=$ROOT.'/content.draft.json';

// per-session CSRF token
if(empty($_SESSION['csrf']))$_SESSION['csrf']=bin2hex(random_bytes(32));
$CSRF=$_SESSION['csrf'];
function bd_csrf_ok(){
  $t=$_SERVER['HTTP_X_CSRF_TOKEN']??'';
  return !empty($_SESSION['csrf']) && is_string($t) && hash_equals($_SESSION['csrf'],$t);
}

if(isset($_GET['logout'])){session_destroy();header('Location: index.php');exit;}
$loginerr='';
if(isset($_POST['login'])){
  // simple login throttle: lock out after ~5 failures for a short backoff window
  $now=time();
  $lf=$_SESSION['loginfail']??['n'=>0,'until'=>0];
  if(($lf['until']??0)>$now){
    $loginerr='बहुत अधिक प्रयास, थोड़ी देर बाद कोशिश करें / Too many attempts, try again shortly';
  }else{
    $u=$_POST['u']??''; $p=$_POST['p']??'';
    if($u===$USER && hash_equals($PWHASH, hash('sha256',$SALT.$p))){
      session_regenerate_id(true);
      $_SESSION['ok']=true;
      unset($_SESSION['loginfail']);
      if(empty($_SESSION['csrf']))$_SESSION['csrf']=bin2hex(random_bytes(32));
      $next=$_POST['next']??'';
      header('Location: '.($next==='edit'?'../index.html?edit=1':'index.php'));exit;
    }
    $n=(int)($lf['n']??0)+1;
    $until=$n>=5?($now+300):0; // 5 min backoff after 5 failures
    $_SESSION['loginfail']=['n'=>$n,'until'=>$until];
    $loginerr=$until>$now
      ? 'बहुत अधिक प्रयास, थोड़ी देर बाद कोशिश करें / Too many attempts, try again shortly'
      : 'ग़लत लॉगिन / Invalid login';
  }
}
$AUTHED=!empty($_SESSION['ok']);

$api=$_GET['api']??'';
if($api!==''){
  header('Content-Type: application/json; charset=utf-8');
  if($api==='whoami'){echo json_encode(['authed'=>$AUTHED,'csrf'=>$AUTHED?$CSRF:'']);exit;}
  if(!$AUTHED){http_response_code(401);echo json_encode(['error'=>'auth']);exit;}
  if($api==='load'){$f=file_exists($DRAFT)?$DRAFT:$PUB;echo file_exists($f)?file_get_contents($f):'{}';exit;}
  // all mutating endpoints below require a valid CSRF token
  if(in_array($api,['save','publish','revert','upload','upload-asset','pending-update'],true) && !bd_csrf_ok()){
    http_response_code(403);echo json_encode(['error'=>'csrf']);exit;
  }
  if($api==='save'){
    $raw=file_get_contents('php://input');
    if(strlen($raw)>5*1024*1024){http_response_code(413);echo json_encode(['error'=>'too large']);exit;}
    $d=json_decode($raw,true);
    if(!is_array($d)||array_values($d)===$d){http_response_code(400);echo json_encode(['error'=>'bad json']);exit;}
    // basic top-level shape check: must be an object containing at least one expected key
    $expected=['settings','texts','published','forthcoming','films','awards','press','videos','gallery','pressclips','ceremony','milestones','appearances','notes'];
    if(count(array_intersect(array_keys($d),$expected))===0){http_response_code(400);echo json_encode(['error'=>'bad shape']);exit;}
    file_put_contents($DRAFT,json_encode($d,JSON_UNESCAPED_UNICODE|JSON_PRETTY_PRINT|JSON_UNESCAPED_SLASHES));
    echo json_encode(['ok'=>true]);exit;
  }
  if($api==='publish'){
    if(file_exists($DRAFT)){copy($DRAFT,$PUB);echo json_encode(['ok'=>true]);}
    else{http_response_code(400);echo json_encode(['error'=>'no draft to publish']);}
    exit;
  }
  if($api==='revert'){if(file_exists($PUB))copy($PUB,$DRAFT);echo json_encode(['ok'=>true]);exit;}
  if($api==='upload'){
    if(empty($_FILES['file'])){http_response_code(400);echo json_encode(['error'=>'no file']);exit;}
    $dir=preg_replace('/[^a-z0-9-]/','',strtolower($_POST['dir']??''));
    if(!in_array($dir,['covers','photos','films','events','press','awards','reviewers','appearances','awardlogos'])){http_response_code(400);echo json_encode(['error'=>'bad dir']);exit;}
    $slug=preg_replace('/[^a-z0-9-]/','',strtolower($_POST['slug']??''));
    if($slug==='')$slug='img-'.substr(md5(uniqid('',true)),0,8);
    $data=file_get_contents($_FILES['file']['tmp_name']);
    $im=@imagecreatefromstring($data);
    if(!$im){http_response_code(400);echo json_encode(['error'=>'not an image']);exit;}
    if(!function_exists('imagewebp')){http_response_code(500);echo json_encode(['error'=>'server has no WebP (GD) support']);exit;}
    $w=imagesx($im);$h=imagesy($im);
    imagealphablending($im,false);imagesavealpha($im,true);
    $save=function($maxw,$path)use($im,$w,$h){
      if($w>$maxw){$nh=(int)round($h*$maxw/$w);$n=imagecreatetruecolor($maxw,$nh);imagealphablending($n,false);imagesavealpha($n,true);imagecopyresampled($n,$im,0,0,0,0,$maxw,$nh,$w,$h);imagewebp($n,$path,82);imagedestroy($n);}
      else{imagewebp($im,$path,82);}
    };
    $base=__DIR__.'/../assets/'.$dir;@mkdir($base.'/thumbs',0755,true);
    $fw=$dir==='reviewers'?240:($dir==='press'?1100:($dir==='covers'?600:1000));
    $tw=$dir==='reviewers'?120:($dir==='press'?440:($dir==='covers'?340:380));
    $save($fw,$base.'/'.$slug.'.webp');$save($tw,$base.'/thumbs/'.$slug.'.webp');
    imagedestroy($im);
    echo json_encode(['ok'=>true,'slug'=>$slug,'dir'=>$dir]);exit;
  }
  if($api==='upload-asset'){
    if(empty($_FILES['file'])){http_response_code(400);echo json_encode(['error'=>'no file']);exit;}
    $name=basename($_POST['name']??'');
    $allowed=['author-bio.pdf','author-photos.zip','author-covers.zip'];
    if(!in_array($name,$allowed,true)){http_response_code(400);echo json_encode(['error'=>'bad name']);exit;}
    $ext=strtolower(pathinfo($name,PATHINFO_EXTENSION));
    $upext=strtolower(pathinfo($_FILES['file']['name'],PATHINFO_EXTENSION));
    if($ext!==$upext){http_response_code(400);echo json_encode(['error'=>'extension mismatch']);exit;}
    $base=__DIR__.'/../assets/press-kit';@mkdir($base,0755,true);
    if(!@move_uploaded_file($_FILES['file']['tmp_name'],$base.'/'.$name)){http_response_code(500);echo json_encode(['error'=>'save failed']);exit;}
    echo json_encode(['ok'=>true,'name'=>$name]);exit;
  }
  if($api==='discover'||$api==='pending'||$api==='pending-update'){
    if(!defined('BD_ADMIN')) define('BD_ADMIN',1);
    require_once __DIR__.'/discover.php';
    if($api==='pending'){echo json_encode(bd_pending_load());exit;}
    if($api==='pending-update'){$in=json_decode(file_get_contents('php://input'),true);if(!is_array($in))$in=[];echo json_encode(bd_pending_update($in['id']??'',$in['action']??''));exit;}
    $cf=file_exists($DRAFT)?$DRAFT:$PUB;
    $content=($cf&&file_exists($cf))?json_decode(file_get_contents($cf),true):[];
    if(!is_array($content))$content=[];
    echo json_encode(bd_discover($content));exit;
  }
  http_response_code(404);echo json_encode(['error'=>'unknown']);exit;
}
?><!DOCTYPE html>
<html lang="hi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>संपादन पैनल · Author Name Admin</title>
<style>
*{box-sizing:border-box}body{margin:0;font-family:system-ui,'Segoe UI',sans-serif;background:#f4eddd;color:#241c15}
.login{max-width:340px;margin:14vh auto;background:#fff;border:1px solid #d9cdbd;border-radius:14px;padding:28px}
.login h1{font-size:1.2rem;margin:0 0 4px}.login p{color:#6f6453;font-size:.85rem;margin:0 0 18px}
input,textarea,select{width:100%;font:inherit;padding:9px 11px;border:1px solid #cdbfa8;border-radius:8px;background:#fff;margin-top:4px}
textarea{min-height:64px;resize:vertical}
label{font-size:.74rem;color:#6f6453;font-weight:600;text-transform:uppercase;letter-spacing:.02em}
.btn{font:inherit;font-weight:600;padding:9px 16px;border-radius:8px;border:1px solid #a0431f;background:#a0431f;color:#fff;cursor:pointer}
.btn.ghost{background:transparent;color:#a0431f}.btn.gray{background:transparent;color:#6f6453;border-color:#cdbfa8}
.err{color:#b00;font-size:.82rem;margin-top:8px}
.topbar{position:sticky;top:0;z-index:5;background:#241c15;color:#f4eddd;display:flex;align-items:center;gap:10px;padding:10px 16px;flex-wrap:wrap}
.topbar b{font-size:1rem}.topbar .sp{flex:1}.topbar .st{font-size:.8rem;color:#d9cdbd}
.wrap{max-width:920px;margin:0 auto;padding:18px}
.tabs{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:16px}
.tab{font:inherit;font-size:.82rem;padding:7px 13px;border:1px solid #cdbfa8;border-radius:100px;background:#fff;cursor:pointer}
.tab.on{background:#a0431f;color:#fff;border-color:#a0431f}
.card{background:#fff;border:1px solid #d9cdbd;border-radius:12px;padding:16px;margin-bottom:14px}
.row2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.fld{margin-bottom:10px}
.cardhd{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}
.cardhd .nm{font-weight:600}
.del{color:#b00;background:none;border:0;cursor:pointer;font-size:.8rem}
.add{margin:6px 0 20px}
.imgrow{display:flex;align-items:center;gap:10px}
.imgrow img{height:54px;border-radius:6px;border:1px solid #d9cdbd}
.chips{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}
.chip{background:#eee1d2;border-radius:6px;padding:4px 8px;font-size:.78rem;display:flex;align-items:center;gap:6px}
.chip button{border:0;background:none;color:#b00;cursor:pointer}
.muted{color:#6f6453;font-size:.8rem}
.secrow{display:flex;align-items:center;gap:10px;padding:9px 2px;border-bottom:1px solid #ece3d3}
.secrow:last-child{border-bottom:0}
.secrow .nm{font-weight:600}
.secrow .secid{margin-left:auto}
small.hint{color:#8a8071}
/* ---- glitch fixes: no horizontal overflow, shrinkable file inputs, tidy mobile topbar ---- */
html,body{overflow-x:hidden}
input,textarea,select{min-width:0;max-width:100%}
input[type=file]{max-width:100%;min-width:0}
input[type=checkbox],input[type=radio]{width:auto;flex:0 0 auto;margin:0}
.secrow .nm{text-transform:none;color:#241c15;font-weight:600;font-size:.95rem;letter-spacing:0}
.imgrow{flex-wrap:wrap}
.imgrow input[type=file]{flex:1 1 160px}
.imgrow img{flex:0 0 auto}
@media(max-width:640px){
 .topbar{position:static;padding:8px 12px;gap:6px}
 .topbar b{width:100%;margin-bottom:2px}
 .topbar .btn{padding:7px 11px;font-size:.84rem}
 .row2{grid-template-columns:1fr}
 .wrap{padding:14px 13px}
}
</style></head><body>
<?php if(!$AUTHED): ?>
<form class="login" method="post">
  <h1>संपादन पैनल</h1><p>लेखक नाम · वेबसाइट एडमिन</p>
  <div class="fld"><label>यूज़रनेम / Username</label><input name="u" autocomplete="username" autofocus></div>
  <div class="fld"><label>पासवर्ड / Password</label><input name="p" type="password" autocomplete="current-password"></div>
  <input type="hidden" name="next" value="<?php echo (($_GET['next']??'')==='edit')?'edit':''; ?>">
  <button class="btn" name="login" value="1" style="width:100%;margin-top:6px">लॉगिन / Log in</button>
  <?php if($loginerr) echo '<div class="err">'.$loginerr.'</div>'; ?>
</form>
<?php else: ?>
<div class="topbar">
  <b id="ui-panel">Editing Panel</b>
  <span class="st" id="status">Loading…</span>
  <span class="sp"></span>
  <button class="btn gray" id="uiLangBtn" title="UI language / पैनल भाषा">हिं</button>
  <a class="btn gray" id="ui-preview" href="../index.html?draft=1" target="_blank">Draft preview</a>
  <a class="btn" id="ui-visual" href="../index.html?edit=1" title="Edit visually, directly on the page">&#9998; Visual editor</a>
  <button class="btn ghost" id="saveBtn">Save draft</button>
  <button class="btn" id="pubBtn">Publish</button>
  <a class="btn gray" id="ui-logout" href="?logout=1">Log out</a>
</div>
<div class="wrap">
  <p class="muted" id="ui-intro"></p>
  <div class="tabs" id="tabs"></div>
  <div id="editor"></div>
</div>
<script>
const CSRF=<?php echo json_encode($CSRF); ?>;
/* wrapper that injects the CSRF header on every mutating (POST) request */
function api(url,opts){opts=opts||{};const m=(opts.method||'GET').toUpperCase();if(m!=='GET'&&m!=='HEAD'){opts.headers=Object.assign({},opts.headers,{'X-CSRF-Token':CSRF});}return fetch(url,opts);}
const $=s=>document.querySelector(s);
let DATA={};
const status=$('#status');
let UILANG=(localStorage.getItem('bd-admin-ui')==='hi')?'hi':'en';
/* bilingual labels: pick current UI language; accept plain strings unchanged */
function L(x){return (x&&typeof x==='object')?(x[UILANG]||x.en||x.hi||''):x;}
const U={
 panel:{hi:'संपादन पैनल',en:'Editing Panel'},
 loading:{hi:'लोड हो रहा है…',en:'Loading…'},
 preview:{hi:'ड्राफ़्ट प्रीव्यू',en:'Draft preview'},
 visual:{hi:'✎ विज़ुअल एडिटर',en:'✎ Visual editor'},
 save:{hi:'ड्राफ़्ट सेव',en:'Save draft'},
 publish:{hi:'प्रकाशित करें',en:'Publish'},
 logout:{hi:'लॉगआउट',en:'Log out'},
 intro:{hi:'बदलाव पहले <b>ड्राफ़्ट</b> में सेव होते हैं। संतुष्ट होने पर “प्रकाशित करें” दबाएँ, तभी लाइव साइट बदलेगी।',en:'Edits save to a <b>draft</b> first. Click “Publish” when you are satisfied, only then does the live site change.'},
 draftLoaded:{hi:'ड्राफ़्ट लोड हुआ',en:'Draft loaded'},
 saving:{hi:'सेव हो रहा है…',en:'Saving…'},
 draftSaved:{hi:'ड्राफ़्ट सेव हुआ ✓',en:'Draft saved ✓'},
 saveFail:{hi:'सेव विफल',en:'Save failed'},
 uploading:{hi:'अपलोड हो रहा है…',en:'Uploading…'},
 uploaded:{hi:'अपलोड हुआ: ',en:'Uploaded: '},
 uploadFail:{hi:'अपलोड विफल: ',en:'Upload failed: '},
 published:{hi:'प्रकाशित ✓ (लाइव)',en:'Published ✓ (live)'},
 pubFail:{hi:'प्रकाशन विफल',en:'Publish failed'},
 confirmPub:{hi:'ड्राफ़्ट को लाइव साइट पर प्रकाशित करें?',en:'Publish the draft to the live site?'},
 add:{hi:'+ नया',en:'+ New'},
 del:{hi:'हटाएँ',en:'Remove'},
 addBook:{hi:'+ पुस्तक',en:'+ Book'},
 addGroup:{hi:'+ समूह',en:'+ Group'},
 group:{hi:'समूह',en:'Group'},
 book:{hi:'पुस्तक',en:'Book'},
 uploadOrType:{hi:'अपलोड करें या slug टाइप करें',en:'Upload, or type an existing slug'},
 uploadToAdd:{hi:'अपलोड कर जोड़ें',en:'Upload to add'},
 slugPrompt:{hi:'इस फ़ोटो के लिए एक नाम (अंग्रेज़ी, छोटे अक्षर, हाइफ़न) / slug:',en:'A short name for this photo (lowercase English, hyphens) / slug:'},
};
const SECTIONS=[{id:'about',label:{hi:'परिचय',en:'About'}},{id:'books',label:{hi:'कृतियाँ',en:'Works'}},{id:'forthcoming',label:{hi:'आगामी',en:'Upcoming'}},{id:'films',label:{hi:'सिनेमा',en:'Cinema'}},{id:'awards',label:{hi:'सम्मान',en:'Awards'}},{id:'timeline',label:{hi:'यात्रा',en:'Journey'}},{id:'appearances',label:{hi:'आयोजन',en:'Appearances'}},{id:'press',label:{hi:'मीडिया',en:'Media'}},{id:'notes',label:{hi:'उनके शब्दों में',en:'In his words'}},{id:'gallery',label:{hi:'तस्वीरें',en:'Gallery'}},{id:'contact',label:{hi:'संपर्क',en:'Contact'}}];
const SCHEMA={
 settings:{label:{hi:'सेटिंग्स',en:'Settings'},single:true,fields:[['palette','select',{hi:'पैलेट',en:'Palette'},['oxblood','terracotta','plum','indigo','royal','teal','forest','charcoal','wine','emerald','sepia','rose']],['lang','select',{hi:'डिफ़ॉल्ट भाषा',en:'Default language'},['hi','en']],['newsletterAction','text',{hi:'न्यूज़लेटर फ़ॉर्म URL',en:'Newsletter form URL'}],['newsletterBar','bool',{hi:'ऊपर न्यूज़लेटर पट्टी दिखाएँ',en:'Show newsletter top bar'}],['newsletterRail','bool',{hi:'साइड न्यूज़लेटर टैब दिखाएँ',en:'Show newsletter side tab'}]]},
 sections:{label:{hi:'सेक्शन',en:'Sections'},sectionsui:true},
 texts:{label:{hi:'टेक्स्ट',en:'Text'},textmap:true},
 published:{label:{hi:'पुस्तकें',en:'Books'},arr:true,dir:'covers',fields:[['t','i18n',{hi:'शीर्षक',en:'Title'}],['gen','i18n',{hi:'विधा',en:'Genre'}],['meta','i18n',{hi:'प्रकाशक · वर्ष',en:'Publisher · Year'}],['cov','image',{hi:'आवरण',en:'Cover'}],['bl','i18na',{hi:'संक्षिप्त',en:'Short blurb'}],['full','i18na',{hi:'पूरा विवरण',en:'Full description'}],['buy','text',{hi:'ख़रीद लिंक (Amazon)',en:'Buy link (Amazon)'}],['flipkart','text',{hi:'फ्लिपकार्ट लिंक',en:'Flipkart link'}],['publisher','text',{hi:'प्रकाशक लिंक',en:'Publisher link'}],['teaser','text',{hi:'टीज़र वीडियो (YouTube ID या Drive लिंक)',en:'Teaser video (YouTube ID or Drive link)'}],['promos','imagelist',{hi:'झलकियाँ (प्रोमो कार्ड)',en:'Glimpses (promo cards)'},'covers'],['listen','bool',{hi:'Storytel',en:'Storytel'}]]},
 forthcoming:{label:{hi:'आगामी',en:'Upcoming'},groups:true},
 films:{label:{hi:'फ़िल्में',en:'Films'},arr:true,dir:'photos',fields:[['nm','i18n',{hi:'शीर्षक',en:'Title'}],['ds','i18n',{hi:'विधा/विवरण',en:'Type / Description'}],['awn','num',{hi:'पुरस्कार संख्या',en:'Award count'}],['poster','image',{hi:'पोस्टर',en:'Poster'}],['synopsis','i18na',{hi:'कथासार',en:'Synopsis'}],['fests','list',{hi:'समारोह (कॉमा)',en:'Festivals (comma-separated)'}],['certs','imagelist',{hi:'प्रमाणपत्र',en:'Certificates'},'films']]},
 awards:{label:{hi:'सम्मान',en:'Awards'},arr:true,dir:'awardlogos',fields:[['yr','text',{hi:'वर्ष',en:'Year'}],['nm','i18n',{hi:'सम्मान',en:'Award'}],['by','i18n',{hi:'द्वारा',en:'Awarded by'}],['sub','i18n',{hi:'टिप्पणी',en:'Note'}],['desc','i18na',{hi:'विवरण (2-3 पंक्तियाँ)',en:'Description (2-3 lines)'}],['logo','image',{hi:'आधिकारिक लोगो',en:'Official logo'}]]},
 press:{label:{hi:'समीक्षाएँ',en:'Reviews'},arr:true,dir:'reviewers',fields:[['q','i18na',{hi:'उद्धरण',en:'Quote'}],['by','i18n',{hi:'समीक्षक',en:'Reviewer'}],['role','i18n',{hi:'परिचय',en:'Role'}],['book','i18n',{hi:'पुस्तक',en:'Book'}],['platform','i18n',{hi:'मंच',en:'Platform'}],['avatar','image',{hi:'फ़ोटो',en:'Photo'}]]},
 videos:{label:{hi:'वीडियो',en:'Videos'},arr:true,fields:[['id','text',{hi:'YouTube ID',en:'YouTube ID'}],['t','i18n',{hi:'शीर्षक',en:'Title'}],['s','text',{hi:'चैनल',en:'Channel'}]]},
 gallery:{label:{hi:'गैलरी फ़ोटो',en:'Gallery photos'},arr:true,dir:'events',fields:[['s','image',{hi:'फ़ोटो',en:'Photo'}],['cap','i18n',{hi:'नाम / कैप्शन',en:'Name / caption'}]]},
 pressclips:{label:{hi:'प्रेस कतरनें',en:'Press clippings'},arr:true,dir:'press',fields:[['s','image',{hi:'चित्र',en:'Image'}],['cap','i18n',{hi:'कैप्शन',en:'Caption'}]]},
 ceremony:{label:{hi:'समारोह फ़ोटो',en:'Ceremony photos'},arr:true,dir:'awards',fields:[['s','image',{hi:'चित्र',en:'Image'}],['cap','i18n',{hi:'कैप्शन',en:'Caption'}]]},
 milestones:{label:{hi:'यात्रा',en:'Journey'},arr:true,fields:[['yr','text',{hi:'वर्ष',en:'Year'}],['t','i18n',{hi:'शीर्षक',en:'Title'}],['d','i18na',{hi:'विवरण',en:'Description'}]]},
 appearances:{label:{hi:'आयोजन',en:'Appearances'},arr:true,dir:'appearances',fields:[['dt','i18n',{hi:'तिथि',en:'Date'}],['t','i18n',{hi:'शीर्षक',en:'Title'}],['v','i18n',{hi:'स्थल',en:'Venue'}],['city','i18n',{hi:'शहर',en:'City'}],['link','text',{hi:'लिंक',en:'Link'}],['thumb','image',{hi:'थंबनेल',en:'Thumbnail'}]]},
 notes:{label:{hi:'उनके शब्दों में',en:'In his words'},arr:true,fields:[['kind','select',{hi:'प्रकार',en:'Type'},['reflection','video','article']],['t','i18n',{hi:'शीर्षक / उद्धरण',en:'Title / quote'}],['dt','i18n',{hi:'टैग',en:'Tag'}],['body','i18na',{hi:'विचार पाठ (केवल reflection)',en:'Reflection text (reflection only)'}],['src','text',{hi:'YouTube ID या लेख लिंक',en:'YouTube ID or article link'}],['label','i18n',{hi:'स्रोत (चैनल / प्रकाशन)',en:'Source (channel / publication)'}],['synopsis','i18na',{hi:'सारांश',en:'Synopsis'}]]},
 discover:{label:{hi:'नया खोजें',en:'Discover'},discover:true},
 presskit:{label:{hi:'प्रेस किट',en:'Press kit'},filekit:[{name:'author-bio.pdf',label:{hi:'लेखक परिचय (PDF)',en:'Author bio (PDF)'},accept:'.pdf'},{name:'author-photos.zip',label:{hi:'तस्वीरें (ZIP)',en:'Photos (ZIP)'},accept:'.zip'},{name:'author-covers.zip',label:{hi:'पुस्तक आवरण (ZIP)',en:'Book covers (ZIP)'},accept:'.zip'}]},
};
let TAB='published';
function setStatus(t,c){status.textContent=t;status.style.color=c||'#d9cdbd';}
function applyUI(){
 document.documentElement.lang=UILANG;
 $('#ui-panel').textContent=L(U.panel);
 $('#ui-preview').textContent=L(U.preview);
 $('#ui-visual').textContent=L(U.visual);
 $('#saveBtn').textContent=L(U.save);
 $('#pubBtn').textContent=L(U.publish);
 $('#ui-logout').textContent=L(U.logout);
 $('#ui-intro').innerHTML=L(U.intro);
 $('#uiLangBtn').textContent=UILANG==='en'?'हिं':'EN';
}
async function load(){applyUI();setStatus(L(U.loading));const r=await fetch('?api=load');DATA=await r.json();renderTabs();render();setStatus(L(U.draftLoaded));}
function renderTabs(){$('#tabs').innerHTML=Object.keys(SCHEMA).map(k=>`<button class="tab${k===TAB?' on':''}" data-t="${k}">${esc(L(SCHEMA[k].label))}</button>`).join('');
 document.querySelectorAll('.tab').forEach(b=>b.onclick=()=>{TAB=b.dataset.t;renderTabs();render();});}
function esc(s){return (s==null?'':String(s)).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');}
/* only allow http/https URLs into href/src; anything else (javascript:, data:, etc.) becomes empty */
function safeUrl(u){u=(u==null?'':String(u)).trim();return /^https?:\/\//i.test(u)?u:'';}
function field(path,f){const[key,type,label,extra]=f;const v=path[key];const lb=esc(L(label));
 if(type==='i18n')return `<div class="fld"><label>${lb}</label><div class="row2"><input data-bind data-t="hi" placeholder="हिंदी" value="${esc(v&&v.hi)}"><input data-bind data-t="en" placeholder="English" value="${esc(v&&v.en)}"></div></div>`.replace(/data-bind/g,`data-k="${key}" data-i18n`);
 if(type==='i18na')return `<div class="fld"><label>${lb}</label><div class="row2"><textarea data-k="${key}" data-i18n data-t="hi" placeholder="हिंदी">${esc(v&&v.hi)}</textarea><textarea data-k="${key}" data-i18n data-t="en" placeholder="English">${esc(v&&v.en)}</textarea></div></div>`;
 if(type==='text')return `<div class="fld"><label>${lb}</label><input data-k="${key}" value="${esc(v)}"></div>`;
 if(type==='select')return `<div class="fld"><label>${lb}</label><select data-k="${key}">${(extra||[]).map(o=>`<option ${o===v?'selected':''}>${esc(o)}</option>`).join('')}</select></div>`;
 if(type==='num')return `<div class="fld"><label>${lb}</label><input data-k="${key}" type="number" value="${esc(v||0)}"></div>`;
 if(type==='bool')return `<div class="fld"><label class="secrow"><input data-k="${key}" type="checkbox" ${v?'checked':''}><span class="nm">${lb}</span></label></div>`;
 if(type==='list')return `<div class="fld"><label>${lb}</label><input data-k="${key}" data-list value="${esc((v||[]).join(', '))}"></div>`;
 if(type==='image'){const dir=SCHEMA[TAB].dir;return `<div class="fld"><label>${lb}</label><div class="imgrow"><input data-k="${key}" value="${esc(v)}" placeholder="slug" style="flex:1"><img src="${v?`../assets/${dir}/thumbs/${v}.webp`:''}" onerror="this.style.display='none'"><input type="file" accept="image/*" data-up="${dir}" data-target="${key}" style="width:auto"></div><small class="hint">${esc(L(U.uploadOrType))}</small></div>`;}
 if(type==='imagelist'){const dir=extra;return `<div class="fld"><label>${lb}</label><div class="chips" data-chips="${key}">${(v||[]).map(s=>`<span class="chip">${esc(s)}<button data-rm="${esc(s)}">×</button></span>`).join('')}</div><input type="file" accept="image/*" data-up="${dir}" data-listtarget="${key}" style="width:auto"><small class="hint">${esc(L(U.uploadToAdd))}</small></div>`;}
 return '';
}
function render(){
 const sc=SCHEMA[TAB],ed=$('#editor');
 if(sc.discover){renderDiscover(ed);return;}
 if(sc.sectionsui){DATA.settings=DATA.settings||{};const hid=new Set(DATA.settings.sectionHidden||[]);
   ed.innerHTML=`<div class="card"><p class="muted">${UILANG==='en'?'Show or hide any section on the live site. Changes apply when you Save + Publish.':'किसी भी सेक्शन को लाइव साइट पर दिखाएँ या छिपाएँ। बदलाव Save + Publish करने पर लागू होंगे।'}</p>`+SECTIONS.map(s=>`<label class="secrow"><input type="checkbox" data-sec="${s.id}" ${hid.has(s.id)?'':'checked'}><span class="nm">${esc(L(s.label))}</span><span class="muted secid">#${s.id}</span></label>`).join('')+`</div>`;
   ed.querySelectorAll('[data-sec]').forEach(cb=>cb.onchange=()=>{DATA.settings=DATA.settings||{};const h=new Set(DATA.settings.sectionHidden||[]);if(cb.checked)h.delete(cb.dataset.sec);else h.add(cb.dataset.sec);DATA.settings.sectionHidden=[...h];});
   return;}
 if(sc.single){ed.innerHTML=`<div class="card">`+sc.fields.map(f=>{const[key,type,label,opts]=f;const v=(DATA[TAB]||{})[key];const lb=esc(L(label));
   if(type==='select')return `<div class="fld"><label>${lb}</label><select data-sk="${key}">${opts.map(o=>`<option ${o===v?'selected':''}>${o}</option>`).join('')}</select></div>`;
   if(type==='bool')return `<div class="fld"><label class="secrow"><input type="checkbox" data-sk="${key}" data-bool ${v?'checked':''}><span class="nm">${lb}</span></label></div>`;
   if(type==='text')return `<div class="fld"><label>${lb}</label><input data-sk="${key}" value="${esc(v||'')}"></div>`;
   return '';}).join('')+`</div>`;
   ed.querySelectorAll('[data-sk]').forEach(s=>{const h=()=>{DATA[TAB]=DATA[TAB]||{};DATA[TAB][s.dataset.sk]=(s.dataset.bool!=null)?s.checked:s.value;};s.onchange=h;s.oninput=h;});return;}
 if(sc.textmap){const t=DATA.texts||{};ed.innerHTML=Object.keys(t).map(k=>`<div class="card"><div class="cardhd"><span class="nm">${k}</span></div><div class="row2"><textarea data-tx="${k}" data-t="hi">${esc(t[k]&&t[k].hi)}</textarea><textarea data-tx="${k}" data-t="en">${esc(t[k]&&t[k].en)}</textarea></div></div>`).join('');
   ed.querySelectorAll('[data-tx]').forEach(a=>a.oninput=()=>{const k=a.dataset.tx;DATA.texts[k]=DATA.texts[k]||{};DATA.texts[k][a.dataset.t]=a.value;});return;}
 if(sc.filekit){ed.innerHTML=sc.filekit.map(it=>`<div class="card"><div class="cardhd"><span class="nm">${esc(L(it.label))}</span><a class="btn ghost" style="font-size:.8rem;text-decoration:none" href="../assets/press-kit/${it.name}" download>${UILANG==='en'?'Download':'डाउनलोड'}</a></div><div class="muted">${it.name}</div><div class="add"><input type="file" accept="${it.accept}" data-asset="${it.name}" style="width:auto"> <small class="hint">${UILANG==='en'?'Upload to replace':'बदलने हेतु अपलोड करें'}</small></div></div>`).join('');
   ed.querySelectorAll('[data-asset]').forEach(inp=>inp.onchange=async()=>{if(!inp.files[0])return;const fd=new FormData();fd.append('file',inp.files[0]);fd.append('name',inp.dataset.asset);setStatus(L(U.uploading));const r=await api('?api=upload-asset',{method:'POST',body:fd});const j=await r.json();setStatus(j.ok?(L(U.uploaded)+inp.dataset.asset):(L(U.uploadFail)+(j.error||'')),j.ok?'#9f9':'#ff9');inp.value='';});return;}
 if(sc.sluglist){const dir=sc.sluglist;const arr=DATA[TAB]||[];ed.innerHTML=`<div class="card"><div class="chips" data-slugchips>${arr.map(s=>`<span class="chip"><img src="../assets/${dir}/thumbs/${s}.webp" style="height:30px;border-radius:4px" onerror="this.style.display='none'">${s}<button data-rm="${s}">×</button></span>`).join('')}</div><div class="add"><input type="file" accept="image/*" data-up="${dir}" data-slugadd style="width:auto"> <small class="hint">${esc(L(U.uploadToAdd))}</small></div></div>`;
   wireUploads();
   ed.querySelectorAll('[data-rm]').forEach(b=>b.onclick=()=>{DATA[TAB]=arr.filter(x=>x!==b.dataset.rm);render();});return;}
 if(sc.groups){const groups=DATA.forthcoming||[];const GN=L({hi:'समूह नाम',en:'Group name'}),TT=L({hi:'शीर्षक',en:'Title'}),ST=L({hi:'उपशीर्षक',en:'Subtitle'});ed.innerHTML=groups.map((g,gi)=>`<div class="card"><div class="cardhd"><span class="nm">${esc(L(U.group))} ${gi+1}</span><button class="del" data-delg="${gi}">${esc(L(U.del))}</button></div>
   <div class="row2"><input data-g="${gi}" data-gk="hi" placeholder="${esc(GN)} (हिं)" value="${esc(g.grp&&g.grp.hi)}"><input data-g="${gi}" data-gk="en" placeholder="${esc(GN)} (EN)" value="${esc(g.grp&&g.grp.en)}"></div>
   <div style="margin-top:10px">${(g.items||[]).map((it,ii)=>`<div class="card" style="background:#faf5ec"><div class="cardhd"><span class="muted">${esc(L(U.book))} ${ii+1}</span><button class="del" data-deli="${gi}.${ii}">${esc(L(U.del))}</button></div>
     <div class="row2"><input data-gi="${gi}.${ii}" data-fk="t" data-t="hi" placeholder="${esc(TT)} (हिं)" value="${esc(it.t&&it.t.hi)}"><input data-gi="${gi}.${ii}" data-fk="t" data-t="en" placeholder="${esc(TT)} (EN)" value="${esc(it.t&&it.t.en)}"></div>
     <div class="row2"><input data-gi="${gi}.${ii}" data-fk="s" data-t="hi" placeholder="${esc(ST)} (हिं)" value="${esc(it.s&&it.s.hi)}"><input data-gi="${gi}.${ii}" data-fk="s" data-t="en" placeholder="${esc(ST)} (EN)" value="${esc(it.s&&it.s.en)}"></div>
     <div class="imgrow"><input data-giv="${gi}.${ii}" data-fk="cov" value="${esc(it.cov)}" placeholder="cover slug" style="flex:1"><img src="${it.cov?`../assets/covers/thumbs/${it.cov}.webp`:''}" onerror="this.style.display='none'"><input type="file" accept="image/*" data-up="covers" data-gtarget="${gi}.${ii}" style="width:auto"></div></div>`).join('')}
     <button class="btn gray" data-addi="${gi}">${esc(L(U.addBook))}</button></div></div>`).join('')+`<button class="btn gray add" data-addg>${esc(L(U.addGroup))}</button>`;
   wireGroups();return;}
 // generic array section
 const arr=DATA[TAB]||[];
 ed.innerHTML=arr.map((it,i)=>`<div class="card" data-item="${i}"><div class="cardhd"><span class="nm">#${i+1}</span><button class="del" data-del="${i}">${esc(L(U.del))}</button></div>${sc.fields.map(f=>field(it,f)).join('')}</div>`).join('')+`<button class="btn gray add" data-addarr>${esc(L(U.add))}</button>`;
 wireArray();
}
function wireArray(){const sc=SCHEMA[TAB];const arr=DATA[TAB]||(DATA[TAB]=[]);
 document.querySelectorAll('#editor [data-item]').forEach(card=>{const i=+card.dataset.item;
  card.querySelectorAll('[data-i18n]').forEach(inp=>inp.oninput=()=>{const k=inp.dataset.k;arr[i][k]=arr[i][k]||{};arr[i][k][inp.dataset.t]=inp.value;});
  card.querySelectorAll('input[data-k]:not([data-i18n]),textarea[data-k]:not([data-i18n]),select[data-k]:not([data-i18n])').forEach(inp=>{if(inp.type==='file')return;inp.oninput=()=>{let v=inp.value;if(inp.type==='checkbox')v=inp.checked;if(inp.dataset.list!=null)v=inp.value.split(',').map(x=>x.trim()).filter(Boolean);if(inp.type==='number')v=+inp.value;arr[i][inp.dataset.k]=v;};inp.onchange=inp.oninput;});
  card.querySelector('[data-del]').onclick=()=>{arr.splice(i,1);render();};
 });
 const add=document.querySelector('[data-addarr]');if(add)add.onclick=()=>{arr.push({});render();};
 wireUploads();
}
function wireGroups(){const g=DATA.forthcoming||(DATA.forthcoming=[]);
 document.querySelectorAll('[data-g]').forEach(inp=>inp.oninput=()=>{const gi=+inp.dataset.g;g[gi].grp=g[gi].grp||{};g[gi].grp[inp.dataset.gk]=inp.value;});
 document.querySelectorAll('[data-gi]').forEach(inp=>inp.oninput=()=>{const[gi,ii]=inp.dataset.gi.split('.').map(Number);const k=inp.dataset.fk;g[gi].items[ii][k]=g[gi].items[ii][k]||{};g[gi].items[ii][k][inp.dataset.t]=inp.value;});
 document.querySelectorAll('[data-giv]').forEach(inp=>inp.oninput=()=>{const[gi,ii]=inp.dataset.giv.split('.').map(Number);g[gi].items[ii][inp.dataset.fk]=inp.value;});
 document.querySelectorAll('[data-delg]').forEach(b=>b.onclick=()=>{g.splice(+b.dataset.delg,1);render();});
 document.querySelectorAll('[data-deli]').forEach(b=>b.onclick=()=>{const[gi,ii]=b.dataset.deli.split('.').map(Number);g[gi].items.splice(ii,1);render();});
 document.querySelectorAll('[data-addi]').forEach(b=>b.onclick=()=>{g[+b.dataset.addi].items.push({});render();});
 const ag=document.querySelector('[data-addg]');if(ag)ag.onclick=()=>{g.push({grp:{hi:'',en:''},items:[]});render();};
 wireUploads();
}
function wireUploads(){
 document.querySelectorAll('input[type=file][data-up]').forEach(inp=>inp.onchange=async()=>{
  if(!inp.files[0])return;const dir=inp.dataset.up;const fd=new FormData();fd.append('file',inp.files[0]);fd.append('dir',dir);
  const slug=prompt(L(U.slugPrompt),(inp.files[0].name||'').toLowerCase().replace(/\.[^.]+$/,'').replace(/[^a-z0-9-]/g,'-'));
  if(slug!==null)fd.append('slug',slug);
  setStatus(L(U.uploading));
  const r=await api('?api=upload',{method:'POST',body:fd});const j=await r.json();
  if(!j.ok){setStatus(L(U.uploadFail)+(j.error||''), '#ff9');return;}
  setStatus(L(U.uploaded)+j.slug);
  // place slug
  if(inp.dataset.target){inp.closest('.imgrow').querySelector('[data-k]').value=j.slug;inp.closest('.imgrow').querySelector('[data-k]').dispatchEvent(new Event('input'));}
  else if(inp.dataset.gtarget){const[gi,ii]=inp.dataset.gtarget.split('.').map(Number);DATA.forthcoming[gi].items[ii].cov=j.slug;render();}
  else if(inp.dataset.listtarget){const k=inp.dataset.listtarget;const arr=DATA[TAB];const i=+inp.closest('[data-item]').dataset.item;arr[i][k]=arr[i][k]||[];arr[i][k].push(j.slug);render();}
  else if(inp.hasAttribute('data-slugadd')){DATA[TAB]=DATA[TAB]||[];DATA[TAB].push(j.slug);render();}
 });
 document.querySelectorAll('[data-chips] [data-rm]').forEach(b=>b.onclick=()=>{const key=b.closest('[data-chips]').dataset.chips;const i=+b.closest('[data-item]').dataset.item;DATA[TAB][i][key]=(DATA[TAB][i][key]||[]).filter(x=>x!==b.dataset.rm);render();});
}
function renderDiscover(ed){
 ed.innerHTML=`<div class="card"><div class="cardhd"><span class="nm">${UILANG==='en'?'Discover new content':'नई सामग्री खोजें'}</span><button class="btn" id="discRun">${UILANG==='en'?'Pull fresh content':'नई सामग्री लाएँ'}</button></div><div class="muted" id="discMeta">${UILANG==='en'?'Searches YouTube + news for new mentions and lists them here for your approval. Approved items go into the draft; publish to make them live. Nothing appears automatically.':'YouTube व समाचार से नई सामग्री खोजकर यहाँ दिखाता है। स्वीकृत सामग्री ड्राफ़्ट में जाती है; प्रकाशित करने पर ही लाइव होती है। कुछ भी अपने आप नहीं जुड़ता।'}</div></div><div id="discList"><div class="muted" style="padding:14px">${UILANG==='en'?'Loading…':'लोड हो रहा है…'}</div></div>`;
 $('#discRun').onclick=async()=>{setStatus(UILANG==='en'?'Searching…':'खोजा जा रहा है…');try{const r=await fetch('?api=discover');const j=await r.json();setStatus((UILANG==='en'?'Found ':'मिले ')+(j.added||0)+(UILANG==='en'?' new':' नए')+(j.youtube?'':(UILANG==='en'?' · News only (add a YouTube key for video search)':' · केवल समाचार (वीडियो हेतु YouTube key जोड़ें)')),'#9f9');}catch(e){setStatus(UILANG==='en'?'Discovery failed':'खोज विफल','#ff9');}loadPending();};
 loadPending();
 async function loadPending(){
  let p={candidates:[],lastRun:''};try{const r=await fetch('?api=pending');p=await r.json();}catch(e){}
  const meta=$('#discMeta');if(meta&&p.lastRun)meta.textContent=(UILANG==='en'?'In queue: ':'क़तार में: ')+(p.candidates||[]).length+' · '+(UILANG==='en'?'last run ':'अंतिम खोज ')+new Date(p.lastRun).toLocaleString();
  const list=$('#discList');if(!list)return;
  if(!(p.candidates||[]).length){list.innerHTML=`<div class="muted" style="padding:14px">${UILANG==='en'?'Nothing new in the queue. Click “Pull fresh content”.':'क़तार ख़ाली है। “नई सामग्री लाएँ” दबाएँ।'}</div>`;return;}
  list.innerHTML=p.candidates.map(discCard).join('');
  list.querySelectorAll('[data-cand]').forEach(card=>{
   const id=card.dataset.cand;const c=p.candidates.find(x=>x.id===id);
   card.querySelector('[data-approve]').onclick=async()=>{const target=card.querySelector('[data-target]').value;approveCand(c,target);try{await api('?api=pending-update',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:id,action:'consume'})});await saveDraftSilent();setStatus((UILANG==='en'?'Added to draft, edit it in the ':'ड्राफ़्ट में जोड़ा, इसे ')+target+(UILANG==='en'?' tab then Publish':' टैब में संपादित कर प्रकाशित करें'),'#9f9');}catch(e){setStatus(UILANG==='en'?'Save failed':'सहेजना विफल','#ff9');}loadPending();};
   card.querySelector('[data-reject]').onclick=async()=>{try{await api('?api=pending-update',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:id,action:'reject'})});}catch(e){}loadPending();};
  });
 }
 function discCard(c){
  const opts=c.type==='video'?['videos','notes']:['notes','videos'];
  const ic=c.type==='video'?'🎬':'📰';
  const url=safeUrl(c.url);const thumb=safeUrl(c.thumb);
  return `<div class="card" data-cand="${esc(c.id)}"><div class="cardhd"><span class="nm">${ic} ${esc(c.title)}</span></div>
   <div class="muted">${esc(c.source||'')}${c.date?(' · '+esc(String(c.date).slice(0,10))):''}</div>
   <div style="margin:8px 0;word-break:break-all">${url?`<a href="${esc(url)}" target="_blank" rel="noopener">${esc(url.slice(0,90))}</a>`:`<span class="muted">${esc(String(c.url||'').slice(0,90))}</span>`}</div>
   <div class="imgrow">${thumb?`<img src="${esc(thumb)}" style="height:50px;border-radius:6px" onerror="this.style.display='none'">`:''}
    <label style="margin:0">${UILANG==='en'?'Add to':'जोड़ें'}</label>
    <select data-target style="width:auto">${opts.map(o=>`<option value="${o}">${o==='videos'?(UILANG==='en'?'Interviews / Videos':'साक्षात्कार / वीडियो'):(UILANG==='en'?'Notes (feature)':'नोट्स (फ़ीचर)')}</option>`).join('')}</select>
    <button class="btn" data-approve>${UILANG==='en'?'Approve':'स्वीकारें'}</button>
    <button class="btn gray" data-reject>${UILANG==='en'?'Reject':'अस्वीकारें'}</button></div></div>`;
 }
}
function approveCand(c,target){
 if(!c)return;
 if(target==='videos'){DATA.videos=DATA.videos||[];DATA.videos.push({id:c.ytid||'',t:{hi:c.title,en:c.title},s:c.source||''});}
 else{DATA.notes=DATA.notes||[];DATA.notes.push({kind:'article',t:{hi:c.title,en:c.title},dt:{hi:'फ़ीचर',en:'Feature'},src:c.url,label:{hi:c.source||'',en:c.source||''},synopsis:{hi:'',en:''}});}
}
async function saveDraftSilent(){await api('?api=save',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(DATA)});}
$('#saveBtn').onclick=async()=>{setStatus(L(U.saving));const r=await api('?api=save',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(DATA)});const j=await r.json();setStatus(j.ok?L(U.draftSaved):L(U.saveFail),j.ok?'#9f9':'#ff9');};
$('#pubBtn').onclick=async()=>{if(!confirm(L(U.confirmPub)))return;await api('?api=save',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(DATA)});const r=await api('?api=publish',{method:'POST'});const j=await r.json();setStatus(j.ok?L(U.published):L(U.pubFail),j.ok?'#9f9':'#ff9');};
$('#ui-visual').onclick=async(e)=>{e.preventDefault();setStatus(L(U.saving));try{await saveDraftSilent();}catch(_){}location.href='../index.html?edit=1';};
$('#uiLangBtn').onclick=()=>{UILANG=(UILANG==='en')?'hi':'en';localStorage.setItem('bd-admin-ui',UILANG);applyUI();renderTabs();render();};
load();
</script>
<?php endif; ?>
</body></html>
