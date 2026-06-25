/* ============================================================
   Lekhak engine  (bilingual: Hindi / English)
   WebP thumbs in grids · full image in lightbox · marquee / wall / carousels / tabs
   ============================================================ */

let LANG = 'hi';
try { const s = localStorage.getItem('bd-lang'); if (s === 'hi' || s === 'en') LANG = s; } catch (e) {}
const L = o => (o && typeof o === 'object' && ('hi' in o)) ? (o[LANG] ?? o.hi) : o;
const A = 'assets';
const IV = '20260620k'; // image cache version: bump to force browsers/CDN past stale cached 404s
const thumb = (d, s) => `${A}/${d}/thumbs/${s}.webp?v=${IV}`;
const full  = (d, s) => `${A}/${d}/${s}.webp?v=${IV}`;
const AMZ = t => `https://www.amazon.in/s?k=${encodeURIComponent(t)}`;
/* image tiles may be a bare "slug" string or {s:"slug", cap:{hi,en}} */
const oslug = o => (o && typeof o === 'object') ? o.s : o;
const ocap  = o => (o && typeof o === 'object' && o.cap) ? (L(o.cap) || '') : '';
const esc   = s => String(s).replace(/"/g,'&quot;');
/* Full HTML-entity escaper for plain-text CMS fields interpolated into element bodies
   (titles, blurbs, quotes, captions, etc.). The [data-key] narrative overrides
   (heroStandfirst/about paragraphs) intentionally allow inline <b> and are NOT routed
   through this. Keep esc() for attribute-quote-only contexts to avoid double-escaping. */
const escHtml = s => String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
/* Allow only safe URL schemes for CMS-supplied href/src; anything else (javascript:,
   data:, etc.) collapses to '#'. tel: is permitted so the existing Call link keeps working. */
const safeUrl = u => { u = String(u||''); return /^(https?:|mailto:|tel:)/i.test(u) ? u : '#'; };

/* Self-heal stale image 404s. If a browser cached a 404 for an image URL during
   a past broken deploy, it keeps serving that 404 even after the file is back on
   the server. This catches ANY image load failure and retries it ONCE with a
   fresh cache-bust param so it refetches from origin (now 200). Guarded by a
   data flag so a genuinely-missing file fails the second time without looping.
   Capture phase is required: img "error" events do not bubble. */
window.addEventListener('error', function (e) {
  const t = e && e.target;
  if (!t || t.tagName !== 'IMG' || t.dataset.imgRetry) return;
  const src = t.getAttribute('src') || '';
  if (src.indexOf('assets/') === -1) return;
  t.dataset.imgRetry = '1';
  t.src = src + (src.indexOf('?') === -1 ? '?' : '&') + 'r=' + Date.now();
}, true);

let PUBLISHED = [];
let FORTH = [];
let FILMS = [];
let AWARDS = [];
let CEREMONY = [];
let PRESS = [];
let VIDEOS = [];
let PRESSCLIP = [];
let EVENTS = [];
let MILESTONES = [];
let APPEARANCES = [];
let NOTES = [];

const ICON = {
 email:'<svg viewBox="0 0 24 24"><path d="M1.5 8.67v8.58a3 3 0 003 3h15a3 3 0 003-3V8.67l-8.928 5.493a3 3 0 01-3.144 0zM22.5 6.908V6.75a3 3 0 00-3-3h-15a3 3 0 00-3 3v.158l9.714 5.978a1.5 1.5 0 001.572 0z"/></svg>',
 whatsapp:'<svg viewBox="0 0 24 24"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51l-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413"/></svg>',
 call:'<svg viewBox="0 0 24 24"><path d="M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02z"/></svg>',
 instagram:'<svg viewBox="0 0 24 24"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069M12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24s3.668-.014 4.948-.072c4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0m0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324M12 16a4 4 0 110-8 4 4 0 010 8m6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881"/></svg>',
 facebook:'<svg viewBox="0 0 24 24"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073"/></svg>',
 x:'<svg viewBox="0 0 24 24"><path d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932zM17.61 20.644h2.039L6.486 3.24H4.298z"/></svg>',
 linkedin:'<svg viewBox="0 0 24 24"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 112.063 2.065m1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0z"/></svg>',
};
const STOREICON={
 amazon:'<svg class="bi" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M.045 18.02c.072-.116.187-.124.348-.022 3.636 2.11 7.594 3.166 11.87 3.166 2.852 0 5.668-.533 8.447-1.595l.315-.14c.138-.06.234-.1.293-.13.226-.088.39-.046.525.13.12.174.09.336-.12.48-.256.19-.6.41-1.006.654-1.244.743-2.64 1.316-4.185 1.726a17.617 17.617 0 01-10.951-.577 17.88 17.88 0 01-5.43-3.35c-.1-.074-.151-.15-.151-.22 0-.047.021-.09.051-.13zm6.565-6.218c0-1.005.247-1.863.743-2.577.495-.71 1.17-1.25 2.04-1.615.796-.335 1.756-.575 2.912-.72.39-.046 1.033-.103 1.92-.174v-.37c0-.93-.105-1.558-.3-1.875-.302-.43-.78-.65-1.44-.65h-.182c-.48.046-.896.196-1.246.46-.35.27-.575.63-.675 1.096-.06.3-.206.465-.435.51l-2.52-.315c-.248-.06-.372-.18-.372-.39 0-.046.007-.09.022-.15.247-1.29.855-2.25 1.82-2.88.976-.616 2.1-.975 3.39-1.05h.54c1.65 0 2.957.434 3.888 1.29.135.15.27.3.405.48.12.165.224.314.283.45.075.134.15.33.195.57.06.254.105.42.135.51.03.104.062.3.076.615.01.313.02.493.02.553v5.28c0 .376.06.72.165 1.036.105.313.21.54.315.674l.51.674c.09.136.136.256.136.36 0 .12-.06.226-.18.314-1.2 1.05-1.86 1.62-1.963 1.71-.165.135-.375.15-.63.045a6.062 6.062 0 01-.526-.496l-.31-.347a9.391 9.391 0 01-.317-.42l-.3-.435c-.81.886-1.603 1.44-2.4 1.665-.494.15-1.093.227-1.83.227-1.11 0-2.04-.343-2.76-1.034-.72-.69-1.08-1.665-1.08-2.94l-.05-.076zm3.753-.438c0 .566.14 1.02.425 1.364.285.34.675.512 1.155.512.045 0 .106-.007.195-.02.09-.016.134-.023.166-.023.614-.16 1.08-.553 1.424-1.178.165-.28.285-.58.36-.91.09-.32.12-.59.135-.8.015-.195.015-.54.015-1.005v-.54c-.84 0-1.484.06-1.92.18-1.275.36-1.92 1.17-1.92 2.43l-.035-.02zm9.162 7.027c.03-.06.075-.11.132-.17.362-.243.714-.41 1.05-.5a8.094 8.094 0 011.612-.24c.14-.012.28 0 .41.03.65.06 1.05.168 1.172.33.063.09.099.228.099.39v.15c0 .51-.149 1.11-.424 1.8-.278.69-.664 1.248-1.156 1.68-.073.06-.14.09-.197.09-.03 0-.06 0-.09-.012-.09-.044-.107-.12-.064-.24.54-1.26.806-2.143.806-2.64 0-.15-.03-.27-.087-.344-.145-.166-.55-.257-1.224-.257-.243 0-.533.016-.87.046-.363.045-.7.09-1 .135-.09 0-.148-.014-.18-.044-.03-.03-.036-.047-.02-.077 0-.017.006-.03.02-.063v-.06z"/></svg>',
 flipkart:'<svg class="bi" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3.833 1.333a.993.993 0 0 0-.333.061V1c0-.551.449-1 1-1h14.667c.551 0 1 .449 1 1v.333H3.833zm17.334 2.334H2.833c-.551 0-1 .449-1 1V23c0 .551.449 1 1 1h7.3l1.098-5.645h-2.24c-.051 0-5.158-.241-5.158-.241l4.639-.327-.078-.366-1.978-.285 1.882-.158-.124-.449-3.075-.467s3.341-.373 3.392-.373h3.232l.247-1.331c.289-1.616.945-2.807 1.973-3.693 1.033-.892 2.344-1.332 3.937-1.332.643 0 1.053.151 1.231.463.118.186.201.516.279.859.074.352.14.671.095.903-.057.345-.461.465-1.197.465h-.253c-1.327 0-2.134.763-2.405 2.31l-.243 1.355h1.54c.574 0 .781.402.622 1.306-.17.941-.539 1.36-1.111 1.36H14.9L13.804 24h7.362c.551 0 1-.449 1-1V4.667a1 1 0 0 0-.999-1zM20.5 2.333A.334.334 0 0 0 20.167 2H3.833a.334.334 0 0 0-.333.333V3h17v-.667z"/></svg>',
 storytel:'<svg class="bi" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 15v2a2 2 0 0 0 2 2h1v-6H6a2 2 0 0 0-2 2zm16 0v2a2 2 0 0 1-2 2h-1v-6h1a2 2 0 0 1 2 2zM4 15a8 8 0 0 1 16 0"/></svg>',
 book:'<svg class="bi" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2zM6 4h5v8l-2.5-1.6L6 12V4z"/></svg>'
};
function storeSvg(u){u=u||'';return /amazon/.test(u)?STOREICON.amazon:/flipkart/.test(u)?STOREICON.flipkart:/storytel/.test(u)?STOREICON.storytel:STOREICON.book;}
const SOCIAL = [
 {k:{hi:"ईमेल",en:"Email"},ic:"email",href:"mailto:author@example.com"},
 {k:{hi:"इंस्टाग्राम",en:"Instagram"},ic:"instagram",href:"https://instagram.com/"},
 {k:{hi:"फ़ेसबुक",en:"Facebook"},ic:"facebook",href:"https://facebook.com/"},
 {k:{hi:"लिंक्डइन",en:"LinkedIn"},ic:"linkedin",href:"https://linkedin.com/"}
];
const PALETTES = [
 {id:"oxblood",nm:{hi:"दवात",en:"Oxblood"},c:"#9B2D20"},{id:"terracotta",nm:{hi:"गेरू",en:"Terracotta"},c:"#A0431F"},
 {id:"plum",nm:{hi:"बैंगन",en:"Plum"},c:"#6B2858"},{id:"indigo",nm:{hi:"नील",en:"Indigo"},c:"#343F80"},
 {id:"royal",nm:{hi:"राज",en:"Royal"},c:"#243C80"},{id:"teal",nm:{hi:"समुद्र",en:"Teal"},c:"#1C6460"},
 {id:"forest",nm:{hi:"वन",en:"Forest"},c:"#2C5C45"},{id:"charcoal",nm:{hi:"कोयला",en:"Charcoal"},c:"#3C3A36"},
 {id:"wine",nm:{hi:"बरगंडी",en:"Wine"},c:"#7A1730"},{id:"emerald",nm:{hi:"पन्ना",en:"Emerald"},c:"#0E6B49"},
 {id:"sepia",nm:{hi:"सेपिया",en:"Sepia"},c:"#6E4423"},{id:"rose",nm:{hi:"गुलाब",en:"Rose"},c:"#A0385C"},
];
const T = {
 buy:{hi:"ख़रीदें",en:"Buy"}, listen:{hi:"सुनें",en:"Listen"}, coverSoon:{hi:"आवरण शीघ्र",en:"Cover soon"},
 ceremony:{hi:"सम्मान समारोह",en:"Award ceremony"}, press:{hi:"प्रेस कवरेज",en:"Press coverage"}, event:{hi:"आयोजन",en:"Event"},
 prev:{hi:"पिछला",en:"Previous"}, next:{hi:"अगला",en:"Next"}, video:{hi:"वीडियो प्लेयर",en:"video player"}, close:{hi:"बंद करें",en:"Close"},
 studioTitle:{hi:"थीम स्टूडियो",en:"Theme Studio"}, studioHint:{hi:"रंग चुनें · आपके ब्राउज़र में सहेजा जाएगा",en:"Pick a colour · saved in your browser"},
 day:{hi:"दिन",en:"Day"}, night:{hi:"रात",en:"Night"},
 details:{hi:"विवरण",en:"Details"}, awards:{hi:"पुरस्कार",en:"awards"}, featuredIn:{hi:"इनमें फ़ीचर्ड",en:"Featured in"},
 fests:{hi:"फ़िल्म समारोह",en:"Festivals"}, allReviews:{hi:"सभी समीक्षाएँ पढ़ें",en:"Read all reviews"},
 flipkart:{hi:"फ्लिपकार्ट",en:"Flipkart"}, publisher:{hi:"प्रकाशक",en:"Publisher"},
 signedCopy:{hi:"हस्ताक्षरित प्रति चाहिए?",en:"Want a signed copy?"}, readMore:{hi:"पूरा पढ़ें",en:"Read more"}, watch:{hi:"देखें",en:"Watch"}, whereBuy:{hi:"कहाँ से ख़रीदें",en:"Where to buy"}, visit:{hi:"स्रोत पर जाएँ",en:"Visit source"}, teaser:{hi:"टीज़र देखें",en:"Watch teaser"},
 cert:{hi:"प्रमाणपत्र",en:"Certificate"},
};
const FEATURED = [];
const SPRIG = '<svg class="lsp" viewBox="0 0 20 40" aria-hidden="true"><g fill="currentColor"><path d="M16 38 C6 30 6 14 12 3" fill="none" stroke="currentColor" stroke-width="1.4"/><ellipse cx="9" cy="11" rx="4" ry="1.7" transform="rotate(-42 9 11)"/><ellipse cx="7.6" cy="19" rx="4" ry="1.7" transform="rotate(-26 7.6 19)"/><ellipse cx="8" cy="27" rx="4" ry="1.7" transform="rotate(-12 8 27)"/><ellipse cx="10.5" cy="34" rx="3.4" ry="1.5" transform="rotate(8 10.5 34)"/></g></svg>';
const laurel = n => `<span class="laurel">${SPRIG}<span class="lc"><b>${n}</b><i>${L(T.awards)}</i></span>${SPRIG.replace('class="lsp"','class="lsp flip"')}</span>`;

const $ = id => document.getElementById(id);
const cov = (slug,alt,cls='cov') => slug
 ? `<div class="${cls}" data-zoom data-full="${full('covers',slug)}" tabindex="0" role="button" aria-label="${alt}"><img src="${thumb('covers',slug)}" alt="${alt}" loading="lazy"></div>`
 : `<div class="${cls} placeholder"><div class="pt">${alt}</div><div class="pg">${L(T.coverSoon)}</div></div>`;
const bcov = b => b.cov
 ? `<div class="cov"><img src="${thumb('covers',b.cov)}" alt="${L(b.t)}" loading="lazy"></div>`
 : `<div class="cov placeholder"><div class="pt">${L(b.t)}</div><div class="pg">${L(T.coverSoon)}</div></div>`;
const carousel = inner => `<div class="carousel"><button class="carr-btn carr-prev" aria-label="${L(T.prev)}">‹</button><div class="ctrack">${inner}</div><button class="carr-btn carr-next" aria-label="${L(T.next)}">›</button></div>`;

function reviewCardHTML(p,i){
  const nm=L(p.by)||'', role=L(p.role)||'', book=L(p.book)||'', plat=L(p.platform)||'';
  const av = p.avatar
   ? `<img class="qav" src="${thumb('reviewers',p.avatar)}" alt="${esc(nm)}" loading="lazy" onerror="this.style.display='none'">`
   : `<span class="qav qav-ph" aria-hidden="true">${escHtml(nm.trim().charAt(0)||'★')}</span>`;
  const tags = (book?`<span class="qtag qbook">${escHtml(book)}</span>`:'')+(plat?`<span class="qtag qplat">${escHtml(plat)}</span>`:'');
  return `<div class="qcard" data-press="${i}" data-bk="${esc(book)}"><q>${escHtml(L(p.q))}</q>
   <div class="qfoot">${av}<div class="qmeta"><b class="qname">${escHtml(nm)}</b>${role?`<span class="qrole">${escHtml(role)}</span>`:''}</div></div>
   ${tags?`<div class="qtags">${tags}</div>`:''}</div>`;
}
function openReviewsWall(){
  const books=[...new Set(PRESS.map(p=>L(p.book)).filter(Boolean))];
  const chips = books.length>1 ? `<div class="rfilter" id="rwFilter"><button class="rchip active" data-bk="*">${L({hi:'सभी',en:'All'})}</button>`+books.map(b=>`<button class="rchip" data-bk="${esc(b)}">${escHtml(b)}</button>`).join('')+`</div>` : '';
  openModal(`<div class="reviews-wall"><div class="rw-head"><div class="kick">${L({hi:'समीक्षाएँ',en:'Reviews'})}</div><h3 class="rw-h">${L({hi:'समीक्षाएँ एवं प्रशंसा',en:'Reviews & Acclaim'})}</h3></div>${chips}<div class="rw-grid">${PRESS.map(reviewCardHTML).join('')}</div></div>`, true);
  const bar=$('rwFilter');
  if(bar) bar.addEventListener('click',e=>{const c=e.target.closest('.rchip');if(!c)return;bar.querySelectorAll('.rchip').forEach(x=>x.classList.toggle('active',x===c));const bk=c.dataset.bk;document.querySelectorAll('.reviews-wall .rw-grid .qcard').forEach(card=>{card.style.display=(bk==='*'||card.dataset.bk===bk)?'':'none';});});
}
/* Reliable image loading for the in-modal grids. Native loading="lazy", an IO rooted
   on the modal, and scroll listeners all proved unreliable inside the modal scroller
   (far-down images never loaded). Instead, load progressively in small batches via
   setTimeout: guaranteed to fire regardless of scroll/IO/rAF, while spreading the
   network load so the modal never fires 300+ requests at once. */
function gridLazy(){
  const root=document.getElementById('modalBox'); if(!root) return;
  const imgs=[...root.querySelectorAll('.gg-tile img[data-src]')];
  let i=0;
  (function batch(){
    const end=Math.min(i+48,imgs.length);
    for(;i<end;i++){ const im=imgs[i]; if(im.dataset.src){ im.src=im.dataset.src; im.removeAttribute('data-src'); } }
    if(i<imgs.length) setTimeout(batch,300);
  })();
}
function openGalleryGrid(){
  const tiles=EVENTS.map(o=>{const s=oslug(o),c=ocap(o);return `<div class="gg-tile" data-zoom data-full="${full('events',s)}"${c?` data-cap="${esc(c)}"`:''} tabindex="0" role="button" aria-label="${esc(c||L(T.event))}"><img data-src="${thumb('events',s)}" alt="${esc(c||L(T.event))}" decoding="async"></div>`;}).join('');
  openModal(`<div class="gal-grid-wrap"><div class="rw-head"><div class="kick">${L({hi:'तस्वीरें',en:'Gallery'})}</div><h3 class="rw-h">${L({hi:'सभी तस्वीरें',en:'All photos'})} (${EVENTS.length})</h3></div><div class="gal-grid">${tiles}</div></div>`, true);
  gridLazy();
}
function openPressGrid(){
  const tiles=PRESSCLIP.map(o=>{const s=oslug(o),c=ocap(o);return `<div class="gg-tile gg-clip" data-zoom data-full="${full('press',s)}"${c?` data-cap="${esc(c)}"`:''} tabindex="0" role="button" aria-label="${esc(c||L(T.press))}"><img data-src="${thumb('press',s)}" alt="${esc(c||L(T.press))}" decoding="async"></div>`;}).join('');
  openModal(`<div class="gal-grid-wrap"><div class="rw-head"><div class="kick">${L({hi:'मीडिया',en:'Media'})}</div><h3 class="rw-h">${L({hi:'सभी प्रेस कवरेज',en:'All press coverage'})} (${PRESSCLIP.length})</h3></div><div class="gal-grid">${tiles}</div></div>`, true);
  gridLazy();
}
function noteCardHTML(n,i){
  const kind = n.kind || 'reflection';
  const tag = L(n.dt) || '';
  if(kind==='reflection'){
    return `<article class="note-card nc-reflect" data-note="${i}"><div class="note-tag">${escHtml(tag)}</div><h3 class="note-t">${escHtml(L(n.t))}</h3><p class="note-b">${escHtml(L(n.body))}</p></article>`;
  }
  const isVid = kind==='video';
  const act = isVid ? L(T.watch) : L(T.readMore);
  const icon = isVid ? '▶' : '↗';
  const ytAttr = isVid ? ` data-yt="${esc(ytId(n.src)||n.src)}"` : ` data-note="${i}"`;
  return `<article class="note-card nc-src nc-${kind}"${ytAttr} tabindex="0" role="button" aria-label="${esc(L(n.t))}, ${act}">
     <div class="nc-top"><span class="nc-kind">${escHtml(tag)}</span>${n.label?`<span class="nc-srcname">${escHtml(L(n.label))}</span>`:''}</div>
     <h3 class="note-t">${escHtml(L(n.t))}</h3>
     ${n.synopsis?`<p class="nc-syn">${escHtml(L(n.synopsis))}</p>`:''}
     <span class="nc-act"><span class="nc-ic" aria-hidden="true">${icon}</span>${act}</span>
   </article>`;
}
function openFeature(n){
  openLB(`<div class="feature-lb">
     <div class="fl-top"><span class="fl-kind">${escHtml(L(n.dt)||'')}</span>${n.label?`<span class="fl-src">${escHtml(L(n.label))}</span>`:''}</div>
     <h3 class="fl-t">${escHtml(L(n.t))}</h3>
     ${n.synopsis?`<p class="fl-syn">${escHtml(L(n.synopsis))}</p>`:''}
     ${n.src?`<a class="fl-visit" href="${esc(safeUrl(n.src))}" target="_blank" rel="noopener noreferrer">${L(T.visit)} →</a>`:''}
   </div>`);
}
function wireTimeline(){
 const tl=$('timelineWrap'); if(!tl) return;
 if(!('IntersectionObserver' in window)){ tl.querySelectorAll('.tl-item').forEach(it=>it.classList.add('in')); return; }
 const io=new IntersectionObserver(es=>es.forEach(e=>{ if(e.isIntersecting){ e.target.classList.add('in'); io.unobserve(e.target); } }),{threshold:0.35,rootMargin:'0px 0px -6% 0px'});
 tl.querySelectorAll('.tl-item').forEach(it=>io.observe(it));
}
function injectBookSchema(){
 try{
  const items=PUBLISHED.map((b,i)=>{const it={"@type":"Book","name":(b.t&&b.t.en)||L(b.t),"author":{"@type":"Person","name":"Author Name"},"inLanguage":"hi"};if(b.gen&&b.gen.en)it.genre=b.gen.en;if(b.buy)it.url=b.buy;return {"@type":"ListItem","position":i+1,"item":it};});
  const data={"@context":"https://schema.org","@type":"ItemList","name":"Books","itemListElement":items};
  let el=document.getElementById('bookSchema');
  if(!el){el=document.createElement('script');el.type='application/ld+json';el.id='bookSchema';document.head.appendChild(el);}
  el.textContent=JSON.stringify(data);
 }catch(e){}
}
function renderAll(){
 (function(){ // auto-derived section counts (single source of truth = the data arrays)
   const bc=$('booksCount'); if(bc){const n=PUBLISHED.length; bc.dataset.hi=n+' शीर्षक'; bc.dataset.en=n+(n===1?' title':' titles'); bc.textContent=bc.dataset[LANG]||bc.dataset.hi;}
   const fc=$('forthCount'); if(fc){const n=FORTH.reduce((s,g)=>s+((g.items&&g.items.length)||0),0); fc.dataset.hi=n+' शीर्षक'; fc.dataset.en=n+(n===1?' title':' titles'); fc.textContent=fc.dataset[LANG]||fc.dataset.hi;}
 })();
 $('booksGrid').innerHTML = PUBLISHED.map((b,i) => `
  <article class="book" data-book="${i}" tabindex="0" role="button" aria-label="${esc(L(b.t))}, ${L(T.details)}">${bcov(b)}
   <div class="bd"><div class="gen">${escHtml(L(b.gen))}</div><div class="t">${escHtml(L(b.t))}</div><div class="meta">${escHtml(L(b.meta))}</div><div class="bl">${escHtml(L(b.bl))}</div>
    <div class="actions"><a class="bbtn" href="${esc(b.buy?safeUrl(b.buy):AMZ(b.t.en))}" target="_blank" rel="noopener noreferrer">${L(T.buy)}</a>${b.listen?`<a class="bbtn listen" href="https://www.storytel.com/in/search?query=${encodeURIComponent(b.t.en)}" target="_blank" rel="noopener noreferrer">${L(T.listen)}</a>`:''}${b.teaser?`<button class="bbtn teaser" data-teaser="${i}" aria-label="${esc(L(b.t))}, ${L(T.teaser)}"><span aria-hidden="true">▶</span> ${L(T.teaser)}</button>`:''}</div>
   </div></article>`).join('');

 $('forthGrid').innerHTML = FORTH.map((g,gi) => `
  <div class="glabel"><span class="gt" data-ep-grp="${gi}">${escHtml(L(g.grp))}</span><span class="gl"></span></div>
  ${carousel(g.items.map((b,ii)=>`<article class="fbook" data-forth="${gi}.${ii}">${cov(b.cov,L(b.t))}<div class="bd"><div class="t">${escHtml(L(b.t))}</div><div class="s">${escHtml(L(b.s))}</div></div></article>`).join(''))}`).join('');

 $('filmsGrid').innerHTML = FILMS.map((f,i) => `
  <button class="fcard" data-film="${i}" aria-label="${esc(L(f.nm))}, ${L(T.details)}">
   <div class="fposter">${f.poster?`<img src="${full('photos',f.poster)}" alt="${esc(L(f.nm))}" loading="lazy">`:''}<span class="fno">${String(i+1).padStart(2,'0')}</span><div class="grad"><div class="ft">${escHtml(L(f.nm))}</div><div class="fg">${escHtml(L(f.ds))}</div></div></div>
   <div class="fbd">${f.awn?laurel(f.awn):`<span class="gtag">${L(T.details)}</span>`}<span class="open">${L(T.details)} <span aria-hidden="true">→</span></span></div>
  </button>`).join('');
 $('featuredTrack').innerHTML = FEATURED.map(n=>`<span class="fitem">${escHtml(n)}</span>`).join('')+FEATURED.map(n=>`<span class="fitem" aria-hidden="true">${escHtml(n)}</span>`).join('');

 $('awardsGrid').innerHTML = AWARDS.map((a,i) => {
   const lg=a.logo?(/^https?:/.test(a.logo)?safeUrl(a.logo):full('awardlogos',a.logo)):'';
   const badge=lg?`<div class="aw-logo"><img src="${esc(lg)}" alt="${esc(L(a.by))}" loading="lazy"></div>`:'';
   return `<div class="awc${lg?' has-logo':''}${L(a.desc)?' has-desc':''}" data-award="${i}"${L(a.desc)?` tabindex="0" role="button" aria-label="${esc(L(a.nm))}, ${L(T.details)}"`:''}>${badge}<div class="yr">${escHtml(a.yr)}</div><div class="nm">${escHtml(L(a.nm))}</div><div class="by">${escHtml(L(a.by))}</div>${L(a.sub)?`<div class="sub">${escHtml(L(a.sub))}</div>`:''}${L(a.desc)?`<div class="aw-more">${L(T.details)} <span aria-hidden="true">→</span></div>`:''}</div>`;
 }).join('');
 $('ceremonyGal').innerHTML = carousel(CEREMONY.map(o=>{const s=oslug(o),c=ocap(o);return `<div class="ctile cer" data-ep-coll="ceremony" data-ep-slug="${esc(s)}" data-zoom data-full="${full('awards',s)}"${c?` data-cap="${esc(c)}"`:''} tabindex="0" role="button" aria-label="${esc(c||L(T.ceremony))}"><img src="${thumb('awards',s)}" alt="${esc(c||L(T.ceremony))}" loading="lazy">${c?`<div class="ccap">${escHtml(c)}</div>`:''}</div>`;}).join(''));

 // Media: show the main (photographed) critic reviews inline; full filterable wall via "See all"
 // data-press must carry the TRUE index into PRESS (not the filtered position) so the
 // visual editor edits the right entry; build by mapping over PRESS and skipping non-avatars.
 const hasAvatar = PRESS.some(p=>p.avatar);
 $('reviewsMarquee').innerHTML = hasAvatar
   ? PRESS.map((p,i)=>p.avatar?reviewCardHTML(p,i):'').join('')
   : PRESS.slice(0,6).map((p,i)=>reviewCardHTML(p,i)).join('');
 $('videosCar').innerHTML = `<div class="videos${VIDEOS.length>8?'':' show-all'}" id="videosGrid">`+VIDEOS.map((v,i)=>`<div class="vid" data-video="${i}"><div class="frame" data-yt="${esc(v.id)}" tabindex="0" role="button" aria-label="${esc(L(v.t))}, ${L(T.video)}"><img src="${full('video-thumbs',v.id)}" alt="${esc(L(v.t))}" loading="lazy"><div class="play"><span aria-hidden="true">▶</span></div></div><div class="vbd"><div class="vt">${escHtml(L(v.t))}</div><div class="vs">${escHtml(v.s)}</div></div></div>`).join('')+`</div>`+(VIDEOS.length>8?`<div class="reviews-more"><button class="btn btn-ghost" id="videosAll">${L({hi:'सभी साक्षात्कार ('+VIDEOS.length+') →',en:'View all interviews ('+VIDEOS.length+') →'})}</button></div>`:'');
 $('pressCar').innerHTML = carousel(PRESSCLIP.slice(0,12).map(o=>{const s=oslug(o),c=ocap(o);return `<div class="ctile" data-ep-coll="pressclips" data-ep-slug="${esc(s)}" data-zoom data-full="${full('press',s)}"${c?` data-cap="${esc(c)}"`:''} tabindex="0" role="button" aria-label="${esc(c||L(T.press))}"><img src="${thumb('press',s)}" alt="${esc(c||L(T.press))}" loading="lazy">${c?`<div class="ccap">${escHtml(c)}</div>`:''}</div>`;}).join(''));

 // 2-D photo wall (events), two rows drifting opposite ways, each duplicated for seamless loop
 const WALL=EVENTS.slice(0,14); // lightweight animated preview; full set via "View all"
 const half=Math.ceil(WALL.length/2);
 const gslug=o=>typeof o==='string'?o:o.s;
 const gcap=o=>(o&&typeof o==='object'&&o.cap)?(L(o.cap)||''):'';
 const rowHTML=arr=>arr.map(o=>{const s=gslug(o),c=gcap(o);return `<div class="wimg" data-ep-coll="gallery" data-ep-slug="${esc(s)}" data-zoom data-full="${full('events',s)}"${c?` data-cap="${esc(c)}"`:''} tabindex="0" role="button" aria-label="${esc(c||L(T.event))}"><img src="${thumb('events',s)}" alt="${esc(c||L(T.event))}" loading="lazy">${c?`<div class="wcap">${escHtml(c)}</div>`:''}</div>`;}).join('');
 const r1=rowHTML(WALL.slice(0,half)), r2=rowHTML(WALL.slice(half));
 $('eventWall').innerHTML = `<div class="wrow lft">${r1}${r1}</div><div class="wrow rgt">${r2}${r2}</div>`;

 $('csocial').innerHTML = SOCIAL.map(s => `<a class="cs${s.mobile?' only-mobile':''}" href="${esc(safeUrl(s.href))}"${s.mobile?'':' target="_blank" rel="noopener noreferrer"'} aria-label="${esc(L(s.k))}"><span class="ico" aria-hidden="true">${ICON[s.ic]}</span><span class="lbl">${escHtml(L(s.k))}</span></a>`).join('');

 // Journey timeline (alternating, animated, with book/project thumbnails)
 if($('timelineWrap')){
  $('timelineWrap').innerHTML = MILESTONES.map((m,i)=>{
   return `<div class="tl-item" data-mile="${i}" style="--i:${i}" tabindex="0" role="group" aria-label="${esc(L(m.t))}">`+
     `<span class="tl-dot"></span>`+
     `<div class="tl-head"><span class="tl-yr lat">${escHtml(m.yr||'•')}</span><span class="tl-t">${escHtml(L(m.t))}</span></div>`+
     `<div class="tl-pop"><div class="tl-d">${escHtml(L(m.d))}</div></div>`+
   `</div>`;
  }).join('');
  wireTimeline();
 }

 // Appearances / events, cards
 if($('appearancesGrid')) $('appearancesGrid').innerHTML = APPEARANCES.map((a,i)=>{
   const link=a.link?`<a class="ev-link" href="${esc(safeUrl(a.link))}" target="_blank" rel="noopener noreferrer">${L(T.watch)} →</a>`:'';
   const place=[L(a.v),L(a.city)].filter(Boolean).map(escHtml).join(' · ');
   const src=a.thumb?(/^https?:/.test(a.thumb)?safeUrl(a.thumb):full('appearances',a.thumb)):'';
   const th=src?`<div class="ev-thumb"><img src="${esc(src)}" alt="${esc(L(a.t))}" loading="lazy"></div>`:'';
   return `<article class="ev-card${src?' has-thumb':''}" data-appear="${i}">${th}<div class="ev-body"><span class="ev-dt lat">${escHtml(L(a.dt)||'')}</span><div class="ev-t">${escHtml(L(a.t))}</div>${place?`<div class="ev-v">${place}</div>`:''}${link}</div></article>`;
 }).join('');

 // Notes / reflections
 if($('notesGrid')) $('notesGrid').innerHTML = NOTES.map(noteCardHTML).join('');

 injectBookSchema();
 wireCarousels();
 try{document.dispatchEvent(new Event('bd:rendered'));}catch(_){}
}

function wireCarousels(){
 document.querySelectorAll('.carousel').forEach(c=>{
  const tr=c.querySelector('.ctrack'),prev=c.querySelector('.carr-prev'),next=c.querySelector('.carr-next');
  if(!tr||!prev||!next) return;
  const upd=()=>{prev.disabled=tr.scrollLeft<8;next.disabled=tr.scrollLeft+tr.clientWidth>=tr.scrollWidth-8;};
  prev.onclick=()=>tr.scrollBy({left:-tr.clientWidth*0.85,behavior:'smooth'});
  next.onclick=()=>tr.scrollBy({left:tr.clientWidth*0.85,behavior:'smooth'});
  tr.onscroll=upd; upd();
 });
}

/* static (data-hi / data-en) text + aria swap */
function applyStatic(){
 document.documentElement.setAttribute('lang', LANG);
 document.querySelectorAll('[data-hi]').forEach(el=>{ el.innerHTML = el.getAttribute('data-'+LANG) ?? el.getAttribute('data-hi'); });
 document.querySelectorAll('[data-hi-aria]').forEach(el=>{ el.setAttribute('aria-label', el.getAttribute('data-'+LANG+'-aria') ?? el.getAttribute('data-hi-aria')); });
 document.querySelectorAll('[data-hi-ph]').forEach(el=>{ el.setAttribute('placeholder', el.getAttribute('data-'+LANG+'-ph') ?? el.getAttribute('data-hi-ph')); });
 const lt=$('langTog'); if(lt) lt.textContent = LANG==='hi' ? 'EN' : 'हिं';
}
function setLang(l){ LANG=l; try{localStorage.setItem('bd-lang',l)}catch(e){}; applyStatic(); renderAll(); renderStudio(); }

$('yr').textContent = new Date().getFullYear();
applyStatic(); renderAll();

/* ===== content.json loader (admin-managed; falls back to built-in defaults) ===== */
function applyTextOverrides(tx){
 if(!tx) return;
 for(const k in tx){const el=document.querySelector('[data-key="'+k+'"]');if(el&&tx[k]){if(tx[k].hi!=null)el.setAttribute('data-hi',tx[k].hi);if(tx[k].en!=null)el.setAttribute('data-en',tx[k].en);}}
}
(async function loadContent(){
 try{
  const _qp=new URLSearchParams(location.search);
  const file=(_qp.get('draft')==='1'||_qp.get('edit')==='1')?'content.draft.json':'content.json';
  const r=await fetch(file,{cache:'no-store'}); if(!r.ok) return;
  const c=await r.json(); if(!c||typeof c!=='object') return;
  window.__BD_CONTENT=c;
  if(Array.isArray(c.published))   PUBLISHED=c.published;
  if(Array.isArray(c.forthcoming)) FORTH=c.forthcoming;
  if(Array.isArray(c.films))       FILMS=c.films;
  if(Array.isArray(c.awards))      AWARDS=c.awards;
  if(Array.isArray(c.press))       PRESS=c.press;
  if(Array.isArray(c.videos))      VIDEOS=c.videos;
  if(Array.isArray(c.gallery))     EVENTS=c.gallery;
  if(Array.isArray(c.pressclips))  PRESSCLIP=c.pressclips;
  if(Array.isArray(c.ceremony))    CEREMONY=c.ceremony;
  if(Array.isArray(c.milestones))  MILESTONES=c.milestones;
  if(Array.isArray(c.appearances)) APPEARANCES=c.appearances;
  if(Array.isArray(c.notes))       NOTES=c.notes;
  if(c.settings){
   if(c.settings.palette){document.documentElement.setAttribute('data-palette',c.settings.palette);try{localStorage.getItem('bd-palette')||document.documentElement.setAttribute('data-palette',c.settings.palette)}catch(e){}}
   if(c.settings.newsletterAction){const f=$('nlForm'); if(f) f.action=c.settings.newsletterAction;}
   if(c.settings.newsletterBar===false){const b=$('nlBar'); if(b) b.hidden=true;}
   if(c.settings.newsletterRail===false){const r=$('nlRail'); if(r) r.hidden=true;}
   applyLayout(c.settings);
  }
  if(c.seo) applySeo(c.seo);
  if(c.texts) applyTextOverrides(c.texts);
  applyStatic(); renderAll();
 }catch(e){ /* keep built-in defaults */ }
 finally{ try{window.__BD_RENDERED=true;document.dispatchEvent(new Event('bd:rendered'));}catch(_){} }
})();

/* theme + lang toggles */
function setTheme(t){document.documentElement.setAttribute('data-theme',t);try{localStorage.setItem('bd-theme',t)}catch(e){}; syncStudio();}
$('themeTog').addEventListener('click',()=>setTheme(document.documentElement.getAttribute('data-theme')==='dark'?'light':'dark'));
$('langTog').addEventListener('click',()=>setLang(LANG==='hi'?'en':'hi'));
const lt2=$('langTogM'); if(lt2) lt2.addEventListener('click',()=>setLang(LANG==='hi'?'en':'hi'));
const tt2=$('themeTogM'); if(tt2) tt2.addEventListener('click',()=>setTheme(document.documentElement.getAttribute('data-theme')==='dark'?'light':'dark'));

/* media tabs */
document.querySelectorAll('#mediaTabs .tab').forEach(t=>t.addEventListener('click',()=>{
 document.querySelectorAll('#mediaTabs .tab').forEach(x=>{const on=x===t;x.classList.toggle('active',on);x.setAttribute('aria-selected',on);});
 const id=t.dataset.tab;
 document.querySelectorAll('#press .tabpanel').forEach(p=>p.classList.toggle('active',p.id==='tab-'+id));
 wireCarousels();
}));

/* quick-jump chips: scroll-spy */
const chipMap={};
document.querySelectorAll('#chips a').forEach(a=>{chipMap[a.getAttribute('href').slice(1)]=a;});
const spy=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){const a=chipMap[e.target.id];if(a){Object.values(chipMap).forEach(x=>x.classList.remove('active'));a.classList.add('active');}}}),{rootMargin:'-45% 0px -50% 0px'});
['about','books','forthcoming','films','awards','timeline','appearances','press','notes','gallery','contact'].forEach(id=>{const s=$(id);if(s)spy.observe(s);});

