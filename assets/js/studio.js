/* ===== Lekhak Studio (in-place visual editor) =====
   Activates only with ?edit=1 AND a valid admin session. Public visitors
   never load this file's behaviour (it self-exits without ?edit=1).
   Builds on the existing /admin API (whoami / save / publish / upload).

   Stage 1, inline editing of content-managed narrative text ([data-key]).
   Stage 2, click any card to open a contextual editor (HI/EN side-by-side,
             every field incl. images), dotted "+" add cards, delete, and
             add/remove for image collections (gallery / ceremony / press).
*/
(function(){
  var qp; try{ qp=new URLSearchParams(location.search); }catch(e){ return; }
  if(qp.get('edit')!=='1') return;

  var ADMIN='admin/';
  var EDITON=false;
  var dirty=false;
  var CSRF='';   // per-session CSRF token, fetched from ?api=whoami; sent on every mutating call
  var $=function(s,r){return (r||document).querySelector(s);};
  function lang(){ return document.documentElement.getAttribute('lang')==='en'?'en':'hi'; }
  function BD(){ return window.__BD; }

  /* ---- collection schema (field types: ts=i18n line, ta=i18n area, txt, num, bool, img, list, imglist) ---- */
  var S={
   published:{label:'Book', fields:[['t','ts','Title'],['gen','ts','Genre'],['meta','ts','Publisher · Year'],['cov','img','Cover','covers'],['bl','ta','Short blurb'],['full','ta','Full description'],['buy','txt','Buy link (Amazon)'],['flipkart','txt','Flipkart link'],['publisher','txt','Publisher link'],['stores','storelist','More stores (name + link)'],['teaser','txt','Teaser video (YouTube ID or Drive link)'],['promos','imglist','Glimpses (promo cards)','covers'],['listen','bool','Storytel audiobook']]},
   films:{label:'Film', fields:[['nm','ts','Title'],['ds','ts','Type / Description'],['awn','num','Award count'],['poster','img','Poster','photos'],['synopsis','ta','Synopsis'],['fests','list','Festivals (comma-separated)'],['certs','imglist','Certificates','films']]},
   awards:{label:'Award', fields:[['yr','txt','Year'],['nm','ts','Award'],['by','ts','Awarded by'],['sub','ts','Note'],['desc','ta','Description (2-3 lines)'],['logo','img','Official logo','awardlogos']]},
   videos:{label:'Video', fields:[['id','txt','YouTube ID'],['t','ts','Title'],['s','txt','Channel']]},
   press:{label:'Review', fields:[['q','ta','Quote'],['by','ts','Reviewer'],['role','ts','Role'],['book','ts','Book'],['platform','ts','Platform'],['avatar','img','Photo','reviewers']]},
   forthitem:{label:'Upcoming book', fields:[['t','ts','Title'],['s','ts','Subtitle'],['cov','img','Cover','covers']]},
   milestones:{label:'Milestone', fields:[['yr','txt','Year'],['t','ts','Title'],['d','ta','Description']]},
   appearances:{label:'Appearance', fields:[['dt','ts','Date'],['t','ts','Title'],['v','ts','Venue'],['city','ts','City'],['link','txt','Link (YouTube / page)'],['thumb','img','Thumbnail','appearances']]},
   notes:{label:'Note', fields:[['kind','sel','Type',['reflection','video','article']],['t','ts','Title / quote'],['dt','ts','Tag'],['body','ta','Reflection text (reflection only)'],['src','txt','YouTube ID or article link'],['label','ts','Source (channel / publication)'],['synopsis','ta','Synopsis']]},
   gallery:{label:'Gallery photo', fields:[['s','img','Photo','events'],['cap','ts','Name / caption']]}
  };
  var BLANK={
   published:function(){return {t:{hi:'',en:''},gen:{hi:'',en:''},meta:{hi:'',en:''},cov:null,bl:{hi:'',en:''},full:{hi:'',en:''},buy:'',teaser:'',listen:false};},
   films:function(){return {nm:{hi:'',en:''},ds:{hi:'',en:''},awn:0,poster:null,fests:[],synopsis:{hi:'',en:''},certs:[]};},
   awards:function(){return {yr:'',nm:{hi:'',en:''},by:{hi:'',en:''},sub:{hi:'',en:''},desc:{hi:'',en:''},logo:null};},
   videos:function(){return {id:'',t:{hi:'',en:''},s:''};},
   press:function(){return {q:{hi:'',en:''},by:{hi:'',en:''},role:{hi:'',en:''},book:{hi:'',en:''},platform:{hi:'',en:''},avatar:null};},
   milestones:function(){return {yr:'',t:{hi:'',en:''},d:{hi:'',en:''}};},
   appearances:function(){return {dt:{hi:'',en:''},t:{hi:'',en:''},v:{hi:'',en:''},city:{hi:'',en:''},link:'',thumb:null};},
   notes:function(){return {kind:'reflection',t:{hi:'',en:''},dt:{hi:'',en:''},body:{hi:'',en:''},src:'',label:{hi:'',en:''},synopsis:{hi:'',en:''}};}
  };
  // structured grids that get a "+ add" after them
  /* [gridId, collection, label, insideGrid?] - insideGrid placements append a same-size dotted tile as the grid's last cell */
  var GRIDS=[['booksGrid','published','Add book',1],['filmsGrid','films','Add film',1],['awardsGrid','awards','Add award',1],['videosCar','videos','Add video',0],['reviewsMarquee','press','Add review',0],['timelineWrap','milestones','Add milestone',0],['appearancesGrid','appearances','Add appearance',1],['notesGrid','notes','Add note',1]];
  // image-only collections: [container id, collection key, upload dir]
  var IMGCOLL=[['eventWall','gallery','events'],['ceremonyGal','ceremony','awards'],['pressCar','pressclips','press']];

  /* ---- auth gate ---- */
  fetch(ADMIN+'?api=whoami',{credentials:'same-origin'})
    .then(function(r){return r.json();})
    .then(function(j){ if(j&&j.authed){ CSRF=j.csrf||''; boot(); } else { gotoLogin(); } })
    .catch(gotoLogin);
  function gotoLogin(){ location.replace(ADMIN+'?next=edit'); }

  /* ---- boot ---- */
  function boot(){
    EDITON=true;
    injectStyle();
    injectToolbar();
    installClickGuard();
    decorate();
    document.addEventListener('bd:rendered', decorate);
    setTimeout(decorate,600);
    // expanded "view all" gallery/press modal is built on demand: add delete controls when it opens
    var mb=document.getElementById('modalBox');
    if(mb){ new MutationObserver(decorateModalGrid).observe(mb,{childList:true}); }
    // baseline snapshot must be taken AFTER content has loaded/rendered, never on the
    // pre-load built-in defaults (otherwise Undo could wipe a freshly loaded draft).
    var baselineDone=false;
    function takeBaseline(){ if(baselineDone) return; baselineDone=true; histBaseline(); }
    if(window.__BD_RENDERED){ takeBaseline(); }
    else { document.addEventListener('bd:rendered', takeBaseline, {once:true}); }
    setTimeout(takeBaseline,2500);  // fallback only, in case bd:rendered never fires
    document.addEventListener('keydown',function(e){
      if(!(e.ctrlKey||e.metaKey)) return;
      var t=e.target, inEdit = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
      if(inEdit) return;
      var k=(e.key||'').toLowerCase();
      if(k==='z' && !e.shiftKey){ e.preventDefault(); undo(); }
      else if((k==='z' && e.shiftKey) || k==='y'){ e.preventDefault(); redo(); }
    });
    window.addEventListener('beforeunload',function(e){ if(dirty){ e.preventDefault(); e.returnValue=''; } });
  }

  /* ---- after every render: bind inline text + inject add/delete affordances ---- */
  function decorate(){
    bindInline();
    GRIDS.forEach(function(g){ ensureAddAfter(g[0],g[1],g[2],g[3]); });
    IMGCOLL.forEach(function(c){ ensureImgColl(c[0],c[1],c[2]); });
    ensureForthAdd();
    ensureSectionCtls();
    decorateStaticImages();
    wireDrag();
  }

  /* ---- Stage 1: inline [data-key] text ---- */
  function bindInline(){
    document.querySelectorAll('[data-key]').forEach(function(el){
      if(el.__bdBound) return; el.__bdBound=true;
      el.setAttribute('contenteditable','true'); el.setAttribute('spellcheck','false'); el.classList.add('bd-edit');
      el.addEventListener('focus', function(){ el.classList.add('bd-edit-on'); });
      el.addEventListener('blur', function(){ el.classList.remove('bd-edit-on'); commitText(el); });
      el.addEventListener('input', function(){ commitText(el); });
    });
  }
  function commitText(el){
    var L=lang(); el.setAttribute('data-'+L, el.innerHTML.trim()); markDirty();
  }

  /* ---- click guard: in edit mode, route card/image clicks to the editor instead of modal/lightbox ---- */
  function installClickGuard(){
    document.addEventListener('click', function(e){
      if(!EDITON) return;
      var t=e.target;
      if(t.closest('[data-bd-ui],#bdBar,.bd-panel,.bd-addcard,.bd-tilebtn,[contenteditable="true"]')) return; // allow studio UI + inline text
      var eimg=t.closest('[data-img-key]');
      if(eimg){ e.preventDefault(); e.stopImmediatePropagation(); openPhotoStudio('section',{img:eimg,key:eimg.getAttribute('data-img-key'),dir:eimg.getAttribute('data-img-dir')||'photos'}); return; }
      var etile=t.closest('[data-ep-slug][data-ep-coll]');
      if(etile){ e.preventDefault(); e.stopImmediatePropagation(); openPhotoStudio('coll',{coll:etile.getAttribute('data-ep-coll'),slug:etile.getAttribute('data-ep-slug')}); return; }
      var card=t.closest('.book,.fcard,.awc,.vid,.qcard,[data-forth],.tl-item,.ev-card,.note-card,.wimg');
      if(card){ e.preventDefault(); e.stopImmediatePropagation(); openCard(card); return; }
      if(t.closest('[data-zoom],[data-yt]')){ e.preventDefault(); e.stopImmediatePropagation(); } // block lightbox while editing
    }, true);
  }

  /* ---- resolve a card element to {coll, ref(getter), idx} ---- */
  function cardTarget(card){
    var r=BD().roots();
    if(card.matches('.book'))  return {coll:'published', get:function(){return r.published[+card.dataset.book];}, rm:function(){r.published.splice(+card.dataset.book,1);}};
    if(card.matches('.fcard')) return {coll:'films', get:function(){return r.films[+card.dataset.film];}, rm:function(){r.films.splice(+card.dataset.film,1);}};
    if(card.matches('.awc'))   return {coll:'awards', get:function(){return r.awards[+card.dataset.award];}, rm:function(){r.awards.splice(+card.dataset.award,1);}};
    if(card.matches('.vid'))   return {coll:'videos', get:function(){return r.videos[+card.dataset.video];}, rm:function(){r.videos.splice(+card.dataset.video,1);}};
    if(card.matches('.qcard')) return {coll:'press', get:function(){return r.press[+card.dataset.press];}, rm:function(){r.press.splice(+card.dataset.press,1);}};
    if(card.matches('.tl-item')) return {coll:'milestones', get:function(){return r.milestones[+card.dataset.mile];}, rm:function(){r.milestones.splice(+card.dataset.mile,1);}};
    if(card.matches('.ev-card')) return {coll:'appearances', get:function(){return r.appearances[+card.dataset.appear];}, rm:function(){r.appearances.splice(+card.dataset.appear,1);}};
    if(card.matches('.note-card')) return {coll:'notes', get:function(){return r.notes[+card.dataset.note];}, rm:function(){r.notes.splice(+card.dataset.note,1);}};
    if(card.matches('.wimg')){ var sl=card.getAttribute('data-ep-slug'); var arr=r.gallery; var idx=arr.findIndex(function(o){return (typeof o==='string'?o:o.s)===sl;}); if(idx<0)return null;
      return {coll:'gallery', get:function(){var o=arr[idx]; if(typeof o==='string'){o={s:o,cap:{hi:'',en:''}};arr[idx]=o;} if(!o.cap)o.cap={hi:'',en:''}; return o;}, rm:function(){arr.splice(idx,1);}}; }
    if(card.hasAttribute('data-forth')){ var p=card.getAttribute('data-forth').split('.'); var gi=+p[0],ii=+p[1];
      return {coll:'forthitem', get:function(){return r.forthcoming[gi].items[ii];}, rm:function(){r.forthcoming[gi].items.splice(ii,1);}}; }
    return null;
  }
  function openCard(card){ var tg=cardTarget(card); if(tg) openPanel(tg); }

  /* ---- contextual editor panel ---- */
  var panelEl=null;
  function closePanel(){ if(panelEl){ panelEl.remove(); panelEl=null; } }
  function openPanel(tg){
    closePanel();
    var sc=S[tg.coll]; var item=tg.get(); if(!sc||!item) return;
    var p=document.createElement('div'); p.className='bd-panel'; p.setAttribute('data-bd-ui','1');
    var h='<div class="bd-ph"><b>Edit '+sc.label+'</b><button class="bd-pclose" title="Done">Done ✓</button></div><div class="bd-pbody"></div>'+
          '<div class="bd-pfoot"><button class="bd-del">Delete this '+sc.label.toLowerCase()+'</button></div>';
    p.innerHTML=h; document.body.appendChild(p); panelEl=p;
    var body=$('.bd-pbody',p);
    sc.fields.forEach(function(f){ body.appendChild(fieldEl(f,item,tg.coll)); });
    $('.bd-pclose',p).onclick=closePanel;
    $('.bd-del',p).onclick=function(){ if(confirm('Delete this '+sc.label.toLowerCase()+'? This affects the draft until you Publish.')){ tg.rm(); markDirty(); pushHist(); rerender(); closePanel(); } };
  }

  function fieldEl(f,item,coll){
    var key=f[0],type=f[1],label=f[2],extra=f[3];
    var wrap=document.createElement('div'); wrap.className='bd-fld';
    var lab='<label>'+esc(label)+'</label>';
    if(type==='ts'||type==='ta'){
      var tag=type==='ta'?'textarea':'input';
      wrap.innerHTML=lab+'<div class="bd-row2"><'+tag+' data-l="hi" placeholder="हिंदी"></'+tag+'><'+tag+' data-l="en" placeholder="English"></'+tag+'></div>';
      item[key]=item[key]||{hi:'',en:''};
      wrap.querySelectorAll('[data-l]').forEach(function(inp){ inp.value=item[key][inp.dataset.l]||''; inp.oninput=function(){ item[key][inp.dataset.l]=inp.value; live(); }; });
    } else if(type==='txt'){
      wrap.innerHTML=lab+'<input>'; var i1=$('input',wrap); i1.value=item[key]||''; i1.oninput=function(){ item[key]=i1.value; live(); };
    } else if(type==='num'){
      wrap.innerHTML=lab+'<input type="number" min="0">'; var i2=$('input',wrap); i2.value=item[key]||0; i2.oninput=function(){ item[key]=+i2.value||0; live(); };
    } else if(type==='bool'){
      wrap.innerHTML='<label class="bd-bool"><input type="checkbox"> '+esc(label)+'</label>'; var c=$('input',wrap); c.checked=!!item[key]; c.onchange=function(){ item[key]=c.checked; live(); };
    } else if(type==='list'){
      wrap.innerHTML=lab+'<input>'; var i3=$('input',wrap); i3.value=(item[key]||[]).join(', '); i3.oninput=function(){ item[key]=i3.value.split(',').map(function(x){return x.trim();}).filter(Boolean); live(); };
    } else if(type==='sel'){
      var opts=extra||[];
      wrap.innerHTML=lab+'<select class="bd-selfld">'+opts.map(function(o){return '<option value="'+esc(o)+'">'+esc(o)+'</option>';}).join('')+'</select>';
      var se=$('select',wrap); if(!item[key])item[key]=opts[0]||''; se.value=item[key]; se.onchange=function(){ item[key]=se.value; live(); };
    } else if(type==='img'){
      wrap.innerHTML=lab+'<div class="bd-img"><img class="bd-imgprev"><div class="bd-imgctl"><input class="bd-slug" placeholder="slug"><button class="bd-up">Upload / crop…</button><button class="bd-up bd-focusbtn" type="button">◎ Focus</button><div class="bd-dzhint">or drag &amp; drop an image here</div></div></div>';
      var prev=$('.bd-imgprev',wrap), slug=$('.bd-slug',wrap);
      function setImg(s){ item[key]=s||null; slug.value=s||''; prev.src=s?('assets/'+extra+'/thumbs/'+s+'.webp'):''; prev.style.display=s?'block':'none'; }
      setImg(item[key]); prev.onerror=function(){prev.style.display='none';};
      slug.oninput=function(){ setImg(slug.value.trim()||null); live(); };
      $('.bd-up',wrap).onclick=function(){ pickUpload(extra,function(s){ setImg(s); live(); }); };
      makeDropZone($('.bd-img',wrap),function(){return extra;},function(s){ setImg(s); live(); });
      $('.bd-focusbtn',wrap).onclick=function(){ var s=item[key]; if(!s){ setState('add an image first','err'); return; } var fm=(BD().focal?BD().focal():null); var cur=(fm&&fm[s])||'50% 50%'; openFocalPicker(s,extra,cur,function(pos){ var f=(BD().focal?BD().focal():null); if(!f)return; if(pos)f[s]=pos; else delete f[s]; live(); }); };
    } else if(type==='imglist'){
      wrap.innerHTML=lab+'<div class="bd-chips"></div><button class="bd-up">Upload / crop &amp; add…</button><div class="bd-dzhint">or drag &amp; drop an image here</div>';
      var chips=$('.bd-chips',wrap); item[key]=item[key]||[];
      function drawChips(){ chips.innerHTML=item[key].map(function(s){return '<span class="bd-chip"><img src="assets/'+extra+'/thumbs/'+s+'.webp" onerror="this.style.display=\'none\'">'+esc(s)+'<button data-rm="'+esc(s)+'">×</button></span>';}).join(''); chips.querySelectorAll('[data-rm]').forEach(function(b){ b.onclick=function(){ item[key]=item[key].filter(function(x){return x!==b.dataset.rm;}); drawChips(); live(); }; }); }
      drawChips();
      $('.bd-up',wrap).onclick=function(){ pickUpload(extra,function(s){ item[key].push(s); drawChips(); live(); }); };
      makeDropZone(wrap,function(){return extra;},function(s){ item[key].push(s); drawChips(); live(); });
    } else if(type==='storelist'){
      item[key]=Array.isArray(item[key])?item[key]:[];
      wrap.innerHTML=lab+'<div class="bd-stores"></div><button class="bd-up bd-addstore" type="button">+ Store</button>';
      var sbox=$('.bd-stores',wrap);
      function drawStores(){ sbox.innerHTML=item[key].map(function(s,si){return '<div class="bd-storerow"><input class="bd-snm" placeholder="Store name" value="'+esc(s.nm||'')+'"><input class="bd-surl" placeholder="https://…" value="'+esc(s.url||'')+'"><button class="bd-srm" type="button" title="Remove">×</button></div>';}).join('');
        sbox.querySelectorAll('.bd-storerow').forEach(function(row,si){ row.querySelector('.bd-snm').oninput=function(){item[key][si].nm=this.value;live();}; row.querySelector('.bd-surl').oninput=function(){item[key][si].url=this.value;live();}; row.querySelector('.bd-srm').onclick=function(){item[key].splice(si,1);drawStores();live();}; }); }
      drawStores();
      $('.bd-addstore',wrap).onclick=function(){ item[key].push({nm:'',url:''}); drawStores(); };
    }
    return wrap;
  }

  /* live update: debounced rerender so the page reflects panel edits in real time */
  var liveT=null;
  function live(){ markDirty(); clearTimeout(liveT); liveT=setTimeout(function(){ rerender(); reopenPanelKeepScroll(); },250); }
  var _panelScroll=0;
  function reopenPanelKeepScroll(){ /* panel survives rerender (it's outside content), nothing to do */ }
  function rerender(){ try{ BD().rerender(); }catch(e){} }

  /* ---- add buttons after structured grids ---- */
  function ensureAddAfter(gridId, coll, label, inside){
    var grid=document.getElementById(gridId); if(!grid) return;
    var id='bdAdd_'+gridId;
    if(document.getElementById(id)) return;
    var b=document.createElement('button'); b.className='bd-addcard'+(inside?' bd-addtile':''); b.id=id; b.setAttribute('data-bd-ui','1'); b.type='button';
    b.innerHTML='<span class="bd-plus">＋</span><span class="bd-addlbl">'+esc(label)+'</span>';
    b.onclick=function(e){ e.stopPropagation();
      var r=BD().roots(); r[coll].push(BLANK[coll]()); markDirty(); pushHist(); rerender();
      setTimeout(function(){ // open the new card's panel
        var sel={published:'.book',films:'.fcard',awards:'.awc',videos:'.vid',press:'.qcard',milestones:'.tl-item',appearances:'.ev-card',notes:'.note-card'}[coll];
        var cards=sel?document.querySelectorAll(sel):[]; if(cards.length) openCard(cards[cards.length-1]);
      },300);
    };
    if(inside){ grid.appendChild(b); }              // same-size dotted tile as the grid's last cell
    else { var anchor=grid.closest('.carousel')||grid; anchor.parentNode.insertBefore(b, anchor.nextSibling); }
  }

  /* ---- image collections: + add (before container) and × on each tile ---- */
  function ensureImgColl(containerId, coll, dir){
    var cont=document.getElementById(containerId); if(!cont) return;
    var anchor=cont.closest('.carousel')||cont;
    var id='bdImgAdd_'+containerId;
    if(!document.getElementById(id)){
      var b=document.createElement('button'); b.className='bd-addcard bd-imgadd'; b.id=id; b.setAttribute('data-bd-ui','1'); b.type='button';
      b.innerHTML='<span class="bd-plus">＋</span> Add photo';
      b.onclick=function(e){ e.stopPropagation(); pickUpload(dir,function(s){ var r=BD().roots(); r[coll].push(coll==='gallery'?{s:s,cap:{hi:'',en:''}}:s); markDirty(); pushHist(); rerender(); }); };
      makeDropZone(b,function(){return dir;},function(s){ var r=BD().roots(); r[coll].push(coll==='gallery'?{s:s,cap:{hi:'',en:''}}:s); markDirty(); pushHist(); rerender(); });
      anchor.parentNode.insertBefore(b, anchor);
    }
    // × delete on each tile (tiles are regenerated each render, so add fresh).
    // The gallery wall can render the same slug more than once; only decorate the
    // first occurrence of each slug so we don't stack duplicate × buttons.
    var seen={};
    cont.querySelectorAll('[data-ep-slug]').forEach(function(tile){
      var sl=tile.getAttribute('data-ep-slug');
      if(seen[sl]) return; seen[sl]=1;
      if($('.bd-tilebtn',tile)) return;
      var x=document.createElement('button'); x.className='bd-tilebtn'; x.type='button'; x.setAttribute('data-bd-ui','1'); x.title='Remove'; x.textContent='×';
      x.onclick=function(e){ e.stopPropagation(); e.preventDefault(); var s=tile.getAttribute('data-ep-slug'); if(confirm('Remove this photo from the draft?')){ var arr=BD().roots()[coll]; var i=arr.findIndex(function(o){return (typeof o==='string'?o:o.s)===s;}); if(i>=0) arr.splice(i,1); markDirty(); pushHist(); rerender(); } };
      tile.appendChild(x);
    });
  }

  /* ---- forthcoming ("In Production") is grouped, so add a per-group + tile ---- */
  function ensureForthAdd(){
    var grid=document.getElementById('forthGrid'); if(!grid) return;
    grid.querySelectorAll('.gt[data-ep-grp]').forEach(function(gt){
      var gi=+gt.getAttribute('data-ep-grp');
      var glabel=gt.closest('.glabel')||gt.parentNode;
      var car=glabel.nextElementSibling; while(car && !car.classList.contains('carousel')) car=car.nextElementSibling;
      if(!car) return;
      var track=car.querySelector('.ctrack')||car;
      if(track.querySelector('.bd-forthadd')) return;
      var b=document.createElement('button'); b.className='bd-addcard bd-forthadd'; b.type='button'; b.setAttribute('data-bd-ui','1');
      b.innerHTML='<span class="bd-plus">＋</span><span class="bd-addlbl">Add</span>';
      b.onclick=function(e){ e.stopPropagation();
        var r=BD().roots(); r.forthcoming[gi].items.push({cov:null,t:{hi:'',en:''},s:{hi:'',en:''}}); markDirty(); pushHist(); rerender();
        setTimeout(function(){ var c=document.querySelector('[data-forth="'+gi+'.'+(r.forthcoming[gi].items.length-1)+'"]'); if(c) openCard(c); },300);
      };
      track.appendChild(b);
    });
  }

  /* ---- expanded "view all" gallery / press modal: × delete on each tile ---- */
  function decorateModalGrid(){
    var grid=document.querySelector('#modalBox .gal-grid'); if(!grid) return;
    var slugOf=function(o){return (typeof o==='string'?o:o.s);};
    function updCount(){ var h=document.querySelector('#modalBox .rw-h'); if(h){ var c=grid.querySelectorAll('.gg-tile').length; h.textContent=h.textContent.replace(/\(\s*\d+\s*\)/,'('+c+')'); } }
    grid.querySelectorAll('.gg-tile').forEach(function(tile){
      if(tile.__bdMod) return; tile.__bdMod=true;
      var full=tile.getAttribute('data-full')||''; var m=full.match(/\/([^\/?]+)\.webp/); var slug=m?m[1]:null; if(!slug) return;
      var coll=/\/press\//.test(full)?'pressclips':'gallery';
      tile.style.position='relative'; tile.dataset.gslug=slug;
      // delete
      var x=document.createElement('button'); x.className='bd-tilebtn'; x.type='button'; x.setAttribute('data-bd-ui','1'); x.title='Remove'; x.textContent='×';
      x.onclick=function(e){ e.stopPropagation(); e.preventDefault();
        if(!confirm('Remove this photo from the draft?')) return;
        var arr=BD().roots()[coll]; var i=arr.findIndex(function(o){return slugOf(o)===slug;});
        if(i>=0) arr.splice(i,1); markDirty(); pushHist(); rerender();
        tile.remove(); updCount();
      };
      tile.appendChild(x);
      // drag-reorder (gallery / press) inside the modal
      tile.setAttribute('draggable','true');
      tile.addEventListener('dragstart',function(e){ GDRAG={slug:slug,coll:coll,tile:tile}; tile.classList.add('bd-dragging'); e.dataTransfer.effectAllowed='move'; try{e.dataTransfer.setData('text/plain','x');}catch(_){} });
      tile.addEventListener('dragend',function(){ tile.classList.remove('bd-dragging'); clearDropMarks(); GDRAG=null; });
      tile.addEventListener('dragover',function(e){ if(!GDRAG||GDRAG.coll!==coll||GDRAG.tile===tile)return; e.preventDefault(); clearDropMarks(); tile.classList.add('bd-drop'); });
      tile.addEventListener('drop',function(e){ if(!GDRAG||GDRAG.coll!==coll||GDRAG.tile===tile)return; e.preventDefault(); clearDropMarks();
        var arr=BD().roots()[coll];
        var from=arr.findIndex(function(o){return slugOf(o)===GDRAG.slug;}); var to=arr.findIndex(function(o){return slugOf(o)===slug;});
        if(from<0||to<0||from===to){ GDRAG=null; return; }
        var it=arr.splice(from,1)[0]; arr.splice(to,0,it);
        var by={}; grid.querySelectorAll('.gg-tile').forEach(function(t){ by[t.dataset.gslug]=t; });
        arr.forEach(function(o){ var t=by[slugOf(o)]; if(t) grid.appendChild(t); });   // reorder DOM to match
        markDirty(); pushHist(); rerender(); GDRAG=null;
      });
    });
  }

  /* ---- upload core (accepts a File OR a Blob produced by the cropper) ---- */
  function uploadBlob(blob, dir, defName, cb){
    var base=(defName||'image').toLowerCase().replace(/\.[^.]+$/,'').replace(/[^a-z0-9-]/g,'-')||'image';
    var slug=prompt('A short name for this image (lowercase English, hyphens) / slug:',base); if(slug===null) return;
    var fd=new FormData(); fd.append('file',blob,(slug||'image')+'.png'); fd.append('dir',dir); fd.append('slug',slug);
    setState('uploading…'); bdToast('Uploading photo…','saving');
    fetch(ADMIN+'?api=upload',{method:'POST',headers:{'X-CSRF-Token':CSRF},credentials:'same-origin',body:fd}).then(function(r){return r.json();})
      .then(function(j){ if(j&&j.ok){ setState('uploaded ✓','clean'); bdToast('Photo updated ✓','ok'); cb(j.slug); setTimeout(function(){ bustUploaded(j.slug); }, 400); } else { setState('upload failed','err'); bdToast('Upload failed','err'); } })
      .catch(function(){ setState('upload failed','err'); bdToast('Upload failed','err'); });
  }
  /* a file was chosen (picker or drag-drop) -> offer crop/resize -> upload */
  function handleImageFile(file, dir, cb){
    if(!file||!/^image\//.test(file.type||'')){ setState('not an image','err'); return; }
    openCropper(file, function(blob, name){ uploadBlob(blob, dir, name, cb); });
  }
  function pickUpload(dir, cb){
    var inp=document.createElement('input'); inp.type='file'; inp.accept='image/*';
    inp.onchange=function(){ if(inp.files[0]) handleImageFile(inp.files[0], dir, cb); };
    inp.click();
  }
  /* drop-an-image-file-here on any element (dirFn may be a string or a function) */
  function makeDropZone(el, dirFn, cb){
    if(!el||el.__bdDrop) return; el.__bdDrop=true;
    el.addEventListener('dragover',function(e){ if(!e.dataTransfer)return; if([].indexOf.call(e.dataTransfer.types||[],'Files')<0)return; e.preventDefault(); e.stopPropagation(); el.classList.add('bd-dzover'); });
    el.addEventListener('dragleave',function(){ el.classList.remove('bd-dzover'); });
    el.addEventListener('drop',function(e){ var f=e.dataTransfer&&e.dataTransfer.files&&e.dataTransfer.files[0]; if(!f)return; e.preventDefault(); e.stopPropagation(); el.classList.remove('bd-dzover'); handleImageFile(f,(typeof dirFn==='function'?dirFn():dirFn),cb); });
  }
  /* ---- crop / resize modal: drag the box to move, drag a corner to resize (mouse + touch) ---- */
  /* dismiss a studio overlay on Escape or backdrop click */
  function bdDismiss(ov, close){
    function key(e){ if(!document.body.contains(ov)){ document.removeEventListener('keydown',key,true); return; } if(e.key==='Escape'){ e.preventDefault(); e.stopPropagation(); close(); } }
    document.addEventListener('keydown',key,true);
    ov.addEventListener('click',function(e){ if(e.target===ov) close(); });
  }
  function openCropper(file, done){
    var url=URL.createObjectURL(file);
    var ov=document.createElement('div'); ov.className='bd-cropov'; ov.setAttribute('data-bd-ui','1');
    ov.innerHTML='<div class="bd-cropbox"><div class="bd-crophd">Crop / resize <span>drag the box to move, drag a corner to resize</span></div>'
      +'<div class="bd-cropstage"><img class="bd-cropimg" alt=""><div class="bd-cropsel"><i data-h="nw"></i><i data-h="ne"></i><i data-h="sw"></i><i data-h="se"></i></div></div>'
      +'<div class="bd-cropft"><button class="bd-up bd-cropfull" type="button">Use full image</button><span class="bd-cropspacer"></span><button class="bd-cropcancel" type="button">Cancel</button><button class="bd-up bd-cropok" type="button">Apply crop</button></div></div>';
    document.body.appendChild(ov);
    var img=$('.bd-cropimg',ov), sel=$('.bd-cropsel',ov);
    var disp={w:0,h:0}, box={x:0,y:0,w:0,h:0}, drag=null;
    function place(){ sel.style.left=box.x+'px'; sel.style.top=box.y+'px'; sel.style.width=box.w+'px'; sel.style.height=box.h+'px'; }
    function clamp(){ box.w=Math.max(24,Math.min(box.w,disp.w)); box.h=Math.max(24,Math.min(box.h,disp.h)); box.x=Math.max(0,Math.min(box.x,disp.w-box.w)); box.y=Math.max(0,Math.min(box.y,disp.h-box.h)); }
    img.onload=function(){ disp.w=img.clientWidth; disp.h=img.clientHeight; box.x=disp.w*0.08; box.y=disp.h*0.08; box.w=disp.w*0.84; box.h=disp.h*0.84; clamp(); place(); };
    img.src=url;
    sel.addEventListener('pointerdown',function(e){ var h=(e.target&&e.target.getAttribute)?e.target.getAttribute('data-h'):null; drag={h:h,sx:e.clientX,sy:e.clientY,ox:box.x,oy:box.y,ow:box.w,oh:box.h}; e.preventDefault(); e.stopPropagation(); });
    function onMove(e){ if(!drag)return; var dx=e.clientX-drag.sx, dy=e.clientY-drag.sy;
      if(!drag.h){ box.x=drag.ox+dx; box.y=drag.oy+dy; }
      else { if(drag.h.indexOf('w')>=0){ box.x=drag.ox+dx; box.w=drag.ow-dx; } if(drag.h.indexOf('e')>=0){ box.w=drag.ow+dx; } if(drag.h.indexOf('n')>=0){ box.y=drag.oy+dy; box.h=drag.oh-dy; } if(drag.h.indexOf('s')>=0){ box.h=drag.oh+dy; } }
      clamp(); place(); }
    function onUp(){ drag=null; }
    document.addEventListener('pointermove',onMove); document.addEventListener('pointerup',onUp);
    function cleanup(){ document.removeEventListener('pointermove',onMove); document.removeEventListener('pointerup',onUp); try{URL.revokeObjectURL(url);}catch(_){} ov.remove(); }
    bdDismiss(ov,cleanup);
    $('.bd-cropcancel',ov).onclick=cleanup;
    $('.bd-cropfull',ov).onclick=function(){ cleanup(); done(file,file.name); };
    $('.bd-cropok',ov).onclick=function(){
      var sx=img.naturalWidth/disp.w, sy=img.naturalHeight/disp.h;
      var cw=Math.max(1,Math.round(box.w*sx)), ch=Math.max(1,Math.round(box.h*sy));
      var cv=document.createElement('canvas'); cv.width=cw; cv.height=ch;
      cv.getContext('2d').drawImage(img, Math.round(box.x*sx),Math.round(box.y*sy),cw,ch, 0,0,cw,ch);
      cv.toBlob(function(b){ cleanup(); done(b||file,file.name); },'image/png');
    };
  }

  /* ---- focus-point picker: drag the dot to the subject that must stay in frame ---- */
  function openFocalPicker(slug, dir, cur, done){
    var ov=document.createElement('div'); ov.className='bd-cropov'; ov.setAttribute('data-bd-ui','1');
    ov.innerHTML='<div class="bd-cropbox"><div class="bd-crophd">Set focus point <span>drag the dot to the part that must stay visible in cropped slots</span></div>'
      +'<div class="bd-focstage"><img class="bd-focimg" alt=""><div class="bd-focdot"></div></div>'
      +'<div class="bd-cropft"><button class="bd-up bd-focreset" type="button">Reset to center</button><span class="bd-cropspacer"></span><button class="bd-cropcancel" type="button">Cancel</button><button class="bd-up bd-focok" type="button">Save focus</button></div></div>';
    document.body.appendChild(ov);
    var img=$('.bd-focimg',ov), dot=$('.bd-focdot',ov), stage=$('.bd-focstage',ov);
    function parse(s){ var m=(''+(s||'')).match(/([\d.]+)%\s+([\d.]+)%/); return m?{x:+m[1],y:+m[2]}:{x:50,y:50}; }
    var pos=parse(cur), dragging=false;
    function place(){ dot.style.left=pos.x+'%'; dot.style.top=pos.y+'%'; }
    img.onload=place; img.src='assets/'+dir+'/'+slug+'.webp'; place();
    function setFrom(e){ var r=img.getBoundingClientRect(); if(!r.width)return; pos.x=Math.max(0,Math.min(100,(e.clientX-r.left)/r.width*100)); pos.y=Math.max(0,Math.min(100,(e.clientY-r.top)/r.height*100)); place(); }
    stage.addEventListener('pointerdown',function(e){ dragging=true; setFrom(e); e.preventDefault(); });
    function mv(e){ if(dragging) setFrom(e); }
    function up(){ dragging=false; }
    document.addEventListener('pointermove',mv); document.addEventListener('pointerup',up);
    function cleanup(){ document.removeEventListener('pointermove',mv); document.removeEventListener('pointerup',up); ov.remove(); }
    bdDismiss(ov,cleanup);
    $('.bd-cropcancel',ov).onclick=cleanup;
    $('.bd-focreset',ov).onclick=function(){ cleanup(); done(null); };
    $('.bd-focok',ov).onclick=function(){ cleanup(); done(Math.round(pos.x)+'% '+Math.round(pos.y)+'%'); };
  }

  /* ---- replaceable static section images (hero / about / notes portraits) ---- */
  function decorateStaticImages(){
    ensureGrips();
    document.querySelectorAll('img[data-img-key]').forEach(function(im){
      if(im.__bdEimg) return; im.__bdEimg=true;
      im.classList.add('bd-editimg');
      im.setAttribute('title','Click to replace / focus · drag ⤡ corner to resize · drag ✛ to move');
      var dir=im.getAttribute('data-img-dir')||'photos';
      var key=im.getAttribute('data-img-key');
      makeDropZone(im,function(){return dir;},function(s){ var mp=(BD().images?BD().images():null); if(mp){ mp[key]=s; live(); } });
      im.addEventListener('pointerenter',function(){ setActiveEImg(im); });
    });
  }
  /* ---- in-place move (center ✛) + resize from any corner/edge (anchored to the opposite side) ---- */
  var EIMG=null, GMOVE=null, GHANDLES=[], HDIRS=['nw','n','ne','e','se','s','sw','w'];
  function ensureGrips(){
    if(GMOVE) return;
    GMOVE=document.createElement('div'); GMOVE.className='bd-imgrip bd-imgrip-move'; GMOVE.setAttribute('data-bd-ui','1'); GMOVE.title='Drag to move'; GMOVE.textContent='✛';
    document.body.appendChild(GMOVE); wireMove(GMOVE);
    HDIRS.forEach(function(d){ var h=document.createElement('div'); h.className='bd-imgrip bd-imgrip-size bd-h-'+d; h.setAttribute('data-bd-ui','1'); h.setAttribute('data-dir',d); h.title='Drag to resize'; document.body.appendChild(h); wireResize(h,d); GHANDLES.push(h); });
    window.addEventListener('scroll',positionGrips,true); window.addEventListener('resize',positionGrips);
  }
  function setActiveEImg(im){ EIMG=im; positionGrips(); }
  function positionGrips(){
    if(!GMOVE) return;
    if(!EIMG){ GMOVE.style.display='none'; GHANDLES.forEach(function(h){h.style.display='none';}); return; }
    var r=EIMG.getBoundingClientRect();
    var off=r.width<2||r.bottom<0||r.top>window.innerHeight;
    var show=off?'none':'flex'; GMOVE.style.display=show; GHANDLES.forEach(function(h){h.style.display=show;}); if(off) return;
    var cx=r.left+r.width/2, cy=r.top+r.height/2;
    GMOVE.style.left=cx+'px'; GMOVE.style.top=cy+'px';
    var pos={nw:[r.left,r.top],n:[cx,r.top],ne:[r.right,r.top],e:[r.right,cy],se:[r.right,r.bottom],s:[cx,r.bottom],sw:[r.left,r.bottom],w:[r.left,cy]};
    GHANDLES.forEach(function(h){ var p=pos[h.getAttribute('data-dir')]; h.style.left=p[0]+'px'; h.style.top=p[1]+'px'; });
  }
  function wireMove(grip){
    grip.addEventListener('pointerdown',function(e){
      if(!EIMG) return; e.preventDefault(); e.stopPropagation();
      var key=EIMG.getAttribute('data-img-key'); var box=(BD().imgbox?BD().imgbox():null); if(!box) return; var cur=box[key]||{};
      var ow=EIMG.offsetWidth||1, oh=EIMG.offsetHeight||1, sx=e.clientX, sy=e.clientY, bx=cur.x||0, by=cur.y||0;
      function mv(ev){ cur.x=Math.round((bx+(ev.clientX-sx)/ow*100)*10)/10; cur.y=Math.round((by+(ev.clientY-sy)/oh*100)*10)/10; EIMG.style.transform='translate('+cur.x+'%,'+cur.y+'%)'; positionGrips(); }
      function up(){ document.removeEventListener('pointermove',mv); document.removeEventListener('pointerup',up); box[key]=cur; markDirty(); pushHist(); }
      document.addEventListener('pointermove',mv); document.addEventListener('pointerup',up);
    });
  }
  function wireResize(grip,dir){
    grip.addEventListener('pointerdown',function(e){
      if(!EIMG) return; e.preventDefault(); e.stopPropagation();
      var key=EIMG.getAttribute('data-img-key'); var box=(BD().imgbox?BD().imgbox():null); if(!box) return; var cur=box[key]||{};
      var r0=EIMG.getBoundingClientRect(); var cw=(EIMG.parentNode&&EIMG.parentNode.getBoundingClientRect().width)||r0.width||1;
      var aspect=(r0.height/r0.width)||1.25;
      var natLeft=r0.left-(cur.x||0)/100*r0.width, natTop=r0.top-(cur.y||0)/100*r0.height;
      var aL=r0.left, aR=r0.right, aT=r0.top, aB=r0.bottom, cX=r0.left+r0.width/2, cY=r0.top+r0.height/2;
      var hasE=dir.indexOf('e')>=0, hasW=dir.indexOf('w')>=0, hasN=dir.indexOf('n')>=0, hasS=dir.indexOf('s')>=0;
      function mv(ev){
        var newW; if(hasE) newW=ev.clientX-aL; else if(hasW) newW=aR-ev.clientX; else { var nh=hasS?(ev.clientY-aT):(aB-ev.clientY); newW=nh/aspect; }
        newW=Math.max(40,Math.min(cw*3,newW)); var newH=newW*aspect;
        var left=hasW?(aR-newW):hasE?aL:(cX-newW/2);
        var top=hasN?(aB-newH):hasS?aT:(cY-newH/2);
        cur.w=Math.round(newW/cw*1000)/10; cur.x=Math.round((left-natLeft)/newW*1000)/10; cur.y=Math.round((top-natTop)/newH*1000)/10;
        EIMG.style.width=cur.w+'%'; EIMG.style.maxWidth='none'; EIMG.style.transform='translate('+cur.x+'%,'+cur.y+'%)'; positionGrips();
      }
      function up(){ document.removeEventListener('pointermove',mv); document.removeEventListener('pointerup',up); box[key]=cur; markDirty(); pushHist(); }
      document.addEventListener('pointermove',mv); document.addEventListener('pointerup',up);
    });
  }
  /* ---- unified photo lightbox: name + all controls, for section images AND gallery/collection photos ---- */
  function openPhotoStudio(kind, ctx){
    var COLLDIR={gallery:'events',ceremony:'awards',pressclips:'press'};
    function slugOf(o){ return (typeof o==='string'?o:o.s); }
    var slug, dir, arr=null, idx=-1, item=null;
    if(kind==='section'){ dir=ctx.dir; var mp0=(BD().images?BD().images():null); var m=(ctx.img.getAttribute('src')||'').match(/([^/?#]+)\.webp/); slug=(mp0&&mp0[ctx.key])||(m&&m[1])||''; }
    else { dir=COLLDIR[ctx.coll]||'events'; slug=ctx.slug; arr=(BD().roots()[ctx.coll])||[]; for(var i=0;i<arr.length;i++){ if(slugOf(arr[i])===slug){ idx=i; item=arr[i]; break; } } }
    // Focus (object-position) only does something for object-fit:cover slots; portraits aren't, so hide it there
    var allowFocus=(kind!=='section')||(function(){try{return getComputedStyle(ctx.img).objectFit==='cover';}catch(e){return false;}})();
    var ov=document.createElement('div'); ov.className='bd-cropov'; ov.setAttribute('data-bd-ui','1');
    var mid=(kind==='coll')
      ? '<div class="bd-ps-cap"><label>Caption / name (shown under the photo)</label><div class="bd-row2"><input class="bd-pscaphi" placeholder="हिंदी नाम"><input class="bd-pscapen" placeholder="English name"></div></div>'
      : '<div class="bd-ps-name">File name: <b class="bd-psnm">'+esc(slug||'(none)')+'</b></div>';
    ov.innerHTML='<div class="bd-cropbox bd-psbox"><div class="bd-crophd">Photo <span class="bd-pshd">'+esc(slug||'')+'</span></div>'
      +'<div class="bd-immwrap"><img class="bd-immprev" alt=""></div>'+mid
      +'<div class="bd-cropft"><button class="bd-up bd-psreplace" type="button">Upload / crop</button>'+(allowFocus?'<button class="bd-up bd-psfocus" type="button">◎ Focus</button>':'')
      +(kind==='section'?'<button class="bd-cropcancel bd-psreset" type="button">Reset size/pos</button>':'<button class="bd-cropcancel bd-psdel" type="button">Delete photo</button>')
      +'<span class="bd-cropspacer"></span><button class="bd-cropcancel bd-psclose" type="button">Close</button></div></div>';
    document.body.appendChild(ov);
    var prev=$('.bd-immprev',ov); prev.src='assets/'+dir+'/'+slug+'.webp';
    function cleanup(){ ov.remove(); }
    bdDismiss(ov,cleanup);
    function setSlug(ns){ slug=ns; prev.src='assets/'+dir+'/'+ns+'.webp'; var hd=$('.bd-pshd',ov); if(hd)hd.textContent=ns; var nm=$('.bd-psnm',ov); if(nm)nm.textContent=ns; }
    function doReplace(ns){ var old=slug; if(old&&old!==ns){ var of=(BD().focal?BD().focal():null); if(of) delete of[old]; } if(kind==='section'){ var mp=(BD().images?BD().images():null); if(mp) mp[ctx.key]=ns; } else if(idx>=0){ if(typeof arr[idx]==='string') arr[idx]=ns; else arr[idx].s=ns; } setSlug(ns); live(); }
    makeDropZone($('.bd-immwrap',ov),function(){return dir;},doReplace);
    if(kind==='coll'){
      var capObj=(item&&typeof item==='object'&&item.cap)?item.cap:{hi:'',en:''};
      $('.bd-pscaphi',ov).value=capObj.hi||''; $('.bd-pscapen',ov).value=capObj.en||'';
      var commitCap=function(){ if(idx<0)return; var o=arr[idx]; if(typeof o==='string'){ o={s:o,cap:{hi:'',en:''}}; arr[idx]=o; } o.cap={hi:$('.bd-pscaphi',ov).value,en:$('.bd-pscapen',ov).value}; live(); };
      $('.bd-pscaphi',ov).oninput=commitCap; $('.bd-pscapen',ov).oninput=commitCap;
    }
    $('.bd-psreplace',ov).onclick=function(){ pickUpload(dir,doReplace); };
    var _psf=$('.bd-psfocus',ov); if(_psf) _psf.onclick=function(){ var fm=(BD().focal?BD().focal():null); var cur=(fm&&fm[slug])||'50% 50%'; openFocalPicker(slug,dir,cur,function(pos){ var f=(BD().focal?BD().focal():null); if(!f)return; if(pos)f[slug]=pos; else delete f[slug]; live(); }); };
    if(kind==='section'){ $('.bd-psreset',ov).onclick=function(){ var bx=(BD().imgbox?BD().imgbox():null); if(bx) delete bx[ctx.key]; var fm=(BD().focal?BD().focal():null); if(fm&&slug) delete fm[slug]; cleanup(); live(); }; }
    else { $('.bd-psdel',ov).onclick=function(){ if(idx<0){cleanup();return;} if(!confirm('Remove this photo from the draft?'))return; arr.splice(idx,1); cleanup(); markDirty(); pushHist(); rerender(); bdToast('Photo removed ✓','ok'); }; }
    $('.bd-psclose',ov).onclick=cleanup;
  }

  /* ---- toolbar ---- */
  var PALETTES=['oxblood','terracotta','plum','indigo','royal','teal','forest','charcoal'];
  function injectToolbar(){
    var bar=document.createElement('div'); bar.id='bdBar'; bar.setAttribute('data-bd-ui','1');
    var curPal=document.documentElement.getAttribute('data-palette')||'terracotta';
    bar.innerHTML=
      '<span class="bd-badge">✎ Studio</span>'+
      '<span id="bdSaveState" class="bd-state bd-clean">saved ✓</span>'+
      '<span class="bd-grow"></span>'+
      '<label class="bd-ctl">Lang <button id="bdLang" class="bd-btn ghost"></button></label>'+
      '<label class="bd-ctl">Theme <button id="bdTheme" class="bd-btn ghost"></button></label>'+
      '<label class="bd-ctl">Palette <select id="bdPal" class="bd-sel">'+PALETTES.map(function(p){return '<option value="'+p+'"'+(p===curPal?' selected':'')+'>'+p+'</option>';}).join('')+'</select></label>'+
      '<button id="bdUndo" class="bd-btn ghost bd-icon" title="Undo (Ctrl+Z)" disabled>&#8634;</button>'+
      '<button id="bdRedo" class="bd-btn ghost bd-icon" title="Redo (Ctrl+Shift+Z)" disabled>&#8635;</button>'+
      '<button id="bdLayout" class="bd-btn ghost">Sections</button>'+
      '<button id="bdSeo" class="bd-btn ghost">SEO</button>'+
      '<button id="bdMedia" class="bd-btn ghost">Media</button>'+
      '<button id="bdPreview" class="bd-btn ghost">Preview</button>'+
      '<button id="bdHist" class="bd-btn ghost" title="Version history — restore an earlier version">History</button>'+
      '<button id="bdBackup" class="bd-btn ghost" title="Download a backup of all content">Backup</button>'+
      '<button id="bdSave" class="bd-btn">Save draft</button>'+
      '<button id="bdPub" class="bd-btn solid">Publish</button>'+
      '<a id="bdMenu" class="bd-btn ghost" href="admin/" title="Switch to the form / menu editor">&#9776; Menu editor</a>'+
      '<a id="bdExit" class="bd-btn ghost" href="index.html">Exit</a>';
    document.body.appendChild(bar); document.body.classList.add('bd-studio');
    syncLangBtn(); syncThemeBtn();
    $('#bdLang').onclick=function(){ if(window.setLang){ window.setLang(lang()==='hi'?'en':'hi'); } setTimeout(syncLangBtn,40); };
    $('#bdTheme').onclick=function(){ var t=document.documentElement.getAttribute('data-theme')==='dark'?'light':'dark'; if(window.setTheme){window.setTheme(t);} else {document.documentElement.setAttribute('data-theme',t);} syncThemeBtn(); };
    $('#bdPal').onchange=function(){ var p=this.value; document.documentElement.setAttribute('data-palette',p); try{localStorage.setItem('bd-palette',p);}catch(e){} markDirty(); pushHist(); };
    $('#bdSave').onclick=saveDraft; $('#bdPub').onclick=publish;
    $('#bdHist').onclick=openHistory; $('#bdBackup').onclick=exportContent;
    $('#bdMedia').onclick=openMedia; $('#bdPreview').onclick=openPreview;
    $('#bdUndo').onclick=undo; $('#bdRedo').onclick=redo; updateUndoBtns();
    $('#bdLayout').onclick=openLayoutPanel; $('#bdSeo').onclick=openSeoPanel;
    $('#bdExit').onclick=function(e){ if(dirty && !confirm('You have unsaved changes. Leave the editor anyway?')){ e.preventDefault(); } };
    $('#bdMenu').onclick=function(e){ e.preventDefault(); var go=function(){ location.href='admin/'; }; if(dirty){ setState('saving…'); saveDraft().then(go); } else { go(); } };
  }
  function syncLangBtn(){ var b=$('#bdLang'); if(b) b.textContent = lang()==='hi'?'editing हिंदी':'editing English'; }
  function syncThemeBtn(){ var b=$('#bdTheme'); if(b) b.textContent = document.documentElement.getAttribute('data-theme')==='dark'?'night':'day'; }

  /* ---- edit history: undo / redo (snapshots of the full content) ---- */
  var HIST=[], HIDX=-1, HMAX=60, RESTORING=false, histT=null;
  function snap(){ try{ return JSON.stringify(BD().build()); }catch(e){ return null; } }
  function histBaseline(){ var s=snap(); if(s==null) return; HIST=[s]; HIDX=0; updateUndoBtns(); }
  function pushHist(){ if(RESTORING) return; var s=snap(); if(s==null||s===HIST[HIDX]) return; HIST=HIST.slice(0,HIDX+1); HIST.push(s); if(HIST.length>HMAX) HIST.shift(); HIDX=HIST.length-1; updateUndoBtns(); }
  function scheduleHist(){ if(RESTORING) return; clearTimeout(histT); histT=setTimeout(function(){ histT=null; pushHist(); },450); }
  function applyHist(){ RESTORING=true; try{ BD().load(JSON.parse(HIST[HIDX])); }catch(e){} RESTORING=false; syncToolbarFromState(); setState('● unsaved','dirty'); dirty=true; updateUndoBtns(); }
  // After an undo/redo restores DOM/state, resync toolbar controls that can desync.
  function syncToolbarFromState(){ var pal=document.documentElement.getAttribute('data-palette'); var ps=$('#bdPal'); if(ps&&pal&&ps.value!==pal) ps.value=pal; syncLangBtn(); syncThemeBtn(); }
  function undo(){ if(histT){ clearTimeout(histT); histT=null; pushHist(); } if(HIDX>0){ HIDX--; applyHist(); } }
  function redo(){ if(HIDX<HIST.length-1){ HIDX++; applyHist(); } }
  function updateUndoBtns(){ var u=$('#bdUndo'), r=$('#bdRedo'); if(u) u.disabled=!(HIDX>0); if(r) r.disabled=!(HIDX<HIST.length-1); }

  function markDirty(){ setState('● unsaved','dirty'); dirty=true; scheduleHist(); scheduleAutosave(); }
  /* autosave: debounced background save of the draft so edits are never lost */
  var autosaveT=null;
  function scheduleAutosave(){ clearTimeout(autosaveT); autosaveT=setTimeout(function(){ if(dirty) saveDraft(); }, 2500); }
  function setState(t,cls){ var s=$('#bdSaveState'); if(s){ s.textContent=t; s.className='bd-state'+(cls?' bd-'+cls:''); } if(cls==='clean') dirty=false; }
  /* ---- live feedback: toast notification + glow pulse + force-refresh a just-changed image ---- */
  var _toastEl=null, _toastT=null;
  function bdToast(msg, kind){
    if(!_toastEl){ _toastEl=document.createElement('div'); _toastEl.id='bdToast'; _toastEl.setAttribute('data-bd-ui','1'); document.body.appendChild(_toastEl); }
    _toastEl.className='bd-toast bd-toast-'+(kind||'ok')+' show'; _toastEl.textContent=msg;
    try{ if(navigator.vibrate && kind!=='saving') navigator.vibrate(kind==='err'?[8,40,8]:12); }catch(e){}
    clearTimeout(_toastT); if(kind!=='saving') _toastT=setTimeout(function(){ if(_toastEl) _toastEl.classList.remove('show'); }, 2200);
  }
  function bdGlow(el){ if(!el) return; el.classList.remove('bd-glow'); void el.offsetWidth; el.classList.add('bd-glow'); setTimeout(function(){ if(el) el.classList.remove('bd-glow'); }, 950); }
  function bustUploaded(slug){ if(!slug) return; try{ document.querySelectorAll('img').forEach(function(im){ var s=im.getAttribute('src')||''; if(s.indexOf('/'+slug+'.webp')<0) return; var clean=s.replace(/[?&]r=\d+/g,''); im.setAttribute('src', clean+(clean.indexOf('?')>=0?'&':'?')+'r='+Date.now()); bdGlow(im); }); }catch(e){} }

  /* ---- save / publish (full content via the app bridge) ---- */
  function payload(){ try{ return BD().build(); }catch(e){ return null; } }
  function setBusy(b){ var s=$('#bdSave'),p=$('#bdPub'); if(s)s.disabled=b; if(p)p.disabled=b; }
  function saveDraft(){
    var d=payload(); if(!d){ setState('save failed','err'); return Promise.resolve(); }
    setState('saving…'); setBusy(true);
    return fetch(ADMIN+'?api=save',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':CSRF},credentials:'same-origin',body:JSON.stringify(d)})
      .then(function(r){return r.json();}).then(function(j){ var ok=j&&j.ok; setState(ok?'draft saved ✓':'save failed', ok?'clean':'err'); if(ok){ saveVersion('saved'); bdGlow($('#bdSaveState')); bdToast('Saved ✓','ok'); } else { bdToast('Save failed','err'); } })
      .catch(function(){ setState('save failed','err'); bdToast('Save failed','err'); })
      .then(function(){ setBusy(false); });
  }
  function publish(){
    if(!confirm('Publish the current draft to the LIVE site? Visitors will see these changes.')) return;
    var d=payload(); if(!d){ setState('save failed','err'); return; }
    setBusy(true); setState('saving…');
    fetch(ADMIN+'?api=save',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':CSRF},credentials:'same-origin',body:JSON.stringify(d)})
      .then(function(r){return r.json();}).then(function(j){
        if(!(j&&j.ok)){ setState('save failed','err'); setBusy(false); return; }
        setState('publishing…');
        return fetch(ADMIN+'?api=publish',{method:'POST',headers:{'X-CSRF-Token':CSRF},credentials:'same-origin'}).then(function(r){return r.json();})
          .then(function(j2){ var ok2=j2&&j2.ok; setState(ok2?'published ✓ (live)':'publish failed', ok2?'clean':'err'); if(ok2){ saveVersion('published',true); bdToast('Published — your site is live ✓','ok'); } else { bdToast('Publish failed','err'); } setBusy(false); });
      }).catch(function(){ setState('publish failed','err'); setBusy(false); });
  }

  /* ---- version history (per-browser snapshots) + content backup ---- */
  var HVKEY='bd-versions', HVMAX=12, lastVerT=0;
  function saveVersion(label, force){
    try{ var now=Date.now(); if(!force && now-lastVerT<90000) return; var d=BD().build(); if(!d) return;
      var arr=JSON.parse(localStorage.getItem(HVKEY)||'[]'); arr.unshift({t:now,label:label||'edit',data:d}); arr=arr.slice(0,HVMAX);
      localStorage.setItem(HVKEY,JSON.stringify(arr)); lastVerT=now;
    }catch(e){}
  }
  function openHistory(){
    var arr=[]; try{arr=JSON.parse(localStorage.getItem(HVKEY)||'[]');}catch(e){}
    var ov=document.createElement('div'); ov.className='bd-cropov'; ov.setAttribute('data-bd-ui','1');
    var rows=arr.length?arr.map(function(s,i){var d=new Date(s.t);return '<div class="bd-vrow"><span class="bd-vmeta"><b>'+esc(s.label)+'</b><span class="bd-vtime">'+esc(d.toLocaleString())+'</span></span><button class="bd-up bd-vrestore" type="button" data-i="'+i+'">Restore</button></div>';}).join(''):'<div class="bd-vempty">No saved versions yet. A version is kept each time you Save or Publish (stored in this browser).</div>';
    ov.innerHTML='<div class="bd-cropbox"><div class="bd-crophd">Version history <span>restore an earlier version of all content</span></div><div class="bd-vlist">'+rows+'</div><div class="bd-cropft"><span class="bd-cropspacer"></span><button class="bd-cropcancel bd-vclose" type="button">Close</button></div></div>';
    document.body.appendChild(ov); function close(){ ov.remove(); } bdDismiss(ov,close); $('.bd-vclose',ov).onclick=close;
    ov.querySelectorAll('.bd-vrestore').forEach(function(b){ b.onclick=function(){ var s=arr[+b.getAttribute('data-i')]; if(!s)return; if(!confirm('Restore this version? Your current content will be replaced (Undo still works).'))return; pushHist(); try{ BD().load(s.data); }catch(e){} markDirty(); rerender(); close(); bdToast('Version restored ✓','ok'); }; });
  }
  function exportContent(){
    try{ var d=BD().build(); var blob=new Blob([JSON.stringify(d,null,1)],{type:'application/json'});
      var a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='content-'+new Date().toISOString().slice(0,10)+'.json'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function(){try{URL.revokeObjectURL(a.href);}catch(_){}} ,2000);
      var was=dirty; setState('backup downloaded ✓'); bdToast('Backup downloaded ✓','ok'); setTimeout(function(){ if(was&&dirty) setState('● unsaved','dirty'); },1800);
    }catch(e){ setState('backup failed','err'); }
  }

  /* ---- media library: browse every image on the page, grouped by folder ---- */
  function openMedia(){
    var map={};
    document.querySelectorAll('img').forEach(function(im){ var s=im.getAttribute('src')||im.getAttribute('data-src')||''; var m=s.match(/assets\/([^/?#]+)\/(?:thumbs\/)?([^/?#]+)\.webp/); if(!m)return; var dir=m[1]; if(dir==='thumbs')return; (map[dir]=map[dir]||{}); map[dir][m[2]]=(map[dir][m[2]]||0)+1; });
    var dirs=Object.keys(map).sort(); var total=dirs.reduce(function(n,d){return n+Object.keys(map[d]).length;},0);
    var body=dirs.map(function(dir){ var slugs=Object.keys(map[dir]).sort(); return '<div class="bd-medgrp"><div class="bd-medh">'+esc(dir)+' <span>('+slugs.length+')</span></div><div class="bd-medgrid">'+slugs.map(function(sl){return '<figure class="bd-medtile" data-slug="'+esc(sl)+'"><img loading="lazy" src="assets/'+esc(dir)+'/thumbs/'+esc(sl)+'.webp" onerror="this.style.opacity=0.2"><figcaption>'+esc(sl)+'</figcaption></figure>';}).join('')+'</div></div>';}).join('');
    var ov=document.createElement('div'); ov.className='bd-cropov'; ov.setAttribute('data-bd-ui','1');
    ov.innerHTML='<div class="bd-cropbox bd-medbox"><div class="bd-crophd">Media library <span>'+total+' images on this page — click one to copy its name</span></div><div class="bd-medwrap">'+(total?body:'<div class="bd-vempty">No images found on this page.</div>')+'</div><div class="bd-cropft"><span class="bd-cropspacer"></span><button class="bd-cropcancel bd-medclose" type="button">Close</button></div></div>';
    document.body.appendChild(ov);
    function close(){ ov.remove(); } bdDismiss(ov,close); $('.bd-medclose',ov).onclick=close;
    ov.querySelectorAll('.bd-medtile').forEach(function(t){ t.onclick=function(){ var slug=t.getAttribute('data-slug'); try{ if(navigator.clipboard) navigator.clipboard.writeText(slug); }catch(e){} var cap=t.querySelector('figcaption'); var o=cap.textContent; cap.textContent='copied ✓'; setTimeout(function(){cap.textContent=o;},1000); }; });
  }
  /* ---- responsive preview: the saved draft in a device-sized iframe ---- */
  function openPreview(){
    var ov=document.createElement('div'); ov.className='bd-cropov bd-prevov'; ov.setAttribute('data-bd-ui','1');
    ov.innerHTML='<div class="bd-cropbox bd-prevbox"><div class="bd-crophd">Preview <span class="bd-prevsub">saved draft, at each screen size</span>'
      +'<span class="bd-prevdev"><button type="button" data-w="390" class="bd-up on">Mobile</button><button type="button" data-w="820" class="bd-up">Tablet</button><button type="button" data-w="0" class="bd-up">Desktop</button></span>'
      +'<button class="bd-cropcancel bd-prevclose" type="button">Close</button></div>'
      +'<div class="bd-prevstage"><iframe class="bd-previframe" title="Preview"></iframe></div></div>';
    document.body.appendChild(ov);
    var frame=$('.bd-previframe',ov);
    function setW(w){ frame.style.width=w?(w+'px'):'100%'; }
    function load(){ frame.src='index.html?draft=1&_p='+Date.now(); }
    if(dirty){ setState('saving…'); saveDraft().then(load); } else { load(); }
    setW(390);
    ov.querySelectorAll('.bd-prevdev button').forEach(function(b){ b.onclick=function(){ setW(+b.getAttribute('data-w')); ov.querySelectorAll('.bd-prevdev button').forEach(function(x){x.classList.remove('on');}); b.classList.add('on'); }; });
    function close(){ ov.remove(); } bdDismiss(ov,close); $('.bd-prevclose',ov).onclick=close;
  }

  function esc(s){return (s==null?'':String(s)).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}

  /* ===== Stage 3: drag-to-reorder items ===== */
  var DRAG=[
   {grid:'booksGrid', sel:'.book',  coll:'published', idx:function(c){return +c.dataset.book;}},
   {grid:'filmsGrid', sel:'.fcard', coll:'films',     idx:function(c){return +c.dataset.film;}},
   {grid:'awardsGrid',sel:'.awc',   coll:'awards',    idx:function(c){return +c.dataset.award;}},
   {grid:'videosCar', sel:'.vid',   coll:'videos',    idx:function(c){return +c.dataset.video;}},
   {grid:'ceremonyGal',sel:'.ctile',coll:'ceremony',  idx:function(c){return BD().roots().ceremony.indexOf(c.getAttribute('data-ep-slug'));}},
   {grid:'pressCar',  sel:'.ctile', coll:'pressclips',idx:function(c){return BD().roots().pressclips.indexOf(c.getAttribute('data-ep-slug'));}},
   {grid:'timelineWrap',sel:'.tl-item',coll:'milestones',idx:function(c){return +c.dataset.mile;}},
   {grid:'appearancesGrid',sel:'.ev-card',coll:'appearances',idx:function(c){return +c.dataset.appear;}},
   {grid:'notesGrid', sel:'.note-card',coll:'notes',  idx:function(c){return +c.dataset.note;}}
  ];
  var DRAGST=null, FDRAG=null, GDRAG=null;
  function clearDropMarks(){ document.querySelectorAll('.bd-drop').forEach(function(e){e.classList.remove('bd-drop');}); }
  function moveItem(coll,from,to){ if(from==null||to==null||from===to||from<0||to<0)return; var arr=BD().roots()[coll]; if(from>=arr.length||to>=arr.length)return; var it=arr.splice(from,1)[0]; arr.splice(to,0,it); markDirty(); pushHist(); rerender(); }
  function wireDrag(){
    DRAG.forEach(function(d){
      var cont=document.getElementById(d.grid); if(!cont) return;
      cont.querySelectorAll(d.sel).forEach(function(card){
        if(card.__bdDrag) return; card.__bdDrag=true; card.setAttribute('draggable','true');
        card.addEventListener('dragstart',function(e){ DRAGST={grid:d.grid,coll:d.coll,card:card,idx:d.idx}; card.classList.add('bd-dragging'); e.dataTransfer.effectAllowed='move'; try{e.dataTransfer.setData('text/plain','x');}catch(_){} });
        card.addEventListener('dragend',function(){ card.classList.remove('bd-dragging'); clearDropMarks(); DRAGST=null; });
        card.addEventListener('dragover',function(e){ if(!DRAGST||DRAGST.grid!==d.grid)return; e.preventDefault(); clearDropMarks(); card.classList.add('bd-drop'); });
        // resolve the dragged item's index at DROP time (not dragstart): an interleaved
        // rerender can shift indices, so a frozen from-index could move the wrong item.
        card.addEventListener('drop',function(e){ if(!DRAGST||DRAGST.grid!==d.grid)return; e.preventDefault(); var from=DRAGST.idx(DRAGST.card); moveItem(d.coll,from,d.idx(card)); });
      });
    });
    // forthcoming items reorder within their group
    document.querySelectorAll('[data-forth]').forEach(function(card){
      if(card.__bdDrag) return; card.__bdDrag=true; card.setAttribute('draggable','true');
      card.addEventListener('dragstart',function(e){ var p=card.dataset.forth.split('.'); FDRAG={gi:+p[0],card:card}; card.classList.add('bd-dragging'); e.dataTransfer.effectAllowed='move'; try{e.dataTransfer.setData('text/plain','x');}catch(_){} });
      card.addEventListener('dragend',function(){ card.classList.remove('bd-dragging'); clearDropMarks(); FDRAG=null; });
      card.addEventListener('dragover',function(e){ if(!FDRAG)return; var p=card.dataset.forth.split('.'); if(+p[0]!==FDRAG.gi)return; e.preventDefault(); clearDropMarks(); card.classList.add('bd-drop'); });
      // re-read the dragged card's index at drop time so an interleaved rerender can't move the wrong item
      card.addEventListener('drop',function(e){ if(!FDRAG)return; var p=card.dataset.forth.split('.'); if(+p[0]!==FDRAG.gi)return; e.preventDefault(); var fp=FDRAG.card.dataset.forth.split('.'); var from=+fp[1]; var items=BD().roots().forthcoming[FDRAG.gi].items; if(from<0||from>=items.length)return; var it=items.splice(from,1)[0]; items.splice(+p[1],0,it); markDirty(); pushHist(); rerender(); });
    });
  }

  /* ===== Stage 4: sections (reorder + show/hide) ===== */
  var SEC_LABEL={about:'About',books:'Books',forthcoming:'Upcoming',films:'Films',awards:'Awards',timeline:'Journey',appearances:'Events',press:'Media',notes:'Notes',gallery:'Gallery',contact:'Contact'};
  function currentSectionOrder(){ var main=document.getElementById('main'); var ids=(BD().sections?BD().sections():Object.keys(SEC_LABEL)); ids=ids.filter(function(id){var e=document.getElementById(id);return e&&e.parentNode===main;}); ids.sort(function(a,b){return (document.getElementById(a).compareDocumentPosition(document.getElementById(b))&Node.DOCUMENT_POSITION_FOLLOWING)?-1:1;}); return ids; }
  function applyOrderFromList(list){ var main=document.getElementById('main'); list.querySelectorAll('[data-sid]').forEach(function(row){ var el=document.getElementById(row.dataset.sid); if(el) main.appendChild(el); }); markDirty(); pushHist(); }
  var secDrag=null;
  function openLayoutPanel(){
    closePanel();
    var p=document.createElement('div'); p.className='bd-panel'; p.setAttribute('data-bd-ui','1');
    p.innerHTML='<div class="bd-ph"><b>Sections, order &amp; visibility</b><button class="bd-pclose">Done ✓</button></div><div class="bd-pbody"><div class="bd-seclist"></div><p class="bd-hint">Drag ⠿ to reorder. Toggle the eye to show / hide a section on the live site.</p></div>';
    document.body.appendChild(p); panelEl=p;
    var list=$('.bd-seclist',p);
    currentSectionOrder().forEach(function(id){
      var hidden=document.getElementById(id).getAttribute('data-bd-hidden')==='1';
      var row=document.createElement('div'); row.className='bd-secrow'; row.setAttribute('data-sid',id); row.setAttribute('draggable','true');
      row.innerHTML='<span class="bd-grip">⠿</span><span class="bd-secname">'+esc(SEC_LABEL[id]||id)+'</span><button class="bd-eye'+(hidden?' off':'')+'" title="Show / hide">'+(hidden?'🚫':'👁')+'</button>';
      list.appendChild(row);
      row.querySelector('.bd-eye').onclick=function(){ var el=document.getElementById(id); var nowHidden=el.getAttribute('data-bd-hidden')==='1'; if(nowHidden){el.removeAttribute('data-bd-hidden'); this.classList.remove('off'); this.textContent='👁';} else {el.setAttribute('data-bd-hidden','1'); this.classList.add('off'); this.textContent='🚫';} markDirty(); pushHist(); };
      row.addEventListener('dragstart',function(e){ secDrag=row; row.classList.add('bd-dragging'); e.dataTransfer.effectAllowed='move'; try{e.dataTransfer.setData('text/plain','x');}catch(_){} });
      row.addEventListener('dragend',function(){ row.classList.remove('bd-dragging'); });
      row.addEventListener('dragover',function(e){ if(!secDrag||secDrag===row)return; e.preventDefault(); var rect=row.getBoundingClientRect(); var after=(e.clientY-rect.top)/rect.height>0.5; list.insertBefore(secDrag, after?row.nextSibling:row); });
      row.addEventListener('drop',function(e){ e.preventDefault(); applyOrderFromList(list); });
    });
    $('.bd-pclose',p).onclick=closePanel;
  }

  /* inline per-section controls on the page: reorder (↑/↓) + show/hide */
  function ensureSectionCtls(){
    var main=document.getElementById('main'); if(!main) return;
    currentSectionOrder().forEach(function(id){
      var sec=document.getElementById(id); if(!sec) return;
      if(sec.querySelector(':scope > .bd-secctl')) return;
      sec.classList.add('bd-secwrap');
      var hidden=sec.getAttribute('data-bd-hidden')==='1';
      var c=document.createElement('div'); c.className='bd-secctl'; c.setAttribute('data-bd-ui','1');
      c.innerHTML='<span class="bd-secctl-lbl">'+esc(SEC_LABEL[id]||id)+'</span>'+
        '<button data-a="up" title="Move section up">&#8593;</button>'+
        '<button data-a="down" title="Move section down">&#8595;</button>'+
        '<button data-a="hide" title="Show / hide on the live site">'+(hidden?'🚫':'👁')+'</button>';
      sec.appendChild(c);
      var sib=function(el,dir){ var n=el[dir]; while(n && !(n.id && SEC_LABEL[n.id])) n=n[dir]; return n; };
      c.querySelector('[data-a="up"]').onclick=function(e){ e.stopPropagation(); var p=sib(sec,'previousElementSibling'); if(p){ main.insertBefore(sec,p); markDirty(); pushHist(); } };
      c.querySelector('[data-a="down"]').onclick=function(e){ e.stopPropagation(); var n=sib(sec,'nextElementSibling'); if(n){ main.insertBefore(n,sec); markDirty(); pushHist(); } };
      c.querySelector('[data-a="hide"]').onclick=function(e){ e.stopPropagation(); var h=sec.getAttribute('data-bd-hidden')==='1'; if(h){ sec.removeAttribute('data-bd-hidden'); this.textContent='👁'; } else { sec.setAttribute('data-bd-hidden','1'); this.textContent='🚫'; } markDirty(); pushHist(); };
    });
  }

  function openSeoPanel(){
    closePanel();
    var seo=BD().readSeo();
    var p=document.createElement('div'); p.className='bd-panel'; p.setAttribute('data-bd-ui','1');
    p.innerHTML='<div class="bd-ph"><b>SEO &amp; social sharing</b><button class="bd-pclose">Done ✓</button></div><div class="bd-pbody"></div>';
    document.body.appendChild(p); panelEl=p;
    var body=$('.bd-pbody',p);
    var F=[['title','Browser tab title','input'],['description','Search-result description','textarea'],['ogTitle','Social share title','input'],['ogDesc','Social share description','textarea']];
    F.forEach(function(f){
      var w=document.createElement('div'); w.className='bd-fld';
      w.innerHTML='<label>'+esc(f[1])+'</label>'+(f[2]==='textarea'?'<textarea></textarea>':'<input>');
      var inp=$(f[2],w); inp.value=seo[f[0]]||'';
      inp.oninput=function(){ var o={}; o[f[0]]=inp.value; if(f[0]==='ogTitle')o.twTitle=inp.value; if(f[0]==='ogDesc')o.twDesc=inp.value; BD().applySeo(o); markDirty(); };
      body.appendChild(w);
    });
    var note=document.createElement('p'); note.className='bd-hint'; note.textContent='“Social” fields control how the site looks when shared on WhatsApp, Facebook, X, etc.';
    body.appendChild(note);
    $('.bd-pclose',p).onclick=closePanel;
  }

  /* ---- styles ---- */
  function injectStyle(){
    var css=
    '.bd-studio{padding-top:46px!important}'+
    '#bdBar{position:fixed;top:0;left:0;right:0;height:46px;z-index:100000;display:flex;align-items:center;gap:10px;padding:0 14px;background:#1b1712;color:#f4eddd;font:600 13px/1 system-ui,sans-serif;box-shadow:0 2px 14px rgba(0,0,0,.35)}'+
    '#bdBar .bd-grow{flex:1}'+
    '#bdBar .bd-badge{background:#a0431f;color:#fff;padding:5px 10px;border-radius:100px;letter-spacing:.02em}'+
    '#bdBar .bd-state{font-weight:600;font-size:12px;color:#c9bba6}'+
    '#bdBar .bd-state.bd-dirty{color:#ffcf7a}#bdBar .bd-state.bd-clean{color:#8fd29a}#bdBar .bd-state.bd-err{color:#ff8f7a}'+
    '#bdBar .bd-ctl{display:flex;align-items:center;gap:6px;font-weight:600;font-size:12px;color:#c9bba6}'+
    '#bdBar .bd-sel{font:inherit;font-size:12px;padding:5px 8px;border-radius:7px;border:1px solid #4a4036;background:#2a241d;color:#f4eddd}'+
    '#bdBar .bd-btn{font:inherit;font-size:12px;padding:7px 13px;border-radius:8px;border:1px solid #4a4036;background:#2a241d;color:#f4eddd;cursor:pointer;text-decoration:none;display:inline-block}'+
    '#bdBar .bd-btn.ghost{background:transparent}#bdBar .bd-btn.solid{background:#a0431f;border-color:#a0431f;color:#fff}#bdBar .bd-btn:hover{filter:brightness(1.12)}'+
    '#bdBar .bd-btn.bd-icon{font-size:17px;padding:5px 11px;line-height:1}'+
    '#bdBar .bd-btn:disabled{opacity:.35;cursor:default;filter:none}'+
    '.bd-studio nav#nav{top:46px}'+
    '.bd-edit{outline:1.5px dashed rgba(160,67,31,0);outline-offset:4px;border-radius:4px;transition:outline-color .15s,background .15s;cursor:text}'+
    '.bd-edit:hover{outline-color:rgba(160,67,31,.45);background:rgba(160,67,31,.05)}'+
    '.bd-edit-on{outline:2px solid #a0431f!important;background:rgba(160,67,31,.08)}'+
    '[data-theme="dark"] .bd-edit:hover{outline-color:rgba(224,122,95,.5)}[data-theme="dark"] .bd-edit-on{outline-color:#e07a5f!important}'+
    /* card hover affordance in edit mode */
    '.bd-studio .book,.bd-studio .fcard,.bd-studio .awc,.bd-studio .vid,.bd-studio .qcard,.bd-studio .fbook{position:relative;cursor:pointer}'+
    '.bd-studio .book:hover,.bd-studio .fcard:hover,.bd-studio .awc:hover,.bd-studio .vid:hover,.bd-studio .qcard:hover,.bd-studio .fbook:hover{outline:2px solid rgba(160,67,31,.55);outline-offset:3px;border-radius:8px}'+
    '.bd-studio .book:hover::after,.bd-studio .fcard:hover::after,.bd-studio .awc:hover::after,.bd-studio .vid:hover::after,.bd-studio .qcard:hover::after,.bd-studio .fbook:hover::after{content:"✎ edit";position:absolute;top:6px;right:6px;z-index:30;background:#a0431f;color:#fff;font:600 11px system-ui;padding:3px 8px;border-radius:100px;pointer-events:none}'+
    /* add cards: inline pill for carousels, full same-size dotted TILE inside card grids */
    '.bd-addcard{display:inline-flex;align-items:center;gap:7px;margin:14px 8px;padding:12px 18px;border:2px dotted var(--accent,#a0431f);background:transparent;color:var(--accent,#a0431f);font:700 13px var(--sans,system-ui);border-radius:12px;cursor:pointer;vertical-align:top}'+
    '.bd-addcard:hover{background:color-mix(in srgb,var(--accent,#a0431f) 12%,transparent)}.bd-addcard .bd-plus{font-size:18px;line-height:1;font-weight:400}'+
    '.bd-addtile{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;margin:0;padding:18px;min-height:170px;width:100%;border-width:2.5px;border-radius:12px;text-align:center;align-self:stretch}'+
    '.bd-addtile .bd-plus{font-size:36px;line-height:1;font-weight:300}.bd-addtile .bd-addlbl{font-size:14px;font-weight:700;letter-spacing:.01em}'+
    '.bd-forthadd{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;flex:0 0 auto;width:clamp(150px,42vw,180px);min-height:210px;margin:0;border-width:2.5px;text-align:center}'+
    '.bd-forthadd .bd-plus{font-size:34px;line-height:1;font-weight:300}.bd-forthadd .bd-addlbl{font-size:13px;font-weight:700}'+
    '.bd-imgadd{margin-bottom:6px}'+
    /* × on image tiles */
    '.bd-tilebtn{position:absolute;top:5px;right:5px;z-index:30;width:24px;height:24px;border-radius:50%;border:0;background:rgba(20,15,12,.78);color:#fff;font:700 15px/1 system-ui;cursor:pointer;display:flex;align-items:center;justify-content:center}'+
    '.bd-tilebtn:hover{background:#b00}'+
    '.wimg,.ctile{position:relative}'+
    /* editor panel */
    '.bd-panel{position:fixed;top:46px;right:0;bottom:0;width:min(420px,94vw);z-index:100001;background:#fbf6ec;color:#241c15;box-shadow:-6px 0 26px rgba(0,0,0,.28);display:flex;flex-direction:column;font-family:system-ui,sans-serif}'+
    '[data-theme="dark"] .bd-panel{background:#1f1a15;color:#f4eddd}'+
    '.bd-panel .bd-ph{display:flex;align-items:center;justify-content:space-between;padding:14px 16px;border-bottom:1px solid rgba(160,67,31,.25);font-size:15px}'+
    '.bd-panel .bd-pclose{font:600 12px system-ui;border:1px solid #a0431f;background:#a0431f;color:#fff;padding:6px 12px;border-radius:8px;cursor:pointer}'+
    '.bd-panel .bd-pbody{flex:1;overflow:auto;padding:14px 16px}'+
    '.bd-panel .bd-pfoot{padding:12px 16px;border-top:1px solid rgba(160,67,31,.2)}'+
    '.bd-panel .bd-del{font:600 12px system-ui;color:#b00;background:none;border:1px solid rgba(176,0,0,.4);padding:8px 12px;border-radius:8px;cursor:pointer;width:100%}'+
    '.bd-panel .bd-del:hover{background:rgba(176,0,0,.08)}'+
    '.bd-fld{margin-bottom:13px}'+
    '.bd-fld>label{display:block;font:600 11px system-ui;text-transform:uppercase;letter-spacing:.03em;color:#8a7d68;margin-bottom:4px}'+
    '[data-theme="dark"] .bd-fld>label{color:#b9a98f}'+
    '.bd-fld input,.bd-fld textarea{width:100%;font:14px/1.5 system-ui;padding:8px 10px;border:1px solid #cdbfa8;border-radius:8px;background:#fff;color:#241c15}'+
    '[data-theme="dark"] .bd-fld input,[data-theme="dark"] .bd-fld textarea{background:#2a241d;border-color:#4a4036;color:#f4eddd}'+
    '.bd-fld textarea{min-height:70px;resize:vertical}'+
    '.bd-row2{display:grid;grid-template-columns:1fr 1fr;gap:8px}'+
    '.bd-bool{display:flex;align-items:center;gap:8px;font:600 13px system-ui}.bd-bool input{width:auto}'+
    '.bd-img{display:flex;gap:10px;align-items:flex-start}.bd-imgprev{width:54px;height:72px;object-fit:cover;border-radius:6px;border:1px solid #cdbfa8}'+
    '.bd-imgctl{flex:1}.bd-up{margin-top:6px;font:600 12px system-ui;border:1px solid #a0431f;color:#a0431f;background:transparent;padding:6px 11px;border-radius:8px;cursor:pointer}.bd-up:hover{background:rgba(160,67,31,.1)}'+
    '.bd-chips{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6px}.bd-chip{display:flex;align-items:center;gap:5px;background:rgba(160,67,31,.1);border-radius:6px;padding:3px 6px;font-size:12px}.bd-chip img{height:26px;border-radius:4px}.bd-chip button{border:0;background:none;color:#b00;cursor:pointer;font-size:14px}'+
    '.bd-storerow{display:flex;gap:6px;margin-bottom:6px}.bd-storerow .bd-snm{flex:0 0 36%}.bd-storerow .bd-surl{flex:1}.bd-storerow .bd-srm{flex:none;border:0;background:none;color:#b00;cursor:pointer;font-size:16px}.bd-addstore{margin-top:2px}'+
    /* drag-reorder */
    '.bd-studio [draggable="true"]{cursor:grab}.bd-dragging{opacity:.4!important}'+
    '.bd-drop{outline:2px dashed #a0431f!important;outline-offset:3px}'+
    /* drag-drop upload + crop/resize modal */
    '.bd-dzover{outline:2px dashed #a0431f!important;outline-offset:2px;background:rgba(160,67,31,.08)!important}'+
    '.bd-dzhint{font:11px system-ui;color:#9a8c74;margin-top:5px}'+
    '.bd-cropov{position:fixed;inset:0;z-index:2147483600;background:rgba(0,0,0,.62);display:flex;align-items:center;justify-content:center}'+
    '.bd-cropbox{background:#fbf6ec;color:#241c15;border-radius:12px;max-width:94vw;max-height:94vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 24px 70px rgba(0,0,0,.45)}'+
    '[data-theme="dark"] .bd-cropbox{background:#2a241d;color:#f4eddd}'+
    '.bd-crophd{padding:12px 16px;font:700 14px system-ui;border-bottom:1px solid rgba(120,100,70,.25)}.bd-crophd span{font:400 12px system-ui;color:#9a8c74;margin-left:8px}'+
    '.bd-cropstage{position:relative;display:inline-block;align-self:center;margin:16px;line-height:0;touch-action:none}'+
    '.bd-cropimg{max-width:78vw;max-height:62vh;display:block;-webkit-user-drag:none;user-select:none}'+
    '.bd-cropsel{position:absolute;left:0;top:0;border:2px solid #fff;box-shadow:0 0 0 9999px rgba(0,0,0,.45);cursor:move;box-sizing:border-box;touch-action:none}'+
    '.bd-cropsel i{position:absolute;width:15px;height:15px;background:#fff;border:1px solid #a0431f;border-radius:3px;touch-action:none}'+
    '.bd-cropsel i[data-h=nw]{left:-8px;top:-8px;cursor:nwse-resize}.bd-cropsel i[data-h=ne]{right:-8px;top:-8px;cursor:nesw-resize}.bd-cropsel i[data-h=sw]{left:-8px;bottom:-8px;cursor:nesw-resize}.bd-cropsel i[data-h=se]{right:-8px;bottom:-8px;cursor:nwse-resize}'+
    '.bd-cropft{display:flex;align-items:center;gap:10px;padding:12px 16px;border-top:1px solid rgba(120,100,70,.25)}.bd-cropspacer{flex:1}'+
    '.bd-cropcancel{font:600 12px system-ui;border:1px solid #b9a98f;background:transparent;color:inherit;padding:6px 12px;border-radius:8px;cursor:pointer}'+
    '.bd-focusbtn{margin-left:6px}'+
    '.bd-focstage{position:relative;display:inline-block;align-self:center;margin:16px;line-height:0;touch-action:none;cursor:crosshair}'+
    '.bd-focimg{max-width:78vw;max-height:62vh;display:block;-webkit-user-drag:none;user-select:none}'+
    '.bd-focdot{position:absolute;left:50%;top:50%;width:28px;height:28px;border:3px solid #fff;border-radius:50%;background:rgba(160,67,31,.55);transform:translate(-50%,-50%);box-shadow:0 0 0 2px rgba(0,0,0,.45),0 2px 9px rgba(0,0,0,.55);pointer-events:none}'+
    '.bd-editimg{cursor:pointer}.bd-studio .bd-editimg:hover{outline:3px solid #a0431f;outline-offset:2px}'+
    '.bd-immwrap{margin:16px;align-self:center;line-height:0}.bd-immprev{max-width:62vw;max-height:48vh;border-radius:8px;display:block}'+
    '.bd-ps-name{margin:0 16px 14px;font:13px system-ui;color:#7a6c54}[data-theme="dark"] .bd-ps-name{color:#b9a98f}.bd-ps-name b{color:inherit}'+
    '.bd-ps-cap{margin:0 16px 14px}.bd-ps-cap label{display:block;font:700 11px system-ui;color:#a0431f;margin-bottom:5px}.bd-ps-cap input{width:100%;box-sizing:border-box;padding:7px 9px;border:1px solid #cdbfa8;border-radius:7px;font:13px system-ui;background:#fff;color:#241c15}'+
    '.bd-imgrip{position:fixed;z-index:2147483500;width:16px;height:16px;display:none;align-items:center;justify-content:center;background:#fff;border:2px solid #a0431f;border-radius:3px;box-shadow:0 1px 5px rgba(0,0,0,.45);transform:translate(-50%,-50%);user-select:none;touch-action:none}'+
    '.bd-imgrip-move{width:30px;height:30px;border-radius:50%;background:#1b1712;color:#ffcf7a;border-color:#ffcf7a;font:700 15px system-ui;cursor:move}'+
    '.bd-h-nw,.bd-h-se{cursor:nwse-resize}.bd-h-ne,.bd-h-sw{cursor:nesw-resize}.bd-h-n,.bd-h-s{cursor:ns-resize}.bd-h-e,.bd-h-w{cursor:ew-resize}'+
    '@media(pointer:coarse){.bd-imgrip{width:24px;height:24px}.bd-imgrip-move{width:42px;height:42px;font-size:18px}.bd-cropsel i{width:24px;height:24px}.bd-focdot{width:36px;height:36px}}'+
    '.bd-vlist{max-height:54vh;overflow:auto;margin:8px 16px;display:flex;flex-direction:column;gap:6px;min-width:min(420px,80vw)}'+
    '.bd-vrow{display:flex;align-items:center;gap:12px;padding:9px 12px;border:1px solid #cdbfa8;border-radius:9px}[data-theme="dark"] .bd-vrow{border-color:#4a4036}'+
    '.bd-vmeta{flex:1;display:flex;flex-direction:column;gap:2px;font:13px system-ui}.bd-vmeta b{font-weight:700;text-transform:capitalize}.bd-vtime{font-size:11px;color:#9a8c74}'+
    '.bd-vempty{margin:18px 16px;font:13px/1.6 system-ui;color:#9a8c74;max-width:380px}'+
    '.bd-medbox{width:min(900px,94vw)}.bd-medwrap{max-height:70vh;overflow:auto;margin:8px 16px}'+
    '.bd-medgrp{margin-bottom:16px}.bd-medh{font:700 12px system-ui;text-transform:uppercase;letter-spacing:.04em;color:#a0431f;margin:6px 0}.bd-medh span{color:#9a8c74;font-weight:400}'+
    '.bd-medgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:10px}'+
    '.bd-medtile{margin:0;cursor:pointer;border:1px solid #cdbfa8;border-radius:8px;overflow:hidden;background:#fff}.bd-medtile img{width:100%;height:80px;object-fit:cover;display:block}.bd-medtile figcaption{font:10px system-ui;padding:4px 5px;color:#6b5d49;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.bd-medtile:hover{outline:2px solid #a0431f}'+
    '.bd-prevbox{width:94vw;height:92vh;max-width:none}.bd-prevbox .bd-crophd{display:flex;align-items:center;gap:12px;flex-wrap:wrap}.bd-prevsub{font:400 12px system-ui;color:#9a8c74}'+
    '.bd-prevdev{display:flex;gap:6px;margin-left:auto}.bd-prevdev button.on{background:#a0431f;color:#fff}'+
    '.bd-prevstage{flex:1;overflow:auto;display:flex;justify-content:center;padding:16px;background:rgba(0,0,0,.06)}'+
    '.bd-previframe{height:100%;min-height:560px;width:390px;border:1px solid #cdbfa8;border-radius:10px;background:#fff;box-shadow:0 8px 30px rgba(0,0,0,.18);transition:width .2s}'+
    '.bd-toast{position:fixed;left:50%;bottom:26px;transform:translateX(-50%) translateY(16px);z-index:2147483600;padding:11px 20px;border-radius:100px;font:600 14px system-ui;color:#fff;background:#1b1712;box-shadow:0 8px 30px rgba(0,0,0,.35);opacity:0;pointer-events:none;transition:opacity .25s,transform .25s}'+
    '.bd-toast.show{opacity:1;transform:translateX(-50%) translateY(0)}'+
    '.bd-toast-ok{background:#1d6b3a;box-shadow:0 8px 30px rgba(29,107,58,.5),0 0 0 1px rgba(255,255,255,.12)}'+
    '.bd-toast-err{background:#9b2d20}.bd-toast-saving{background:#26201a}'+
    '.bd-glow{animation:bdglow .95s ease}@keyframes bdglow{0%{box-shadow:0 0 0 0 rgba(160,67,31,0)}22%{box-shadow:0 0 0 4px rgba(160,67,31,.6),0 0 24px rgba(160,67,31,.55)}100%{box-shadow:0 0 0 0 rgba(160,67,31,0)}}'+
    /* hidden-section dimming (edit mode only) */
    '.bd-studio [data-bd-hidden]{opacity:.42;position:relative}'+
    '.bd-studio [data-bd-hidden]::before{content:"Hidden on live site";position:absolute;top:8px;left:50%;transform:translateX(-50%);z-index:40;background:#1b1712;color:#ffcf7a;font:700 11px system-ui;padding:4px 12px;border-radius:100px;pointer-events:none}'+
    /* sections list */
    '.bd-seclist{display:flex;flex-direction:column;gap:6px}'+
    '.bd-secrow{display:flex;align-items:center;gap:10px;padding:9px 11px;border:1px solid #cdbfa8;border-radius:9px;background:#fff;cursor:grab}'+
    '[data-theme="dark"] .bd-secrow{background:#2a241d;border-color:#4a4036}'+
    '.bd-secrow .bd-grip{color:#a0431f;font-size:15px;cursor:grab}.bd-secrow .bd-secname{flex:1;font:600 14px system-ui}'+
    '.bd-secrow .bd-eye{border:0;background:none;cursor:pointer;font-size:16px;opacity:.9}.bd-secrow .bd-eye.off{opacity:.55;filter:grayscale(1)}'+
    '.bd-hint{font:12px/1.5 system-ui;color:#8a7d68;margin-top:12px}[data-theme="dark"] .bd-hint{color:#b9a98f}'+
    /* inline per-section controls */
    '.bd-secwrap{position:relative}'+
    '.bd-secctl{position:absolute;top:10px;right:10px;z-index:55;display:flex;align-items:center;gap:3px;background:#1b1712;color:#f4eddd;border-radius:100px;padding:4px 7px;box-shadow:0 4px 14px rgba(0,0,0,.32);opacity:0;transform:translateY(-4px);transition:opacity .2s,transform .2s;pointer-events:none}'+
    '.bd-secwrap:hover>.bd-secctl{opacity:1;transform:none;pointer-events:auto}'+
    '.bd-secctl button{border:0;background:transparent;color:#f4eddd;cursor:pointer;font-size:14px;line-height:1;padding:4px 6px;border-radius:6px}'+
    '.bd-secctl button:hover{background:rgba(255,255,255,.16)}'+
    '.bd-secctl-lbl{padding:0 5px;color:#c9bba6;font:700 10px system-ui;text-transform:uppercase;letter-spacing:.05em}'+
    '@media(max-width:640px){#bdBar{flex-wrap:wrap;height:auto;padding:6px 10px;gap:6px}.bd-studio{padding-top:118px!important}.bd-studio nav#nav{top:118px}.bd-panel{top:118px}}';
    var st=document.createElement('style'); st.id='bdStudioStyle'; st.textContent=css; document.head.appendChild(st);
  }
})();