/* mobile menu (optional / legacy) */
const mm=$('mobileMenu'),menuTog=$('menuTog');
if(menuTog&&mm){
  menuTog.addEventListener('click',()=>{const open=mm.classList.toggle('open');menuTog.setAttribute('aria-expanded',open);});
  mm.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>{mm.classList.remove('open');menuTog.setAttribute('aria-expanded',false);}));
}

/* reveal + nav progress */
if(!('IntersectionObserver' in window)){
  document.querySelectorAll('.reveal,.shead').forEach(el=>el.classList.add('in'));
}else{
  const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}}),{threshold:.1});
  document.querySelectorAll('.reveal,.shead').forEach(el=>io.observe(el));
  /* safety net: the observer can miss its initial fire when elements are observed while still empty
     (filled later by renderAll). Reveal anything in/near the viewport on load + on scroll so the page
     is never left invisible, while keeping the scroll-fade for content further down. */
  const revealNear=()=>document.querySelectorAll('.reveal:not(.in),.shead:not(.in)').forEach(el=>{ if(el.getBoundingClientRect().top < (window.innerHeight||800)*0.97) el.classList.add('in'); });
  revealNear();
  window.addEventListener('scroll',revealNear,{passive:true});
  window.addEventListener('load',revealNear);
  document.addEventListener('bd:rendered',()=>setTimeout(revealNear,50));
  setTimeout(revealNear,400); setTimeout(revealNear,1200);
  /* hard safety net: guarantee the entire page is visible within ~1.6s even if the observer never fires */
  setTimeout(function(){ document.querySelectorAll('.reveal,.shead').forEach(function(el){ el.classList.add('in'); }); }, 1600);
}
/* Image preloader: once the hero is up, quietly fetch every below-the-fold image in the
   background (in gentle batches) so it is already cached by the time the visitor scrolls to it.
   Runs once; uses the browser cache (and Cloudflare's edge), so the real lazy <img> then loads instantly. */
(function(){
  let warmed=false;
  function warm(){
    if(warmed) return; warmed=true;
    const urls=[...new Set([...document.querySelectorAll('img[loading="lazy"]')].map(im=>im.getAttribute('src')).filter(Boolean))];
    let i=0;
    (function pump(){
      urls.slice(i,i+6).forEach(u=>{ const im=new Image(); im.src=u; });
      i+=6;
      if(i<urls.length) setTimeout(pump,250);
    })();
  }
  document.addEventListener('bd:rendered', ()=>setTimeout(warm,1200), {once:true});
  addEventListener('load', ()=>setTimeout(warm,2000));
})();
const nav=$('nav'),sp=$('sprog');
addEventListener('scroll',()=>{const h=document.documentElement,d=h.scrollHeight-h.clientHeight;sp.style.transform=`scaleX(${d>0?h.scrollTop/d:0})`;nav.classList.toggle('scrolled',h.scrollTop>10)},{passive:true});

/* Shared focus-trap helper: cycle Tab / Shift+Tab within a container's focusable
   children so keyboard users stay inside an open overlay (modal / lightbox) and
   embedded content (e.g. a YouTube iframe) remains reachable. */
const FOCUSABLE_SEL='a[href],button:not([disabled]),iframe,input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
function trapTab(e,container){
 if(e.key!=='Tab'||!container) return;
 const items=[...container.querySelectorAll(FOCUSABLE_SEL)].filter(el=>el.offsetParent!==null||el===document.activeElement);
 if(!items.length){ e.preventDefault(); return; }
 const first=items[0], last=items[items.length-1], active=document.activeElement;
 if(e.shiftKey){ if(active===first||!container.contains(active)){ e.preventDefault(); last.focus(); } }
 else { if(active===last||!container.contains(active)){ e.preventDefault(); first.focus(); } }
}
/* lightbox (images + youtube), keyboard accessible */
const lb=$('lb'),slot=$('lbslot'),lbx=$('lbx');
let lastFocus=null;
function openLB(html){lastFocus=document.activeElement;slot.innerHTML=html;lb.classList.add('show');lb.setAttribute('aria-hidden','false');lbx.focus();}
const openImg=(src,cap)=>openLB(`<figure class="lbfig"><img src="${esc(src)}" alt="${esc(cap||'')}">${cap?`<figcaption class="lbcap">${escHtml(cap)}</figcaption>`:''}</figure>`);
const openYT=id=>openLB(`<iframe class="lbvid" title="${L(T.video)}" src="https://www.youtube.com/embed/${id}?autoplay=1" frameborder="0" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>`);
function driveId(u){const s=String(u||'');const m=s.match(/\/d\/([\w-]+)/)||s.match(/[?&]id=([\w-]+)/);return m?m[1]:'';}
const openDrive=fid=>openLB(`<iframe class="lbvid" title="${L(T.video)}" src="https://drive.google.com/file/d/${fid}/preview" frameborder="0" allow="autoplay; encrypted-media; fullscreen" allowfullscreen></iframe>`);
function closeLB(){lb.classList.remove('show');lb.setAttribute('aria-hidden','true');slot.innerHTML='';if(lastFocus&&lastFocus.focus)lastFocus.focus();}
function activate(t){
 const yt=t.closest('[data-yt]'); if(yt){openYT(yt.getAttribute('data-yt'));return true;}
 const z=t.closest('[data-zoom]'); if(z){const img=z.querySelector('img'); const full=z.getAttribute('data-full')||(img&&img.src)||z.src; const nm=z.getAttribute('data-cap')||((String(full).match(/([^/?#]+)\.webp/)||[])[1]||'').replace(/-/g,' '); openImg(full, nm); return true;}
 return false;
}
document.addEventListener('click',e=>{activate(e.target);});
/* any YouTube link opens in the on-site player (lightbox) instead of redirecting away */
function ytId(u){const m=(u||'').match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/);return m?m[1]:null;}
document.addEventListener('click',e=>{const a=e.target.closest&&e.target.closest('a[href]');if(!a)return;const id=ytId(a.getAttribute('href'));if(id){e.preventDefault();openYT(id);}});
document.addEventListener('keydown',e=>{ if((e.key==='Enter'||e.key===' ')&&e.target.matches('[data-yt],[data-zoom]')){ e.preventDefault(); activate(e.target);} });
/* Notes "feature" cards (articles) open a synopsis lightbox; video cards use [data-yt] above */
function openNoteFeature(t){ const c=t.closest&&t.closest('.note-card.nc-article'); if(!c)return false; const n=NOTES[+c.dataset.note]; if(n){openFeature(n);return true;} return false; }
document.addEventListener('click',e=>{ openNoteFeature(e.target); });
document.addEventListener('keydown',e=>{ if((e.key==='Enter'||e.key===' ')&&e.target.matches('.note-card.nc-article')){ e.preventDefault(); openNoteFeature(e.target); } });
lbx.addEventListener('click',closeLB);
lb.addEventListener('click',e=>{if(e.target===lb)closeLB()});
addEventListener('keydown',e=>{ if(e.key==='Escape'){closeLB();$('studio').classList.remove('open');} if(e.key==='Tab'&&lb.classList.contains('show')){ trapTab(e,lb); } });

/* ===== detail modal (book / film) ===== */
const modal=document.createElement('div');modal.className='modal';modal.id='modal';modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');modal.innerHTML='<div class="modal-box" id="modalBox"></div>';document.body.appendChild(modal);
const modalBox=$('modalBox');let modalLast=null;
function openModal(html,wide){modalLast=document.activeElement;modalBox.className='modal-box'+(wide?' mb-wide':'');modalBox.innerHTML=`<button class="modal-x" id="modalX" aria-label="${L(T.close)}">×</button>`+html;modal.classList.add('show');modalBox.scrollTop=0;const x=$('modalX');x.onclick=closeModal;x.focus();}
function closeModal(){modal.classList.remove('show');modalBox.innerHTML='';if(modalLast&&modalLast.focus)modalLast.focus();}
modal.addEventListener('click',e=>{if(e.target===modal)closeModal();});
addEventListener('keydown',e=>{ if(!modal.classList.contains('show')) return; if(e.key==='Escape'){closeModal();return;} if(e.key==='Tab'){ trapTab(e,modalBox); } });
function openBookModal(i){const b=PUBLISHED[i];if(!b)return;
 openModal(`<div class="mb-grid">
   <div class="mb-cover${b.cov?'':' placeholder'}">${b.cov?`<img src="${full('covers',b.cov)}" alt="${esc(L(b.t))}">`:`${escHtml(L(b.t))}`}</div>
   <div>
     <div class="mb-gen">${escHtml(L(b.gen))}</div>
     <h3 class="mb-title">${escHtml(L(b.t))}</h3>
     <div class="mb-meta">${escHtml(L(b.meta))}</div>
     <div class="mb-body"><p>${escHtml(L(b.full)||L(b.bl))}</p></div>
     ${(function(){var nm=function(u){return /amazon/.test(u)?'Amazon':/flipkart/.test(u)?'Flipkart':/jainbook/.test(u)?'Jain Book Depot':/hindibook/.test(u)?'Hindi Book Centre':/storytel/.test(u)?'Storytel':L(T.buy);};var st=[];if(b.buy)st.push([nm(b.buy),safeUrl(b.buy)]);if(b.flipkart)st.push(['Flipkart',safeUrl(b.flipkart)]);if(b.publisher)st.push([L(T.publisher),safeUrl(b.publisher)]);(b.stores||[]).forEach(function(s){st.push([L(s.nm)||s.nm,safeUrl(s.url)]);});if(!st.length)st.push(['Amazon',AMZ(b.t.en)]);var seen={},u=st.filter(function(x){if(!x[1]||seen[x[1]])return false;seen[x[1]]=1;return true;});var btns=u.map(function(x,idx){return '<a class="bbtn'+(idx?' alt':'')+'" href="'+esc(x[1])+'" target="_blank" rel="noopener noreferrer">'+storeSvg(x[1])+escHtml(x[0])+'</a>';}).join('');if(b.listen)btns+='<a class="bbtn listen" href="https://www.storytel.com/in/search?query='+encodeURIComponent(b.t.en)+'" target="_blank" rel="noopener noreferrer">'+STOREICON.storytel+L(T.listen)+'</a>';return '<div class="mb-buylbl">'+L(T.whereBuy)+'</div><div class="mb-actions">'+btns+'</div>';})()}
     ${b.teaser?`<button class="bbtn teaser mb-teaser" data-teaser="${i}"><span aria-hidden="true">▶</span> ${L(T.teaser)}</button>`:''}
     <button class="mb-signed" data-signed="${esc(L(b.t))}">${L(T.signedCopy)}</button>
   </div></div>
   ${b.promos&&b.promos.length?`<div class="mb-promos"><div class="mb-buylbl">${L({hi:'झलकियाँ',en:'Glimpses'})}</div><div class="mb-certs">${b.promos.map(p=>`<div class="gi" data-zoom data-full="${full('covers',p)}" tabindex="0" role="button" aria-label="${esc(L(b.t))}"><img src="${thumb('covers',p)}" alt="${esc(L(b.t))}" loading="lazy"></div>`).join('')}</div></div>`:''}`);
}
function openFilmModal(i){const f=FILMS[i];if(!f)return;
 openModal(`<div style="padding:clamp(20px,3vw,32px)">
   <div class="mb-gen">${escHtml(L(f.ds))}</div>
   <h3 class="mb-title">${escHtml(L(f.nm))}</h3>
   ${f.awn?`<div class="mb-laurelrow">${laurel(f.awn)}</div>`:''}
   <div class="mb-body"><p>${escHtml(L(f.synopsis))}</p></div>
   ${f.fests&&f.fests.length?`<div class="mb-fests">${f.fests.map(x=>`<span class="mb-fest">${escHtml(x)}</span>`).join('')}</div>`:''}
   ${f.certs&&f.certs.length?`<div class="mb-certs">${f.certs.map(c=>`<div class="gi" data-zoom data-full="${full('films',c)}" tabindex="0" role="button" aria-label="${L(T.cert)}"><img src="${thumb('films',c)}" alt="${L(T.cert)}" loading="lazy"></div>`).join('')}</div>`:''}
 </div>`);
}
function openAwardModal(i){const a=AWARDS[i];if(!a)return;
 const lg=a.logo?(/^https?:/.test(a.logo)?safeUrl(a.logo):full('awardlogos',a.logo)):'';
 openModal(`<div class="aw-modal">${lg?`<div class="aw-modal-logo"><img src="${esc(lg)}" alt="${esc(L(a.by))}"></div>`:''}<div class="mb-gen">${escHtml(a.yr)}</div><h3 class="mb-title">${escHtml(L(a.nm))}</h3><div class="mb-meta">${escHtml(L(a.by))}</div>${L(a.sub)?`<div class="aw-for">${escHtml(L(a.sub))}</div>`:''}${L(a.desc)?`<div class="mb-body"><p>${escHtml(L(a.desc))}</p></div>`:''}</div>`);
}
document.addEventListener('click',e=>{
 if(e.target.closest('a,.bbtn,.carr-btn,[data-zoom],[data-yt]'))return;
 const bk=e.target.closest('.book'); if(bk){openBookModal(+bk.dataset.book);return;}
 const fc=e.target.closest('.fcard'); if(fc){openFilmModal(+fc.dataset.film);return;}
 const aw=e.target.closest('.awc.has-desc'); if(aw){openAwardModal(+aw.dataset.award);return;}
});
/* signed-copy request -> WhatsApp to the author, prefilled with the book title */
document.addEventListener('click',e=>{
 const sg=e.target.closest('.mb-signed'); if(!sg) return;
 const title=sg.getAttribute('data-signed')||'';
 const msg=(LANG==='hi'?`नमस्ते, मुझे '${title}' की हस्ताक्षरित प्रति चाहिए। कृपया विवरण साझा करें।`:`Hello, I'd like a signed copy of '${title}'. Could you please share the details?`);
 window.open('https://wa.me/919648208888?text='+encodeURIComponent(msg),'_blank','noopener');
});
/* book teaser -> play the trailer in the lightbox (Google Drive or YouTube) */
document.addEventListener('click',e=>{
 const t=e.target.closest('[data-teaser]'); if(!t) return;
 e.preventDefault(); closeModal();
 const b=PUBLISHED[+t.dataset.teaser]; if(!b||!b.teaser) return;
 const fid=driveId(b.teaser), yid=ytId(b.teaser);
 if(fid) openDrive(fid); else if(yid) openYT(yid); else window.open(b.teaser,'_blank','noopener');
});
document.addEventListener('keydown',e=>{
 if(e.key==='Enter'||e.key===' '){
  if(e.target.closest&&e.target.closest('a,button,.bbtn')) return; // let buttons handle themselves
  const bk=e.target.closest&&e.target.closest('.book'); if(bk){e.preventDefault();openBookModal(+bk.dataset.book);return;}
  const aw=e.target.closest&&e.target.closest('.awc.has-desc'); if(aw){e.preventDefault();openAwardModal(+aw.dataset.award);}
 }
});

/* newsletter promotions: dismissible top bar + floating side rail */
(function(){
 const goSub=()=>{const f=$('nlForm'); if(!f) return; f.scrollIntoView({behavior:'smooth',block:'center'}); const em=f.querySelector('input[type=email]'); if(em) setTimeout(()=>em.focus(),520);};
 const bar=$('nlBar'),rail=$('nlRail');
 let dismissed=false; try{const _nlt=parseInt(localStorage.getItem('bd-nlbar')||'0',10); dismissed=_nlt>0&&(Date.now()-_nlt)<14*864e5;}catch(e){} // bar reappears 14 days after dismissal; old '1' flag reads as ancient -> shows again
 if(bar && !dismissed) bar.hidden=false;
 if(rail) rail.hidden=false;
 const cta=$('nlBarCta'); if(cta) cta.addEventListener('click',goSub);
 if(rail) rail.addEventListener('click',goSub);
 const x=$('nlBarX'); if(x) x.addEventListener('click',()=>{if(bar)bar.hidden=true;try{localStorage.setItem('bd-nlbar',String(Date.now()))}catch(e){}});
 const f=$('nlForm');
 if(f && rail && 'IntersectionObserver' in window){ new IntersectionObserver(es=>es.forEach(e=>rail.classList.toggle('hide',e.isIntersecting)),{rootMargin:'0px 0px -10% 0px'}).observe(f); }
})();
const nlForm=$('nlForm'),nlMsg=$('nlMsg');
if(nlForm){nlForm.addEventListener('submit',async e=>{
  e.preventDefault();nlMsg.className='form-msg';nlMsg.textContent=LANG==='hi'?'जोड़ा जा रहा है…':'Subscribing…';
  try{
    const r=await fetch(nlForm.action,{method:'POST',body:new FormData(nlForm),headers:{'Accept':'application/json'}});
    if(r.ok){nlForm.reset();nlMsg.className='form-msg ok';nlMsg.textContent=LANG==='hi'?'धन्यवाद! आप जुड़ गए हैं।':'Thank you! You are now subscribed.';}
    else{nlMsg.className='form-msg err';nlMsg.textContent=LANG==='hi'?'क्षमा करें, अभी नहीं हो सका। कृपया पुनः प्रयास करें।':'Sorry, that did not work. Please try again.';}
  }catch(_){nlMsg.className='form-msg err';nlMsg.textContent=LANG==='hi'?'नेटवर्क त्रुटि।':'Network error.';}
});}

/* ===== Hidden Studio panel ===== */
const studio=document.createElement('div');
studio.className='studio';studio.id='studio';studio.setAttribute('role','dialog');studio.setAttribute('aria-modal','false');
document.body.appendChild(studio);
function renderStudio(){
 studio.setAttribute('aria-label', L(T.studioTitle));
 studio.innerHTML=`
  <h4>${L(T.studioTitle)} <button class="sx" aria-label="${L(T.close)}">×</button></h4>
  <div class="hint">${L(T.studioHint)}</div>
  <div class="swatches">${PALETTES.map(p=>`<button class="sw" data-pal="${p.id}" title="${L(p.nm)}" aria-label="${L(p.nm)}" style="background:${p.c}"><span class="dot" aria-hidden="true">${L(p.nm)}</span></button>`).join('')}</div>
  <div class="modes"><button data-mode="light">${L(T.day)}</button><button data-mode="dark">${L(T.night)}</button></div>`;
 studio.querySelectorAll('.sw').forEach(b=>b.addEventListener('click',()=>setPalette(b.dataset.pal)));
 studio.querySelectorAll('.modes button').forEach(b=>b.addEventListener('click',()=>setTheme(b.dataset.mode)));
 studio.querySelector('.sx').addEventListener('click',()=>studio.classList.remove('open'));
 syncStudio();
}
function setPalette(id){document.documentElement.setAttribute('data-palette',id);try{localStorage.setItem('bd-palette',id)}catch(e){}; syncStudio();}
function syncStudio(){
  const pal=document.documentElement.getAttribute('data-palette')||'terracotta';
  const mode=document.documentElement.getAttribute('data-theme')||'light';
  studio.querySelectorAll('.sw').forEach(b=>b.setAttribute('aria-pressed', b.dataset.pal===pal));
  studio.querySelectorAll('.modes button').forEach(b=>{b.classList.toggle('on', b.dataset.mode===mode);b.setAttribute('aria-pressed', b.dataset.mode===mode);});
}
renderStudio();
const toggleStudio=()=>{const open=studio.classList.toggle('open');studio.setAttribute('aria-modal',open);if(open)studio.querySelector('.sw').focus();};
addEventListener('keydown',e=>{ if(e.key==='`'){ const tn=(e.target.tagName||'').toLowerCase(); if(tn==='input'||tn==='textarea'||e.target.isContentEditable) return; toggleStudio(); } });
if(location.hash==='#studio')toggleStudio();
let dotClicks=0,dotTimer=null;const dot=document.querySelector('.foot-dot');
if(dot)dot.addEventListener('click',()=>{dotClicks++;clearTimeout(dotTimer);dotTimer=setTimeout(()=>dotClicks=0,600);if(dotClicks>=3){dotClicks=0;toggleStudio()}});

/* reviews wall */
const reviewsAllBtn=$('reviewsAll'); if(reviewsAllBtn) reviewsAllBtn.addEventListener('click',openReviewsWall);
const galleryAllBtn=$('galleryAll'); if(galleryAllBtn) galleryAllBtn.addEventListener('click',openGalleryGrid);
const pressAllBtn=$('pressAll'); if(pressAllBtn) pressAllBtn.addEventListener('click',openPressGrid);
/* "View all interviews" reveals the rest of the video grid in place (delegated: the button is re-rendered) */
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('#videosAll');if(b){const g=$('videosGrid');if(g)g.classList.add('show-all');const w=b.closest('.reviews-more');if(w)w.style.display='none';}});
/* (reviews filter now lives inside the full-width "See all reviews" modal) */

/* Wikipedia profile popup (replaces the old inline "full biography") */
const WIKI_PATH="M12.09 13.119c-.936 1.932-2.217 4.548-2.853 5.728-.616 1.074-1.127.931-1.532.029-1.406-3.321-4.293-9.144-5.651-12.409-.251-.601-.441-.987-.619-1.139-.181-.15-.554-.24-1.122-.271C.103 5.033 0 4.982 0 4.898v-.455l.052-.045c.924-.005 5.401 0 5.401 0l.051.045v.434c0 .119-.075.176-.225.176l-.564.031c-.485.029-.727.164-.727.436 0 .135.053.33.166.601 1.082 2.646 4.818 10.521 4.818 10.521l.136.046 2.411-4.81-.482-1.067-1.658-3.264s-.318-.654-.428-.872c-.728-1.443-.712-1.518-1.447-1.617-.207-.023-.313-.05-.313-.149v-.468l.06-.045h4.292l.113.037v.451c0 .105-.076.15-.227.15l-.308.047c-.792.061-.661.381-.136 1.422l1.582 3.252 1.758-3.504c.293-.64.233-.801.111-.947-.07-.084-.305-.22-.812-.24l-.201-.021c-.052 0-.098-.015-.145-.051-.045-.031-.067-.076-.067-.129v-.427l.061-.045c1.247-.008 4.043 0 4.043 0l.059.045v.436c0 .121-.059.178-.193.178-.646.03-.782.095-1.023.439-.12.186-.375.589-.646 1.039l-2.301 4.273-.065.135 2.792 5.712.17.048 4.396-10.438c.154-.422.129-.722-.064-.895-.197-.172-.346-.273-.857-.295l-.42-.016c-.061 0-.105-.014-.152-.045-.043-.029-.072-.075-.072-.119v-.436l.059-.045h4.961l.041.045v.437c0 .119-.074.18-.209.18-.648.03-1.127.18-1.443.421-.314.255-.557.616-.736 1.067 0 0-4.043 9.258-5.426 12.339-.525 1.007-1.053.917-1.503-.031-.571-1.171-1.773-3.786-2.646-5.71l.053-.036z";
let _wikiCache=null;
function wikiFoot(url){return `<div class="wiki-foot"><a class="btn btn-fill" href="${url}" target="_blank" rel="noopener noreferrer">${L({hi:'विकिपीडिया पर पूरा लेख पढ़ें ↗',en:'Read the full article on Wikipedia ↗'})}</a><span class="wiki-src">${L({hi:'स्रोत: विकिपीडिया, CC BY-SA',en:'Source: Wikipedia, CC BY-SA'})}</span></div>`;}
async function openWikiModal(){
 const TITLE='Author_Name', PAGE='https://en.wikipedia.org/wiki/Author_Name';
 const head=`<div class="wiki-head"><span class="wiki-logo"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="${WIKI_PATH}"/></svg></span><div class="wiki-htext"><div class="wiki-kick">Wikipedia</div><h3 class="wiki-title">${L({hi:'लेखक नाम',en:'Author Name'})}</h3></div></div>`;
 openModal(`<div class="wiki-modal">${head}<div class="wiki-body"><p class="wiki-loading">${L({hi:'विकिपीडिया से लोड हो रहा है…',en:'Loading from Wikipedia…'})}</p></div></div>`);
 let data=_wikiCache;
 if(!data){ try{ const r=await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(TITLE)}`,{headers:{accept:'application/json'}}); if(r.ok){ const j=await r.json(); if(j&&j.extract){ data=_wikiCache=j; } } }catch(e){} }
 const box=modalBox.querySelector('.wiki-body'); if(!box) return;
 if(!data){ box.innerHTML=`<p class="wiki-extract">${L({hi:'विवरण अभी लोड नहीं हो सका। नीचे दिए लिंक से विकिपीडिया पर देखें।',en:'Could not load the summary right now. Use the link below to read it on Wikipedia.'})}</p>`+wikiFoot(PAGE); return; }
 const desc=data.description?`<div class="wiki-desc">${esc(data.description)}</div>`:'';
 const th=(data.thumbnail&&data.thumbnail.source)?`<img class="wiki-thumb" src="${esc(data.thumbnail.source)}" alt="" loading="lazy">`:'';
 const url=(data.content_urls&&data.content_urls.desktop&&data.content_urls.desktop.page)||PAGE;
 box.innerHTML=`${desc}${th}<p class="wiki-extract">${esc(data.extract)}</p>`+wikiFoot(url);
}
const bioWiki=$('bioWiki');
if(bioWiki) bioWiki.addEventListener('click',e=>{ e.preventDefault(); openWikiModal(); });

/* ===== layout (section order / visibility) + SEO, applied from content ===== */
const SECTION_IDS=['about','books','forthcoming','films','awards','timeline','appearances','press','notes','gallery','contact'];
const SEO_MAP={
 title:()=>document.querySelector('title'),
 description:()=>document.querySelector('meta[name="description"]'),
 ogTitle:()=>document.querySelector('meta[property="og:title"]'),
 ogDesc:()=>document.querySelector('meta[property="og:description"]'),
 twTitle:()=>document.querySelector('meta[name="twitter:title"]'),
 twDesc:()=>document.querySelector('meta[name="twitter:description"]')
};
/* focal point: slug -> "x% y%" object-position, applied to any rendered image of that
   slug so fixed-size (object-fit:cover) slots keep the chosen subject in frame. Works
   for live visitors, not just the editor. */
var FOCAL={}, IMAGES={}, IMGBOX={};
function applyFocal(){ try{ var f=FOCAL||{}; document.querySelectorAll('img').forEach(function(im){ var s=im.getAttribute('src')||''; if(s.indexOf('assets/')<0) return; var m=s.match(/([^/?#]+)\.webp/); im.style.objectPosition=(m&&f[m[1]])||''; }); }catch(e){} }
/* replaceable static section images: img[data-img-key] -> settings.images[key]=slug, applied for live visitors */
function applyImages(){ try{ var mp=IMAGES||{}; document.querySelectorAll('img[data-img-key]').forEach(function(el){ var k=el.getAttribute('data-img-key'); var dir=el.getAttribute('data-img-dir')||'photos'; var slug=mp[k]; if(slug){ var want='assets/'+dir+'/'+slug+'.webp'; if((el.getAttribute('src')||'').split('?')[0]!==want) el.setAttribute('src',want); } }); }catch(e){} }
/* in-place size + position for editable images: settings.imgbox[key]={w:<%width>,x:<%translateX>,y:<%translateY>} */
function applyImgBox(){ try{ var b=IMGBOX||{}; document.querySelectorAll('img[data-img-key]').forEach(function(el){ var o=b[el.getAttribute('data-img-key')]; if(o&&o.w){ el.style.width=o.w+'%'; el.style.maxWidth='none'; } else { el.style.width=''; el.style.maxWidth=''; } var tx=(o&&o.x)||0, ty=(o&&o.y)||0; el.style.transform=(tx||ty)?('translate('+tx+'%,'+ty+'%)'):''; }); }catch(e){} }
document.addEventListener('bd:rendered',function(){ applyImages(); applyImgBox(); applyFocal(); });
function applyLayout(s){
 const main=$('main'); if(!main||!s) return;
 FOCAL=(s&&s.focal)||{}; IMAGES=(s&&s.images)||{}; IMGBOX=(s&&s.imgbox)||{};
 const editMode=/[?&]edit=1/.test(location.search);
 if(Array.isArray(s.sectionOrder)) s.sectionOrder.forEach(id=>{const el=$(id); if(el&&el.parentNode===main) main.appendChild(el);});
 const hidden=new Set(s.sectionHidden||[]);
 SECTION_IDS.forEach(id=>{const el=$(id); if(!el)return; const chip=document.querySelector('#chips a[href="#'+id+'"]'); const h=hidden.has(id);
   if(h){el.setAttribute('data-bd-hidden','1'); el.style.display=editMode?'':'none'; if(chip)chip.style.display=editMode?'':'none';}
   else {el.removeAttribute('data-bd-hidden'); el.style.display=''; if(chip)chip.style.display='';}});
}
function applySeo(seo){
 if(!seo) return;
 for(const k in SEO_MAP){ if(seo[k]==null) continue; const el=SEO_MAP[k](); if(!el) continue; if(el.tagName==='TITLE'){el.textContent=seo[k];} else {el.setAttribute('content',seo[k]);} }
 if(seo.title) document.title=seo.title;
}
function bdReadSeo(){
 const o={}; for(const k in SEO_MAP){ const el=SEO_MAP[k](); if(!el) continue; o[k]=el.tagName==='TITLE'?el.textContent:el.getAttribute('content'); } return o;
}
function bdSectionState(){
 const main=$('main'); const present=SECTION_IDS.filter(id=>$(id)&&$(id).parentNode===main);
 present.sort((a,b)=>($(a).compareDocumentPosition($(b))&Node.DOCUMENT_POSITION_FOLLOWING)?-1:1);
 return {order:present, hidden:present.filter(id=>$(id).getAttribute('data-bd-hidden')==='1')};
}

/* ===== Studio bridge (used only by the in-place editor, studio.js) ===== */
function bdBuildContent(){
 const texts={};
 document.querySelectorAll('[data-key]').forEach(el=>{const k=el.getAttribute('data-key');texts[k]={hi:el.getAttribute('data-hi')||'',en:el.getAttribute('data-en')||''};});
 const ss=bdSectionState();
 return {
  settings:{palette:document.documentElement.getAttribute('data-palette')||'terracotta',lang:LANG,sectionOrder:ss.order,sectionHidden:ss.hidden,focal:FOCAL,images:IMAGES,imgbox:IMGBOX},
  seo:bdReadSeo(),
  texts,
  published:PUBLISHED, forthcoming:FORTH, films:FILMS, awards:AWARDS,
  press:PRESS, videos:VIDEOS, gallery:EVENTS, pressclips:PRESSCLIP, ceremony:CEREMONY,
  milestones:MILESTONES, appearances:APPEARANCES, notes:NOTES
 };
}
/* replace the whole in-memory content (used by the editor's undo/redo) and re-render */
function bdLoadContent(c){
 if(!c||typeof c!=='object') return;
 if(Array.isArray(c.published))   PUBLISHED=c.published;
 if(Array.isArray(c.forthcoming)) FORTH=c.forthcoming;
 if(Array.isArray(c.films))       FILMS=c.films;
 if(Array.isArray(c.awards))      AWARDS=c.awards;
 if(Array.isArray(c.press))       PRESS=c.press;
 if(Array.isArray(c.videos))      VIDEOS=c.videos;
 if(Array.isArray(c.gallery))     EVENTS=c.gallery;
 if(Array.isArray(c.pressclips))  PRESSCLIP=c.pressclips;
 if(Array.isArray(c.ceremony))    CEREMONY=c.ceremony;
 if(Array.isArray(c.milestones))  MILESTONES=c.milestones;
 if(Array.isArray(c.appearances)) APPEARANCES=c.appearances;
 if(Array.isArray(c.notes))       NOTES=c.notes;
 if(c.settings){
  if(c.settings.palette) document.documentElement.setAttribute('data-palette',c.settings.palette);
  // Undo/redo bridge: if the snapshot captured a language, restore it before re-rendering
  // so applyStatic()/renderAll() below reflect the snapshot's language too.
  if((c.settings.lang==='hi'||c.settings.lang==='en')&&c.settings.lang!==LANG){ LANG=c.settings.lang; try{localStorage.setItem('bd-lang',LANG)}catch(e){} }
  applyLayout(c.settings);
 }
 if(c.seo) applySeo(c.seo);
 if(c.texts) applyTextOverrides(c.texts);
 applyStatic(); renderAll();
}
window.__BD={
 roots:()=>({published:PUBLISHED,forthcoming:FORTH,films:FILMS,awards:AWARDS,press:PRESS,videos:VIDEOS,gallery:EVENTS,pressclips:PRESSCLIP,ceremony:CEREMONY,milestones:MILESTONES,appearances:APPEARANCES,notes:NOTES}),
 rerender:()=>{applyStatic();renderAll();applyImages();applyImgBox();applyFocal();},
 focal:()=>FOCAL,
 images:()=>IMAGES,
 imgbox:()=>IMGBOX,
 build:bdBuildContent,
 load:bdLoadContent,
 lang:()=>LANG,
 sections:()=>SECTION_IDS.slice(),
 readSeo:bdReadSeo,
 applySeo:applySeo,
 applyLayout:applyLayout
};
