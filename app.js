(function(){'use strict';
const VER='1.4.1';
/* ================= utils ================= */
const $=(s,r)=>(r||document).querySelector(s), $$=(s,r)=>Array.from((r||document).querySelectorAll(s));
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const p2=n=>String(n).padStart(2,'0');
const ymd=d=>{d=d||new Date();return d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate())};
const today=()=>ymd(new Date());
const pd=s=>{const a=s.split('-');return new Date(+a[0],a[1]-1,+a[2])};
const md=s=>{if(!s)return '';const d=typeof s==='string'?pd(s.slice(0,10)):new Date(s);return (d.getMonth()+1)+'.'+p2(d.getDate())};
const hm=d=>{d=d instanceof Date?d:new Date(d);return p2(d.getHours())+':'+p2(d.getMinutes())};
const ym=d=>{d=d||new Date();return d.getFullYear()+'-'+p2(d.getMonth()+1)};
const dayDiff=(a,b)=>Math.round((pd(b)-pd(a))/864e5);
const addDays=(s,n)=>{const d=pd(s);d.setDate(d.getDate()+n);return ymd(d)};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const fmtN=n=>Number(n||0).toLocaleString('en-US');
const CN='〇一二三四五六七八九';
function cnNum(n){n=Math.floor(n);if(n<0)return '负'+cnNum(-n);if(n<10)return CN[n];if(n<20)return '十'+(n%10?CN[n%10]:'');if(n<100)return CN[Math.floor(n/10)]+'十'+(n%10?CN[n%10]:'');if(n<1000){const h=Math.floor(n/100),r=n%100;return CN[h]+'百'+(r?(r<10?'零'+CN[r]:(r<20?'一':'')+cnNum(r)):'')}return String(n)}
const WD='日一二三四五六';
const MONTH_EN=['JANUARY','FEBRUARY','MARCH','APRIL','MAY','JUNE','JULY','AUGUST','SEPTEMBER','OCTOBER','NOVEMBER','DECEMBER'];
function hash(s){let h=2166136261;s=String(s);for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0}
function rng(seed){let a=hash(seed)||1;return()=>{a^=a<<13;a>>>=0;a^=a>>17;a^=a<<5;a>>>=0;return a/4294967296}}
const fmtDur=s=>{s=Math.max(0,Math.round(s));return Math.floor(s/60)+':'+p2(s%60)};
function relLeft(ms){if(ms<=0)return '已到';const m=Math.ceil(ms/6e4);if(m<60)return m+'分钟';const h=Math.floor(m/60);if(h<24)return h+'小时'+(m%60?m%60+'分':'');const d=Math.floor(h/24);return d+'天'+(h%24?h%24+'小时':'')}

/* ================= store ================= */
const PFX='tk:';
const DB={
 get(k,d){try{const v=localStorage.getItem(PFX+k);return v==null?(typeof d==='function'?d():d):JSON.parse(v)}catch(e){return typeof d==='function'?d():d}},
 set(k,v){try{localStorage.setItem(PFX+k,JSON.stringify(v));return true}catch(e){toast('存储空间已满，请在 设置 → 备份 导出后清理');return false}},
 del(k){localStorage.removeItem(PFX+k)},
 keys(){const r=[];for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k&&k.startsWith(PFX))r.push(k.slice(PFX.length))}return r}
};
const list=(k)=>DB.get(k,[]);
function upsert(k,item){const a=list(k);const i=a.findIndex(x=>x.id===item.id);if(i>=0)a[i]=item;else a.unshift(item);DB.set(k,a);return item}
function remove(k,id){DB.set(k,list(k).filter(x=>x.id!==id))}
const setting=(k,d)=>{const s=DB.get('settings',{});return s[k]===undefined?d:s[k]};
const setSetting=(k,v)=>{const s=DB.get('settings',{});s[k]=v;DB.set('settings',s)};

/* blobs in IndexedDB (photos, audio) */
const Blob$={db:null,
 open(){if(this.db)return Promise.resolve(this.db);return new Promise((res,rej)=>{if(!window.indexedDB)return rej('no idb');const r=indexedDB.open('tsukimidai',1);r.onupgradeneeded=()=>r.result.createObjectStore('b');r.onsuccess=()=>{this.db=r.result;res(this.db)};r.onerror=()=>rej(r.error)})},
 put(id,blob){return this.open().then(db=>new Promise((res,rej)=>{const t=db.transaction('b','readwrite');t.objectStore('b').put(blob,id);t.oncomplete=()=>res(id);t.onerror=()=>rej(t.error)}))},
 get(id){return this.open().then(db=>new Promise((res)=>{const t=db.transaction('b');const q=t.objectStore('b').get(id);q.onsuccess=()=>res(q.result||null);q.onerror=()=>res(null)})).catch(()=>null)},
 del(id){if(!id)return Promise.resolve();return this.open().then(db=>new Promise(res=>{const t=db.transaction('b','readwrite');t.objectStore('b').delete(id);t.oncomplete=()=>res()})).catch(()=>{})},
 all(){return this.open().then(db=>new Promise(res=>{const out={};const t=db.transaction('b');const c=t.objectStore('b').openCursor();c.onsuccess=()=>{const cur=c.result;if(cur){out[cur.key]=cur.value;cur.continue()}else res(out)}})).catch(()=>({}))},
 clear(){return this.open().then(db=>new Promise(res=>{const t=db.transaction('b','readwrite');t.objectStore('b').clear();t.oncomplete=()=>res()})).catch(()=>{})}
};
const urlCache={};
function fitBig(root){requestAnimationFrame(()=>{$$('.dsu,.dsp,.num',root).forEach(el=>{if(el.closest('svg'))return;const cs=getComputedStyle(el);let fs=parseFloat(cs.fontSize);if(fs<19||cs.display==='inline')return;const min=Math.max(14,fs*.55);let n=0;while(el.scrollWidth>el.clientWidth+1&&fs>min&&n++<12){fs-=2;el.style.fontSize=fs+'px'}})})}
function hydrate(root){fitBig(root);$$('[data-blob]',root).forEach(el=>{const id=el.getAttribute('data-blob');if(!id)return;const set=u=>{if(el.tagName==='IMG')el.src=u;else if(el.tagName==='AUDIO')el.src=u;else el.style.backgroundImage='url('+u+')'};if(urlCache[id])return set(urlCache[id]);Blob$.get(id).then(b=>{if(b){urlCache[id]=URL.createObjectURL(b);set(urlCache[id])}})})}
const phImg=(id,cls,st)=>'<div class="ph '+(cls||'')+'" style="'+(st||'')+'">'+(id?'<img data-blob="'+id+'" alt="">':'')+'</div>';
function pickFile(accept,multiple){return new Promise(res=>{const i=document.createElement('input');i.type='file';i.accept=accept;if(multiple)i.multiple=true;i.style.display='none';document.body.appendChild(i);i.onchange=()=>{res(Array.from(i.files||[]));i.remove()};i.addEventListener('cancel',()=>{res([]);i.remove()});i.click();setTimeout(()=>{},0)})}
function shrinkImage(file,max){max=max||1000;return new Promise((res)=>{const u=URL.createObjectURL(file);const im=new Image();im.onload=()=>{let w=im.naturalWidth,h=im.naturalHeight;const s=Math.min(1,max/Math.max(w,h));w=Math.round(w*s);h=Math.round(h*s);const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(im,0,0,w,h);URL.revokeObjectURL(u);c.toBlob(b=>res(b||file),'image/jpeg',.78)};im.onerror=()=>{URL.revokeObjectURL(u);res(file)};im.src=u})}
async function pickPhoto(){const f=(await pickFile('image/*'))[0];if(!f)return null;const b=await shrinkImage(f,1000);const id='img_'+uid();await Blob$.put(id,b);return id}

/* ================= icons ================= */
const P={
 back:'<path d="M15 5l-7 7 7 7"/>',
 more:'<circle cx="5.5" cy="12" r=".9" fill="#1d1d1d"/><circle cx="12" cy="12" r=".9" fill="#1d1d1d"/><circle cx="18.5" cy="12" r=".9" fill="#1d1d1d"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',
 x:'<path d="M6 6l12 12M18 6 6 18"/>',
 check:'<path d="m5 12.5 4.5 4.5L19 7.5"/>',
 play:'<path d="M8 5.5v13l10.5-6.5z"/>',
 pause:'<path d="M9 5v14M15 5v14"/>',
 prev:'<path d="M7 5v14M18 5.5 9.5 12l8.5 6.5z"/>',
 next:'<path d="M17 5v14M6 5.5l8.5 6.5L6 18.5z"/>',
 rew:'<path d="m12 6-6 6 6 6M18 6l-6 6 6 6"/>',
 fwd:'<path d="m6 6 6 6-6 6M12 6l6 6-6 6"/>',
 cam:'<rect x="3.5" y="7" width="17" height="11.5" rx="2"/><circle cx="12" cy="12.7" r="3.2"/><path d="M9 7l1.2-2h3.6L15 7"/>',
 mic:'<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5"/>',
 send:'<path d="M5 12h13M13 6l6 6-6 6"/>',
 edit:'<path d="M5 19h4L19 9l-4-4L5 15z"/>',
 trash:'<path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/>',
 left:'<path d="M14 6l-6 6 6 6"/>',right:'<path d="M10 6l6 6-6 6"/>',
 penpal:'<rect x="4" y="6" width="16" height="12" rx="1.5"/><path d="m4.5 7 7.5 6 7.5-6"/>',
 kissa:'<path d="M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z"/><path d="M16 10.5h1.5a2.3 2.3 0 0 1 0 4.6H16M8.5 3.5c-.6 1 .6 1.6 0 2.8M12 3.5c-.6 1 .6 1.6 0 2.8"/>',
 dreams:'<path d="M17.5 14.5A7 7 0 0 1 9.5 4.5a7.5 7.5 0 1 0 8 10z"/><path d="M17 4.5v3M15.5 6h3"/>',
 film:'<rect x="3.5" y="7" width="17" height="11" rx="2"/><circle cx="13" cy="12.5" r="3"/><path d="M6.5 7V5.5h4V7M17 9.5h1"/>',
 books:'<path d="M4 5.5c3-1 5.5-.8 8 1 2.5-1.8 5-2 8-1V18c-3-1-5.5-.8-8 1-2.5-1.8-5-2-8-1z"/><path d="M12 6.5V19"/>',
 walk:'<circle cx="13" cy="4.8" r="1.6"/><path d="m10 21 2.2-6 2.6 2.5V21M8 12l2.5-4.5 3.5 1 2 3 2.5.5M12.2 15l-1.7-7.5"/>',
 haiku:'<path d="M7 3.5v17M12 6.5v11M17 4.5v9"/>',
 settings:'<circle cx="12" cy="12" r="3"/><path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4 18 18M6 18l1.6-1.6M16.4 7.6 18 6"/>',
 moon:'<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="#1d1d1d"/>',
 kigo:'<path d="M5 19c4-1 9-6 12-14-6 1-11 6-12 14z"/><path d="M5 19l7-7"/>',
 train:'<rect x="6" y="3.5" width="12" height="13" rx="3"/><path d="M6 10.5h12M9 20l1.5-3.5M15 20l-1.5-3.5"/><circle cx="9.5" cy="13.5" r=".6"/><circle cx="14.5" cy="13.5" r=".6"/>',
 sento:'<path d="M4 13h16v2a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M8.5 4c-1 1.3 1 2.2 0 3.6M12 3c-1 1.3 1 2.2 0 3.6M15.5 4c-1 1.3 1 2.2 0 3.6"/>',
 menu:'<path d="M4 12h16a8 8 0 0 1-16 0z"/><path d="M9 4.5 11 11M15 4l-1.5 7"/>',
 records:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.5"/><path d="M12 7a5 5 0 0 1 5 5"/>',
 cinema:'<rect x="4" y="9" width="16" height="10" rx="1.5"/><path d="m4 9 15-4.5.5 2.2M8 7.8l2.5 1.2M13 6.3l2.5 1.3"/>',
 voice:'<rect x="3.5" y="7" width="17" height="10" rx="2"/><circle cx="8.5" cy="12" r="2"/><circle cx="15.5" cy="12" r="2"/><path d="M8.5 14h7"/>',
 garden:'<rect x="4" y="12" width="16" height="7" rx="1"/><path d="M8 12V9.5a2 2 0 0 1 4 0V12M14.5 12V7"/><circle cx="14.5" cy="5.5" r="1.5"/>',
 lost:'<path d="M6 9h12l-1 11H7z"/><path d="M9 9a3 3 0 0 1 6 0"/><path d="M11 14.5a1.2 1.2 0 1 1 1.5 1.2V17"/>',
 snack:'<path d="M7 7 17 17M5.5 8.5l3-3 10 10-3 3z"/><path d="M5.5 8.5 4 7M8.5 5.5 7 4M15.5 18.5 17 20M18.5 15.5 20 17"/>',
 stars:'<path d="m12 4 2.3 5 5.2.6-3.9 3.6 1 5.3L12 15.8l-4.6 2.7 1-5.3L4.5 9.6l5.2-.6z"/>',
 plants:'<path d="M7 14h10l-1.3 6H8.3z"/><path d="M12 14V8M12 9.5c0-3-2-4.5-5-4.5 0 3 2 4.5 5 4.5zM12 8c0-2.5 1.7-3.8 4.5-3.8 0 2.5-1.7 3.8-4.5 3.8z"/>',
 reading:'<path d="M5 19.5V6.5A1.5 1.5 0 0 1 6.5 5h11A1.5 1.5 0 0 1 19 6.5v8a1.5 1.5 0 0 1-1.5 1.5H9z"/><path d="M9 9.5h6M9 12.5h4"/>',
 sky:'<path d="M7.5 18a4 4 0 0 1-.4-8A5.5 5.5 0 0 1 17.6 11 3.5 3.5 0 0 1 17 18z"/>',
 calc:'<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 12h16"/><circle cx="8" cy="8" r="1.2"/><circle cx="12" cy="16" r="1.2"/><circle cx="16" cy="8" r="1.2"/><circle cx="8" cy="16" r="1.2"/>',
 phone:'<path d="M6.5 4h3l1.5 4-2 1.3a10 10 0 0 0 5.7 5.7l1.3-2 4 1.5v3a2 2 0 0 1-2.2 2A16 16 0 0 1 4.5 6.2 2 2 0 0 1 6.5 4z"/>',
 msg:'<path d="M12 4.5c4.7 0 8 2.9 8 6.6s-3.3 6.6-8 6.6c-.9 0-1.8-.1-2.6-.3L5.5 19l1-3.3C5 14.5 4 12.9 4 11.1 4 7.4 7.3 4.5 12 4.5z"/>',
 diary:'<path d="M6 4h11a1 1 0 0 1 1 1v15H7a1 1 0 0 1-1-1z"/><path d="M6 17h12M10 8h5M10 11h3"/>',
 cal:'<rect x="4" y="5.5" width="16" height="14" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
 season:'<path d="M12 3v18M4.5 7.5l15 9M19.5 7.5l-15 9"/><path d="m10 4.5 2 1.5 2-1.5M10 19.5l2-1.5 2 1.5"/>',
 sun:'<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>',
 psun:'<path d="M8 8.5a4 4 0 0 1 7.2-.4"/><path d="M8 4v1.3M3.5 9H5M4.8 5.2l1 1M7.5 19a4 4 0 0 1-.4-8A5.5 5.5 0 0 1 17.6 12 3.5 3.5 0 0 1 17 19z"/>',
 rain:'<path d="M7.5 15a4 4 0 0 1-.4-8A5.5 5.5 0 0 1 17.6 8 3.5 3.5 0 0 1 17 15z"/><path d="m9 17.5-1 2.5M13 17.5l-1 2.5M17 17.5l-1 2.5"/>',
 snow:'<path d="M7.5 14a4 4 0 0 1-.4-8A5.5 5.5 0 0 1 17.6 7 3.5 3.5 0 0 1 17 14z"/><circle cx="8.5" cy="18" r=".7"/><circle cx="12" cy="19.5" r=".7"/><circle cx="15.5" cy="18" r=".7"/>',
 fog:'<path d="M4 9h16M6 13h12M4 17h16"/>',
 thunder:'<path d="M7.5 15a4 4 0 0 1-.4-8A5.5 5.5 0 0 1 17.6 8 3.5 3.5 0 0 1 17 15z"/><path d="m12.5 13-2 4h3l-2 4"/>',
 drop:'<path d="M12 4c3 4 5 6.5 5 9a5 5 0 0 1-10 0c0-2.5 2-5 5-9z"/>',
 tape:'<rect x="3.5" y="7" width="17" height="10" rx="2"/><circle cx="8.5" cy="12" r="2"/><circle cx="15.5" cy="12" r="2"/><path d="M8.5 14h7"/>'
};
const ico=(n,cls)=>'<svg class="l '+(cls||'')+'" viewBox="0 0 24 24">'+(P[n]||'')+'</svg>';

/* ================= UI kit ================= */
let toastT;
function toast(m,ms){let t=$('.toast');if(!t){t=document.createElement('div');t.className='toast';document.body.appendChild(t)}t.textContent=m;requestAnimationFrame(()=>t.classList.add('in'));clearTimeout(toastT);toastT=setTimeout(()=>t.classList.remove('in'),ms||2200)}
/* ================= full height (iOS web app) ================= */
(function(){const st=()=>navigator.standalone===true||(window.matchMedia&&matchMedia('(display-mode: standalone)').matches);
 const ios=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 function fit(){const de=document.documentElement;if(!ios||!st()){de.style.removeProperty('--apph');return}
  const land=window.innerWidth>window.innerHeight;const sh=land?Math.min(screen.width,screen.height):Math.max(screen.width,screen.height);
  de.style.setProperty('--apph',Math.max(window.innerHeight,sh)+'px')}
 fit();window.addEventListener('resize',fit);window.addEventListener('orientationchange',()=>setTimeout(fit,300));window.addEventListener('pageshow',fit);
})();
/* ================= auto update ================= */
(function(){let busy=false,last=0;
 async function chk(force){const n=Date.now();if(busy||(!force&&n-last<60000))return;busy=true;last=n;
  try{const r=await fetch('version.txt?t='+n,{cache:'no-store'});if(!r.ok)return;const v=(await r.text()).trim();
   if(v&&v!==VER&&/^[\d.]+$/.test(v)){toast('发现新版本 '+v+'，正在更新…',3000);
    setTimeout(()=>{const u=location.pathname+'?u='+encodeURIComponent(v)+(location.search.indexOf('sim')>=0?'&sim':'');location.replace(u)},900)}
  }catch(e){}finally{busy=false}}
 window.addEventListener('load',()=>setTimeout(()=>chk(true),1500));
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)chk(false)});
 window.addEventListener('focus',()=>chk(false));
 setInterval(()=>{if(!document.hidden)chk(false)},5*60000);
 window.__tkCheckUpdate=()=>chk(true);
})();
function confirmBox(msg,okLabel,danger){return new Promise(res=>{const sh=document.createElement('div');sh.className='shade al';const a=document.createElement('div');a.className='alert';a.innerHTML='<p>'+esc(msg)+'</p><div class="ab"><button data-r="0">取消</button><button data-r="1" class="'+(danger?'danger':'')+'">'+esc(okLabel||'确定')+'</button></div>';document.body.append(sh,a);requestAnimationFrame(()=>{sh.classList.add('in');a.classList.add('in')});const close=r=>{sh.classList.remove('in');a.classList.remove('in');setTimeout(()=>{sh.remove();a.remove()},250);res(r)};a.onclick=e=>{const b=e.target.closest('button');if(b)close(b.dataset.r==='1')};sh.onclick=()=>close(false)})}
/* sheet({title, html, ok:'保存', onOk(body)->false keeps, onMount(body,close)}) */
function sheet(o){const sh=document.createElement('div');sh.className='shade';const s=document.createElement('div');s.className='sheet';s.innerHTML='<div class="sh"><button class="cx">'+(o.cancel||'取消')+'</button><b>'+esc(o.title||'')+'</b><button class="ok">'+(o.ok===null?'':esc(o.ok||'保存'))+'</button></div><div class="sb">'+(o.html||'')+'</div>';document.body.append(sh,s);const body=$('.sb',s);let closed=false;
 const close=()=>{if(closed)return;closed=true;s.classList.remove('in');sh.classList.remove('in');setTimeout(()=>{sh.remove();s.remove()},320);o.onClose&&o.onClose()};
 requestAnimationFrame(()=>{sh.classList.add('in');s.classList.add('in')});
 sh.onclick=close;$('.cx',s).onclick=close;
 $('.ok',s).onclick=async()=>{if(o.ok===null)return;if(o.onOk){const r=await o.onOk(body,close);if(r===false)return}close()};
 // swipe down to close
 let sy=null;$('.sh',s).addEventListener('touchstart',e=>{sy=e.touches[0].clientY},{passive:true});$('.sh',s).addEventListener('touchend',e=>{if(sy!=null&&e.changedTouches[0].clientY-sy>60)close();sy=null});
 o.onMount&&o.onMount(body,close);hydrate(body);return {el:s,body,close}}
function menu(title,items){sheet({title,ok:null,html:'<div class="menu">'+items.map((it,i)=>'<button class="mi2 '+(it.danger?'danger':'')+'" data-i="'+i+'"><span>'+esc(it.l)+'</span>'+ico('right')+'</button>').join('')+'</div>',onMount(b,close){b.onclick=e=>{const x=e.target.closest('[data-i]');if(x){close();setTimeout(()=>items[+x.dataset.i].fn(),180)}}}})}

/* form fields: [{k,l,t:'text|textarea|number|date|time|select|chips|multi|range|stars|dots|toggle|photo|tags',o:[...],ph,min,max,step,unit,sug}] */
function fieldHTML(f,v){const id='f_'+f.k;const L=f.l?'<label>'+esc(f.l)+'</label>':'';
 if(v==null)v=f.d!==undefined?f.d:'';
 switch(f.t){
 case 'textarea':return '<div class="fld">'+L+'<textarea data-k="'+f.k+'" rows="'+(f.rows||4)+'" placeholder="'+esc(f.ph||'')+'">'+esc(v)+'</textarea></div>';
 case 'select':return '<div class="fld">'+L+'<select data-k="'+f.k+'">'+f.o.map(o=>{const [a,b]=Array.isArray(o)?o:[o,o];return '<option value="'+esc(a)+'"'+(String(a)===String(v)?' selected':'')+'>'+esc(b)+'</option>'}).join('')+'</select></div>';
 case 'chips':return '<div class="fld">'+L+'<div class="seg" data-k="'+f.k+'" data-t="chips" data-v="'+esc(v)+'">'+f.o.map(o=>{const [a,b]=Array.isArray(o)?o:[o,o];return '<span class="tag'+(String(a)===String(v)?' on':'')+'" data-v="'+esc(a)+'">'+esc(b)+'</span>'}).join('')+'</div></div>';
 case 'multi':{const arr=Array.isArray(v)?v:[];return '<div class="fld">'+L+'<div class="seg" data-k="'+f.k+'" data-t="multi">'+f.o.map(o=>'<span class="tag'+(arr.includes(o)?' on':'')+'" data-v="'+esc(o)+'">'+esc(o)+'</span>').join('')+'</div></div>'}
 case 'range':return '<div class="fld">'+L+'<input type="range" data-k="'+f.k+'" min="'+f.min+'" max="'+f.max+'" step="'+(f.step||1)+'" value="'+esc(v)+'"><span class="rv">'+esc(v)+(f.unit||'')+'</span></div>';
 case 'stars':return '<div class="fld">'+L+'<div class="stars" data-k="'+f.k+'" data-t="stars" data-v="'+(v||0)+'">'+[1,2,3,4,5].map(i=>'<b class="'+(i<=v?'on':'')+'" data-v="'+i+'">★</b>').join('')+'</div></div>';
 case 'dots':return '<div class="fld">'+L+'<div class="dots5" data-k="'+f.k+'" data-t="dots" data-v="'+(v||0)+'">'+[1,2,3,4,5].map(i=>'<b class="'+(i==v?'on':'')+'" data-v="'+i+'"></b>').join('')+'</div>'+(f.hint?'<div class="sub" style="margin-top:6px">'+esc(f.hint)+'</div>':'')+'</div>';
 case 'toggle':return '<div class="fld rowf">'+L+'<span class="tgl'+(v?' on':'')+'" data-k="'+f.k+'" data-t="toggle"></span></div>';
 case 'photo':return '<div class="fld">'+L+'<div class="phpick" data-k="'+f.k+'" data-t="photo" data-v="'+esc(v||'')+'">'+phImg(v)+'<button type="button" class="obtn sm" data-pick>'+(f.ph||'从相册选择')+'</button><button type="button" class="obtn sm" data-clear style="'+(v?'':'display:none')+'">移除</button></div></div>';
 case 'tags':{const arr=Array.isArray(v)?v:[];return '<div class="fld">'+L+'<div class="tagin" data-k="'+f.k+'" data-t="tags">'+arr.map(t=>'<span class="tag on" data-v="'+esc(t)+'">'+esc(t)+' ×</span>').join('')+'<input type="text" enterkeyhint="done" placeholder="'+esc(f.ph||'输入后按回车')+'"></div>'+(f.sug&&f.sug.length?'<div class="tags sug">'+f.sug.map(t=>'<span class="tag" data-sug="'+esc(t)+'">+ '+esc(t)+'</span>').join('')+'</div>':'')+'</div>'}
 default:return '<div class="fld">'+L+'<input type="'+(f.t||'text')+'" data-k="'+f.k+'" value="'+esc(v)+'" placeholder="'+esc(f.ph||'')+'"'+(f.t==='number'?' inputmode="decimal" step="any"':'')+(f.t==='url'?' autocapitalize="off" autocorrect="off"':'')+'></div>';
 }}
function bindFields(b,fields){
 b.addEventListener('click',async e=>{const tg=e.target;
  const chip=tg.closest('.seg .tag');if(chip){const g=chip.parentNode;if(g.dataset.t==='chips'){$$('.tag',g).forEach(x=>x.classList.remove('on'));chip.classList.add('on');g.dataset.v=chip.dataset.v;g.dispatchEvent(new Event('change',{bubbles:true}))}else chip.classList.toggle('on');return}
  const st=tg.closest('.stars b,.dots5 b');if(st){const g=st.parentNode;const v=+st.dataset.v;g.dataset.v=v;$$('b',g).forEach(x=>{const xv=+x.dataset.v;x.classList.toggle('on',g.dataset.t==='stars'?xv<=v:xv===v)});return}
  const tgl=tg.closest('.tgl');if(tgl){tgl.classList.toggle('on');tgl.dispatchEvent(new Event('change',{bubbles:true}));return}
  if(tg.closest('[data-pick]')){const w=tg.closest('.phpick');w.dataset.busy=Date.now();const id=await pickPhoto().catch(()=>null);delete w.dataset.busy;if(id){w.dataset.v=id;$('.ph',w).outerHTML=phImg(id);hydrate(w);$('[data-clear]',w).style.display=''}return}
  if(tg.closest('[data-clear]')){const w=tg.closest('.phpick');w.dataset.v='';$('.ph',w).outerHTML=phImg('');tg.closest('[data-clear]').style.display='none';return}
  const tt=tg.closest('.tagin .tag');if(tt){tt.remove();return}
  const sg=tg.closest('[data-sug]');if(sg){const w=sg.closest('.fld').querySelector('.tagin');addTag(w,sg.dataset.sug);return}
 });
 const addTag=(w,t)=>{t=t.trim();if(!t)return;if($$('.tag',w).some(x=>x.dataset.v===t))return;const s=document.createElement('span');s.className='tag on';s.dataset.v=t;s.textContent=t+' ×';w.insertBefore(s,$('input',w))};
 $$('.tagin input',b).forEach(inp=>{inp.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===','||e.key==='，'){e.preventDefault();addTag(inp.parentNode,inp.value);inp.value=''}});inp.addEventListener('blur',()=>{if(inp.value.trim()){addTag(inp.parentNode,inp.value);inp.value=''}})});
 $$('input[type=range]',b).forEach(r=>{const f=fields.find(x=>x.k===r.dataset.k)||{};r.oninput=()=>{r.nextElementSibling.textContent=r.value+(f.unit||'')}});
}
function readFields(b,fields){const o={};fields.forEach(f=>{const el=$('[data-k="'+f.k+'"]',b);if(!el)return;
 switch(f.t){case 'chips':o[f.k]=el.dataset.v;break;case 'multi':o[f.k]=$$('.tag.on',el).map(x=>x.dataset.v);break;case 'stars':case 'dots':o[f.k]=+el.dataset.v||0;break;case 'toggle':o[f.k]=el.classList.contains('on');break;case 'photo':o[f.k]=el.dataset.v||'';break;case 'tags':{const inp=$('input',el);const arr=$$('.tag',el).map(x=>x.dataset.v);if(inp.value.trim())arr.push(inp.value.trim());o[f.k]=arr;break}
 case 'number':case 'range':o[f.k]=el.value===''?'':Number(el.value);break;default:o[f.k]=el.value.trim()}});return o}
/* formSheet({title, fields, data, onSave(vals)->false, onDelete}) */
function formSheet(o){const data=o.data||{};return sheet({title:o.title,ok:o.ok||'保存',html:(o.top||'')+o.fields.map(f=>fieldHTML(f,data[f.k])).join('')+(o.onDelete?'<button class="del" data-del>删除</button>':'')+(o.bottom||''),
 onMount(b,close){bindFields(b,o.fields);if(o.onDelete)$('[data-del]',b).onclick=async()=>{if(await confirmBox('确定删除吗？','删除',true)){o.onDelete();close()}};o.onMount&&o.onMount(b,close)},
 onOk(b){const bz=$('.phpick[data-busy]',b);if(bz&&Date.now()-bz.dataset.busy<15000){toast('照片还在处理，稍等一下');return false}const v=readFields(b,o.fields);for(const f of o.fields){if(f.req&&(v[f.k]===''||v[f.k]==null)){toast('请填写「'+f.l+'」');return false}}return o.onSave(v)}})}
const emptyHTML=(icon,t,s,btn,act)=>'<div class="empty"><div class="ic">'+ico(icon)+'</div><div class="et">'+esc(t)+'</div><div class="es">'+s+'</div>'+(btn?'<button class="obtn" data-act="'+act+'">'+ico('plus')+esc(btn)+'</button>':'')+'</div>';
const capRow=(a,b)=>'<div class="caprow"><span class="cap">'+a+'</span><span class="cap">'+(b||'')+'</span></div>';
const segBars=(v,n)=>{n=n||5;let s='<div class="bars">';for(let i=1;i<=n;i++)s+='<i class="'+(i<=v?'on':'')+'"></i>';return s+'</div>'};

/* ================= astronomy ================= */
const RAD=Math.PI/180;
const jdOf=ms=>ms/864e5+2440587.5, msOf=jd=>(jd-2440587.5)*864e5;
function sunLon(jd){const T=(jd-2451545)/36525;const L0=280.46646+36000.76983*T+.0003032*T*T;const M=(357.52911+35999.05029*T-.0001537*T*T)*RAD;const C=(1.914602-.004817*T-.000014*T*T)*Math.sin(M)+(.019993-.000101*T)*Math.sin(2*M)+.000289*Math.sin(3*M);const om=(125.04-1934.136*T)*RAD;let l=L0+C-.00569-.00478*Math.sin(om);return ((l%360)+360)%360}
const JQ=['春分','清明','谷雨','立夏','小满','芒种','夏至','小暑','大暑','立秋','处暑','白露','秋分','寒露','霜降','立冬','小雪','大雪','冬至','小寒','大寒','立春','雨水','惊蛰'];
const JQPY=['CHUNFEN','QINGMING','GUYU','LIXIA','XIAOMAN','MANGZHONG','XIAZHI','XIAOSHU','DASHU','LIQIU','CHUSHU','BAILU','QIUFEN','HANLU','SHUANGJIANG','LIDONG','XIAOXUE','DAXUE','DONGZHI','XIAOHAN','DAHAN','LICHUN','YUSHUI','JINGZHE'];
const JQD=['昼夜平分，燕子回来的时节。','天清地明，适合出门踏青。','雨生百谷，牡丹开了。','夏天开始，万物渐长。','麦粒渐满，还未全熟。','有芒的麦子可收，稻子可种。','一年中白昼最长的一天。','暑气初起，蝉声渐密。','一年最热的时候。','秋意初现，早晚有了凉意。','暑气到此为止。','草叶上开始有了露珠。','昼夜再次平分，桂花香了。','露水更凉，菊花开了。','开始有霜，树叶渐黄。','冬天开始，收藏的时节。','开始下雪，雪量还小。','开始积雪的时节。','白昼最短，此后日渐长。','天气渐冷，尚未到极点。','一年最冷的时候。','春天开始，东风解冻。','雪少雨多，草木萌动。','春雷惊醒冬眠的虫。'];
const JQL=['春分前后，北半球的白昼开始长过黑夜。','清明时节，草木新绿，天地清朗。','最后一个春天的节气，雨水滋养百谷。','告别春天，日照渐长，雷雨渐多。','北方的麦子开始灌浆，南方雨水丰沛。','忙着收麦、忙着插秧的时节。','太阳直射北回归线，影子最短。','热风吹来，夏天真正开始了。','湿热交蒸，萤火虫在草丛里亮起来。','暑热未退，但风里已经有一丝秋。','炎热离开，天高云淡起来。','夜里转凉，清晨的草叶挂着露水。','秋高气爽，昼夜再一次一样长。','气温更低，露水快要凝成霜。','秋天最后一个节气，霜落枫红。','水开始结冰，地开始冻。','寒潮南下，北方开始飘雪。','群山积雪，平地也开始飘雪。','北半球白昼最短，一阳来复。','寒气渐深，但还不是最冷。','冰天雪地，转眼又是新的一年。','东风送暖，冰雪开始融化。','降雪变成降雨，草木开始萌芽。','春雷乍动，蛰伏的虫子醒来。'];
const HOU=['玄鸟至','雷乃发声','始电','桐始华','田鼠化为鴽','虹始见','萍始生','鸣鸠拂其羽','戴胜降于桑','蝼蝈鸣','蚯蚓出','王瓜生','苦菜秀','靡草死','麦秋至','螳螂生','鵙始鸣','反舌无声','鹿角解','蜩始鸣','半夏生','温风至','蟋蟀居宇','鹰始挚','腐草为萤','土润溽暑','大雨时行','凉风至','白露降','寒蝉鸣','鹰乃祭鸟','天地始肃','禾乃登','鸿雁来','玄鸟归','群鸟养羞','雷始收声','蛰虫坯户','水始涸','鸿雁来宾','雀入大水为蛤','菊有黄华','豺乃祭兽','草木黄落','蛰虫咸俯','水始冰','地始冻','雉入大水为蜃','虹藏不见','天气上升','闭塞成冬','鹖鴠不鸣','虎始交','荔挺出','蚯蚓结','麋角解','水泉动','雁北乡','鹊始巢','雉始雊','鸡始乳','征鸟厉疾','水泽腹坚','东风解冻','蛰虫始振','鱼陟负冰','獭祭鱼','候雁北','草木萌动','桃始华','仓庚鸣','鹰化为鸠'];
const JQF=['春笋 · 荠菜 · 香椿','青团 · 螺蛳 · 艾草','香椿 · 春茶 · 樱桃','蚕豆 · 鸭蛋 · 樱桃','苦菜 · 枇杷 · 黄瓜','杨梅 · 青梅 · 桑葚','凉面 · 荔枝 · 西瓜','绿豆汤 · 莲藕 · 黄鳝','西瓜 · 仙草 · 冬瓜','桃子 · 秋茄 · 莲子','鸭子 · 龙眼 · 秋梨','龙眼 · 番薯 · 白露茶','桂花糕 · 螃蟹 · 芋头','菊花茶 · 柿子 · 芝麻','柿子 · 栗子 · 萝卜','饺子 · 羊肉 · 山药','腊肉 · 糍粑 · 白菜','柚子 · 萝卜 · 白菜','饺子 · 汤圆 · 南瓜','腊八粥 · 糯米饭 · 菜饭','年糕 · 八宝饭 · 腊味','春饼 · 萝卜 · 韭菜','春笋 · 荠菜 · 红枣粥','梨 · 春韭 · 豆芽'];
const seasonOf=i=>(i>=21||i<=2)?0:(i<=8?1:(i<=14?2:3));
const SEAS=['春','夏','秋','冬'],SEAS_EN=['SPRING','SUMMER','AUTUMN','WINTER'];
const jqCache={};
function jqYear(y){if(jqCache[y])return jqCache[y];const base=jdOf(Date.UTC(y,2,20,12));const out=[];
 for(let i=0;i<24;i++){const tgt=i*15;let est=base+i*365.2422/24;let a=est-12,b=est+12;const f=jd=>((sunLon(jd)-tgt+540)%360)-180;
  for(let k=0;k<50;k++){const m=(a+b)/2;if(f(m)>0)b=m;else a=m}const ms=msOf((a+b)/2);const cn=new Date(ms+8*3600e3);out.push({i,name:JQ[i],ms,y:cn.getUTCFullYear(),m:cn.getUTCMonth()+1,d:cn.getUTCDate()})}
 return jqCache[y]=out}
function jqAround(now){now=now||Date.now();const y=new Date(now).getFullYear();const all=[].concat(jqYear(y-1),jqYear(y),jqYear(y+1)).sort((a,b)=>a.ms-b.ms);let k=0;for(let j=0;j<all.length;j++){if(all[j].ms<=now)k=j}return {cur:all[k],next:all[k+1],prev:all[k-1],all,k}}
const jqMD=t=>t.m+'.'+t.d;

/* moon (Meeus ch.49) */
function truePhase(k,ph){k+=ph;const T=k/1236.85,T2=T*T,T3=T2*T,T4=T3*T;let jd=2451550.09766+29.530588861*k+.00015437*T2-.00000015*T3+.00000000073*T4;
 const E=1-.002516*T-.0000074*T2;const M=(2.5534+29.1053567*k-.0000014*T2-.00000011*T3)*RAD;const Mp=(201.5643+385.81693528*k+.0107582*T2+.00001238*T3-.000000058*T4)*RAD;const F=(160.7108+390.67050284*k-.0016118*T2-.00000227*T3+.000000011*T4)*RAD;const Om=(124.7746-1.56375588*k+.0020672*T2+.00000215*T3)*RAD;const s=Math.sin,c=Math.cos;
 if(ph===0||ph===.5){const nw=ph===0;jd+=(nw?-.4072:-.40614)*s(Mp)+(nw?.17241:.17302)*E*s(M)+(nw?.01608:.01614)*s(2*Mp)+(nw?.01039:.01043)*s(2*F)+(nw?.00739:.00734)*E*s(Mp-M)-(nw?.00514:.00515)*E*s(Mp+M)+(nw?.00208:.00209)*E*E*s(2*M)-.00111*s(Mp-2*F)-.00057*s(Mp+2*F)+.00056*E*s(2*Mp+M)-.00042*s(3*Mp)+.00042*E*s(M+2*F)+.00038*E*s(M-2*F)-.00024*E*s(2*Mp-M)-.00017*s(Om)}
 else{jd+=-.62801*s(Mp)+.17172*E*s(M)-.01183*E*s(Mp+M)+.00862*s(2*Mp)+.00804*s(2*F)+.00454*E*s(Mp-M)+.00204*E*E*s(2*M)-.0018*s(Mp-2*F)-.0007*s(Mp+2*F)-.0004*s(3*Mp)-.00034*E*s(2*Mp-M)+.00032*E*s(M+2*F)+.00032*E*s(M-2*F)-.00028*E*E*s(Mp+2*M)+.00027*E*s(2*Mp+M)-.00017*s(Om);const W=.00306-.00038*E*c(M)+.00026*c(Mp)-.00002*c(Mp-M)+.00002*c(Mp+M)+.00002*c(2*F);jd+=ph===.25?W:-W}
 return msOf(jd)}
const PH_N=['新月','上弦','满月','下弦'];
function moonEvents(from,to){const k0=Math.floor((jdOf(from)-2451550.09766)/29.530588861)-1;const ev=[];for(let k=k0;k<=k0+Math.ceil((to-from)/864e5/29.5)+2;k++)[0,.25,.5,.75].forEach((p,i)=>{const ms=truePhase(k,p);if(ms>=from&&ms<to)ev.push({ms,t:i,n:PH_N[i]})});return ev.sort((a,b)=>a.ms-b.ms)}
const MOON_NAMES=[['新月','朔'],['既朔','纤月'],['三日月','眉月'],['三日月','眉月'],['若月','蛾眉月'],['若月','蛾眉月'],['夕月','黄昏月'],['夕月','黄昏月'],['上弦月','弓张月'],['九日月','宵月'],['十日夜','宵月'],['十一夜','宵月'],['十二夜','待宵前'],['十三夜','栗名月'],['小望月','待宵'],['满月','望月'],['十六夜','既望'],['立待月','十七夜'],['居待月','十八夜'],['寝待月','卧待月'],['更待月','二十日月'],['二十日余月','亥中月'],['下弦月','弓张月'],['下弦月','二十三夜'],['有明月','晓月'],['有明月','晓月'],['晓月','残月'],['晓月','残月'],['晦月','残月'],['晦','朔前']];
function moonInfo(ms){ms=ms||Date.now();const ev=moonEvents(ms-40*864e5,ms+40*864e5);let lastNew=null,next=null,near=null;ev.forEach(e=>{if(e.t===0&&e.ms<=ms)lastNew=e;if(e.ms>ms&&!next)next=e;if(Math.abs(e.ms-ms)<.6*864e5)near=e});
 const age=(ms-lastNew.ms)/864e5;const syn=29.530588;const p=age/syn;const illum=(1-Math.cos(2*Math.PI*p))/2;
 let nm=MOON_NAMES[clamp(Math.round(age),0,29)];if(near){nm=near.t===0?['新月','朔']:near.t===1?['上弦月','弓张月']:near.t===2?['满月','望月']:['下弦月','弓张月']}
 const dn=(next.ms-ms)/864e5;const dtxt=dn<1?(dn*24<1?'不到一小时':Math.round(dn*24)+'小时'):(dn<1.5?'一天':cnNum(Math.round(dn))+'天');
 const nextFull=ev.find(e=>e.t===2&&e.ms>ms);
 return {age,p,illum,name:nm[0],alias:nm[1],next,nextTxt:'距'+next.n+' 还有'+dtxt,nextFull,waxing:p<.5}}
function moonSVG(age,size,stroke){const r=size/2-1,cx=size/2,cy=size/2;const p=age/29.530588;const c=Math.cos(2*Math.PI*p);const rx=Math.max(.01,r*Math.abs(c));const wax=p<.5;
 let d;if(wax)d='M'+cx+' '+(cy-r)+'A'+r+' '+r+' 0 0 1 '+cx+' '+(cy+r)+'A'+rx+' '+r+' 0 0 '+(c>0?0:1)+' '+cx+' '+(cy-r)+'Z';else d='M'+cx+' '+(cy-r)+'A'+r+' '+r+' 0 0 0 '+cx+' '+(cy+r)+'A'+rx+' '+r+' 0 0 '+(c>0?1:0)+' '+cx+' '+(cy-r)+'Z';
 return '<svg viewBox="0 0 '+size+' '+size+'" width="'+size+'" height="'+size+'" style="display:block"><circle cx="'+cx+'" cy="'+cy+'" r="'+r+'" fill="#1d1d1d"/><path d="'+d+'" fill="#f2f2ef"/><circle cx="'+cx+'" cy="'+cy+'" r="'+r+'" fill="none" stroke="#1d1d1d" stroke-width="'+(stroke||1.2)+'"/></svg>'}

/* ================= weather ================= */
const WX={0:['晴','CLEAR','sun'],1:['晴间多云','MOSTLY CLEAR','psun'],2:['多云','CLOUDY','psun'],3:['阴','OVERCAST','sky'],45:['雾','FOG','fog'],48:['雾凇','RIME FOG','fog'],51:['毛毛雨','DRIZZLE','rain'],53:['毛毛雨','DRIZZLE','rain'],55:['毛毛雨','DRIZZLE','rain'],56:['冻毛毛雨','DRIZZLE','rain'],57:['冻毛毛雨','DRIZZLE','rain'],61:['小雨','LIGHT RAIN','rain'],63:['中雨','RAIN','rain'],65:['大雨','HEAVY RAIN','rain'],66:['冻雨','FREEZING RAIN','rain'],67:['冻雨','FREEZING RAIN','rain'],71:['小雪','LIGHT SNOW','snow'],73:['中雪','SNOW','snow'],75:['大雪','HEAVY SNOW','snow'],77:['雪粒','SNOW GRAINS','snow'],80:['阵雨','SHOWERS','rain'],81:['阵雨','SHOWERS','rain'],82:['强阵雨','SHOWERS','rain'],85:['阵雪','SNOW SHOWERS','snow'],86:['阵雪','SNOW SHOWERS','snow'],95:['雷雨','THUNDER','thunder'],96:['雷雨','THUNDER','thunder'],99:['雷雨','THUNDER','thunder']};
const wxOf=c=>WX[c]||['—','—','sky'];
const MANUAL_WX=[['晴','CLEAR','sun'],['多云','CLOUDY','psun'],['阴','OVERCAST','sky'],['雨','RAIN','rain'],['雪','SNOW','snow'],['雾','FOG','fog'],['雷雨','THUNDER','thunder']];
const Weather={
 get(){return DB.get('wx',null)},
 city(){return setting('city',null)},
 async fetch(force){const c=this.city();if(!c)return null;const w=this.get();if(!force&&w&&w.src==='api'&&w.cityId===c.id&&Date.now()-w.ts<30*6e4)return w;
  const u='https://api.open-meteo.com/v1/forecast?latitude='+c.lat+'&longitude='+c.lon+'&current=temperature_2m,weather_code,cloud_cover,relative_humidity_2m,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,sunset,sunrise,cloud_cover_mean&timezone=auto&forecast_days=7';
  const ctl=new AbortController();const t=setTimeout(()=>ctl.abort(),9000);
  try{const r=await fetch(u,{signal:ctl.signal});clearTimeout(t);if(!r.ok)throw 0;const j=await r.json();
   const d=j.daily;const out={src:'api',ts:Date.now(),cityId:c.id,temp:Math.round(j.current.temperature_2m),code:j.current.weather_code,cloud:j.current.cloud_cover,hum:j.current.relative_humidity_2m,wind:j.current.wind_speed_10m,hi:Math.round(d.temperature_2m_max[0]),lo:Math.round(d.temperature_2m_min[0]),sunset:d.sunset[0],sunrise:d.sunrise[0],days:d.time.map((x,i)=>({date:x,code:d.weather_code[i],hi:Math.round(d.temperature_2m_max[i]),lo:Math.round(d.temperature_2m_min[i]),cloud:d.cloud_cover_mean?d.cloud_cover_mean[i]:null}))};
   DB.set('wx',out);return out}catch(e){clearTimeout(t);return null}},
 view(){const w=this.get();if(!w)return null;if(w.src==='manual'){const m=MANUAL_WX.find(x=>x[0]===w.desc)||MANUAL_WX[1];return {temp:w.temp,desc:m[0],en:m[1],icon:m[2],hi:w.hi,lo:w.lo,manual:true,ts:w.ts}}const x=wxOf(w.code);return {temp:w.temp,desc:x[0],en:x[1],icon:x[2],hi:w.hi,lo:w.lo,ts:w.ts,days:w.days,cloud:w.cloud,sunset:w.sunset}},
 manualSheet(after){const w=this.get()||{};const v=w.src==='manual'?w:{};formSheet({title:'手动填写天气',fields:[{k:'desc',l:'天气',t:'chips',o:MANUAL_WX.map(x=>x[0]),d:'多云'},{k:'temp',l:'现在气温 °C',t:'number',ph:'8'},{k:'hi',l:'最高 °C',t:'number'},{k:'lo',l:'最低 °C',t:'number'}],data:v,onSave:x=>{if(x.temp===''){toast('请填写气温');return false}DB.set('wx',{src:'manual',ts:Date.now(),desc:x.desc||'多云',temp:x.temp,hi:x.hi===''?x.temp:x.hi,lo:x.lo===''?x.temp:x.lo});toast('已记下今天的天气');after&&after()}})},
 citySheet(after){const s=sheet({title:'天气城市',ok:null,html:'<div class="fld"><label>城市名</label><div style="display:flex;gap:8px;align-items:center"><input class="inp" id="cq" type="text" placeholder="例如：上海 / 东京 / London" enterkeyhint="search"><button class="obtn sm fill" id="cgo">搜索</button></div></div><div id="cres"></div><div class="sub" style="margin-top:16px">天气数据来自 Open-Meteo，免费、无需账号。若网络不通，可以 <u id="cman">手动填写</u>。</div>'+(this.city()?'<button class="del" id="cdel">不再显示天气城市</button>':''),onMount:(b,close)=>{
  const go=async()=>{const q=$('#cq',b).value.trim();if(!q)return;$('#cres',b).innerHTML='<div class="sub" style="padding:14px 0">搜索中…</div>';
   try{const r=await fetch('https://geocoding-api.open-meteo.com/v1/search?count=8&language=zh&name='+encodeURIComponent(q));const j=await r.json();const rs=j.results||[];
    if(!rs.length){$('#cres',b).innerHTML='<div class="sub" style="padding:14px 0">没有找到这个城市，换个写法试试。</div>';return}
    $('#cres',b).innerHTML=rs.map((x,i)=>'<button class="srow" data-i="'+i+'"><span>'+esc(x.name)+'</span><span>'+esc([x.admin1,x.country].filter(Boolean).join(' · '))+'</span></button>').join('');
    $$('#cres [data-i]',b).forEach(el=>el.onclick=async()=>{const x=rs[+el.dataset.i];setSetting('city',{id:x.id,name:x.name,lat:x.latitude,lon:x.longitude,country:x.country||'',tz:x.timezone||''});DB.del('wx');close();toast('已设为 '+x.name);await Weather.fetch(true);after&&after()})
   }catch(e){$('#cres',b).innerHTML='<div class="sub" style="padding:14px 0">网络连不上 Open-Meteo。可以先 <u data-man>手动填写天气</u>。</div>';const m=$('[data-man]',b);m&&(m.onclick=()=>{close();Weather.manualSheet(after)})}};
  $('#cgo',b).onclick=go;$('#cq',b).onkeydown=e=>{if(e.key==='Enter')go()};$('#cman',b).onclick=()=>{close();setTimeout(()=>Weather.manualSheet(after),200)};
  const d=$('#cdel',b);d&&(d.onclick=()=>{setSetting('city',null);DB.del('wx');close();after&&after()})}})}
};

/* ================= model API (manual tap only) ================= */
async function callModel(messages,maxTokens){const a=setting('api',{})||{};if(!a.base||!a.key||!a.model){toast('请先在 设置 → API 中连接');return null}
 let base=a.base.trim().replace(/\/+$/,'');const url=/\/chat\/completions$/.test(base)?base:base+'/chat/completions';
 const ctl=new AbortController();const t=setTimeout(()=>ctl.abort(),60000);
 try{const r=await fetch(url,{method:'POST',signal:ctl.signal,headers:{'Content-Type':'application/json','Authorization':'Bearer '+a.key},body:JSON.stringify({model:a.model,messages,temperature:.9,max_tokens:maxTokens||900})});clearTimeout(t);
  const j=await r.json().catch(()=>null);if(!r.ok){toast('API 出错：'+((j&&j.error&&(j.error.message||j.error))||r.status),3500);return null}
  const txt=j&&j.choices&&j.choices[0]&&(j.choices[0].message?j.choices[0].message.content:j.choices[0].text);if(!txt){toast('API 没有返回内容');return null}return String(txt).trim()}
 catch(e){clearTimeout(t);toast(e.name==='AbortError'?'请求超时，请稍后再试':'连不上 API：'+(e.message||e),3500);return null}}

/* ================= router ================= */
const stack=[];let skipPopAnim=false;
const APPS={};
function makeView(spec,params){const el=document.createElement('section');el.className='view';
 el.innerHTML='<header class="nav"><button class="nb bk" aria-label="返回">'+ico('back')+'</button><div class="nt"><b></b><i></i></div><button class="nb rt"></button></header><div class="vrule"></div><div class="vb"></div><button class="cta" style="display:none"></button>';
 const v={el,spec,params:params||{},body:$('.vb',el),acts:{},timers:[],cleanups:[],
  title(t,e){$('.nt b',el).textContent=t;$('.nt i',el).textContent=e||''},
  right(kind,fn){const b=$('.rt',el);if(!kind){b.innerHTML='';b.onclick=null;b.style.visibility='hidden';return}b.style.visibility='';b.innerHTML=ico(kind);b.onclick=fn},
  cta(label,fn,cls){const b=$('.cta',el);if(!label){b.style.display='none';v.body.classList.add('nocta');return}b.style.display='';b.className='cta '+(cls||'');b.innerHTML=label;b.onclick=fn;v.body.classList.remove('nocta')},
  html(h){v.body.innerHTML=h;hydrate(v.body)},
  on(a,fn){v.acts[a]=fn},
  every(fn,ms){const t=setInterval(fn,ms);v.timers.push(t);return t},
  refresh(){v.acts={};v.timers.forEach(clearInterval);v.timers=[];const st=v.body.scrollTop;spec.render(v,v.params);v.body.scrollTop=st},
  push(s,p){push(s,p)},
  back(){history.back()}
 };
 $('.bk',el).onclick=()=>history.back();
 v.body.addEventListener('click',e=>{const a=e.target.closest('[data-act]');if(!a||!v.body.contains(a))return;const fn=v.acts[a.dataset.act];if(fn){e.preventDefault();fn(a,a.dataset,e)}});
 v.title(spec.t||'',spec.e||'');v.right(null);
 spec.render(v,v.params);
 return v}
function push(spec,params){if(typeof spec==='string')spec=APPS[spec];if(!spec)return;const v=makeView(spec,params);$('#app').appendChild(v.el);const prev=stack[stack.length-1];stack.push(v);
 history.pushState({tk:stack.length},'');
 v.el.getBoundingClientRect();requestAnimationFrame(()=>{v.el.classList.add('in');(prev?prev.el:$('#home')).classList.add('under')});return v}
function destroy(v){v.timers.forEach(clearInterval);v.cleanups.forEach(f=>{try{f()}catch(e){}});v.el.remove()}
function doPop(){const v=stack.pop();if(!v)return;const prev=stack[stack.length-1];const under=prev?prev.el:$('#home');
 if(prev)prev.refresh();else Home.render();
 if(skipPopAnim){skipPopAnim=false;under.classList.remove('under','drag');under.style.transform='';destroy(v);return}
 v.el.classList.remove('in');under.classList.remove('under');setTimeout(()=>destroy(v),430)}
window.addEventListener('popstate',()=>{if(stack.length)doPop()});
/* edge swipe back (custom; Safari tab has its own) */
(function(){let sx=0,sy=0,dx=0,tracking=false,v=null,under=null,W=0,t0=0;
 document.addEventListener('touchstart',e=>{if(!stack.length||$('.sheet'))return;const t=e.touches[0];if(t.clientX>26)return;v=stack[stack.length-1];under=stack.length>1?stack[stack.length-2].el:$('#home');sx=t.clientX;sy=t.clientY;dx=0;tracking=true;W=innerWidth;t0=Date.now()},{passive:true});
 document.addEventListener('touchmove',e=>{if(!tracking)return;const t=e.touches[0];dx=t.clientX-sx;if(Math.abs(t.clientY-sy)>40&&dx<20){tracking=false;return}if(dx<0)dx=0;v.el.classList.add('drag');under.classList.add('drag');v.el.style.transform='translateX('+dx+'px)';under.style.transform='translateX('+(-W*.26+dx*.26)+'px)'},{passive:true});
 document.addEventListener('touchend',()=>{if(!tracking)return;tracking=false;const fast=dx>60&&Date.now()-t0<250;v.el.classList.remove('drag');under.classList.remove('drag');
  if(dx>W*.33||fast){v.el.style.transform='translateX(100%)';under.style.transform='translateX(0)';const vv=v,uu=under;setTimeout(()=>{skipPopAnim=true;uu.style.transform='';uu.classList.remove('under');history.back()},380)}
  else{v.el.style.transform='';under.style.transform=''}})})();

/* app registry helper: app(id,{t,e,icon,render}) */
function app(id,o){o.id=id;APPS[id]=o;return o}
function moreMenu(v,items,storeKeys,label){v.right('more',()=>menu(v.spec.t,(items||[]).concat(storeKeys?[{l:'清空'+(label||'本应用')+'的记录',danger:true,fn:async()=>{if(await confirmBox('清空后无法恢复（可先在设置里导出备份）。确定吗？','清空',true)){[].concat(storeKeys).forEach(k=>DB.del(k));v.refresh();toast('已清空')}}}]:[])))}

/* ================= generators: helpers ================= */
const pk=(r,a)=>a[Math.floor(r()*a.length)];
function pkN(r,a,n){const c=a.slice(),o=[];while(c.length&&o.length<n)o.push(c.splice(Math.floor(r()*c.length),1)[0]);return o}
const dayR=k=>rng(k+'|'+today());
const fillT=(s,o)=>String(s).replace(/\{(\w+)\}/g,(m,k)=>o[k]!=null?o[k]:m);
const meName=()=>setting('name','')||'朋友';
const hasAPI=()=>{const a=setting('api',{})||{};return !!(a.base&&a.key&&a.model)};
/* ✦ AI button helper: only called on tap; falls back to pools */
async function aiWrite(btn,sys,user,fallback,max){if(!hasAPI()){toast('还没连接 API，先用小手机自己写的');return fallback()}const old=btn?btn.innerHTML:'';if(btn){btn.innerHTML='<span class="spin" style="border-color:currentColor;border-right-color:transparent"></span> 写着呢…';btn.disabled=true}
 const t=await callModel([{role:'system',content:sys+'\n用中文，不使用 Markdown，不提到自己是 AI。'},{role:'user',content:user}],max||600);if(btn){btn.innerHTML=old;btn.disabled=false}return t||fallback()}
const aiBtnHTML=(act,label)=>'<button class="obtn sm aib" data-act="'+act+'">✦ '+esc(label||'让 TA 写')+'</button>';

/* ================= economy: 零花钱 + 收藏 + 今日小事 ================= */
const COL_KIND={coaster:'杯垫',stub:'票根',stamp:'车站印章',sento:'澡堂卡',gift:'笔友的礼物',find:'散步拾到的',lost:'找回的失物',fortune:'签',candy:'当たり棒',recipe:'菜谱卡',star:'月见'};
const TASKS=[['kissa','去咖啡馆喝一杯','kissa'],['plants','给绿植浇浇水','water'],['dreams','做一个梦','dream'],['walk','出门散一会儿步','walk'],['penpal','读一封来信','letter'],['haiku','凑一首俳句','haiku'],['sento','去澡堂泡一泡','sento'],['stars','抽一支签','omikuji'],['lost','帮人找一件失物','lost'],['train','坐一趟电车','train'],['menu','做今晚的饭','cook'],['records','听一张唱片','record'],['cinema','看一场老电影','film'],['reading','听一篇朗读','read'],['film','拍一张照片','shoot'],['moon','对月亮许个愿','wish'],['calc','做一组珠算','abacus'],['voice','听一条留言','voicemail'],['snack','买一样粗点心','snack'],['garden','看看今天的访客','visitor'],['books','读几页旧书','bookread']];
const Eco={
 st(){let s=DB.get('eco',null);if(!s){s={coins:120,since:today(),earned:120};DB.set('eco',s)}return s},
 coins(){return this.st().coins},
 add(n,why,quiet){const s=this.st();s.coins+=n;s.earned=(s.earned||0)+n;DB.set('eco',s);if(!quiet)coinFx('+'+n,why);this.paint()},
 spend(n,why){const s=this.st();if(s.coins<n){toast('零花钱不够了（还差 '+(n-s.coins)+' 枚）。去玩一会儿就有了。');return false}s.coins-=n;DB.set('eco',s);coinFx('−'+n,why);this.paint();return true},
 paint(){$$('.coinN').forEach(e=>e.textContent=fmtN(this.coins()))},
 once(key,n,why){const o=DB.get('ecoOnce',{});const k=today()+'|'+key;if(o[k])return false;o[k]=1;const ks=Object.keys(o);if(ks.length>400)ks.slice(0,200).forEach(x=>delete o[x]);DB.set('ecoOnce',o);this.add(n,why);return true},
 tasks(){let t=DB.get('tasks',null);if(!t||t.date!==today()){const r=dayR('tasks');t={date:today(),list:pkN(r,TASKS,4).map(x=>x[2]),done:[]};DB.set('tasks',t)}return t},
 done(key){const t=this.tasks();if(!t.list.includes(key)||t.done.includes(key))return;t.done.push(key);DB.set('tasks',t);const x=TASKS.find(z=>z[2]===key);setTimeout(()=>{this.add(10,'今日小事 · '+x[1]);if(t.done.length===t.list.length)setTimeout(()=>this.add(20,'今天的小事全做完啦'),1300)},900)},
 log(app,text){const L=DB.get('plog',{});const d=today();(L[d]=L[d]||[]).push({t:hm(new Date()),a:app,x:text});const ks=Object.keys(L).sort();if(ks.length>150)ks.slice(0,ks.length-150).forEach(k=>delete L[k]);DB.set('plog',L)},
 day(d){return (DB.get('plog',{})[d||today()])||[]},
 collect(kind,name,desc,extra){const it=Object.assign({id:uid(),kind,name,desc:desc||'',date:today()},extra||{});upsert('col',it);setTimeout(()=>toast('收进了收藏 · '+COL_KIND[kind]+'「'+name+'」'),1500);return it},
 col(kind){return list('col').filter(x=>!kind||x.kind===kind)}
};
let coinT;
function coinFx(n,why){let c=$('.coinfx');if(!c){c=document.createElement('div');c.className='coinfx';document.body.appendChild(c)}c.innerHTML='<b>◎ '+esc(n)+'</b><span>'+esc(why||'')+'</span>';c.classList.remove('in');void c.offsetWidth;c.classList.add('in');clearTimeout(coinT);coinT=setTimeout(()=>c.classList.remove('in'),2000)}
const coinChip=()=>'<button class="coin" data-coin>◎ <b class="coinN">'+fmtN(Eco.coins())+'</b></button>';
document.addEventListener('click',e=>{if(e.target.closest('[data-coin]')){e.preventDefault();push('collect')}});

/* small line icons for collectibles */
const IT={leaf:'<path d="M5 19C5 10 10 5 19 5c0 9-5 14-14 14z"/><path d="M5 19 14 10"/>',acorn:'<path d="M6 10h12a6 7 0 0 1-12 0z"/><path d="M6 10c0-3 3-4 6-4s6 1 6 4M12 6V3.5"/>',bell:'<path d="M7 16V11a5 5 0 0 1 10 0v5l1.5 2h-13z"/><circle cx="12" cy="20" r="1"/>',button:'<circle cx="12" cy="12" r="7"/><circle cx="10" cy="10.5" r=".8"/><circle cx="14" cy="10.5" r=".8"/><circle cx="10" cy="13.5" r=".8"/><circle cx="14" cy="13.5" r=".8"/>',key:'<circle cx="8" cy="12" r="3.5"/><path d="M11.5 12H20M17 12v3M20 12v2"/>',marble:'<circle cx="12" cy="12" r="6.5"/><path d="M8 10c2-2 5-2 7 1"/>',shell:'<path d="M4 15c2-7 14-7 16 0z"/><path d="M12 9v6M8 10l2 5M16 10l-2 5"/>',stone:'<path d="M5 16c-1-5 3-9 8-9s7 4 6 9z"/>',feather:'<path d="M18 4C10 5 6 11 6 18c6 0 11-5 12-14z"/><path d="M6 18 14 9"/>',ticket:'<path d="M4 8h16v3a1.5 1.5 0 0 0 0 3v3H4v-3a1.5 1.5 0 0 0 0-3z"/><path d="M14 8v9"/>',letter:'<rect x="4" y="6" width="16" height="12" rx="1"/><path d="m4.5 7 7.5 6 7.5-6"/>',candy:'<circle cx="12" cy="12" r="4"/><path d="M8.5 10 4 7.5v9l4.5-2.5M15.5 10 20 7.5v9l-4.5-2.5"/>',flower:'<circle cx="12" cy="9" r="2"/><path d="M12 11v9M12 15c-2-1-4-1-5 1M10 9a2.5 2.5 0 1 1 2-4 2.5 2.5 0 1 1 2 4 2.5 2.5 0 1 1-2 3 2.5 2.5 0 1 1-2-3z"/>',pine:'<path d="M12 4c3 3 5 7 5 10a5 5 0 0 1-10 0c0-3 2-7 5-10z"/><path d="M9 11h6M8 14h8M9 17h6"/>',can:'<rect x="8" y="4" width="8" height="16" rx="1.5"/><path d="M8 8h8M8 16h8"/>',glove:'<path d="M8 20v-8L6 9a1.5 1.5 0 0 1 2.4-1.8L10 9V5a1.2 1.2 0 0 1 2.4 0v4-5a1.2 1.2 0 0 1 2.4 0v5-3a1.2 1.2 0 0 1 2.4 0v8L16 20z"/>',umbrella:'<path d="M4 12a8 7 0 0 1 16 0z"/><path d="M12 12v6a2 2 0 0 1-4 0"/>',ribbon:'<path d="M12 11 6 7v8zM12 11l6-4v8zM12 11l-3 9M12 11l3 9"/>',coin:'<circle cx="12" cy="12" r="7"/><path d="M12 8v8M10 10h4"/>',star:'<path d="m12 4 2.3 5 5.2.6-3.9 3.6 1 5.3L12 15.8l-4.6 2.7 1-5.3L4.5 9.6l5.2-.6z"/>',stick:'<path d="M12 3v18"/><rect x="9" y="3" width="6" height="9" rx="3"/>',card:'<rect x="5" y="4" width="14" height="16" rx="1.5"/><path d="M8 9h8M8 12h6"/>',photo:'<rect x="4" y="6" width="16" height="13" rx="1"/><circle cx="12" cy="12" r="3"/>',scarf:'<path d="M6 5h12v4H6zM8 9v10l3-2 0 3M15 9v8"/>',pencil:'<path d="M5 19l1-4L16 5l3 3L9 18z"/>',cup:'<path d="M6 8h10v5a5 5 0 0 1-10 0z"/><path d="M16 9.5h1.5a2 2 0 0 1 0 4H16"/>',moonI:'<path d="M15 4a8 8 0 1 0 5 12A7 7 0 0 1 15 4z"/>'};
const itSVG=(k,sz)=>'<svg class="l" viewBox="0 0 24 24" style="width:'+(sz||22)+'px;height:'+(sz||22)+'px">'+(IT[k]||P[k]||IT.star)+'</svg>';
function coasterSVG(seed,label,sz){const r=rng('cs'+seed);sz=sz||88;const k=Math.floor(r()*5);let g='';
 if(k===0)for(let i=0;i<5;i++)g+='<circle cx="50" cy="50" r="'+(10+i*7)+'" fill="none" stroke="#1d1d1d" stroke-width=".7" stroke-dasharray="'+(r()*4+1).toFixed(1)+' 3"/>';
 else if(k===1)for(let i=0;i<12;i++){const a=i*30*RAD;g+='<path d="M50 50 L'+(50+38*Math.cos(a)).toFixed(1)+' '+(50+38*Math.sin(a)).toFixed(1)+'" stroke="#1d1d1d" stroke-width=".6"/>'}
 else if(k===2)for(let i=0;i<7;i++)g+='<path d="M14 '+(26+i*8)+' q9 -5 18 0 t18 0 t18 0 t18 0" fill="none" stroke="#1d1d1d" stroke-width=".7"/>';
 else if(k===3)for(let i=0;i<14;i++){g+='<circle cx="'+(20+r()*60).toFixed(0)+'" cy="'+(20+r()*60).toFixed(0)+'" r="'+(1+r()*4).toFixed(1)+'" fill="'+(r()<.5?'#1d1d1d':'none')+'" stroke="#1d1d1d" stroke-width=".7"/>'}
 else g+='<path d="M30 62h40v-6H30zM34 56c0-14 32-14 32 0M44 40c-2-3 2-4 0-7M52 40c-2-3 2-4 0-7" fill="none" stroke="#1d1d1d" stroke-width="1"/>';
 return '<svg viewBox="0 0 100 100" style="width:'+sz+'px;height:'+sz+'px"><circle cx="50" cy="50" r="47" fill="#fff" stroke="#1d1d1d" stroke-width="1.2"/><circle cx="50" cy="50" r="43" fill="none" stroke="#1d1d1d" stroke-width=".4"/>'+g+(label?'<path id="cp'+seed+'" d="M14 50a36 36 0 0 1 72 0" fill="none"/><text font-size="7" letter-spacing="2" fill="#1d1d1d"><textPath href="#cp'+seed+'" startOffset="50%" text-anchor="middle">'+esc(label)+'</textPath></text>':'')+'</svg>'}
function stampSVG(name,seed,sz){const r=rng('st'+seed);sz=sz||88;const motif=['<path d="M30 62h40M34 62V48h32v14M38 48l12-10 12 10" />','<path d="M26 60q24-18 48 0M30 52c6-4 10-4 16 0" />','<circle cx="50" cy="48" r="9"/><path d="M28 62h44" />','<path d="M30 62l10-18 8 10 6-8 16 16z" />','<path d="M36 62V42h28v20M36 50h28M42 42v-4h16v4" />'][Math.floor(r()*5)];const rot=(r()*16-8).toFixed(1);
 return '<svg viewBox="0 0 100 100" style="width:'+sz+'px;height:'+sz+'px"><g transform="rotate('+rot+' 50 50)" fill="none" stroke="#3a3a3a" stroke-width="1.6"><circle cx="50" cy="50" r="44"/><circle cx="50" cy="50" r="38" stroke-width=".7"/>'+motif+'</g><text x="50" y="80" text-anchor="middle" font-size="10" letter-spacing="1" fill="#3a3a3a" transform="rotate('+rot+' 50 50)">'+esc(name)+'</text><text x="50" y="29" text-anchor="middle" font-size="6" letter-spacing="1.5" fill="#3a3a3a" transform="rotate('+rot+' 50 50)">'+md(today())+'</text></svg>'}
function colThumb(x,sz){sz=sz||64;if(x.kind==='coaster')return coasterSVG(x.seed||x.id,'',sz);if(x.kind==='stamp')return stampSVG(x.name,x.seed||x.id,sz);
 if(x.kind==='fortune')return '<div class="cthumb" style="width:'+sz+'px;height:'+sz+'px"><span class="vt dsp" style="font-size:'+(sz/3.2)+'px">'+esc(x.name)+'</span></div>';
 if(x.kind==='sento')return '<div class="cthumb" style="width:'+sz+'px;height:'+sz+'px"><span class="dsp" style="font-size:'+(sz/2.2)+'px">湯</span></div>';
 if(x.kind==='stub')return '<div class="cthumb" style="width:'+sz+'px;height:'+sz+'px;border-style:dashed">'+itSVG('ticket',sz/2.4)+'</div>';
 return '<div class="cthumb" style="width:'+sz+'px;height:'+sz+'px">'+itSVG(x.icon||({gift:'ribbon',find:'leaf',lost:'key',candy:'stick',recipe:'card',star:'moonI'}[x.kind]),sz/2.4)+'</div>'}
app('collect',{t:'收藏',e:'COLLECTION',icon:'stars',render(v,P){const all=list('col');const kinds=Object.keys(COL_KIND).filter(k=>all.some(x=>x.kind===k));P.k=P.k&&kinds.includes(P.k)?P.k:'';const sh=all.filter(x=>!P.k||x.kind===P.k);const s=Eco.st();
 v.html('<div style="display:flex;justify-content:space-between;align-items:flex-end"><div><div class="cap">零花钱 · TOY COINS</div><div class="num" style="font-size:64px;line-height:1;margin-top:6px">◎ <span class="coinN">'+fmtN(s.coins)+'</span></div></div><div class="sub" style="text-align:right">累计得到 '+fmtN(s.earned||0)+' 枚<br>收藏 '+all.length+' 件</div></div>'+
  '<div class="sub" style="margin-top:10px;font-size:10px">零花钱只是小手机里的玩具钱：玩就会得到，在粗点心、旧书、唱片和箱庭里花掉。不能充值，也换不成真的钱。</div>'+
  '<div class="sec">'+capRow('今日小事',Eco.tasks().done.length+' / 4 · 每件 ◎10')+'<div class="hr" style="margin-top:8px"></div>'+taskRows()+'</div>'+
  '<div class="sec">'+capRow('收藏柜',sh.length+' 件')+'<div class="seg" style="margin:10px 0 12px"><span class="tag'+(P.k?'':' on')+'" data-act="k" data-k="">全部</span>'+kinds.map(k=>'<span class="tag'+(P.k===k?' on':'')+'" data-act="k" data-k="'+k+'">'+COL_KIND[k]+'</span>').join('')+'</div>'+
  (sh.length?'<div class="cgrid">'+sh.map(x=>'<button data-act="it" data-id="'+x.id+'">'+colThumb(x,58)+'<span class="ell">'+esc(x.name)+'</span></button>').join('')+'</div>':'<div class="sub" style="padding:16px 0;line-height:2">还空着。喝咖啡会得到杯垫，坐电车会盖到车站印章，散步时也会捡到小东西。</div>')+'</div>');
 v.on('k',(el,d)=>{P.k=d.k;v.refresh()});v.on('task',(el,d)=>push(d.app));
 v.on('it',(el,d)=>{const x=all.find(z=>z.id===d.id);sheet({title:COL_KIND[x.kind],ok:null,cancel:'关闭',html:'<div style="display:flex;justify-content:center;padding:14px 0">'+colThumb(x,140)+'</div><div class="dsu" style="text-align:center;font-size:20px;letter-spacing:3px">'+esc(x.name)+'</div><div class="cap" style="text-align:center;margin-top:6px">'+md(x.date)+(x.src?' · '+esc(x.src):'')+'</div><div style="font-size:13px;line-height:2;letter-spacing:1px;margin-top:14px;white-space:pre-wrap">'+esc(x.desc)+'</div>'})});
 v.cta(null)}});
function taskRows(){const t=Eco.tasks();return t.list.map(k=>{const x=TASKS.find(z=>z[2]===k);const dn=t.done.includes(k);return '<div class="li" data-act="task" data-app="'+x[0]+'" style="padding:11px 0;align-items:center"><span class="tck'+(dn?' on':'')+'">'+(dn?ico('check'):'')+'</span><div class="m"><div class="t" style="font-weight:400;'+(dn?'color:#aaa;text-decoration:line-through':'')+'">'+x[1]+'</div></div><span class="d">'+(dn?'◎+10':'去 ›')+'</span></div>'}).join('')}

/* ================= sound: ambience + procedural music ================= */
const AU={c:null,ctx(){if(!this.c){const C=window.AudioContext||window.webkitAudioContext;if(!C)return null;this.c=new C()}if(this.c.state==='suspended')this.c.resume();return this.c},
 noise(kind){const c=this.ctx();const n=c.sampleRate*3;const b=c.createBuffer(1,n,c.sampleRate);const d=b.getChannelData(0);let l=0;for(let i=0;i<n;i++){const w=Math.random()*2-1;if(kind==='brown'){l=(l+.02*w)/1.02;d[i]=l*3.5}else d[i]=w}const s=c.createBufferSource();s.buffer=b;s.loop=true;return s},
 blip(f,dur,vol,type,when,dest){const c=this.ctx();const t=when||c.currentTime;const o=c.createOscillator(),g=c.createGain();o.type=type||'sine';o.frequency.setValueAtTime(f,t);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+.008);g.gain.exponentialRampToValueAtTime(.0001,t+dur);o.connect(g);g.connect(dest||c.destination);o.start(t);o.stop(t+dur+.05);return o}};
const Amb={on:null,nodes:[],tm:[],
 stop(){this.nodes.forEach(n=>{try{n.stop?n.stop():0;n.disconnect()}catch(e){}});this.tm.forEach(clearInterval);this.nodes=[];this.tm=[];this.on=null},
 start(kind){this.stop();const c=AU.ctx();if(!c){toast('这台设备不支持声音');return}this.on=kind;const out=c.createGain();out.gain.value=0;out.gain.linearRampToValueAtTime(1,c.currentTime+1.5);out.connect(c.destination);this.nodes.push(out);
  const bed=(type,ft,f,q,vol)=>{const s=AU.noise(type);const fl=c.createBiquadFilter();fl.type=ft;fl.frequency.value=f;fl.Q.value=q||.7;const g=c.createGain();g.gain.value=vol;s.connect(fl);fl.connect(g);g.connect(out);s.start();this.nodes.push(s,fl,g);return g};
  const lfo=(param,rate,depth)=>{const o=c.createOscillator(),g=c.createGain();o.frequency.value=rate;g.gain.value=depth;o.connect(g);g.connect(param);o.start();this.nodes.push(o,g)};
  const every=(fn,ms)=>{this.tm.push(setInterval(fn,ms))};
  if(kind==='rain'){bed('white','lowpass',5200,.5,.10);const g=bed('white','highpass',1400,.5,.05);lfo(g.gain,.13,.02);every(()=>{if(Math.random()<.7)AU.blip(1800+Math.random()*2400,.05,.04,'sine',0,out)},120)}
  if(kind==='cafe'){const g=bed('brown','bandpass',420,.9,.55);lfo(g.gain,.31,.18);bed('white','lowpass',5000,.5,.012);every(()=>{if(Math.random()<.18){const f=2600+Math.random()*1800;AU.blip(f,.5,.03,'sine',0,out);AU.blip(f*1.51,.35,.012,'sine',0,out)}},700);every(()=>{if(Math.random()<.4)bedTick()},1600);const bedTick=()=>AU.blip(180+Math.random()*60,.08,.03,'triangle',0,out)}
  if(kind==='steam'){const g=bed('brown','lowpass',900,.6,.7);lfo(g.gain,.07,.25);bed('white','bandpass',3000,.4,.01);const dl=c.createDelay();dl.delayTime.value=.23;const fb=c.createGain();fb.gain.value=.45;dl.connect(fb);fb.connect(dl);dl.connect(out);this.nodes.push(dl,fb);every(()=>{if(Math.random()<.45){const f=700+Math.random()*700;const o=AU.blip(f,.25,.06,'sine',0,dl);o.frequency.exponentialRampToValueAtTime(f*1.6,c.currentTime+.12)}},900)}
  if(kind==='night'){const g=bed('brown','lowpass',380,.6,.6);lfo(g.gain,.05,.3);const sc=[523,587,659,784,880,1047];every(()=>{if(Math.random()<.35)AU.blip(pk(Math.random,sc),3.5,.025,'sine',0,out)},2200)}
  if(kind==='fire'){bed('brown','lowpass',600,.6,.5);every(()=>{if(Math.random()<.6)AU.blip(80+Math.random()*900,.03,.06,'square',0,out)},180)}
 },
 toggle(kind){if(this.on===kind){this.stop();return false}this.start(kind);return true}};
const AMB_L={rain:'雨声',cafe:'店里的声音',steam:'水汽声',night:'夜风',fire:'炉火'};
const ambBtn=(kind)=>'<button class="obtn sm amb'+(Amb.on===kind?' fill':'')+'" data-amb="'+kind+'">'+(Amb.on===kind?'♪ 正在听 · ':'♪ 听')+AMB_L[kind]+'</button>';
document.addEventListener('click',e=>{const b=e.target.closest('[data-amb]');if(!b)return;const on=Amb.toggle(b.dataset.amb);$$('[data-amb]').forEach(x=>{const k=x.dataset.amb;const o=on&&k===b.dataset.amb;x.classList.toggle('fill',o);x.textContent=(o?'♪ 正在听 · ':'♪ 听')+AMB_L[k]})});

/* lo-fi chime / piano generated per seed */
const Music={tm:null,seed:null,t0:0,
 stop(){if(this.tm)clearInterval(this.tm);this.tm=null;if(this.out){try{this.out.gain.setTargetAtTime(0,AU.c.currentTime,.3)}catch(e){}const o=this.out;setTimeout(()=>{try{o.disconnect()}catch(e){}},1500);this.out=null}if(this.cr){try{this.cr.stop()}catch(e){}this.cr=null}this.seed=null},
 play(seed){this.stop();const c=AU.ctx();if(!c){toast('这台设备不支持声音');return}const r=rng('mu'+seed);this.seed=seed;this.t0=Date.now();
  const roots=[220,233.1,246.9,261.6,293.7,329.6,196];const root=pk(r,roots);const scale=pk(r,[[0,2,4,7,9],[0,3,5,7,10],[0,2,5,7,9],[0,2,4,7,11]]);const bpm=58+Math.floor(r()*26);const beat=60/bpm;const voice=pk(r,['piano','chime','music-box']);
  const fr=(deg,oct)=>root*Math.pow(2,(scale[((deg%5)+5)%5]+12*(oct+Math.floor(deg/5)))/12);
  const mel=Array.from({length:16},()=>r()<.28?null:Math.floor(r()*8));const prog=Array.from({length:4},()=>Math.floor(r()*5));
  const out=c.createGain();out.gain.value=.0001;out.gain.exponentialRampToValueAtTime(.9,c.currentTime+1);this.out=out;
  const lp=c.createBiquadFilter();lp.type='lowpass';lp.frequency.value=2600;lp.connect(out);out.connect(c.destination);
  const dl=c.createDelay();dl.delayTime.value=beat*.75;const fb=c.createGain();fb.gain.value=.3;dl.connect(fb);fb.connect(dl);dl.connect(lp);
  const cr=AU.noise('white');const cf=c.createBiquadFilter();cf.type='highpass';cf.frequency.value=3000;const cg=c.createGain();cg.gain.value=.008;cr.connect(cf);cf.connect(cg);cg.connect(out);cr.start();this.cr=cr;
  const note=(f,t,dur,vol)=>{if(voice==='chime'){AU.blip(f*2,dur*2.5,vol*.7,'sine',t,lp);AU.blip(f*5.4,dur*.6,vol*.12,'sine',t,dl)}else if(voice==='music-box'){AU.blip(f*2,dur*1.2,vol*.6,'triangle',t,lp);AU.blip(f*4,dur*.4,vol*.15,'sine',t,dl)}else{AU.blip(f,dur*2,vol,'triangle',t,lp);AU.blip(f*2,dur,vol*.25,'sine',t,dl)}};
  let step=0,next=c.currentTime+.15;
  const sched=()=>{while(next<c.currentTime+.6){const bar=Math.floor(step/8)%4;if(step%8===0){const d=prog[bar];[0,2,4].forEach((k,i)=>{const o=c.createOscillator(),g=c.createGain();o.type='sine';o.frequency.value=fr(d+k,-1);g.gain.setValueAtTime(0,next);g.gain.linearRampToValueAtTime(.045,next+beat);g.gain.linearRampToValueAtTime(0,next+beat*4);o.connect(g);g.connect(lp);o.start(next);o.stop(next+beat*4.2)});AU.blip(fr(d,-2),beat*3,.07,'sine',next,lp)}
    const m=mel[step%16];if(m!=null&&(step%2===0||r()<.3))note(fr(m+prog[bar],0),next,beat*.9,.11);step++;next+=beat/2}};
  sched();this.tm=setInterval(sched,150)}};

/* ================= characters (all original) ================= */
const CH={
 xiaoman:{name:'小满',mono:'満',city:'雪见町',role:'面包店的学徒',persona:'住在北方雪见町、在面包店当学徒的十九岁女孩，开朗、话多、爱用感叹号，喜欢雪、红豆面包和邮票。',
  greet:['{me}，见信好！','亲爱的{me}：','{me}！今天也有雪！','给远方的{me}：'],
  topics:[
   {kw:'红豆面包',t:'今天凌晨四点就起来揉面了。师傅说我的红豆面包终于“像样”了，虽然只是“像样”，我还是在后门偷偷跳了一下。烤箱打开的那一刻，整条街都是甜的。'},
   {kw:'雪',t:'雪见町昨晚下了好大的雪，早上推门推不开，只好从窗户爬出去铲雪。邻居家的柴犬在雪里打滚，把自己滚成了一个大福。'},
   {kw:'邮票',t:'我在邮局买到了今年的冬季纪念邮票，是一只戴围巾的雪鸮。这封信上贴的就是它，你看到了吗？它是不是很神气。'},
   {kw:'路面电车',t:'休息日坐路面电车去了终点站，那里只有一个小小的候车亭和一棵很老的樱树。冬天的樱树光秃秃的，可我总觉得它在偷偷准备着什么。'},
   {kw:'灯',t:'商店街挂起了冬天的灯，一串一串的，像很多颗小小的橘子。下班的时候我故意绕远路，从灯下面慢慢走回家。'},
   {kw:'失败的蛋糕',t:'我试着做了奶油蛋糕，结果奶油打过头变成了黄油……师傅笑了好久，说可以拿来抹吐司。所以我这周的早饭都是“蛋糕味黄油吐司”。'},
   {kw:'暖炉桌',t:'宿舍终于有了暖炉桌！我现在就是钻在里面给你写信的，腿暖暖的，手冷冷的，字可能有点歪，你不要笑。'}],
  q:['你那边下雪了吗？','你最近喜欢吃什么面包？','你会在冬天许什么愿望？','你住的地方有路面电车吗？','你今天过得好吗？'],
  close:['冬天还长，我们慢慢写。','手要暖暖的哦。','等你的回信！要快一点哦（其实慢一点也可以）。','先写到这里，面团要发好了！'],
  sign:['小满','雪见町的小满','面粉还没洗掉的小满'],
  react:{warm:['你上封信说的话，我抄在了工作台旁边的小纸条上，揉面累了就看一眼。','读你的信的时候，我觉得炉子都更暖了。'],funny:['你上封信把我笑到差点把盐当成糖！幸好师傅拦住了我。','哈哈哈，你的信我念给师傅听了，他假装不笑，但胡子在抖。'],quiet:['你的信很安静，像下雪的晚上。我读了两遍。','我很喜欢你上一封信里慢慢的语气，好像时间都变长了。']},
  gifts:[['雪鸮邮票','一张戴围巾的雪鸮邮票，边角有一点点面粉。','letter'],['面包店贴纸','小满面包店的圆形贴纸，画着一只红豆面包。','coin'],['干花书签','压扁的三色堇做的书签，背面写着“冬天也会开花”。','flower'],['手织杯套','有点歪歪扭扭的红色杯套。','scarf']],
  chat:{hi:['在在在！我刚揉完面！','你好呀～今天手冻僵了，打字可能很慢','嗨！雪见町今天零下八度！'],cold:['冷！！但我有暖炉桌！','穿两双袜子吧，我就是这么活下来的','冷的时候吃热的红豆面包就好了（推销）'],doing:['在排队等烤箱～','在宿舍啃失败的面包','在看窗外的雪，什么都没想'],share:['哇！给我看给我看！','好可爱！我也想要一个这样的地方','你好会摆！'],night:['晚安！明天四点又要起床了……','晚安～梦里见，我会带面包去','晚安，被子要盖好'],other:['嗯嗯，我在听！','真的吗！然后呢然后呢','我懂我懂！']}},
 ayan:{name:'阿砚',mono:'砚',city:'潮音町',role:'灯塔看守人的孙子',persona:'在海边小镇潮音町和爷爷一起照看灯塔的少年，话少，喜欢星星、短波收音机和下雨天，写信很短但认真。',
  greet:['{me}：','{me}，','见字如面，{me}。'],
  topics:[
   {kw:'灯塔',t:'昨晚值夜。灯一圈一圈扫过海面，我数到第三百圈的时候，天就亮了。'},
   {kw:'收音机',t:'修好了爷爷的旧收音机。半夜能收到很远的电台，听不懂在说什么，但有人在唱歌。'},
   {kw:'海',t:'冬天的海是铁灰色的。浪很大，海鸥都躲到堤坝后面去了。我也躲在那里，看了一下午。'},
   {kw:'猎户座',t:'今晚很晴，猎户座就在灯塔正上方。腰带上的三颗星，像有人随手放下的三粒纽扣。'},
   {kw:'贝壳',t:'退潮的时候捡到一枚很小的白贝壳，对着光能看见里面的纹路。我想寄给你。'},
   {kw:'雾笛',t:'起雾了。雾笛每隔一会儿响一次，很低，像一头很大很温柔的动物在叹气。'}],
  q:['你那边看得见星星吗？','你喜欢什么样的声音？','你有没有一直留着的小东西？','你会怕黑吗？'],
  close:['就写到这里。','海风很大，信纸可能有点潮。','等你的信。','保重。'],
  sign:['阿砚','阿砚 · 于灯塔'],
  react:{warm:['你说的话，我记住了。','上一封信，我放在了值夜的抽屉里。'],funny:['你的信让爷爷问我为什么在笑。我没说。','我很少笑出声。上周有一次，是因为你的信。'],quiet:['你的信很安静。我喜欢。','读你的信的时候，外面在下雨，很配。']},
  gifts:[['白贝壳','一枚很小的白贝壳，对着光能看见细细的纹路。','shell'],['海玻璃','被海磨圆了的蓝绿色玻璃片。','marble'],['星图','阿砚手画的冬季星图，猎户座画得特别认真。','star'],['海鸥羽毛','一根灰白的羽毛，用细线绑在卡片上。','feather']],
  chat:{hi:['嗯。在。','你好。','刚下班。'],cold:['海边更冷。','多穿点。','风很大。'],doing:['在擦灯塔的玻璃。','在听收音机。','在看海。'],share:['好看。','……我也想要一个。','你很会弄这些。'],night:['晚安。','晚安。灯塔替你亮着。','睡吧。'],other:['嗯。','原来是这样。','我在听。']}},
 oribe:{name:'织部奶奶',mono:'織',city:'旧城 · 坂下町',role:'退休的国文老师',persona:'住在古城坂下町的退休国文老师，七十多岁，独居但很热闹，喜欢织毛线、腌梅子、读诗，说话温和有智慧，常叫对方“孩子”。',
  greet:['亲爱的{me}：','{me}，孩子：','见信安好，{me}。'],
  topics:[
   {kw:'梅干',t:'今年的梅干已经入瓮了，紫苏染得很好看。年纪大了，就喜欢这种要慢慢等的东西。'},
   {kw:'毛线',t:'这几天在织一条灰蓝色的围巾。织着织着就到了半夜，毛线团滚到桌子底下，猫追了半天。'},
   {kw:'古诗',t:'今早读到一句“晚来天欲雪，能饮一杯无”，忍不住去温了一小壶酒。一个人喝也很好，窗外真的飘了几片雪。'},
   {kw:'学生',t:'以前教过的学生寄来贺年卡，说自己也当了老师。我把卡片立在佛龛旁边，看了好几次。'},
   {kw:'坂道',t:'坂下町的石坂路结了薄冰，我拄着伞慢慢走，走一步歇一步。慢一点也好，看到了很多以前没注意的门牌。'},
   {kw:'柚子汤',t:'冬至那天泡了柚子汤，满屋子都是清香。老话说泡了就不会感冒，我信一半，另一半交给厚被子。'}],
  q:['你最近在读什么书呢？','你有没有喜欢的一句诗？','你冬天会做什么慢慢等的事？','学校里还顺利吗？'],
  close:['天冷，记得吃热饭。','不着急回信，慢慢来。','愿你今天也被好好对待。','代我向你窗外的月亮问好。'],
  sign:['织部','坂下町 织部'],
  react:{warm:['你的信让我这个老太婆高兴了一整天。','孩子，你写的话很温柔，我读给猫听了。'],funny:['你上封信让我笑出了眼泪，假牙差点掉出来。','真是个有趣的孩子，我把你的信给邻居看了，她也笑了。'],quiet:['你的字里有一种安静，很难得。','读你的信，像读一首短短的诗。']},
  gifts:[['毛线杯垫','奶奶织的灰蓝色小杯垫，还带着樟脑的味道。','scarf'],['紫苏梅','一颗用油纸包好的梅干，附言：“酸，配粥。”','candy'],['旧书签','奶奶当老师时用的竹书签，刻着一个“慢”字。','pencil'],['和纸','一张印着雪轮花纹的和纸。','card']],
  chat:{hi:['孩子，你好啊。','哎，是你呀。','我在，刚放下毛线。'],cold:['冷就要吃热乎的，去煮碗汤。','围巾戴好，脖子不能冻着。','手冷就捧一杯茶。'],doing:['在织围巾，快织完了。','在晒太阳，猫也在。','在读一本旧诗集。'],share:['真好看，你很有心思。','我年轻时也爱摆弄这些。','好，好，看着就舒心。'],night:['早点睡，别熬夜。','晚安，孩子。','睡前喝口热水。'],other:['嗯，慢慢说，我听着。','是这样啊。','孩子，你想得很好。']}},
 kuri:{name:'栗子',mono:'栗',city:'在某趟电车上',role:'爱坐电车的初中生',persona:'十四岁的铁道迷女孩，用零花钱坐遍各地慢车，活泼、好奇、话很快，喜欢粗点心、车站印章和便当。',
  greet:['{me}！！','嗨{me}～','报告{me}：'],
  topics:[
   {kw:'车站印章',t:'今天盖到了第四十七个车站印章！是一个只有一节车厢会停的无人站，印章上画着一只狸猫，墨水都快干了。'},
   {kw:'便当',t:'在换乘站买了栗子饭便当（当然要买，我叫栗子嘛）。坐在靠窗的位置吃，窗外是一整片雪田。'},
   {kw:'慢车',t:'坐了四个小时的慢车，车上只有我、一个织毛衣的阿姨和一位一直在睡觉的大叔。阿姨分了我一个橘子。'},
   {kw:'粗点心',t:'车站旁边有一家很旧的粗点心店，我抽中了“当たり”！又换了一根，结果又中了！老板奶奶说我今天运气用光了。'},
   {kw:'终点站',t:'我很喜欢终点站。车停下来，司机换到另一头，车就倒着开回去。好像什么都可以重新来过。'},
   {kw:'雪国列车',t:'穿过长长的隧道，出来的一瞬间全都变白了。我在车窗上哈气画了一只猫。'}],
  q:['你最喜欢哪个车站？','你吃过最好吃的便当是什么？','你抽粗点心中过奖吗？','要是能坐车去任何地方，你想去哪？'],
  close:['下一站到了，先写到这！','车要开了！拜拜！','我会再给你寄印章的！','PS：记得回信！'],
  sign:['栗子','车厢里的栗子','栗子（第47站）'],
  react:{warm:['你的回信我在车上看的，看着看着坐过了站（但是没关系！）','谢谢你！我把你的信夹在印章本里了。'],funny:['哈哈哈哈你太好笑了，邻座的大叔都看我了！','你的信让我在车厢里笑出了声，好丢脸（但很开心）'],quiet:['你的信好安静，像晚上空空的车厢。','我在终点站的长椅上读你的信，读完正好来车。']},
  gifts:[['狸猫站印章','无人小站的狸猫印章，盖在一张硬卡纸上。','ticket'],['当たり棒','栗子抽中的“当たり”棒，说要分你一半好运。','stick'],['旧车票','一张剪了口的硬纸板车票。','ticket'],['橘子贴纸','织毛衣的阿姨送的橘子贴纸，栗子转送给你。','coin']],
  chat:{hi:['嗨嗨！我在车上！','到！','你好你好～信号不太好'],cold:['车厢里有暖气！但站台超冷','冷到便当都凉了','我穿了三件！'],doing:['在等换乘，还有23分钟','在吃粗点心','在盖印章！'],share:['好厉害！！','这个我喜欢！','下次带我去看！'],night:['晚安！我在夜行巴士上','晚安～明天要赶首班车','晚安晚安'],other:['诶——真的吗！','好耶','哈哈哈哈']}}
};
const PALS=['xiaoman','ayan','oribe','kuri'];
const VM_CH={xiaoman:CH.xiaoman,ayan:CH.ayan,oribe:CH.oribe,kuri:CH.kuri,
 mama:{name:'妈妈',mono:'妈',role:'家里',chat:{hi:['在呢在呢。'],cold:['多穿点！'],doing:['在做饭。'],share:['好看。'],night:['早点睡。'],other:['嗯，知道了。']}},
 furukawa:{name:'古川先生',mono:'古',role:'旧书店店主',chat:{hi:['哦，是你。'],cold:['店里有暖炉，来坐坐。'],doing:['在给书掸灰。'],share:['唔，不错。'],night:['晚安，书也睡了。'],other:['嗯。']}}};
const VM_LINES={
 xiaoman:['喂喂？是我，小满！刚刚烤坏了一盘面包，但是剩下的超好吃！想告诉你一声，就这样，拜拜～','{me}！雪见町今天出太阳了！雪亮得眼睛都睁不开，我现在要去送面包了，回头给你写信！','是我。今天师傅夸我了，就一句，“嗯，还行”。可我好开心，想找个人说。'],
 ayan:['……是我，阿砚。今晚月亮很亮。没别的事。','雾笛响了一整天。我想你可能会喜欢这个声音，所以打给你。……就这样。','爷爷让我问你好。还有，猎户座出来了。'],
 oribe:['孩子，是我，织部。没什么事，就是梅子腌好了，想起你。天冷，好好吃饭。','喂，我是坂下町的织部。围巾织好了，等天晴了就寄给你。不用回电话，慢慢来。','孩子啊，今天读到一首诗，想念给你听：“窗含西岭千秋雪”。好了，就这一句。'],
 kuri:['报告！我现在在一个叫“月见台”的小站！和你的手机名字一样！站台上只有我和一只猫！','{me}～我抽中当たり了！两次！这是今年最好运的一天！','嘘——我在末班车上，车厢里只有我一个人。好安静。就是想给你打个电话。'],
 mama:['是妈妈。天气预报说要降温，记得多穿一件。就这样，不打扰你了。','回家的时候顺路买点橘子吧，冰箱里没有了。也没什么事，挂了啊。','你上次说想吃的那个汤，我学会了。周末回来吗？'],
 furukawa:['这里是古川书店。你上次问的那类书，到了几本。不急，有空来看看。','古川。店里的暖炉修好了，来避避寒吧。新进了一箱旧诗集。','……是古川。今天没有客人，我在读一本很好的书。想到你大概也会喜欢。']};

/* ---------- letters engine ---------- */
const PP={
 st(){let s=DB.get('pp',null);if(!s){s={next:0,rot:0,stage:{},tone:{},lastTopic:{}};DB.set('pp',s)}return s},
 letters(){return list('letters')},
 make(pid,opts){opts=opts||{};const c=CH[pid];const s=this.st();const L=this.letters();const n=L.filter(x=>x.pid===pid&&x.dir==='in').length;const r=rng(pid+'|'+n+'|'+(opts.salt||today()));
  const used=L.filter(x=>x.pid===pid&&x.dir==='in').map(x=>x.kw);let tps=c.topics.filter(t=>!used.slice(-4).includes(t.kw));if(!tps.length)tps=c.topics;const t1=pk(r,tps);const t2=r()<.45?pk(r,c.topics.filter(t=>t!==t1)):null;
  const tone=s.tone[pid];const J=jqAround();
  const parts=[fillT(pk(r,c.greet),{me:meName()})];
  if(tone&&c.react[tone])parts.push(pk(r,c.react[tone]));
  parts.push(t1.t);if(t2)parts.push(t2.t);
  parts.push(pk(r,['现在是'+J.cur.name+'，','这几天是'+J.cur.name+'，','日历上写着'+J.cur.name+'，'])+pk(r,['天黑得越来越早了。','早晚都冷得有点认真了。','空气里有一种干净的冷。']));
  parts.push(pk(r,c.q));parts.push(pk(r,c.close));
  let gift=null;if(r()<.35||opts.gift){const g=pk(r,c.gifts);gift={name:g[0],desc:g[1],icon:g[2]};parts.push('PS：随信附上'+g[0]+'，送给你。')}
  const body=parts.join('\n\n')+'\n\n——'+pk(r,c.sign);
  const l={id:uid(),pid,dir:'in',body,kw:t1.kw,paper:pk(r,['grid','line','vert']),sentAt:Date.now(),arriveAt:Date.now(),read:false,gift};upsert('letters',l);s.tone[pid]=null;DB.set('pp',s);return l},
 /* letters arrive by themselves: one every half-day while the phone is used */
 tick(){const s=this.st();const now=Date.now();let made=0;if(!this.letters().length){this.make('xiaoman',{gift:1});this.make('ayan');const s2=this.st();s2.next=now+12*3600e3;s2.rot=2;DB.set('pp',s2);return 2}
  if(now>=s.next){const pid=PALS[s.rot%PALS.length];this.make(pid);const s2=this.st();s2.rot=(s.rot+1);s2.next=now+12*3600e3;DB.set('pp',s2);made=1}return made},
 replies(l){const c=CH[l.pid];const r=rng('rp'+l.id);const kw=l.kw||'你说的事';
  const W=['读到{kw}那一段，我心里也暖了一下。这边也冷，你要照顾好自己。','谢谢你跟我说{kw}的事。看你的信，好像我也在你身边一样。','{kw}的事我想了很久，觉得很珍贵。你也要好好的。'],
   F=['{kw}那段让我笑了好久！下次能不能也分我一点（认真的）。','我宣布，{kw}是本周最佳新闻！颁奖词已经写好了。','关于{kw}，我有一个大胆的想法：下次带上我！'],
   Q=['我把你的信读了两遍。{kw}，我也想安静地去看看。','这边今天很安静。我一边听着风，一边想你说的{kw}。','{kw}……我没去过，但闭上眼睛好像能看见。'];
  const ans=['至于你问的——','你问我的事，'];const A=['我想了想，答案是：还没想好，但我会继续想。','嗯，大概是窗边、热茶，和一点点雪。','我会在下一封信里慢慢告诉你。'];
  return [['warm',fillT(pk(r,W),{kw})+'\n'+pk(r,ans)+pk(r,A)],['funny',fillT(pk(r,F),{kw})+'\n'+pk(r,ans)+pk(r,A)],['quiet',fillT(pk(r,Q),{kw})+'\n'+pk(r,ans)+pk(r,A)]]},
 send(pid,body,tone,inReplyTo){upsert('letters',{id:uid(),pid,dir:'out',body,tone,sentAt:Date.now(),arriveAt:Date.now(),reply:inReplyTo});const s=this.st();s.tone[pid]=tone||'warm';
  /* reply makes that pal write back sooner (within ~6h) */
  const soon=Date.now()+6*3600e3;if(s.next>soon){s.next=soon;s.rot=PALS.indexOf(pid)}DB.set('pp',s);Eco.once('reply-'+pid,8,'寄出一封回信');Eco.log('penpal','给'+CH[pid].name+'回了一封信')},
 stats(){const L=this.letters();let pending=0;PALS.forEach(p=>{const ls=L.filter(x=>x.pid===p).sort((a,b)=>b.sentAt-a.sentAt);if(ls[0]&&ls[0].dir==='in')pending++});return {pals:PALS.length,received:L.filter(x=>x.dir==='in').length,pending,unread:L.filter(x=>x.dir==='in'&&!x.read).length}}
};
const penpalStats=()=>PP.stats();
const letterHTML=(l)=>'<div class="letter '+(l.paper||'grid')+'">'+esc(l.body)+'</div>';
const letterRead={t:'信',e:'LETTER',render(v,P){const l=PP.letters().find(x=>x.id===P.id);if(!l){v.html('');v.cta(null);return}const c=CH[l.pid];
 if(l.dir==='in'&&!l.read){l.read=true;upsert('letters',l);Eco.done('letter');Eco.log('penpal','读了'+c.name+'的来信');if(l.gift&&!l.giftTaken){l.giftTaken=true;upsert('letters',l);Eco.collect('gift',l.gift.name,l.gift.desc,{icon:l.gift.icon,src:c.name})}}
 v.title(l.dir==='in'?'来自 '+c.name:'寄给 '+c.name,'LETTER');
 const answered=PP.letters().some(x=>x.reply===l.id);
 v.html('<div class="caprow" style="margin-bottom:14px"><span class="cap">'+(l.dir==='in'?'FROM '+esc(c.city):'TO '+esc(c.name))+'</span><span class="cap">'+md(l.sentAt)+' · '+(l.body||'').length+' 字'+(l.ai?' · ✦':'')+'</span></div>'+letterHTML(l)+
  (l.gift?'<div class="card" style="margin-top:14px;display:flex;gap:14px;align-items:center">'+itSVG(l.gift.icon,30)+'<div><div class="cap">随信附赠 · 已收进收藏</div><div style="font-size:13px;letter-spacing:1.5px;margin-top:4px">'+esc(l.gift.name)+'</div></div></div>':'')+
  (l.dir==='in'&&!answered?'<div class="sec">'+capRow('回信','选一封，或者自己写')+'<div class="hr" style="margin-top:8px"></div>'+PP.replies(l).map((x,i)=>'<button class="ropt" data-act="rep" data-i="'+i+'"><span class="cap">'+({warm:'温柔的',funny:'好笑的',quiet:'安静的'})[x[0]]+'</span><span>'+esc(x[1])+'</span></button>').join('')+'<div class="btnrow" style="margin-top:12px"><button class="obtn sm" data-act="write">自己写</button>'+aiBtnHTML('ai','让 TA 再写一封')+'</div></div>':(l.dir==='in'?'<div class="sub" style="margin-top:14px;text-align:center">已经回过信了。下一封信会自己寄来。</div>':'')));
 const reps=l.dir==='in'?PP.replies(l):[];
 v.on('rep',(el,d)=>{const x=reps[+d.i];PP.send(l.pid,x[1],x[0],l.id);toast('信寄出了。'+c.name+' 读到会很高兴。');v.refresh()});
 v.on('write',()=>sheet({title:'写给 '+c.name,ok:'寄出',html:'<textarea class="paperta line" id="wt" placeholder="写几句就好……"></textarea>',onOk(b){const t=$('#wt',b).value.trim();if(t.length<2){toast('多写几个字吧');return false}PP.send(l.pid,t,'warm',l.id);v.refresh()}}));
 v.on('ai',async el=>{const nl=await aiWrite(el,'你是「'+c.name+'」，'+c.persona+'你在给笔友「'+meName()+'」写一封手写信。','写一封新的信，280字以内，分享你这几天的一件具体小事，问对方一个问题。只输出正文。',()=>null,700);
  if(nl){upsert('letters',{id:uid(),pid:l.pid,dir:'in',body:nl,kw:'你的信',paper:'grid',sentAt:Date.now(),arriveAt:Date.now(),read:false,ai:true});toast(c.name+' 又写来一封');}else{const x=PP.make(l.pid,{salt:uid()});toast(c.name+' 又写来一封')}v.back()});
 v.cta(null)}};
const palPage={t:'笔友',e:'PENPAL',render(v,P){const c=CH[P.id];v.title(c.name,'PENPAL');const L=PP.letters().filter(x=>x.pid===P.id).sort((a,b)=>b.sentAt-a.sentAt);const gifts=L.filter(x=>x.gift);
 v.html('<div style="display:flex;gap:14px;align-items:center;padding-bottom:16px"><div class="mono" style="width:56px;height:56px;font-size:24px;font-family:var(--dsp)">'+c.mono+'</div><div style="flex:1;min-width:0"><div class="dsu" style="font-size:22px;letter-spacing:3px">'+c.name+'</div><div class="sub" style="margin-top:4px">'+esc(c.city)+' · '+esc(c.role)+' · '+L.length+' 封往来</div></div></div><div class="sub" style="line-height:2">'+esc(c.persona)+'</div>'+
  (gifts.length?'<div class="sec">'+capRow('TA 送的',gifts.length+' 件')+'<div class="tags" style="margin-top:8px">'+gifts.map(x=>'<span class="tag">'+esc(x.gift.name)+'</span>').join('')+'</div></div>':'')+
  '<div class="sec">'+capRow('LETTERS','')+'<div class="hr" style="margin-top:8px"></div>'+L.map(l=>'<div class="li" data-act="read" data-id="'+l.id+'"><div style="width:26px;flex:none;font-size:11px;letter-spacing:1px;color:'+(l.dir==='in'?'#1d1d1d':'#aaa')+'">'+(l.dir==='in'?'来信':'去信')+'</div><div class="m"><div class="t ell" style="font-weight:'+(l.dir==='in'&&!l.read?'600':'400')+'">'+(l.dir==='in'&&!l.read?'<i class="dot" style="margin-right:6px;vertical-align:middle"></i>':'')+esc(l.body.replace(/\s+/g,' ').slice(0,26))+'</div></div><span class="d">'+md(l.sentAt)+'</span></div>').join('')+'</div>');
 v.on('read',(el,d)=>push(letterRead,{id:d.id}));
 v.cta('写一封给 '+c.name,()=>sheet({title:'写给 '+c.name,ok:'寄出',html:'<div class="sub" style="margin-bottom:8px">不想写也没关系，回信的时候可以直接选。</div><textarea class="paperta line" id="wt" placeholder="写几句就好……"></textarea>',onOk(b){const t=$('#wt',b).value.trim();if(t.length<2){toast('多写几个字吧');return false}PP.send(P.id,t,'warm');toast('寄出了');v.refresh()}}))}};
app('penpal',{t:'笔友',e:'PENPAL',icon:'penpal',render(v){const made=PP.tick();if(made&&v.params.seen)toast('有新的来信');v.params.seen=1;const L=PP.letters();const s=PP.st();
 const feat=L.filter(x=>x.dir==='in').sort((a,b)=>(a.read?1:0)-(b.read?1:0)||b.sentAt-a.sentAt)[0];const fc=CH[feat.pid];
 const hero='<div style="display:flex;gap:16px;padding:14px 0 18px;border-bottom:1px solid var(--line)" data-act="read" data-id="'+feat.id+'"><div style="width:100px;height:122px;overflow:hidden;flex:none;border-left:1px solid var(--line);display:flex;justify-content:flex-end"><div class="vt dsu" style="font-size:13px;letter-spacing:4px;line-height:1.75;height:120px;font-weight:400">'+esc(feat.body.replace(/\s+/g,'').slice(0,20))+'</div></div><div style="flex:1;min-width:0"><div class="cap">FROM</div><div class="dsu ell" style="font-size:26px;letter-spacing:3px;margin-top:6px">'+fc.name+'</div><div class="sub">'+esc(fc.city)+'</div><div style="margin-top:14px"><span class="pill'+(feat.read?'':' on')+'">'+(feat.read?'已读':'新来信')+'</span>'+(feat.gift?' <span class="pill">附礼物</span>':'')+'</div><div class="cap" style="margin-top:14px">'+md(feat.sentAt)+' · '+hm(feat.sentAt)+'</div></div></div>';
 v.html(capRow('THIS '+SEAS_EN[Home.seasonIdx()],L.length+' LETTERS')+hero+PALS.map(p=>{const c=CH[p];const pl=L.filter(x=>x.pid===p).sort((a,b)=>b.sentAt-a.sentAt)[0];const unread=L.some(x=>x.pid===p&&x.dir==='in'&&!x.read);return '<div class="li" data-act="pal" data-id="'+p+'"><div class="mono" style="font-family:var(--dsp)">'+c.mono+'</div><div class="m"><div class="t">'+c.name+(unread?' <i class="dot" style="vertical-align:middle;margin-left:4px"></i>':'')+'</div><div class="s ell">'+esc(pl?pl.body.replace(/\s+/g,' ').slice(0,24):c.city+' · 还没来信，快了')+'</div></div><span class="d">'+(pl?md(pl.sentAt):'')+'</span></div>'}).join('')+
  '<div class="sub" style="text-align:center;margin-top:18px">下一封信大约 <b class="lft" style="font-weight:500;color:#1d1d1d">'+relLeft(s.next-Date.now())+'</b> 后寄到 · 每半天一封</div>');
 v.on('pal',(el,d)=>push(palPage,{id:d.id}));v.on('read',(el,d)=>push(letterRead,{id:d.id}));
 v.every(()=>{const e=$('.lft',v.body);if(Date.now()>=PP.st().next)v.refresh();else if(e)e.textContent=relLeft(PP.st().next-Date.now())},30000);
 const un=L.find(x=>x.dir==='in'&&!x.read);v.cta(un?'拆开新来信':'翻翻信箱',()=>{const u=PP.letters().find(x=>x.dir==='in'&&!x.read);if(u)push(letterRead,{id:u.id});else push(letterRead,{id:feat.id})})},onResume(v){v.refresh()}});

/* ================= calendar helpers ================= */
function calGrid(y,m,sel,dotFn,opt){opt=opt||{};const first=new Date(y,m,1);const n=new Date(y,m+1,0).getDate();let h='<div class="cal7">'+'日一二三四五六'.split('').map(x=>'<div class="wd">'+x+'</div>').join('');for(let i=0;i<first.getDay();i++)h+='<div></div>';const td=today();
 for(let d=1;d<=n;d++){const ds=y+'-'+p2(m+1)+'-'+p2(d);const dot=dotFn?dotFn(ds):false;h+='<div class="cd'+(ds===sel?' sel':'')+(ds===td?' tod':'')+(opt.dimFuture&&ds>td?' fut':'')+'" data-act="'+(opt.act||'day')+'" data-d="'+ds+'">'+(opt.cell?opt.cell(ds,d):d)+'<i class="dot'+(dot?'':' n')+'"></i></div>'}return h+'</div>'}
function monthNav(y,m,label){return '<div style="display:flex;align-items:center;justify-content:space-between;margin:4px 0 14px"><button class="nb" data-act="mprev" style="width:36px">'+ico('left')+'</button><div style="text-align:center"><div class="dsp" style="font-size:26px;letter-spacing:4px">'+cnNum(m+1)+'月</div><div class="cap" style="margin-top:4px">'+(label||MONTH_EN[m]+' · '+y)+'</div></div><button class="nb" data-act="mnext" style="width:36px">'+ico('right')+'</button></div>'}
function bindMonthNav(v,P){v.on('mprev',()=>{P.m--;if(P.m<0){P.m=11;P.y--}v.refresh()});v.on('mnext',()=>{P.m++;if(P.m>11){P.m=0;P.y++}v.refresh()})}
const APP_T=id=>(APPS[id]&&APPS[id].t)||'';

/* ================= 日历：自动记下每天玩了什么 ================= */
app('cal',{t:'日历',e:'CALENDAR',icon:'cal',render(v,P){const now=new Date();if(P.y==null){P.y=now.getFullYear();P.m=now.getMonth();P.sel=today()}
 const L=DB.get('plog',{});const evs=list('cal');const d=pd(P.sel);const day=L[P.sel]||[];const mine=evs.filter(e=>e.date===P.sel);const isT=P.sel===today();
 const cnt=Object.keys(L).filter(k=>k.startsWith(P.y+'-'+p2(P.m+1))).length;
 v.html(monthNav(P.y,P.m,MONTH_EN[P.m]+' · '+cnt+' 天有小事')+calGrid(P.y,P.m,P.sel,ds=>!!(L[ds]&&L[ds].length)||evs.some(e=>e.date===ds))+
  '<div class="sec">'+capRow(md(P.sel)+' · 周'+WD[d.getDay()],isT?'今天':day.length+' 件小事')+'<div class="hr" style="margin-top:8px"></div>'+
  (isT?'<div class="cap" style="margin:12px 0 0">今日小事</div>'+taskRows():'')+
  (day.length?'<div class="cap" style="margin:16px 0 2px">发生了什么</div>'+day.slice().reverse().map(x=>'<div class="li" data-act="go" data-app="'+x.a+'" style="padding:10px 0"><span class="d" style="width:40px">'+x.t+'</span><div class="m"><div class="t" style="font-weight:400;font-size:12.5px;line-height:1.7">'+esc(x.x)+'</div></div><span class="cap">'+esc(APP_T(x.a))+'</span></div>').join(''):'<div class="sub" style="padding:18px 0;text-align:center">'+(P.sel>today()?'还没到的日子。':'这一天很安静，什么都没发生。')+'</div>')+
  (mine.length?'<div class="cap" style="margin:16px 0 2px">我加的</div>'+mine.map(e=>'<div class="li" data-act="ev" data-id="'+e.id+'" style="padding:10px 0"><span class="d" style="width:40px">'+esc(e.time||'全天')+'</span><div class="m"><div class="t" style="font-weight:400">'+esc(e.title)+'</div></div></div>').join(''):'')+'</div>');
 bindMonthNav(v,P);v.on('day',(el,ds)=>{P.sel=ds.d;v.refresh()});v.on('go',(el,d)=>APPS[d.app]&&push(d.app));v.on('task',(el,d)=>push(d.app));
 const evSheet=(ev)=>{const isNew=!ev;ev=ev||{id:uid(),date:P.sel,time:'',title:''};formSheet({title:isNew?'加一件事（可选）':'编辑',fields:[{k:'title',l:'做什么',req:1,ph:'和朋友去看雪'},{k:'time',l:'时间（可不填）',t:'time'}],data:ev,onSave:x=>{Object.assign(ev,x);upsert('cal',ev);v.refresh()},onDelete:isNew?null:()=>{remove('cal',ev.id);v.refresh()}})};
 v.on('ev',(el,d)=>evSheet(evs.find(x=>x.id===d.id)));v.right('plus',()=>evSheet(null));v.cta(null)}});

/* ================= 日记：自动把一天写成日记 ================= */
const DIARY_OPEN=['今天是{d}，{w}。','{d}。{w}。','{d}，{w}，是个普通又不太普通的日子。'];
const DIARY_CLOSE=['就这样，今天也平平安安地过去了。','睡前想了想，今天还不错。','明天也慢慢来吧。','窗外很安静，晚安。','把今天折好，放进抽屉里。'];
const DIARY_EMPTY=['今天什么都没做，就看了一会儿窗外。偶尔这样也很好。','今天是空白的一页。也许明天去咖啡馆坐坐？','安静的一天。连手机都很安静。'];
function dayWeather(ds){const w=ds===today()?Weather.view():null;if(w)return w.desc+'，'+w.temp+'°';const r=rng('wx'+ds);const si=seasonOf(jqAround(pd(ds).getTime()+12*3600e3).cur.i);return pk(r,[['微风','花开得正好','细雨'],['闷热','雷阵雨','晴得刺眼'],['秋高气爽','落叶很多','微凉'],['冷','飘了一点雪','阴天','冬日晴'],][si])}
function diaryText(ds){const L=(DB.get('plog',{})[ds])||[];const d=pd(ds);const r=rng('dy'+ds);const head=fillT(pk(r,DIARY_OPEN),{d:cnDate(d)+'，周'+WD[d.getDay()],w:dayWeather(ds)});
 if(!L.length)return head+'\n'+pk(r,DIARY_EMPTY);const seen=new Set();const items=L.filter(x=>{const k=x.x;if(seen.has(k))return false;seen.add(k);return true});
 const conn=['','然后','后来','接着','之后','傍晚','最后'];const body=items.slice(0,10).map((x,i)=>(i===0?pk(r,['先是','一开始','']):pk(r,conn))+x.x).join('。')+'。';
 return head+'\n'+body+(items.length>10?'还有些零零碎碎的小事，就不一一写了。':'')+'\n'+pk(r,DIARY_CLOSE)}
const diaryDay={t:'日记',e:'DIARY',render(v,P){const ds=P.d;const d=pd(ds);const notes=DB.get('diaryNote',{});const ai=DB.get('diaryAI',{});const txt=ai[ds]||diaryText(ds);
 v.html('<div class="caprow"><span class="cap">'+MONTH_EN[d.getMonth()]+' '+d.getDate()+' · '+d.getFullYear()+'</span><span class="cap">'+(ai[ds]?'✦ 润色过':'自动日记')+'</span></div><div class="dsu" style="font-size:26px;letter-spacing:3px;margin:16px 0 18px;line-height:1.4">'+cnDate(d)+'</div><div class="letter line" style="font-size:14.5px">'+esc(txt)+(notes[ds]?'\n\n'+esc(notes[ds]):'')+'</div>'+
  '<div class="btnrow" style="margin-top:14px"><button class="obtn sm" data-act="note">'+(notes[ds]?'改我写的那句':'自己加一句（可选）')+'</button>'+aiBtnHTML('ai','让 TA 写成日记')+(ai[ds]?'<button class="obtn sm" data-act="raw">用回原来的</button>':'')+'</div>');
 v.on('note',()=>formSheet({title:'加一句',fields:[{k:'t',l:'想补一句什么',t:'textarea',rows:3,ph:'今天的云很好看。'}],data:{t:notes[ds]||''},onSave:x=>{const n=DB.get('diaryNote',{});n[ds]=x.t;DB.set('diaryNote',n);v.refresh()}}));
 v.on('raw',()=>{const a=DB.get('diaryAI',{});delete a[ds];DB.set('diaryAI',a);v.refresh()});
 v.on('ai',async el=>{const t=await aiWrite(el,'你是一个替人写日记的温柔笔记本。把下面这一天的流水账改写成一篇第一人称的日记，200字以内，安静、具体、带一点冬天的气息。','这一天：\n'+diaryText(ds)+(notes[ds]?'\n补充：'+notes[ds]:''),()=>null,500);if(t){const a=DB.get('diaryAI',{});a[ds]=t;DB.set('diaryAI',a);v.refresh()}});v.cta(null)}};
app('diary',{t:'日记',e:'DIARY',icon:'diary',render(v){const L=DB.get('plog',{});const days=Array.from(new Set([today()].concat(Object.keys(L)))).sort().reverse();
 const td=diaryText(today());
 v.html('<div class="caprow"><span class="cap">TODAY · 自动写好的</span><span class="cap">'+Eco.day().length+' 件小事</span></div><div class="letter line" data-act="open" data-d="'+today()+'" style="margin-top:10px;font-size:14px;max-height:280px;overflow:hidden">'+esc(td)+'</div>'+
  '<div class="sec">'+capRow('以前的日记',(days.length-1)+' 篇')+'<div class="hr" style="margin-top:8px"></div>'+(days.length>1?days.slice(1).map(ds=>{const d=pd(ds);const n=(L[ds]||[]).length;return '<div class="li" data-act="open" data-d="'+ds+'"><div style="width:40px;text-align:center;flex:none"><div class="num" style="font-size:28px;line-height:1">'+d.getDate()+'</div><div style="font-size:9px;color:#999;letter-spacing:1px;margin-top:2px">周'+WD[d.getDay()]+'</div></div><div class="m"><div class="s" style="margin:0;line-height:1.8;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">'+esc(diaryText(ds).split('\n')[1]||'')+'</div></div><span class="d">'+n+'</span></div>'}).join(''):'<div class="sub" style="padding:16px 0">明天这里会多一篇。每天玩过什么，日记会自己写好。</div>')+'</div>');
 v.on('open',(el,d)=>push(diaryDay,{d:d.d}));v.cta('读今天的日记',()=>push(diaryDay,{d:today()}))}});

/* ================= voicemail engine (shared by 留言机 / 电话) ================= */
const VOICE_P={xiaoman:[1.35,1.1],ayan:[.8,.9],oribe:[1.05,.8],kuri:[1.6,1.2],mama:[1,.95],furukawa:[.7,.85]};
const Speak={on:false,
 say(text,ch,onend,onb){if(!window.speechSynthesis){onend&&setTimeout(onend,1200);return false}try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);const p=VOICE_P[ch]||[1,1];u.pitch=p[0];u.rate=p[1];u.lang='zh-CN';const vs=speechSynthesis.getVoices().filter(x=>/^zh/i.test(x.lang));if(vs[0])u.voice=vs[0];u.onend=()=>{this.on=false;onend&&onend()};u.onerror=()=>{this.on=false;onend&&onend()};if(onb)u.onboundary=onb;this.on=true;speechSynthesis.speak(u);return true}catch(e){onend&&setTimeout(onend,1200);return false}},
 stop(){this.on=false;try{window.speechSynthesis&&speechSynthesis.cancel()}catch(e){}}};
const VM={
 all(){return list('vm')},
 make(ch,salt){const r=rng('vm'+ch+(salt||uid()));const used=this.all().filter(x=>x.ch===ch).map(x=>x.text);let pool=VM_LINES[ch].map(t=>fillT(t,{me:meName()}));const fresh=pool.filter(t=>!used.includes(t));const text=pk(r,fresh.length?fresh:pool);
  const it={id:uid(),ch,text,at:Date.now(),heard:false,dur:Math.round(text.length/4.2)+2,peaks:Array.from({length:36},()=>.2+r()*.8)};upsert('vm',it);return it},
 tick(){const s=DB.get('vmNext',0);const now=Date.now();if(!this.all().length){this.make('mama','a');const b=this.make('kuri','b');b.at=now+1;upsert('vm',b);DB.set('vmNext',now+8*3600e3);return 2}
  if(now>=s){const keys=Object.keys(VM_LINES);this.make(keys[Math.floor(Math.random()*keys.length)]);DB.set('vmNext',now+8*3600e3);return 1}return 0}};
const QR=[['hi','在吗？'],['cold','今天好冷啊'],['doing','你在做什么？'],['share','给你看我的箱庭'],['night','晚安']];

/* ================= 电话：通话记录 + 打电话 ================= */
const callPage={t:'通话中',e:'CALLING',render(v,P){const c=VM_CH[P.ch];v.title(c.name,'CALLING');if(!P.st){P.st={t0:Date.now(),lines:[],round:0,spk:true};const r=rng('call'+P.ch+today());P.st.lines.push({th:1,t:pk(r,c.chat.hi)+' '+pk(r,c.chat.doing)})}const S=P.st;
 const say=t=>{if(S.spk)Speak.say(t,P.ch)};
 v.html('<div style="text-align:center;padding:16px 0 12px"><div class="mono" style="width:84px;height:84px;font-size:36px;margin:0 auto;font-family:var(--dsp)">'+c.mono+'</div><div style="font-size:20px;letter-spacing:4px;margin-top:14px">'+c.name+'</div><div class="num ctm" style="font-size:16px;color:#888;margin-top:6px">0:00</div></div>'+
  '<div class="wave cw" style="justify-content:center;height:30px;margin:6px 0 14px">'+Array.from({length:30},(_,i)=>'<i style="height:'+(4+Math.abs(Math.sin(i*1.3))*20).toFixed(0)+'px"></i>').join('')+'</div>'+
  S.lines.map(x=>'<div class="bubble '+(x.th?'th':'me')+'">'+esc(x.t)+'</div>').join('')+
  (S.round<2?'<div class="tags" style="margin-top:12px;justify-content:center">'+QR.filter(q=>q[0]!=='hi').map(q=>'<span class="tag" data-act="say" data-k="'+q[0]+'" style="padding:6px 12px">'+q[1]+'</span>').join('')+'</div>':'<div class="sub" style="text-align:center;margin-top:12px">'+c.name+'：那先这样啦。</div>')+
  '<div class="btnrow" style="justify-content:center;margin-top:16px"><button class="obtn sm'+(S.spk?' fill':'')+'" data-act="spk">🔈 扬声器</button></div>');
 const last=S.lines[S.lines.length-1];if(last.th&&!last.spoken){last.spoken=1;say(last.t)}
 v.on('spk',()=>{S.spk=!S.spk;if(!S.spk)Speak.stop();v.refresh()});
 v.on('say',(el,d)=>{const q=QR.find(x=>x[0]===d.k);S.lines.push({th:0,t:q[1]});S.round++;v.refresh();setTimeout(()=>{if(!document.body.contains(v.el))return;S.lines.push({th:1,t:pk(Math.random,c.chat[d.k])});v.refresh();v.body.scrollTop=1e5},900)});
 v.every(()=>{const e=$('.ctm',v.body);if(e)e.textContent=fmtDur((Date.now()-S.t0)/1000);$$('.cw i',v.body).forEach(i=>i.classList.toggle('on',Speak.on&&Math.random()<.6))},300);
 v.cleanups.push(()=>{Speak.stop();upsert('calls',{id:uid(),ch:P.ch,dir:'out',secs:Math.round((Date.now()-S.t0)/1000),ts:Date.now()});Eco.log('phone','给'+c.name+'打了个电话')});
 v.cta('挂断',()=>v.back(),'')}};
app('phone',{t:'电话',e:'PHONE',icon:'phone',render(v,P){VM.tick();P.tab=P.tab||'recent';const vm=VM.all().map(x=>({ts:x.at,ch:x.ch,k:'vm',x}));const calls=list('calls').filter(x=>x.ch).map(x=>({ts:x.ts,ch:x.ch,k:'call',x}));const rec=vm.concat(calls).sort((a,b)=>b.ts-a.ts);
 let h='<div class="seg" style="margin-bottom:6px"><span class="tag'+(P.tab==='recent'?' on':'')+'" data-act="tab" data-t="recent">最近</span><span class="tag'+(P.tab==='ct'?' on':'')+'" data-act="tab" data-t="ct">联系人</span></div>';
 if(P.tab==='recent')h+=rec.map(r=>{const c=VM_CH[r.ch];return '<div class="li" data-act="'+(r.k==='vm'?'vm':'call')+'" data-ch="'+r.ch+'"><div class="mono" style="font-family:var(--dsp)">'+c.mono+'</div><div class="m"><div class="t" style="'+(r.k==='vm'&&!r.x.heard?'color:#a33':'')+'">'+c.name+'</div><div class="s">'+(r.k==='vm'?(r.x.heard?'留言 · ':'未接 · 有留言 · ')+r.x.dur+'秒':'打出 · '+fmtDur(r.x.secs))+'</div></div><span class="d">'+md(r.ts)+' '+hm(r.ts)+'</span></div>'}).join('');
 else h+=Object.keys(VM_CH).map(k=>{const c=VM_CH[k];return '<div class="li" data-act="call" data-ch="'+k+'"><div class="mono" style="font-family:var(--dsp)">'+c.mono+'</div><div class="m"><div class="t">'+c.name+'</div><div class="s">'+esc(c.role||'')+'</div></div><span class="d">'+ico('phone')+'</span></div>'}).join('');
 v.html(h);v.on('tab',(el,d)=>{P.tab=d.t;v.refresh()});v.on('call',(el,d)=>push(callPage,{ch:d.ch}));v.on('vm',()=>push('voice'));
 v.cta('打给谁',()=>{P.tab='ct';v.refresh()})}});

/* ================= 消息：和角色们聊天 ================= */
const chatPage={t:'消息',e:'MESSAGES',render(v,P){const c=CH[P.id];v.title(c.name,c.city);const all=DB.get('chat',{});const th=all[P.id]=all[P.id]||[];
 if(!th.some(x=>!x.me&&ymd(new Date(x.ts))===today())){const r=dayR('chat'+P.id);th.push({me:0,t:pk(r,c.chat.hi)+' '+pk(r,c.chat.doing),ts:Date.now()});DB.set('chat',all)}
 let last='';v.html(th.map(m=>{const d=md(m.ts);let s='';if(d!==last){last=d;s='<div class="cap" style="text-align:center;margin:14px 0 6px">'+d+' '+hm(m.ts)+'</div>'}return s+'<div class="bubble '+(m.me?'me':'th')+'">'+esc(m.t)+'</div>'}).join('')+(P.typing?'<div class="bubble th" style="color:#aaa">…</div>':'')+'<div style="height:60px"></div>');
 v.cta(null);v.body.style.paddingBottom='150px';
 const reply=(k)=>{P.typing=1;v.refresh();setTimeout(()=>{P.typing=0;const a=DB.get('chat',{});(a[P.id]=a[P.id]||[]).push({me:0,t:pk(Math.random,c.chat[k]),ts:Date.now()});DB.set('chat',a);if(document.body.contains(v.el))v.refresh()},900+Math.random()*800)};
 const sendMe=(t,k)=>{const a=DB.get('chat',{});(a[P.id]=a[P.id]||[]).push({me:1,t,ts:Date.now()});DB.set('chat',a);Eco.once('chat-'+P.id,3,'和'+c.name+'聊天');Eco.log('msg','和'+c.name+'聊了几句');if(k)reply(k);else v.refresh()};
 let comp=$('.composer',v.el);if(!comp){comp=document.createElement('div');comp.className='composer';comp.style.flexWrap='wrap';comp.innerHTML='<div class="qr" style="width:100%;display:flex;gap:6px;overflow-x:auto;padding-bottom:6px;scrollbar-width:none">'+QR.map(q=>'<button class="tag" data-q="'+q[0]+'" style="padding:6px 12px;flex:none">'+q[1]+'</button>').join('')+'<button class="tag" data-q="ai" style="padding:6px 12px;flex:none">✦ 让 TA 回</button></div><textarea rows="1" placeholder="也可以自己打字（可选）"></textarea><button class="send">'+ico('send')+'</button>';v.el.appendChild(comp);
  const ta=$('textarea',comp);
  comp.addEventListener('click',async e=>{const q=e.target.closest('[data-q]');if(!q)return;if(q.dataset.q==='ai'){const a=DB.get('chat',{});const hist=(a[P.id]||[]).slice(-10);const t=await aiWrite(q,'你是「'+c.name+'」，'+c.persona+'你在用手机和朋友「'+meName()+'」聊天，回复要短（30字以内），口语，符合你的性格。',hist.map(m=>(m.me?'对方：':'你：')+m.t).join('\n')+'\n请回复下一句。',()=>pk(Math.random,c.chat.other),120);a[P.id].push({me:0,t,ts:Date.now()});DB.set('chat',a);v.refresh();return}const x=QR.find(z=>z[0]===q.dataset.q);sendMe(x[1],x[0])});
  $('.send',comp).onclick=()=>{const t=ta.value.trim();if(!t)return;ta.value='';sendMe(t,'other')}}
 requestAnimationFrame(()=>{v.body.scrollTop=v.body.scrollHeight})}};
app('msg',{t:'消息',e:'MESSAGES',icon:'msg',render(v){const all=DB.get('chat',{});
 v.html(PALS.map(p=>{const c=CH[p];const th=all[p]||[];const l=th[th.length-1];const r=dayR('chat'+p);const pv=l?l.t:pk(r,c.chat.hi)+' '+pk(r,c.chat.doing);const fresh=!th.some(x=>ymd(new Date(x.ts))===today());
  return '<div class="li" data-act="open" data-id="'+p+'"><div class="mono" style="font-family:var(--dsp)">'+c.mono+'</div><div class="m"><div class="t">'+c.name+(fresh?' <i class="dot" style="vertical-align:middle;margin-left:4px"></i>':'')+'</div><div class="s ell">'+(l&&l.me?'我：':'')+esc(pv)+'</div></div><span class="d">'+(l?hm(l.ts):'刚刚')+'</span></div>'}).join('')+'<div class="sub" style="text-align:center;margin-top:18px">点下面的快捷回复就能聊，不用打字。</div>');
 v.on('open',(el,d)=>push(chatPage,{id:d.id}));v.cta(null)}});

/* ================= 二十四节气 ================= */
const JQ_TASTE=['热乎乎的，','刚出锅的，','带一点点苦，','比想象中甜，','有阳光的味道，','咬一口很脆，'];const JQ_TASTE2=['吃完手心都暖了。','让人想起小时候。','节气就是这样被吃进肚子里的。','窗外刚好起风。','忍不住又拿了一个。'];
app('season',{t:'二十四节气',e:'SEASONS',icon:'season',render(v,P){const J=jqAround();const t=P.k!=null?J.all[P.k]:J.cur;const k=J.all.indexOf(t);const nxt=J.all[k+1];const si=seasonOf(t.i);
 const ord=((t.i-21+24)%24)+1;const daysTo=Math.ceil((nxt.ms-Date.now())/864e5);const isCur=t===J.cur;
 const houIdx=Math.min(2,Math.floor((Date.now()-t.ms)/((nxt.ms-t.ms)/3)));
 const startK=J.all.findIndex((x,j)=>j>=k-6&&seasonOf(x.i)===si&&(j===0||seasonOf(J.all[j-1].i)!==si));const six=J.all.slice(startK,startK+6);
 const tasted=DB.get('jqTaste',{});const tk=today();const foods=JQF[t.i].split(' · ');
 v.html('<div style="display:flex;justify-content:space-between;align-items:flex-start"><div class="dsp" style="font-size:96px;line-height:1;letter-spacing:6px">'+t.name+'</div><div class="vt" style="font-size:11px;letter-spacing:4px;color:#666;font-family:var(--dsp)">第'+cnNum(ord)+'个节气</div></div>'+
  '<div style="font-size:12.5px;letter-spacing:1.5px;line-height:1.9;margin-top:22px;color:#333">'+JQL[t.i]+(isCur?'距'+nxt.name+'还有'+cnNum(daysTo)+'天。':(t.ms>Date.now()?'　'+t.y+'.'+jqMD(t)+' 开始。':'　'+t.y+'.'+jqMD(t)+' 已过。'))+'</div>'+
  '<div class="hr t" style="margin:18px 0 12px"></div><div class="cap">七十二候</div><div style="margin-top:8px">'+[0,1,2].map(j=>{const st=new Date(t.ms+(nxt.ms-t.ms)*j/3+8*3600e3);return '<div class="row" style="font-size:12px;line-height:2.2;'+(isCur&&j===houIdx?'font-weight:500;color:#1d1d1d':'color:#999')+'"><span>'+HOU[t.i*3+j]+'</span><span>'+(isCur&&j===houIdx?'现在':(st.getUTCMonth()+1)+'.'+st.getUTCDate())+'</span></div>'}).join('')+'</div>'+
  '<div class="hr t" style="margin:14px 0 12px"></div><div class="cap" style="margin-bottom:12px">'+SEAS_EN[si]+'</div><div class="tline">'+six.map(x=>{const j=J.all.indexOf(x);return '<div class="'+(x===t?'cur':'')+(x.ms>Date.now()&&x!==J.cur?' f':'')+'" data-act="go" data-k="'+j+'"><i class="'+(x.ms>Date.now()?'f':'')+'"></i>'+x.name+'<em>'+jqMD(x)+'</em></div>'}).join('')+'</div>'+
  '<div class="hr t" style="margin:16px 0 12px"></div>'+capRow('尝一口时令',isCur?(tasted[tk]?'今天尝过了':'点一样尝尝'):'')+'<div class="btnrow" style="margin-top:10px">'+foods.map(f=>'<button class="obtn sm'+(tasted[tk]&&tasted[tk].f===f?' fill':'')+'" data-act="taste" data-f="'+esc(f)+'">'+esc(f)+'</button>').join('')+'</div>'+
  (tasted[tk]?'<div class="card" style="margin-top:12px;font-size:13px;line-height:2;letter-spacing:1px">'+esc(tasted[tk].t)+'</div>':'')+
  '<div class="sub" style="margin-top:14px">季语 · '+kigoFooter(si,3,true)+'</div>');
 v.on('taste',(el,d)=>{if(!isCur)return toast('只能尝当下这个节气的');const r=Math.random;const tx=d.f+'，'+pk(r,JQ_TASTE)+pk(r,JQ_TASTE2);const a=DB.get('jqTaste',{});a[tk]={f:d.f,t:tx};DB.set('jqTaste',a);Eco.once('taste',5,t.name+' · 尝了'+d.f);Eco.log('season',t.name+'这天尝了'+d.f);v.refresh()});
 v.on('go',(el,d)=>{P.k=+d.k;v.refresh();v.body.scrollTop=0});
 v.right('more',()=>menu('节气',[{l:'回到当前节气',fn:()=>{P.k=null;v.refresh()}},{l:'上一个节气',fn:()=>{P.k=k-1;v.refresh()}},{l:'下一个节气',fn:()=>{P.k=k+1;v.refresh()}}]));v.cta(null)}});

/* ================= 咖啡馆：每天一家随机的店 ================= */
const KS={pre:['河畔','坂上','雪见','灯台','旧邮局','猫町','白夜','青柳','月光','钟楼','柚子','栗鼠','冬青','北窗','三丁目','汽笛','银杏','小熊座','邮筒','风见鸡'],suf:['咖啡馆','喫茶','珈琲店','咖啡屋','喫茶室','茶房'],
 owner:[['一位戴圆眼镜的老爷爷','“外面冷吧？先坐，先坐。”'],['一个扎马尾的姐姐','“今天的豆子是新烘的哦。”'],['一对总在拌嘴的老夫妇','“别听他的，点我推荐的那个。”'],['一位很少说话的大叔','“……随便坐。”'],['刚接手店的年轻店长','“欢迎光临！啊，杯子还没擦完……”'],['一位穿和服的婆婆','“下雪天，就该喝点甜的。”'],['一个爱讲冷笑话的老板','“为什么咖啡总是很忙？因为它要‘冲’。”'],['戴贝雷帽的画家店主','“墙上的画都是我画的，不好看也别说。”'],['总在看书的店主','“书架上的书随便拿。”'],['一只橘猫和它的店长','“那只猫是真正的老板。”']],
 decor:['墙上挂着一只停在三点的钟','吧台上蹲着一只打瞌睡的橘猫','窗边摆着一盆开了花的圣诞玫瑰','唱片机在放一首很旧的爵士','书架上全是旧旅行杂志','暖炉上的水壶在轻轻地响','每张桌子上都有一盏绿色的台灯','窗玻璃上结着细细的霜花','角落里有一架不太准的钢琴','柜台后面摆满了不成套的杯子','门口挂着一串会响的贝壳风铃','天花板上的吊扇慢慢地转'],
 drinks:[['热可可','上面浮着一颗小小的棉花糖'],['法兰绒手冲','苦里带一点焦糖味'],['维也纳咖啡','奶油堆得像一座小雪山'],['柚子茶','酸酸的，冒着白气'],['焙茶拿铁','有一股炒过的米香'],['肉桂奶茶','杯沿撒了一圈肉桂粉'],['综合咖啡','老板说这是开店那年的配方'],['冰淇淋苏打','冬天点它的人很少，所以很珍贵'],['热姜汁蜂蜜','喝一口从喉咙暖到脚尖'],['红豆汤','碗底藏着两颗烤年糕'],['抹茶欧蕾','颜色像下过雨的苔藓'],['橙皮摩卡','有一点点橙子的香气']],
 food:[['硬布丁','焦糖有点苦，刚刚好'],['热三明治','面包边烤得很脆'],['拿坡里意面','番茄酱放得很大方'],['厚松饼','黄油慢慢化开'],['芝士蛋糕','老板娘的拿手菜'],['苹果派','肉桂味很足']],
 who:['邻桌的老太太','靠窗的高中生','一个背着画板的人','穿大衣的邮递员','一位看报纸的大叔','坐在角落的小孩','一对很久没见面的老朋友','刚下夜班的护士','一个旅行的人','店里的猫'],
 ev:['在织一只袜子，问你能不能帮忙绕一下毛线','不小心把糖罐打翻了，糖撒成了一条小小的银河','在纸巾上画了一幅窗外的雪景，画完就走了','一直在等一个人，最后等来的是一只鸽子','和你同时伸手去拿最后一份报纸','突然问你：“你相信冬天会做梦吗？”','把一枚硬币投进了点唱机，放的是你没听过的歌','对着热饮许了一个愿，被你看见了','把伞忘在了你旁边的椅子上','在读一本书，读到一半忽然笑了'],
 end:['离开前，TA 把一颗薄荷糖放在你的杯垫旁边。','你们相视一笑，什么也没说。','后来雪下大了，店里的灯显得更暖。','老板悄悄给你多续了一点热水。','你把这件事记在了心里，像收好一张小纸条。','窗外的路灯正好在这时候亮了。','那首歌在你脑子里转了一整个下午。','你走出门的时候，手心还是暖的。']};
function cafeOf(ds){const r=rng('cafe'+ds);const name=pk(r,KS.pre)+' '+pk(r,KS.suf);const ow=pk(r,KS.owner);const deco=pkN(r,KS.decor,2);const menu=pkN(r,KS.drinks,4).map(x=>({k:'d',n:x[0],d:x[1]})).concat(pkN(r,KS.food,2).map(x=>({k:'f',n:x[0],d:x[1]})));return {name,owner:ow[0],line:ow[1],deco,menu,seed:hash(name+ds),amb:r()<.4?'rain':'cafe'}}
app('kissa',{t:'咖啡馆',e:'KISSA',icon:'kissa',render(v,P){const all=list('kissa');const now=new Date();const key=ym();const mon=all.filter(e=>e.date.startsWith(key)).sort((a,b)=>b.ts-a.ts);const td=all.filter(e=>e.date===today());const C=cafeOf(today());
 const nd=new Date(now.getFullYear(),now.getMonth()+1,0).getDate();const per=Array(nd).fill(0);mon.forEach(e=>per[+e.date.slice(8)-1]++);const mx=Math.max(1,...per);const last=P.last&&all.find(x=>x.id===P.last);
 v.html('<div style="display:flex;align-items:flex-end;justify-content:space-between;gap:10px"><div><div class="cap">'+MONTH_EN[now.getMonth()]+' · 这个月</div><div class="dsp" style="font-size:'+(mon.length>19?46:56)+'px;line-height:1;margin-top:6px;white-space:nowrap">'+(mon.length?cnNum(mon.length):'零')+'杯</div></div><div style="text-align:right;font-size:10.5px;color:#888;letter-spacing:1.5px;line-height:1.9">去过 '+new Set(mon.map(e=>e.cafe)).size+' 家店<br>杯垫 '+Eco.col('coaster').length+' 枚</div></div>'+
  '<div style="display:flex;gap:3px;margin-top:14px;align-items:flex-end;height:30px">'+per.map((c,i)=>'<i style="flex:1;height:'+(c?Math.max(6,c/mx*28):1)+'px;background:'+(c?(i===now.getDate()-1?'#1d1d1d':'#cfcfcc'):'#eee')+'"></i>').join('')+'</div>'+
  '<div class="hr t" style="margin:16px 0 16px"></div><div class="caprow"><span class="cap">今天开着的店</span><span class="cap">'+md(today())+'</span></div>'+
  '<div style="display:flex;gap:16px;margin-top:12px;align-items:center">'+coasterSVG(C.seed,C.name,74)+'<div style="min-width:0"><div class="dsu" style="font-size:24px;letter-spacing:3px">'+esc(C.name)+'</div><div class="sub" style="margin-top:4px">店主是'+C.owner+'。</div></div></div>'+
  '<div class="card" style="margin-top:14px;font-size:13px;line-height:2;letter-spacing:1px">'+esc(C.line)+'<div class="sub" style="margin-top:6px">'+C.deco.join('，')+'。</div><div style="margin-top:10px">'+ambBtn(C.amb)+'</div></div>'+
  (last?'<div class="card story" style="margin-top:14px;border-color:#1d1d1d"><div class="cap">刚才 · '+esc(last.drink)+'</div><div style="font-size:13.5px;line-height:2.1;letter-spacing:1px;margin-top:8px">'+esc(last.story)+'</div></div>':'')+
  '<div class="sec">'+capRow('MENU',td.length>=3?'今天喝够啦':'点一样吧')+'<div class="hr" style="margin-top:8px"></div>'+C.menu.map((m,i)=>'<div class="li" style="padding:12px 0;align-items:center"><div class="m"><div class="t">'+esc(m.n)+(td.some(x=>x.drink===m.n)?' <span class="cap">· 点过</span>':'')+'</div><div class="s">'+esc(m.d)+'</div></div><button class="obtn sm" data-act="order" data-i="'+i+'">点这个</button></div>').join('')+'</div>'+
  (mon.length?'<div class="sec">'+capRow('这个月喝过的',mon.length+' 杯')+'<div class="hr" style="margin-top:8px"></div>'+mon.map(e=>'<div class="li" data-act="see" data-id="'+e.id+'">'+coasterSVG(e.seed,'',52)+'<div class="m"><div class="t ell">'+esc(e.cafe)+'</div><div class="s ell">'+esc(e.drink)+'</div><div class="s ell">'+esc(e.story)+'</div></div><span class="d">'+md(e.date)+'</span></div>').join('')+'</div>':''));
 v.on('order',(el,d)=>{if(td.length>=3)return toast('今天已经喝了三杯，再喝要睡不着了');const m=C.menu[+d.i];const r=rng(uid());const story=pk(r,KS.who)+pk(r,KS.ev)+'。'+pk(r,KS.end);const e={id:uid(),date:today(),ts:Date.now(),cafe:C.name,drink:m.n,story,seed:hash(C.name+m.n+Date.now())};upsert('kissa',e);P.last=e.id;
  if(!td.some(x=>x.cafe===C.name))Eco.collect('coaster',C.name,'「'+C.name+'」的杯垫。那天点了'+m.n+'。\n'+story,{seed:e.seed,src:C.name});
  Eco.once('kissa',8,'在'+C.name+'喝了一杯');Eco.done('kissa');Eco.log('kissa','在「'+C.name+'」点了'+m.n+'，'+story.replace(/。$/,''));v.refresh();v.body.scrollTop=0});
 v.on('see',(el,d)=>{const e=all.find(x=>x.id===d.id);sheet({title:e.cafe,ok:null,cancel:'关闭',html:'<div style="display:flex;justify-content:center;padding:10px 0">'+coasterSVG(e.seed,e.cafe,130)+'</div><div class="cap" style="text-align:center">'+md(e.date)+' · '+esc(e.drink)+'</div><div style="font-size:13.5px;line-height:2.1;letter-spacing:1px;margin-top:14px">'+esc(e.story)+'</div>'})});
 v.cleanups.push(()=>Amb.stop());v.cta(null)}});

/* ================= 梦日记：点一下就入梦 ================= */
const DR={place:[['一座漂在海上的图书馆','海','书'],['下着雪的游乐园','雪','游乐园'],['没有尽头的电车车厢','电车','旅途'],['小学的走廊，可窗外是深海','学校','海'],['一间开在云上的澡堂','云','水'],['外婆家的厨房，只是天花板高得看不见','旧家','家'],['一座挂满钟表的车站','钟','电车'],['月亮背面的便利店','月亮','夜'],['被灯笼照亮的地下河','河','灯'],['冬天的操场，滑梯通向另一座城市','学校','城市'],['一片长满向日葵的雪地','雪','花'],['一栋所有门都通向海边的公寓','门','海']],
 happen:[['我变成了一只很轻的纸鹤','飞'],['所有人都在倒着走路','颠倒'],['雪是暖的，落在手心会唱歌','雪'],['我在找一把钥匙，却一直找到一封信','寻找'],['广播里一直在念我的名字','名字'],['一只猫坐在柜台后面收车票','猫'],['我会飞，但只能飞到膝盖那么高','飞'],['书页上的字一个个飞走，变成了鸟','鸟'],['我必须在月亮落下前送完一封信','追赶'],['时钟走得越来越慢，最后停在了某一秒','时间'],['楼梯一直往下，越走越暖和','下沉'],['我在考一场忘了复习的考试，题目却全是关于云的','考试']],
 person:[['一个很久没见的朋友','重逢'],['一位不说话的列车员','陌生人'],['穿着黄色雨衣的小女孩','孩子'],['一只会说话的狐狸','动物'],['年轻时候的妈妈','家人'],['一个看不清脸的人','陌生人'],['邻居家的柴犬','动物'],['小时候的自己','自己']],
 obj:['一把蓝色的伞','一盏怎么也不会灭的灯','一个装满纽扣的玻璃罐','一张写着明天日期的车票','一颗温热的石头','一本只有一页的书','一只没有指针的手表','一封没有拆开的信','一颗会发光的橘子','一串叮当响的钥匙'],
 mid:['TA 把{o}递给我，说：“你会用得上的。”','我们一起拿着{o}，谁也没有说话。','TA 说{o}是我很久以前弄丢的。','我想问 TA {o}是从哪里来的，可一开口就变成了雪。'],
 end:['醒来的时候，枕头是凉的。','我在梦里笑出了声，然后就醒了。','醒来以后，还记得那首歌的调子。','闹钟响的时候，梦刚好走到门口。','梦的最后，下起了很安静的雪。','醒来时窗外还黑着，心里却很亮。'],
 title:['{o}之梦','{p}','雪夜的{o}','关于{o}','一张车票','漫长的走廊','月亮背面','暖的雪','倒着走的人','纸鹤'],
 read:{海:'梦见海，常常是心里有很多还没说出口的话。它们不急，像潮水一样会自己回来。',雪:'雪在梦里是“重新开始”。最近也许想把什么事情轻轻盖住，从头来过。',电车:'电车代表正在往前走的生活。坐在车上，说明你其实已经出发了。',学校:'回到学校的梦，多半是在提醒你：别对自己太严格，你早就毕业了。',飞:'会飞的梦说明心里有一点轻快。只飞到膝盖那么高也没关系，离地就算数。',猫:'梦里的猫是直觉。最近可以多相信一点自己的第一感觉。',旧家:'梦见旧家，是想要被照顾一下。今天吃顿热饭吧。',时间:'时间变慢的梦，是在请你歇一歇。',寻找:'一直在找东西，说明心里有个答案快要出来了，只是还没轮到它。',重逢:'梦见故人，是那段时光在向你问好。',动物:'会说话的动物是你心里那个更坦率的自己。',家人:'梦见家人，是想念，也是被想念。',月亮:'月亮背面的梦，说明你对“看不见的那一面”有好奇心。这是好事。',自己:'遇见小时候的自己，说明你最近需要一点点温柔，从自己那里拿。',名字:'被叫名字的梦，是有人正在想着你。',鸟:'字变成鸟，是想说的话终于可以飞出去了。'}};
function makeDream(seed){const r=rng('dream'+seed);const p=pk(r,DR.place),h=pk(r,DR.happen),pe=pk(r,DR.person),o=pk(r,DR.obj);
 const text='我在'+p[0]+'。'+h[0]+'。\n后来遇见了'+pe[0]+'。'+fillT(pk(r,DR.mid),{o})+'\n'+pk(r,DR.end);const tags=Array.from(new Set([p[1],p[2],h[1],pe[1]]));
 const reads=tags.map(t=>DR.read[t]).filter(Boolean);const reading=(reads.length?reads.slice(0,2).join(''):'这是一个说不清的梦。说不清的梦，往往是心在整理房间。')+pk(r,['今天的幸运物是'+o.replace(/^一[把盏个张颗本只封串]/,'')+'。','醒来后记得喝一杯温水。','今天适合慢慢做一件小事。']);
 return {title:fillT(pk(r,DR.title),{o:o.replace(/^一[把盏个张颗本只封串]/,''),p:dreamPlace(p[0])}),text,tags,clarity:30+Math.floor(r()*66),mood:1+Math.floor(r()*5),reading}}
function dreamPlace(s){s=s.split('，')[0];return s.length>10?s.replace(/^一[座间片栋]/,''):s}
function fixDreamTitle(e){if(e&&e.title&&e.title.length===8){const pl=DR.place.find(x=>x[0].startsWith(e.title));if(pl){e.title=dreamPlace(pl[0]);try{upsert('dreams',e)}catch(_){}}}}
const dreamRead={t:'梦',e:'DREAM',render(v,P){const e=list('dreams').find(x=>x.id===P.id);if(!e){v.html('');v.cta(null);return}fixDreamTitle(e);
 v.html('<div class="caprow"><span class="cap">'+md(e.date)+' · '+e.time+'</span><span class="cap">清晰度 '+e.clarity+'%</span></div><div class="dsu" style="font-size:clamp(22px,7.4vw,28px);letter-spacing:4px;line-height:1.35;margin:16px 0 14px">'+esc(e.title)+'</div><div class="tags">'+e.tags.map(t=>'<span class="tag">'+esc(t)+'</span>').join('')+'</div>'+
  '<div style="font-size:14.5px;line-height:2.2;letter-spacing:1px;margin-top:18px;white-space:pre-wrap">'+esc(e.text)+'</div><div class="caprow" style="margin-top:18px"><span class="cap">醒来时的心情</span>'+segBars(e.mood)+'</div>'+
  '<div class="card" style="margin-top:18px"><div class="cap">解梦 · 仅供一笑</div><div style="font-size:13px;line-height:2;letter-spacing:1px;margin-top:8px;white-space:pre-wrap">'+esc(e.reading)+'</div></div><div class="btnrow" style="margin-top:14px">'+aiBtnHTML('ai','让 TA 把梦写长一点')+'</div>');
 v.on('ai',async el=>{const t=await aiWrite(el,'你是一个梦的记录者，文字超现实、安静、温柔，带一点冬夜的气息。','把这个梦扩写成一段 250 字以内的梦境叙述（第一人称）：\n'+e.text,()=>null,500);if(t){e.text=t;upsert('dreams',e);v.refresh()}});
 v.right('more',()=>menu('这个梦',[{l:'忘掉这个梦',danger:true,fn:async()=>{if(await confirmBox('忘掉这个梦？','忘掉',true)){remove('dreams',e.id);history.back()}}}]));v.cta(null)}};
app('dreams',{t:'梦日记',e:'DREAM DIARY',icon:'dreams',render(v,P){let all=list('dreams');all.forEach(fixDreamTitle);all=list('dreams');if(!all.length){const d=makeDream('first'+today());upsert('dreams',Object.assign(d,{id:uid(),date:addDays(today(),-1),time:'06:40'}));all=list('dreams')}
 all.sort((a,b)=>(b.date+b.time).localeCompare(a.date+a.time));const now=new Date();if(P.y==null){P.y=now.getFullYear();P.m=now.getMonth()}const has=new Set(all.map(x=>x.date));const top=all[0];
 const tc={};all.forEach(d=>d.tags.forEach(t=>tc[t]=(tc[t]||0)+1));const tt=Object.keys(tc).sort((a,b)=>tc[b]-tc[a]).slice(0,6);
 v.html('<div class="'+(P.sleep?'dfade':'')+'"><div class="caprow"><span class="cap">最近的梦</span><span class="cap">'+md(top.date)+'</span></div><div data-act="open" data-id="'+top.id+'" style="padding:14px 0 16px;border-bottom:1px solid var(--line)"><div class="dsu" style="font-size:clamp(21px,6.8vw,26px);letter-spacing:4px;line-height:1.35">'+esc(top.title)+'</div><div style="font-size:13px;line-height:2;letter-spacing:1px;color:#555;margin-top:10px;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden">'+esc(top.text)+'</div><div class="tags" style="margin-top:10px">'+top.tags.map(t=>'<span class="tag">'+esc(t)+'</span>').join('')+'</div></div></div>'+
  '<div class="sec">'+monthNav(P.y,P.m,MONTH_EN[P.m]+' · 做梦的日子')+calGrid(P.y,P.m,'',ds=>has.has(ds),{act:'dday'})+'</div>'+
  '<div class="sec">'+capRow('常出现的',tt.length+' 个')+'<div class="tags" style="margin-top:8px">'+tt.map(t=>'<span class="tag">'+esc(t)+' · '+tc[t]+'</span>').join('')+'</div></div>'+
  '<div class="sec">'+capRow('所有的梦',all.length+' 个')+'<div class="hr" style="margin-top:8px"></div>'+all.map(e=>'<div class="li" data-act="open" data-id="'+e.id+'"><div class="m"><div class="t">'+esc(e.title)+'</div><div class="s ell">'+esc(e.text.replace(/\n/g,''))+'</div></div><span class="d">'+md(e.date)+'</span></div>').join('')+'</div>');
 bindMonthNav(v,P);v.on('open',(el,d)=>push(dreamRead,{id:d.id}));v.on('dday',(el,d)=>{const e=all.find(x=>x.date===d.d);if(e)push(dreamRead,{id:e.id});else toast('那天没有记住梦')});
 v.cta('☾ 入梦',()=>{const ov=document.createElement('div');ov.className='sleepov';ov.innerHTML='<div class="dsp">入梦中</div><div class="zz">· · ·</div>';document.body.appendChild(ov);requestAnimationFrame(()=>ov.classList.add('in'));
  setTimeout(()=>{const d=makeDream(uid());const e=Object.assign(d,{id:uid(),date:today(),time:hm(new Date())});upsert('dreams',e);Eco.once('dream',6,'做了一个梦');Eco.done('dream');Eco.log('dreams','做了一个梦，梦见'+e.text.split('。')[0].replace('我在',''));ov.classList.remove('in');setTimeout(()=>ov.remove(),500);push(dreamRead,{id:e.id})},1800)})}});

/* ================= 胶片机：拍生成的风景 ================= */
const SCENES={station:['车站','空空的站台，等一班慢车。','站名牌被雪盖住了一半。','末班车走后的月台。'],sea:['海','冬天的海，铁灰色。','浪一层一层地来。','堤坝上只有风。'],snow:['雪街','路灯下的雪街。','脚印通向一家还亮着的店。','屋顶都白了。'],cat:['猫','墙头的猫，假装没看见我。','猫在晒最后一点太阳。','它回头看了一眼。'],cafe:['咖啡馆窗边','窗边的杯子在冒热气。','玻璃上起了雾。','有人刚刚离开。'],moon:['月夜','屋顶上的月亮。','月亮比路灯还亮。','今晚的月亮很近。'],tram:['路面电车','叮叮当当的路面电车。','电车转弯的那一下。','终点站。'],torii:['神社','石阶尽头的鸟居。','有人系了一张签。','雪落在鸟居上。'],bike:['自行车','停在坡道上的自行车。','车篮里有一片落叶。','谁的车，停了一整个冬天。'],vend:['自动贩卖机','夜里的自动贩卖机，暖得像一盏灯。','按下热可可的按钮。','它一直亮着，在没有人的路口。'],lighthouse:['灯塔','远处的灯塔亮了。','灯一圈一圈扫过海面。','雾里的灯塔。'],laundry:['晾衣绳','晾在冬天里的衬衫。','风把衣服吹成了一面旗。','阳台上的晾衣夹。']};
function drawScene(ctx,W,H,sc,seed){const r=rng('sc'+sc+seed);ctx.fillStyle='#f3f1ec';ctx.fillRect(0,0,W,H);ctx.strokeStyle='#222';ctx.lineWidth=Math.max(1,W/220);ctx.lineCap='round';ctx.lineJoin='round';const L=(pts)=>{ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(p[0]*W,p[1]*H):ctx.moveTo(p[0]*W,p[1]*H));ctx.stroke()};const C=(x,y,rr,fill)=>{ctx.beginPath();ctx.arc(x*W,y*H,rr*W,0,Math.PI*2);fill?(ctx.fillStyle=fill,ctx.fill()):ctx.stroke()};const R=(x,y,w,h,fill)=>{if(fill){ctx.fillStyle=fill;ctx.fillRect(x*W,y*H,w*W,h*H)}ctx.strokeRect(x*W,y*H,w*W,h*H)};
 const hz=.55+r()*.15,night=r()<.3||sc==='moon'||sc==='vend';if(night){ctx.fillStyle='#2b2b2e';ctx.fillRect(0,0,W,H*hz);ctx.strokeStyle='#ddd';for(let i=0;i<12;i++){C(r(),r()*hz*.8,.002+r()*.003,'#eee')}ctx.strokeStyle='#222'}
 const sun=()=>{C(.15+r()*.7,.12+r()*.2,.05+r()*.05,night?'#f3f1ec':null)};
 if(sc==='station'){L([[0,hz],[1,hz]]);R(0,hz,1,.06,'#e2dfd8');for(let i=0;i<4;i++){const x=.1+i*.27;L([[x,hz],[x,.2]])}L([[0,.18],[1,.22]]);R(.38,.3,.24,.08,'#fff');ctx.fillStyle='#222';ctx.font=(W*.04)+'px sans-serif';ctx.textAlign='center';ctx.fillText(pk(r,['月見台','雪见','潮音','坂下']),.5*W,.36*H);if(r()<.6){R(.05,hz-.2,.5,.17,'#fff');for(let i=0;i<4;i++)R(.08+i*.11,hz-.17,.08,.06)}}
 else if(sc==='sea'||sc==='lighthouse'){sun();L([[0,hz],[1,hz]]);for(let j=0;j<6;j++){const y=hz+.06+j*.07;ctx.beginPath();for(let x=0;x<=1.01;x+=.05)ctx.lineTo(x*W,(y+Math.sin(x*12+j+r()*2)*.01)*H);ctx.stroke()}if(sc==='lighthouse'||r()<.3){const x=.7+r()*.15;L([[x-.04,hz],[x-.025,hz-.3],[x+.025,hz-.3],[x+.04,hz]]);R(x-.03,hz-.36,.06,.06,night?'#f3e7b0':'#fff');if(night){ctx.strokeStyle='#f3e7b0';L([[x,hz-.33],[x-.5,hz-.45]]);L([[x,hz-.33],[x-.5,hz-.22]]);ctx.strokeStyle='#222'}}}
 else if(sc==='snow'){for(let i=0;i<3+Math.floor(r()*2);i++){const x=i*.3+r()*.05,w=.22,h=.18+r()*.1;R(x,hz-h,w,h,'#fff');L([[x-.02,hz-h],[x+w/2,hz-h-.08],[x+w+.02,hz-h]]);R(x+.06,hz-h+.05,.05,.05,night?'#f3e7b0':null)}L([[0,hz],[1,hz]]);const lx=.15+r()*.7;L([[lx,hz+.15],[lx,hz-.25]]);C(lx,hz-.26,.02,'#f3e7b0');for(let i=0;i<70;i++)C(r(),r(),.002+r()*.004,night?'#fff':'#888')}
 else if(sc==='cat'){L([[0,hz],[1,hz]]);R(0,hz,1,.12,'#e2dfd8');const x=.3+r()*.4,y=hz;ctx.beginPath();ctx.ellipse(x*W,(y-.08)*H,.07*W,.08*H,0,0,Math.PI*2);ctx.fillStyle='#fff';ctx.fill();ctx.stroke();C(x,y-.2,.045,'#fff');C(x,y-.2,.045);L([[x-.04,y-.22],[x-.035,y-.28],[x-.01,y-.24]]);L([[x+.04,y-.22],[x+.035,y-.28],[x+.01,y-.24]]);ctx.beginPath();ctx.moveTo((x+.06)*W,(y-.03)*H);ctx.quadraticCurveTo((x+.2)*W,(y-.02)*H,(x+.16)*W,(y-.15)*H);ctx.stroke();sun()}
 else if(sc==='cafe'){R(.08,.08,.84,.62,'#fff');L([[.5,.08],[.5,.7]]);L([[.08,.39],[.92,.39]]);sun();R(0,.7,1,.05,'#e2dfd8');const x=.25+r()*.5;R(x-.06,.6,.12,.1,'#fff');ctx.beginPath();ctx.arc((x+.08)*W,.65*H,.025*W,-Math.PI/2,Math.PI/2);ctx.stroke();for(let i=0;i<2;i++){ctx.beginPath();ctx.moveTo((x-.02+i*.04)*W,.58*H);ctx.bezierCurveTo((x-.04+i*.04)*W,.52*H,x*W+i*.04*W,.5*H,(x-.02+i*.04)*W,.44*H);ctx.stroke()}if(r()<.6){R(.8,.6,.07,.1,'#fff');C(.835,.55,.05)}}
 else if(sc==='moon'){const mx=.25+r()*.5;C(mx,.2,.09,'#f3f1ec');C(mx+.04,.18,.08,'#2b2b2e');for(let i=0;i<5;i++){const x=i*.22,h=.1+r()*.12;ctx.fillStyle='#f3f1ec';ctx.fillRect(x*W,(hz-h)*H,.2*W,(h+.5)*H);ctx.strokeRect(x*W,(hz-h)*H,.2*W,(h+.5)*H)}L([[0,hz],[1,hz]])}
 else if(sc==='tram'){L([[0,hz+.2],[1,hz+.2]]);L([[.3,1],[.45,hz+.2]]);L([[.7,1],[.55,hz+.2]]);const x=.3+r()*.15;R(x,hz-.3,.34,.42,'#fff');R(x+.04,hz-.24,.26,.12);C(x+.06,hz+.07,.015);C(x+.28,hz+.07,.015);L([[x+.17,hz-.3],[x+.12,hz-.42],[x+.22,hz-.46]]);L([[0,hz-.46],[1,hz-.5]])}
 else if(sc==='torii'){L([[0,hz+.15],[1,hz+.15]]);const x=.5;ctx.lineWidth*=2.2;L([[x-.22,.25],[x+.22,.25]]);L([[x-.18,.32],[x+.18,.32]]);L([[x-.15,.25],[x-.15,hz+.15]]);L([[x+.15,.25],[x+.15,hz+.15]]);ctx.lineWidth/=2.2;for(let i=0;i<5;i++)L([[x-.1-i*.04,hz+.15+i*.06],[x+.1+i*.04,hz+.15+i*.06]]);sun()}
 else if(sc==='bike'){L([[0,hz+.1],[1,hz+.1-.08]]);const x=.3+r()*.2,y=hz+.02;C(x,y,.09);C(x+.32,y-.02,.09);L([[x,y],[x+.12,y-.15],[x+.26,y-.15],[x+.32,y-.02]]);L([[x+.12,y-.15],[x+.17,y],[x,y]]);L([[x+.26,y-.15],[x+.24,y-.22],[x+.3,y-.22]]);R(x+.27,y-.2,.08,.05);sun()}
 else if(sc==='vend'){L([[0,hz+.25],[1,hz+.25]]);const x=.35+r()*.1;R(x,.2,.3,hz+.05-.2+.2,'#f7f2dc');for(let j=0;j<3;j++)for(let i=0;i<4;i++)R(x+.03+i*.065,.25+j*.1,.045,.07,'#fff');R(x+.08,hz+.08,.14,.05);ctx.strokeStyle='#f3e7b0';for(let i=0;i<8;i++){const a=i/8*Math.PI*2;L([[x+.15+Math.cos(a)*.22,.4+Math.sin(a)*.25],[x+.15+Math.cos(a)*.27,.4+Math.sin(a)*.3]])}ctx.strokeStyle='#222'}
 else if(sc==='laundry'){sun();L([[0,.25],[1,.3]]);const n=3+Math.floor(r()*3);for(let i=0;i<n;i++){const x=.08+i*(.84/n),y=.25+x*.05,w=.12;ctx.beginPath();ctx.moveTo(x*W,y*H);ctx.lineTo((x+w)*W,y*H);ctx.lineTo((x+w-.01)*W,(y+.2+r()*.08)*H);ctx.lineTo((x+.01)*W,(y+.2)*H);ctx.closePath();ctx.fillStyle='#fff';ctx.fill();ctx.stroke()}R(0,hz+.15,1,.02,'#e2dfd8')}
 for(let i=0;i<W*H/120;i++){ctx.fillStyle='rgba(0,0,0,'+(r()*.06).toFixed(3)+')';ctx.fillRect(r()*W,r()*H,1.2,1.2)}
 const g=ctx.createRadialGradient(W/2,H/2,W*.3,W/2,H/2,W*.75);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(0,0,0,.18)');ctx.fillStyle=g;ctx.fillRect(0,0,W,H)}
const frameCache={};
function frameURL(f,W){const k=f.sc+f.seed+W;if(frameCache[k])return frameCache[k];const c=document.createElement('canvas');c.width=W;c.height=Math.round(W*.8);drawScene(c.getContext('2d'),c.width,c.height,f.sc,f.seed);return frameCache[k]=c.toDataURL('image/jpeg',.82)}
const frImg=(f,W)=>f.photo?'<img data-blob="'+f.photo+'" alt="">':'<img src="'+frameURL(f,W||240)+'" alt="">';
const ROLL=12;const DEV_MIN=30;
function filmState(){let rs=list('rolls');if(!rs.length){const r=rng('roll0');const fr=Array.from({length:ROLL},(_,i)=>{const sc=pk(r,Object.keys(SCENES));return {sc,seed:Math.floor(r()*1e6),cap:pk(r,SCENES[sc].slice(1))}});upsert('rolls',{id:uid(),no:1,frames:fr,devStart:Date.now()-DEV_MIN*6e4-1,sample:1});upsert('rolls',{id:uid(),no:2,frames:[]});rs=list('rolls')}return rs}
const sheetPage={t:'印样',e:'CONTACT SHEET',render(v,P){const r=list('rolls').find(x=>x.id===P.id);if(!r){v.html('');v.cta(null);return}
 v.html('<div class="caprow"><span class="cap">ROLL NO.'+p2(r.no)+(r.sample?' · 样片':'')+'</span><span class="cap">'+r.frames.length+' 张 · '+md(r.devStart)+'</span></div><div class="sheet12" style="margin-top:12px">'+r.frames.map((f,i)=>'<div class="fr" data-act="fr" data-i="'+i+'">'+frImg(f)+'<b>'+(i+1)+'</b></div>').join('')+'</div>'+
  '<div class="sec">'+r.frames.map((f,i)=>'<div class="row" style="font-size:12px"><span><span class="num" style="color:#aaa;margin-right:8px">'+p2(i+1)+'</span>'+esc(f.cap)+'</span><span class="cap">'+esc(SCENES[f.sc]?SCENES[f.sc][0]:'实拍')+'</span></div>').join('')+'</div>');
 v.on('fr',(el,d)=>{const f=r.frames[+d.i];sheet({title:'No.'+(+d.i+1),ok:null,cancel:'关闭',html:'<div class="ph" style="width:100%;aspect-ratio:1.25">'+(f.photo?'<img data-blob="'+f.photo+'">':'<img src="'+frameURL(f,640)+'" style="filter:sepia(.25) contrast(1.05)">')+'</div><div style="font-size:14px;letter-spacing:1.5px;margin-top:14px;text-align:center">'+esc(f.cap)+'</div>'})});v.cta(null)}};
app('film',{t:'胶片机',e:'FILM',icon:'film',render(v,P){const rs=filmState();let cur=rs.find(x=>!x.devStart);if(!cur){cur={id:uid(),no:Math.max(...rs.map(x=>x.no))+1,frames:[]};upsert('rolls',cur)}
 const dev=rs.filter(x=>x.devStart).sort((a,b)=>b.no-a.no);const now=Date.now();
 if(!P.opts){const r=rng(uid());P.opts=pkN(r,Object.keys(SCENES),3);P.sel=P.opts[0];P.seed=Math.floor(r()*1e6)}
 const left=ROLL-cur.frames.length;
 v.html('<div class="caprow"><span class="cap">ROLL NO.'+p2(cur.no)+'</span><span class="cap">剩 '+left+' 张</span></div><div class="sq27" style="margin-top:8px">'+Array.from({length:ROLL},(_,i)=>'<i class="'+(i<cur.frames.length?'on':'')+'"></i>').join('')+'</div>'+
  '<div class="vf" style="margin-top:14px"><img src="'+frameURL({sc:P.sel,seed:P.seed},480)+'" alt=""><i class="c1"></i><i class="c2"></i><i class="c3"></i><i class="c4"></i></div>'+
  '<div class="seg" style="margin-top:12px;justify-content:center">'+P.opts.map(k=>'<span class="tag'+(k===P.sel?' on':'')+'" data-act="sc" data-k="'+k+'">'+SCENES[k][0]+'</span>').join('')+'<span class="tag" data-act="re">换个地方</span></div>'+
  '<div style="display:flex;justify-content:center;align-items:center;gap:30px;margin-top:16px"><button class="obtn sm" data-act="real">'+ico('cam')+' 真相机</button><button class="shutter" data-act="shoot" aria-label="快门"></button><button class="obtn sm" data-act="dev"'+(cur.frames.length?'':' style="opacity:.4"')+'>送去冲洗</button></div>'+
  '<div class="sec">'+capRow('冲洗店',dev.length+' 卷')+'<div class="hr" style="margin-top:8px"></div>'+dev.map(x=>{const ready=now-x.devStart>=DEV_MIN*6e4;return '<div class="li" data-act="'+(ready?'roll':'wait')+'" data-id="'+x.id+'"><div class="ph" style="width:74px;height:59px">'+(ready&&x.frames[0]?frImg(x.frames[0],160):'')+'</div><div class="m"><div class="t">ROLL NO.'+p2(x.no)+(x.sample?' · 样片':'')+'</div><div class="s">'+(ready?x.frames.length+' 张 · 已冲好，点开看印样':'冲洗中 · 还要 <b class="dl" data-t="'+(x.devStart+DEV_MIN*6e4)+'">'+relLeft(x.devStart+DEV_MIN*6e4-now)+'</b>')+'</div></div></div>'}).join('')+'</div>');
 v.on('sc',(el,d)=>{P.sel=d.k;P.seed=Math.floor(Math.random()*1e6);v.refresh()});v.on('re',()=>{P.opts=null;v.refresh()});
 const addFrame=f=>{cur.frames.push(f);upsert('rolls',cur);Eco.once('shoot',5,'拍了一张');Eco.done('shoot');Eco.log('film','拍了一张'+(SCENES[f.sc]?SCENES[f.sc][0]:'照片'));const vf=$('.vf',v.body);vf&&vf.classList.add('flash');setTimeout(()=>{P.seed=Math.floor(Math.random()*1e6);if(cur.frames.length>=ROLL){cur.devStart=Date.now();upsert('rolls',cur);toast('这卷拍完了，已经送去冲洗（约 '+DEV_MIN+' 分钟）')}v.refresh()},260)};
 v.on('shoot',()=>{if(left<=0)return;addFrame({sc:P.sel,seed:P.seed,cap:pk(Math.random,SCENES[P.sel].slice(1))})});
 v.on('real',async()=>{const id=await pickPhoto();if(id)addFrame({sc:'real',seed:0,photo:id,cap:pk(Math.random,['那天随手拍下的。','真的风景。','此刻。'])})});
 v.on('dev',async()=>{if(!cur.frames.length)return toast('先拍几张吧');if(await confirmBox('这卷拍了 '+cur.frames.length+' 张，现在送去冲洗吗？大约要 '+DEV_MIN+' 分钟。','送去冲洗')){cur.devStart=Date.now();upsert('rolls',cur);v.refresh()}});
 v.on('roll',(el,d)=>push(sheetPage,{id:d.id}));v.on('wait',()=>toast('还在暗房里，再等等。'));
 v.every(()=>{$$('.dl',v.body).forEach(e=>{const t=+e.dataset.t;if(Date.now()>=t)v.refresh();else e.textContent=relLeft(t-Date.now())})},20000);
 v.cta(null)}});

/* ================= 旧书：全部为月見台原创的小书（虚构作者） ================= */
const BOOKS=[
 {k:"xueye",t:"雪夜的邮差",a:"栗原 灯",y:"月見台文库 · 原创",c:"w",blurb:"一个只在下雪的夜里送信的邮差，和他从来没见过的收信人。",pages:["镇上的邮差只在下雪的夜里出门。", "他的包里总有一封信，写着同一个地址：坡道尽头，第三盏路灯下。", "那里没有房子，只有一棵很老的山茶。", "他每年都把信放在树下，第二天信就不见了。", "后来他想，收信的人大概不需要回信。被等着，已经是回音了。"]},
 {k:"dengta",t:"冬天的灯塔看守",a:"海野 澄",y:"月見台文库 · 原创",c:"g",blurb:"一座废弃的灯塔，一个每晚去点灯的老人。",pages:["灯塔十年前就不用了，船都改走了新的航线。", "可是老人每天傍晚还是爬上去，把灯点亮。", "有人问他为什么，他说：万一呢。", "某个起雾的晚上，一条迷路的小渔船循着光，慢慢靠了岸。", "老人什么也没说，只是把热水壶递了过去。"]},
 {k:"kissa",t:"巷尾的咖啡馆",a:"白石 小枝",y:"月見台文库 · 原创",c:"d",blurb:"一家只有四个座位的咖啡馆，每位客人都带着一个没讲完的故事。",pages:["店里只有四个座位，老板总是只煮三杯。", "第四个座位，留给“会来的人”。", "第一个冬天，没有人来坐。", "第二个冬天，一个女孩推门进来，说她在找一家记不清名字的店。", "老板煮了第四杯，说：就是这里。"]},
 {k:"maozi",t:"一只猫的冬天手账",a:"月見台文库",y:"月見台文库 · 原创",c:"w",blurb:"一只猫用爪印写下的十二月：晒太阳、偷毛线、看雪。",pages:["十二月一日。今天的太阳在窗台上，我在太阳上。", "十二月五日。主人织了一条围巾，我帮她把毛线球推到了床底下。", "十二月十日。第一场雪。我用爪子碰了一下，很冷，决定不出门。", "十二月二十日。主人回来得很晚，我在门口等了她一会儿。只是一会儿。", "十二月三十一日。今年也是很好的一年。明年请继续给我留窗台。"]},
 {k:"tiedao",t:"开往月亮的末班车",a:"星野 行",y:"月見台文库 · 原创",c:"g",blurb:"深夜十二点零七分，月見台车站会多出一班车。",pages:["时刻表上没有这班车，可是每到零点零七分，站台的灯会亮一下。", "少年在那天晚上错过了末班车，坐在长椅上发呆。", "一列很旧的电车慢慢停下，车门开了，里面空无一人。", "车窗外的城镇越来越小，月亮越来越大。", "他醒来时还在长椅上，口袋里多了一张写着“月面前”的车票。"]},
 {k:"huaping",t:"花瓶里的四季",a:"野原 茜",y:"月見台文库 · 原创",c:"d",blurb:"一个花店学徒，用一只旧花瓶记下了一整年。",pages:["春天，她在瓶里插了一枝还没开的樱花。", "夏天是一把向日葵，重得瓶子差点倒了。", "秋天她插了几根芒草，客人说像月光。", "冬天什么花也没有，她就放了一枝带雪的松。", "师傅说：花瓶不挑花，它只是一直在那里等。"]},
 {k:"shudian",t:"旧书店的第一百本书",a:"古川 纸",y:"月見台文库 · 原创",c:"w",blurb:"旧书店老板约定：卖出第一百本书那天，就关门去旅行。",pages:["他把卖出的每一本书都记在一个小本子上。", "第九十九本，是一本没有封面的诗集。", "第一百本迟迟没有卖出去，冬天就这样过去了一半。", "一个小孩拿着零花钱来，买走了一本图画书。", "那天他没有关门。他在本子上写：第一百零一本，明天见。"]},
 {k:"yuyin",t:"雨音收藏家",a:"水无月 遥",y:"月見台文库 · 原创",c:"g",blurb:"一个会把雨声装进瓶子里的人。",pages:["她有很多玻璃瓶，每个瓶子里装着不同的雨。", "屋檐的雨，伞上的雨，落在旧铁皮桶里的雨。", "睡不着的晚上，她会打开一个瓶子，听一会儿。", "有一天，一个孩子问她：有没有装着雪的瓶子？", "她想了很久，说：雪太安静了，装不住。"]},
 {k:"xiaozhen",t:"小镇的最后一场烟火",a:"夏目 灯里",y:"月見台文库 · 原创",c:"d",blurb:"烟火师傅退休前，想放一场谁也没见过的烟火。",pages:["那是镇上烟火大会的最后一年。", "师傅说，他想放一朵“不会消失的花”。", "大家都不明白，直到最后一发烟火升上天空。", "它开得很慢，很小，像一朵蒲公英，然后变成了满天的星星。", "后来人们说，那天之后，镇上的星星好像多了一颗。"]},
 {k:"baihua",t:"白昼的天文台",a:"天川 昴",y:"月見台文库 · 原创",c:"w",blurb:"一个白天开放的天文台，看的是看不见的星星。",pages:["馆长说，白天也有星星，只是太亮了，看不到。", "来的人很少，大多是迷路的游客。", "他会给每个人一张纸，请他们画下自己想象中的星座。", "墙上贴满了奇怪的星座：一只打哈欠的狗，一碗面，一把伞。", "馆长说，这些比真的星座更好记。"]},
 {k:"mianbao",t:"早上五点的面包店",a:"麦田 秋",y:"月見台文库 · 原创",c:"g",blurb:"整条街还在睡觉的时候，只有一扇窗亮着。",pages:["面包店的灯每天五点亮起。", "送报纸的少年总会在窗前停一下，闻一闻。", "有一天，窗台上放着一个刚出炉的小面包，旁边写着：给早起的人。", "少年第二天在窗台上放了一份报纸。", "从那以后，那扇窗前每天早上都有一次小小的交换。"]},
 {k:"xuexiao",t:"雪国的课堂",a:"雪村 一叶",y:"月見台文库 · 原创",c:"d",blurb:"一所只剩三个学生的山间小学，和最后一个冬天。",pages:["学校明年就要合并了。", "老师决定，最后一个冬天每天只上一节课：看窗外。", "第一天看雪，第二天看鸟，第三天看一棵树慢慢变白。", "学生们写了很多观察日记，最后订成了一本书。", "书的最后一页写着：谢谢窗户。"]},
 {k:"mixin",t:"寄给未来的明信片",a:"邮野 纺",y:"月見台文库 · 原创",c:"w",blurb:"月見台邮局有一个特别的邮筒：投进去的信，十年后才会寄出。",pages:["邮筒是红色的，比普通的邮筒小一点。", "人们往里面投给十年后的自己的信。", "有一个老人每年都来投一封，收信人写的是“明年的春天”。", "邮局的人问他，春天要怎么收信？", "他笑着说，等花开了，它就收到了。"]},
 {k:"denghuo",t:"灯火通明的夜市",a:"宵宫 夜",y:"月見台文库 · 原创",c:"g",blurb:"冬天的夜市里，每个摊位都卖一种温暖的东西。",pages:["第一个摊位卖烤红薯，纸袋捧在手里很烫。", "第二个摊位卖热的甜酒，杯子上有一圈白气。", "第三个摊位什么都不卖，只放着一个火炉，谁都可以去烤手。", "摊主说，冬天最好卖的，其实是一小会儿的暖和。", "收摊的时候，他把炉子里最后一块炭，送给了路过的猫。"]}
];
const BOOK_OWNER=['“这本，前一位主人在书页里夹了一片银杏叶。”','“冬天适合读厚一点的书。”','“看看就好，不买也没关系。”','“这本书在架子上等了很久了。”','“炉子边上那把椅子可以坐。”','“这个版本的纸很好，翻起来有声音。”'];
const bookPct=b=>{const d=BOOKS.find(x=>x.k===b.k);return d?Math.round((b.page||0)/d.pages.length*100):0};
function myBooks(){let bs=list('books');const ok=bs.filter(x=>x&&x.k&&BOOKS.some(d=>d.k===x.k));if(ok.length!==bs.length)DB.set('books',ok);return ok}
function bookOfMonth(){const bs=myBooks();if(!bs.length)return null;const b=bs.filter(x=>bookPct(x)<100).sort((a,b)=>(b.read||0)-(a.read||0))[0]||bs[0];const d=BOOKS.find(x=>x.k===b.k);return d?{id:b.id,title:d.t,author:d.a,cur:b.page||0,pages:d.pages.length,pct:bookPct(b)}:null}
const bookPrice=k=>20+hash('pr'+k)%5*10;
const bookRead={t:'读书',e:'READING',render(v,P){const b=myBooks().find(x=>x.k===P.k);const d=BOOKS.find(x=>x.k===P.k);if(!b||!d){v.html('');v.cta(null);return}b.read=Date.now();upsert('books',b);const pg=Math.min(b.page||0,d.pages.length);const done=pg>=d.pages.length;
 v.title(d.t,d.a);
 v.html('<div class="caprow"><span class="cap">'+esc(d.y)+'</span><span class="cap">'+(done?'读完了':'第 '+(pg+1)+' / '+d.pages.length+' 页')+'</span></div><div class="prog" style="margin-top:8px"><i style="width:'+bookPct(b)+'%"></i></div>'+
  (done?'<div class="bpage done"><div class="dsu" style="font-size:22px;letter-spacing:4px">— 完 —</div><div class="sub" style="margin-top:14px">合上书，窗外好像安静了一点。</div><button class="obtn sm" data-act="again" style="margin-top:18px">从头再读</button></div>':
  '<div class="bpage" data-act="turn"><div class="pn num">'+(pg+1)+'</div><div class="bt">'+esc(d.pages[pg])+'</div><div class="cap" style="position:absolute;bottom:14px;right:16px">点一下翻页 ›</div></div>')+
  '<div class="sub" style="margin-top:14px;font-size:10px">注：标“复述”的书页是根据原作情节写的简短复述，不是译文；古典中文为原文节选。</div>');
 v.on('turn',()=>{const el=$('.bpage',v.body);el.classList.add('flip');setTimeout(()=>{b.page=pg+1;upsert('books',b);Eco.done('bookread');if(b.page>=d.pages.length){Eco.add(15,'读完了《'+d.t+'》');Eco.log('books','读完了《'+d.t+'》')}else if(pg===0)Eco.log('books','开始读《'+d.t+'》');v.refresh()},220)});
 v.on('again',()=>{b.page=0;upsert('books',b);v.refresh()});v.cta(null)}};
app('books',{t:'旧书',e:'BOOKS',icon:'books',render(v,P){const bs=myBooks();const own=new Set(bs.map(x=>x.k));const r=dayR('books');const stock=pkN(r,BOOKS.filter(x=>!own.has(x.k)),4);const line=pk(r,BOOK_OWNER);
 v.html('<div class="caprow"><span class="cap">古川书店 · 今日上架</span>'+coinChip()+'</div><div class="sub" style="margin-top:8px">店主古川先生：'+esc(line)+'</div>'+
  (stock.length?stock.map(d=>'<div class="li" style="align-items:center"><div class="bspine '+d.c+'"><span>'+esc(d.t)+'</span></div><div class="m"><div class="t">'+esc(d.t)+'</div><div class="s">'+esc(d.a)+' · '+esc(d.y)+'</div><div class="s" style="color:#555">'+esc(d.blurb)+'</div><div class="s" style="font-style:italic">'+esc(d.pages[0].replace(/^（复述）/,'').slice(0,38))+'…</div></div><button class="obtn sm" data-act="buy" data-k="'+d.k+'">◎ '+bookPrice(d.k)+'</button></div>').join(''):'<div class="sub" style="padding:18px 0">店里的书你都买过啦。古川先生说：“过几天会进新货。”</div>')+
  '<div class="sec">'+capRow('我的书架',bs.length+' 本')+'<div class="spines" style="margin-top:10px">'+bs.map(b=>{const d=BOOKS.find(x=>x.k===b.k);if(!d)return '';const h=96+hash(d.k)%30;return '<div class="spine '+(d.c==='d'?'dk':d.c==='g'?'gy':'')+'" data-act="read" data-k="'+d.k+'" style="height:'+h+'px;width:'+(26+hash(d.k+'w')%10)+'px"><span>'+esc(d.t)+'</span></div>'}).join('')+'</div>'+
  bs.map(b=>{const d=BOOKS.find(x=>x.k===b.k);if(!d)return '';return '<div class="li" data-act="read" data-k="'+d.k+'" style="padding:11px 0"><div class="m"><div class="t">'+esc(d.t)+(b.gift?' <span class="cap">· 古川先生送的</span>':'')+'</div><div class="prog" style="margin-top:8px"><i style="width:'+bookPct(b)+'%"></i></div></div><span class="d">'+bookPct(b)+'%</span></div>'}).join('')+'</div>');
 v.on('buy',async(el,d)=>{const bk=BOOKS.find(x=>x.k===d.k);const pr=bookPrice(d.k);if(Eco.coins()<pr)return Eco.spend(pr);if(!await confirmBox('用 ◎'+pr+' 零花钱买下《'+bk.t+'》？（玩具钱）','买下'))return;if(!Eco.spend(pr,'买了《'+bk.t+'》'))return;upsert('books',{id:bk.k,k:bk.k,page:0,bought:today()});Eco.log('books','在古川书店买了《'+bk.t+'》');v.refresh()});
 v.on('read',(el,d)=>push(bookRead,{k:d.k}));const bm=bookOfMonth();v.cta(bm?'接着读《'+bm.title+'》':null,()=>push(bookRead,{k:myBooks().find(x=>x.id===bm.id).k}))},detail:bookRead});

/* ================= 散步：点一下走一段 ================= */
const WALK_EV=[
 {k:'cat',t:'墙头蹲着一只三花猫，尾巴垂下来一晃一晃。',o:[['蹲下来打招呼','猫看了你很久，最后慢慢眨了一下眼睛。据说这是猫的“我喜欢你”。'],['学一声猫叫','猫愣住了，然后“喵”了回来。你们聊了两句。',['猫的铃铛','一只小小的铜铃铛，不知道是从哪只猫的项圈上掉下来的。','bell']],['安静地走过','你走过去的时候，它跳下墙，跟了你一小段路。']]},
 {k:'vend',t:'路口的自动贩卖机亮着，“あったか〜い”那一排是红色的。',o:[['买热可可（◎5）','罐子烫手，你把它揣进口袋当暖宝宝。',['热可可罐','喝完的热可可罐，舍不得扔。','can'],-5],['买玉米浓汤（◎5）','你学着别人的样子，把罐子倒过来拍了拍，最后一颗玉米也吃到了。',['玉米浓汤罐','罐底还有一颗玉米。','can'],-5],['看看就好','光照在雪上，像一小块暖色的地毯。']]},
 {k:'snow',t:'开始下雪了，很细很细，像有人在天上筛面粉。',o:[['张嘴接雪','一片雪落在舌头上，凉凉的，没有味道。'],['堆个小雪人','你在路边的邮筒上堆了一个巴掌大的雪人。',null,3],['加快脚步','你小跑了一段，呼出的白气跟在身后。']]},
 {k:'shrine',t:'小巷尽头有一座很小的神社，只有一个鸟居和一只石狐狸。',o:[['投一枚硬币（◎1）','铃铛响了一声。你许了一个愿，没告诉任何人。',null,-1],['鞠个躬','石狐狸的围兜是新换的，红红的。'],['看看绘马','有一块绘马上写着：“希望明年也能和大家一起看雪。”']]},
 {k:'bench',t:'河边长椅上，一位老爷爷在喂麻雀。',o:[['坐下来','老爷爷分了你一点面包屑。麻雀落在你的鞋尖上。'],['问问路','老爷爷指着远处说：“一直走，就能看到海。”'],['点头微笑','老爷爷也朝你点点头，麻雀呼啦一下飞走了。']]},
 {k:'bakery',t:'不知道哪里飘来烤面包的香味。',o:[['循着香味去买（◎6）','是一家很小的面包店，你买了一个刚出炉的可颂，边走边吃，酥皮掉了一路。',null,-6],['闻一闻就好','你深吸了一口气，觉得今天已经很满足了。']]},
 {k:'glove',t:'栏杆上挂着一只小小的红手套，大概是谁掉的。',o:[['挂到更显眼的地方','你把它挂在了路灯杆上，失主回来一眼就能看见。',null,4],['拍张照','照片里，红手套像一个小小的句号。']]},
 {k:'puddle',t:'路中间有一片结了冰的水洼。',o:[['踩一下','“咔嚓”。很好听。'],['绕过去','冰面上映着整片天空，你不忍心踩碎它。'],['蹲下来看','冰里冻着一片银杏叶，金黄的。',['冰里的银杏叶','一片被冻住又化开的银杏叶。','leaf']]]},
 {k:'stall',t:'旧书店门口摆着一筐打折的明信片。',o:[['翻一翻','有一张画着灯塔，背面写着一行褪色的字。'],['买一张（◎3）','你挑了一张雪景明信片，打算寄给一个人。',['旧明信片','画着雪景的旧明信片，背面是空的。','card'],-3]]},
 {k:'river',t:'河面很平，一群水鸟浮在上面。',o:[['扔一颗小石子','石子跳了三下，水鸟们看都没看你。'],['看水鸟','有一只突然扎进水里，再冒出来的时候嘴里叼着一条小鱼。'],['捡一颗石头','你在河滩上挑了一颗圆圆的白石头。',['河边的白石头','圆圆的，握在手里很快就暖了。','stone']]]},
 {k:'pine',t:'公园的松树下落满了松果。',o:[['捡一颗','你挑了一颗最完整的松果。',['松果','一颗很完整的松果，闻起来有树的味道。','pine']],['抬头看','松针上积着雪，一阵风吹过，雪落了你一身。']]},
 {k:'kid',t:'几个小孩在空地上打雪仗。',o:[['加入他们','你被砸中了三次，砸中了别人一次。很公平。',null,2],['帮忙捏雪球','小孩们封你为“雪球工厂厂长”。'],['绕开走','一个雪球擦着你的耳朵飞过去。好险。']]}];
function walkRoute(seed){const r=rng('rt'+seed);const pts=[];let x=20,y=130;for(let i=0;i<14;i++){pts.push([x,y]);x+=17+r()*3;y=clamp(y+(r()*60-30),30,160)}return pts}
const routeD=pts=>pts.map((p,i)=>(i?'L':'M')+p[0].toFixed(0)+' '+p[1].toFixed(0)).join('');
function routePt(pts,f){const n=pts.length-1;const i=Math.min(n-1,Math.floor(f*n));const t=f*n-i;return [pts[i][0]+(pts[i+1][0]-pts[i][0])*t,pts[i][1]+(pts[i+1][1]-pts[i][1])*t]}
app('walk',{t:'散步',e:'WALK',icon:'walk',render(v,P){let w=DB.get('walkNow',null);if(!w||!w.seed){w={id:uid(),seed:Math.floor(Math.random()*1e6),steps:0,target:3000,evAt:[500,1200,1900,2600],evDone:0,log:[],start:Date.now()};DB.set('walkNow',w)}
 const ws=list('walks');const mon=ws.filter(x=>x.date.startsWith(ym())).reduce((a,b)=>a+b.steps,0);const pts=walkRoute(w.seed);const f=clamp(w.steps/w.target,0,1);const [dx,dy]=routePt(pts,f);
 const evs=w.evAt.map((s,i)=>routePt(pts,s/w.target));
 v.html('<div class="caprow"><span class="cap">这一次散步</span><span class="cap">这个月 '+fmtN(mon)+' 步</span></div><div style="display:flex;align-items:baseline;gap:10px;margin-top:6px"><span class="num stp" style="font-size:72px;line-height:1">'+fmtN(w.steps)+'</span><span class="sub">/ '+fmtN(w.target)+' 步</span></div>'+
  '<svg viewBox="0 0 300 190" style="width:100%;margin-top:8px;border:1px solid var(--line);background:#fff"><path d="'+routeD(pts)+'" fill="none" stroke="#d9d9d6" stroke-width="3" stroke-linecap="round" stroke-dasharray="1 6"/><path d="'+routeD(pts)+'" fill="none" stroke="#1d1d1d" stroke-width="1.6" stroke-dasharray="'+(f*400).toFixed(0)+' 999"/>'+evs.map((p,i)=>'<circle cx="'+p[0].toFixed(0)+'" cy="'+p[1].toFixed(0)+'" r="4" fill="'+(i<w.evDone?'#1d1d1d':'#fff')+'" stroke="#1d1d1d"/>').join('')+'<circle class="me" cx="'+dx.toFixed(1)+'" cy="'+dy.toFixed(1)+'" r="6" fill="#fff" stroke="#1d1d1d" stroke-width="2"/><text x="'+pts[pts.length-1][0]+'" y="'+(pts[pts.length-1][1]-10)+'" font-size="9" text-anchor="middle" fill="#888">终点</text></svg>'+
  (w.pending!=null?(()=>{const e=WALK_EV.find(x=>x.k===w.pending);return '<div class="card" style="margin-top:14px;border-color:#1d1d1d"><div class="cap">路上 · '+(w.evDone+1)+' / 4</div><div style="font-size:14px;line-height:2;letter-spacing:1px;margin-top:6px">'+esc(e.t)+'</div><div style="display:flex;flex-direction:column;gap:8px;margin-top:12px">'+e.o.map((o,i)=>'<button class="obtn" data-act="ch" data-i="'+i+'" style="justify-content:flex-start">'+esc(o[0])+'</button>').join('')+'</div></div>'})():'')+
  (w.log.length?'<div class="sec">'+capRow('路上的事',w.log.length+' 件')+w.log.map(x=>'<div style="font-size:12.5px;line-height:1.9;letter-spacing:1px;padding:6px 0;border-bottom:1px solid #eeeeec">'+esc(x)+'</div>').join('')+'</div>':'<div class="sub" style="margin-top:14px;text-align:center">点「迈步」往前走，或者让它自己慢慢走。<br>路上会遇见一些事。</div>')+
  (ws.length?'<div class="sec">'+capRow('以前的散步',ws.length+' 次')+ws.slice(0,8).map(x=>'<div class="li" style="padding:10px 0"><div class="m"><div class="t" style="font-weight:400">'+fmtN(x.steps)+' 步'+(x.finds.length?' · 捡到 '+x.finds.join('、'):'')+'</div><div class="s ell">'+esc(x.log[0]||'')+'</div></div><span class="d">'+md(x.date)+'</span></div>').join('')+'</div>':''));
 const save=()=>DB.set('walkNow',w);
 const stepBy=n=>{if(w.pending!=null||w.steps>=w.target)return;w.steps=Math.min(w.target,w.steps+n);if(w.evDone<4&&w.steps>=w.evAt[w.evDone]){const used=w.used||[];const pool=WALK_EV.filter(e=>!used.includes(e.k));const e=pool[Math.floor(Math.random()*pool.length)];w.pending=e.k;w.used=used.concat(e.k);P.auto=false}save();
  if(w.steps>=w.target&&w.pending==null){finish();return}if(w.pending!=null){v.refresh();return}const fr=w.steps/w.target;const [x,y]=routePt(pts,fr);const me=$('.me',v.body);if(me){me.setAttribute('cx',x.toFixed(1));me.setAttribute('cy',y.toFixed(1))}const st=$('.stp',v.body);st&&(st.textContent=fmtN(w.steps));const pp=$$('svg path',v.body)[1];pp&&pp.setAttribute('stroke-dasharray',(fr*400).toFixed(0)+' 999')};
 const finish=()=>{const finds=w.finds||[];upsert('walks',{id:w.id,date:today(),steps:w.steps,log:w.log,finds});DB.del('walkNow');P.auto=false;Eco.add(10,'散步走完了 '+fmtN(w.steps)+' 步');Eco.done('walk');Eco.log('walk','散步走了'+fmtN(w.steps)+'步'+(finds.length?'，捡到了'+finds.join('、'):''));
  sheet({title:'散步回来了',ok:null,cancel:'好',html:'<div class="num" style="font-size:56px;text-align:center">'+fmtN(w.steps)+'</div><div class="cap" style="text-align:center">步</div><div style="margin-top:16px">'+w.log.map(x=>'<div style="font-size:13px;line-height:2;letter-spacing:1px">· '+esc(x)+'</div>').join('')+'</div>',onClose:()=>v.refresh()})};
 v.on('ch',(el,d)=>{const e=WALK_EV.find(x=>x.k===w.pending);const o=e.o[+d.i];if(o[3]&&o[3]<0&&!Eco.spend(-o[3],o[0].replace(/（.*）/,'')))return;if(o[3]>0)Eco.add(o[3],'散步时做了件好事');w.log.push(o[1]);if(o[2]){w.finds=(w.finds||[]).concat(o[2][0]);Eco.collect('find',o[2][0],o[2][1],{icon:o[2][2],src:'散步'})}w.pending=null;w.evDone++;save();v.refresh()});
 v.on('step',()=>stepBy(60+Math.floor(Math.random()*50)));
 v.every(()=>{if(P.auto)stepBy(35+Math.floor(Math.random()*20))},450);
 v.right('more',()=>menu('散步',[{l:'换一条路重新走',fn:()=>{DB.del('walkNow');P.auto=false;v.refresh()}}]));
 if(w.pending!=null)v.cta(null);else{v.body.classList.remove('nocta');const b=$('.cta',v.el);b.style.display='';b.className='cta';b.innerHTML='<span data-x="step" style="flex:1;text-align:center">👣 迈步</span><span style="width:1px;height:22px;background:#555"></span><span data-x="auto" style="flex:1;text-align:center">'+(P.auto?'停下':'慢慢走')+'</span>';b.onclick=e=>{const x=e.target.closest('[data-x]');if(!x)return;if(x.dataset.x==='step')stepBy(60+Math.floor(Math.random()*50));else{P.auto=!P.auto;x.textContent=P.auto?'停下':'慢慢走'}}}},onResume(v){v.refresh()}});

/* ================= 俳句本：点选凑一首 5-7-5 ================= */
const HK1={0:['春风吹过来','樱花落肩头','春雨细如丝','燕子回来了','嫩芽探出头'],1:['蝉声满树梢','夏夜萤火飞','风铃轻轻响','西瓜切两半','午后的雷雨'],2:['秋风吹落叶','满月挂山头','柿子红透了','虫声满草丛','银杏铺满路'],3:['初雪落下来','寒月照屋檐','冬夜的灯火','雪停的早晨','炉火慢慢红','枯枝立寒风','霜花开满窗','呼出白色气','柚子汤冒烟','年末的车站']};
const HK2=['猫在屋檐下打盹','信还压在枕头下','电车摇晃着过桥','茶杯里浮着白云','脚印通往旧书店','邮筒戴上白帽子','远处有人喊名字','暖桌下藏着橘子','路灯一盏盏亮起','钟声停在半空中','旧围巾还有余温','小站只剩我一人','麻雀落在电线上','月光照着空秋千','手套丢在了路口'];
const HK3=['我还在等你','什么也没说','月亮也睡了','明天会更暖','听见雪的声','心慢慢静了','手心有余温','一切都很轻','又是一年了','谁的脚步声','我轻轻转身','炉火噼啪响'];
function haikuCard(h){const c=document.createElement('canvas');c.width=900;c.height=1200;const x=c.getContext('2d');x.fillStyle='#fafaf8';x.fillRect(0,0,900,1200);x.strokeStyle='#1d1d1d';x.lineWidth=2;x.strokeRect(50,50,800,1100);x.fillStyle='#1d1d1d';x.font='60px "Songti SC","Noto Serif SC",serif';
 [h.l1,h.l2,h.l3].forEach((l,i)=>{const cx=600-i*150;Array.from(l).forEach((ch,j)=>x.fillText(ch,cx-30,240+j*82))});x.font='22px sans-serif';x.fillStyle='#888';x.fillText('月見台 · 俳句本 · '+h.date,90,1110);return c}
async function shareHaiku(h){const c=haikuCard(h);const blob=await new Promise(r=>c.toBlob(r,'image/png'));const name='haiku-'+h.date+'.png';const file=new File([blob],name,{type:'image/png'});
 if(navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file]});return}catch(e){if(e.name==='AbortError')return}}
 sheet({title:'俳句卡',ok:null,cancel:'关闭',html:'<img src="'+c.toDataURL('image/png')+'" style="width:100%;border:1px solid #eee"><div class="sub" style="margin-top:10px;text-align:center">长按图片可以保存。</div><a class="obtn" style="width:100%;margin-top:10px" download="'+name+'" href="'+c.toDataURL('image/png')+'">下载图片</a>'})}
const hkHTML=h=>'<div class="hk"><div>'+esc(h.l1)+'</div><div>'+esc(h.l2)+'</div><div>'+esc(h.l3)+'</div></div>';
app('haiku',{t:'俳句本',e:'HAIKU',icon:'haiku',render(v,P){const si=Home.seasonIdx();const hs=list('haiku');
 if(!P.o){const r=rng(uid());P.o=[pkN(r,HK1[si],3),pkN(r,HK2,3),pkN(r,HK3,3)];P.c=[0,0,0]}const cur={l1:P.o[0][P.c[0]],l2:P.o[1][P.c[1]],l3:P.o[2][P.c[2]],date:today()};
 const dr=dayR('hkday');const daily={l1:pk(dr,HK1[si]),l2:pk(dr,HK2),l3:pk(dr,HK3)};
 v.html('<div class="caprow"><span class="cap">'+SEAS[si]+' · 凑一首</span><span class="cap">5 · 7 · 5</span></div><div style="padding:20px 0 8px">'+hkHTML(cur)+'</div>'+
  ['上五','中七','下五'].map((lb,i)=>'<div class="caprow" style="margin-top:12px"><span class="cap">'+lb+'</span></div><div class="seg" style="margin-top:6px">'+P.o[i].map((t,j)=>'<span class="tag'+(P.c[i]===j?' on':'')+'" data-act="pick" data-i="'+i+'" data-j="'+j+'" style="font-size:12px;padding:5px 11px">'+esc(t)+'</span>').join('')+'</div>').join('')+
  '<div class="btnrow" style="margin-top:16px"><button class="obtn sm" data-act="shuf">换一批</button><button class="obtn sm" data-act="own">自己写（可选）</button></div>'+
  '<div class="sec">'+capRow('今日一句','季语 · '+kigoFooter(si,1,true))+'<div class="card" style="margin-top:8px;font-family:var(--dsu);font-size:15px;letter-spacing:3px;line-height:2">'+esc(daily.l1+'　'+daily.l2+'　'+daily.l3)+'</div></div>'+
  (hs.length?'<div class="sec">'+capRow('我的句子',hs.length+' 首')+'<div class="hr" style="margin-top:8px"></div>'+hs.map(h=>'<div class="li" data-act="open" data-id="'+h.id+'"><div class="m"><div class="t" style="font-family:var(--dsu);font-weight:400;letter-spacing:3px">'+esc(h.l1+'　'+h.l2+'　'+h.l3)+'</div></div><span class="d">'+md(h.date)+'</span></div>').join('')+'</div>':''));
 v.on('pick',(el,d)=>{P.c[+d.i]=+d.j;v.refresh()});v.on('shuf',()=>{P.o=null;v.refresh()});
 const saveH=h=>{const it=Object.assign({id:uid()},h,{date:today()});upsert('haiku',it);Eco.once('haiku',6,'凑了一首俳句');Eco.done('haiku');Eco.log('haiku','写了一首俳句：「'+h.l1+' '+h.l2+' '+h.l3+'」');return it};
 v.on('own',()=>formSheet({title:'自己写一句',fields:[{k:'l1',l:'上五',ph:cur.l1},{k:'l2',l:'中七',ph:cur.l2},{k:'l3',l:'下五',ph:cur.l3}],data:{},onSave:x=>{if(!x.l1||!x.l2||!x.l3){toast('三行都要写');return false}saveH(x);v.refresh()}}));
 v.on('open',(el,d)=>{const h=hs.find(x=>x.id===d.id);sheet({title:md(h.date),ok:null,cancel:'关闭',html:'<div style="padding:20px 0">'+hkHTML(h)+'</div><div class="btnrow" style="justify-content:center"><button class="obtn sm fill" id="hs">分享成图片</button><button class="obtn sm" id="hd" style="color:#a33">删掉</button></div>',onMount(b,close){$('#hs',b).onclick=()=>shareHaiku(h);$('#hd',b).onclick=()=>{remove('haiku',h.id);close();v.refresh()}}})});
 v.cta('就这首了',()=>{const it=saveH(cur);P.o=null;toast('收进俳句本了');v.refresh();setTimeout(()=>sheet({title:'这一首',ok:null,cancel:'好',html:'<div style="padding:20px 0">'+hkHTML(it)+'</div><div class="btnrow" style="justify-content:center"><button class="obtn sm fill" id="hs">分享成图片</button></div>',onMount(b){$('#hs',b).onclick=()=>shareHaiku(it)}}),300)})}});

/* ================= 设置 ================= */
const FONTS=[['hei','黑体'],['song','宋体'],['kai','楷体']];
function applySettings(){const b=document.body;b.classList.toggle('rb',setting('skin','mag')==='rb');b.classList.toggle('wall-grid',setting('wall','white')==='grid');b.classList.remove('f-song','f-kai');const f=setting('font','hei');if(f!=='hei')b.classList.add('f-'+f)}
async function exportData(withMedia){const out={app:'tsukimidai',ver:VER,at:new Date().toISOString(),data:{}};DB.keys().forEach(k=>{out.data[k]=DB.get(k)});
 if(withMedia){out.blobs={};const all=await Blob$.all();for(const k in all){out.blobs[k]=await new Promise(r=>{const fr=new FileReader();fr.onload=()=>r(fr.result);fr.readAsDataURL(all[k])})}}
 const blob=new Blob([JSON.stringify(out)],{type:'application/json'});const name='tsukimidai-backup-'+today()+(withMedia?'-full':'')+'.json';const file=new File([blob],name,{type:'application/json'});
 if(navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file],title:name});return}catch(e){if(e.name==='AbortError')return}}
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();a.remove();toast('备份已导出：'+name)}
async function importData(){const f=(await pickFile('application/json,.json'))[0];if(!f)return;try{const j=JSON.parse(await f.text());if(!j||j.app!=='tsukimidai'||!j.data)throw 0;
 if(!await confirmBox('导入会覆盖现在的数据（'+Object.keys(j.data).length+' 项'+(j.blobs?'，含照片与录音':'')+'）。继续吗？','导入',true))return;
 DB.keys().forEach(k=>DB.del(k));for(const k in j.data)DB.set(k,j.data[k]);
 if(j.blobs){for(const k in j.blobs){const r=await fetch(j.blobs[k]);await Blob$.put(k,await r.blob())}}
 toast('导入完成');applySettings();setTimeout(()=>location.reload(),800)}catch(e){toast('这不是月見台的备份文件')}}
app('settings',{t:'设置',e:'SETTING',icon:'settings',render(v){const s=DB.get('settings',{});const api=s.api||{};const city=s.city;
 const name=s.name||'';const mono=s.mono||(name?name.charAt(0).toUpperCase():'月');
 const row=(act,l,r)=>'<button class="srow" data-act="'+act+'"><span>'+l+'</span><span>'+r+' ›</span></button>';
 v.html('<div style="display:flex;gap:16px;align-items:center;padding:4px 0 18px;border-bottom:1px solid var(--line)" data-act="name"><div class="mono" style="width:56px;height:56px;font-size:26px">'+esc(mono)+'</div><div style="min-width:0"><div style="font-size:15px;letter-spacing:3px">'+esc(name||'点这里写下你的名字')+'</div><div class="cap" style="margin-top:6px">VOL. '+p2(new Date().getMonth()+1)+' · '+SEAS_EN[Home.seasonIdx()]+' ISSUE</div></div></div>'+
  row('skin','主题美化',wcSkinName())+row('wall','壁纸',setting('wall','white')==='grid'?'方格':'白')+row('font','字体',FONTS.find(f=>f[0]===setting('font','hei'))[1])+row('jq','显示节气',setting('showJieqi',true)?'开启':'关闭')+row('city','天气城市',city?esc(city.name):'未设置')+row('mwx','手动填写天气',Weather.get()&&Weather.get().src==='manual'?'已填写':'')+row('api','API',api.key?esc(api.model||'已连接'):'未连接')+row('splash','开场动画',setting('splash',true)?'每次打开':'关闭')+row('backup','备份','导出 / 导入')+row('upd','检查更新','自动')+row('about','关于本应用','v'+VER)+
  '<button class="srow" data-act="wipe" style="color:#a33;margin-top:20px"><span>清除全部数据</span><span></span></button>');
 v.on('name',()=>formSheet({title:'名字',fields:[{k:'name',l:'你的名字',ph:'宝宝'},{k:'mono',l:'字母章（一个字或字母）',ph:'Y'}],data:{name:s.name,mono:s.mono},onSave:x=>{setSetting('name',x.name);setSetting('mono',(x.mono||'').slice(0,2));v.refresh()}}));
 v.on('skin',()=>wcSkinMenu(()=>v.refresh()));v.on('wall',()=>{setSetting('wall',setting('wall','white')==='grid'?'white':'grid');applySettings();v.refresh()});
 v.on('font',()=>menu('字体',FONTS.map(f=>({l:f[1]+(f[0]===setting('font','hei')?'  ✓':''),fn:()=>{setSetting('font',f[0]);applySettings();v.refresh()}}))));
 v.on('jq',()=>{setSetting('showJieqi',!setting('showJieqi',true));v.refresh()});
 v.on('city',()=>Weather.citySheet(()=>v.refresh()));v.on('mwx',()=>Weather.manualSheet(()=>v.refresh()));
 v.on('splash',()=>{setSetting('splash',!setting('splash',true));v.refresh()});
 v.on('api',()=>formSheet({title:'API 连接',top:'<div class="sub" style="padding:8px 0 4px">填写任意 OpenAI 兼容接口。只在你手动点「✦ 让 TA 写」这类按钮时才会调用；不连接也能玩，内容由小手机自己生成，Key 只保存在这台手机里。</div>',fields:[{k:'base',l:'Base URL',t:'url',ph:'https://api.openai.com/v1'},{k:'key',l:'API Key',t:'password',ph:'sk-...'},{k:'model',l:'模型',ph:'gpt-4o-mini'}],data:api,bottom:'<button class="obtn" id="apit" style="margin-top:16px;width:100%">测试连接</button>'+(api.key?'<button class="del" id="apid">断开连接</button>':''),
  onMount(b,close){const F=[{k:'base'},{k:'key'},{k:'model'}];$('#apit',b).onclick=async e=>{const x=readFields(b,F);if(!x.base||!x.key||!x.model)return toast('三项都要填');setSetting('api',x);e.target.innerHTML='<span class="spin" style="border-color:#1d1d1d;border-right-color:transparent"></span>';const r=await callModel([{role:'user',content:'用五个字以内回复：你好'}],20);e.target.textContent='测试连接';if(r)toast('连接成功：'+r.slice(0,20))};const d=$('#apid',b);d&&(d.onclick=()=>{setSetting('api',{});close();v.refresh()})},
  onSave:x=>{setSetting('api',x);toast(x.key?'已保存':'已清空');v.refresh()}}));
 v.on('backup',()=>menu('备份',[{l:'导出（文字数据）',fn:()=>exportData(false)},{l:'导出（含照片与录音，较大）',fn:()=>exportData(true)},{l:'从备份文件导入',fn:importData}]));
 v.on('upd',()=>{toast('正在检查…');window.__tkCheckUpdate&&window.__tkCheckUpdate();setTimeout(()=>{if(!document.hidden)toast('已是最新版本 v'+VER)},2500)});
 v.on('about',()=>sheet({title:'关于本应用',ok:null,cancel:'关闭',html:'<div style="text-align:center;padding:16px 0 10px"><div class="mono" style="width:64px;height:64px;font-size:30px;margin:0 auto;font-family:var(--dsp)">月</div><div class="dsp" style="font-size:24px;letter-spacing:8px;margin-top:14px">月見台</div><div class="cap" style="margin-top:6px">TSUKIMIDAI · v'+VER+'</div></div><div class="sub" style="line-height:2.1;margin-top:10px">一本放在手机里的小杂志。二十四节气与月相在手机上实时计算；天气来自 Open-Meteo。信、梦、咖啡馆、电影、唱片等内容都由小手机在本机生成，不需要网络。零花钱只是玩具钱。所有记录都只保存在这台设备的浏览器里（localStorage 与 IndexedDB），不会上传。换手机或清理 Safari 前，记得在「备份」里导出。<br>字体：Instrument Serif、Quicksand、Noto Sans SC、站酷小薇（均为 SIL OFL 开源字体，已按需裁剪）。</div>'}));
 v.on('wipe',async()=>{if(await confirmBox('清除这台设备上月見台的全部记录、照片和录音？无法恢复。','全部清除',true)){DB.keys().forEach(k=>DB.del(k));await Blob$.clear();toast('已清除');setTimeout(()=>location.reload(),600)}});
 v.cta(null)}});


/* ================= 月龄 + 月见许愿 ================= */
const WISH=['希望明天也有好天气','希望能睡一个好觉','希望喜欢的人都平安','希望能吃到热乎乎的东西','希望期末顺利','希望今年冬天多下几场雪','希望再见到一个老朋友','希望自己慢一点也没关系','希望家里的猫长命百岁','希望能去一次海边','希望收到一封信','希望勇敢一点点'];
const MOON_ANS=['月亮听见了。它的光好像亮了一点点。','一片云飘过去，又飘走了。大概是答应了。','月亮没有说话，可是今晚的风很温柔。','愿望被月光收好了，放在很高很高的地方。','屋顶上有只猫抬头看了看，像在替你作证。'];
app('moon',{t:'月龄',e:'MOON',icon:'moon',render(v,P){const now=new Date();if(P.y==null){P.y=now.getFullYear();P.m=now.getMonth()}const mi=moonInfo();
 const ms0=new Date(P.y,P.m,1).getTime(),ms1=new Date(P.y,P.m+1,1).getTime();const ev=moonEvents(ms0,ms1);const wishes=list('wishes');const wd=new Set(wishes.map(n=>n.date));const tw=wishes.find(x=>x.date===today());
 const firstOf=t=>ev.find(e=>e.t===t);if(!P.opts)P.opts=pkN(rng(uid()),WISH,3);
 v.html('<div class="moonbox'+(P.calm?' calm':'')+'" data-act="tapmoon"><div style="display:flex;justify-content:center;padding:6px 0 0" class="mglow">'+moonSVG(mi.age,150,1.2)+'</div><div class="num" style="text-align:center;font-size:40px;margin-top:16px;line-height:1">'+mi.age.toFixed(1)+'</div><div style="text-align:center;font-size:15px;letter-spacing:5px;margin-top:10px">'+mi.name+' · '+mi.alias+'</div><div style="text-align:center;font-size:10.5px;color:#888;letter-spacing:2px;margin-top:6px">'+mi.nextTxt+(mi.nextFull?' · 满月 '+md(mi.nextFull.ms):'')+' · 照亮 '+Math.round(mi.illum*100)+'%</div></div>'+
  '<div class="btnrow" style="justify-content:center;margin-top:14px">'+ambBtn('night')+'<button class="obtn sm" data-act="calm">'+(P.calm?'退出静看':'静静地看一会儿')+'</button></div>'+
  '<div class="sec">'+capRow('月见 · 许个愿',tw?'今晚许过了':'选一个，或者自己说')+(tw?'<div class="card" style="margin-top:10px"><div style="font-size:14px;letter-spacing:2px">「'+esc(tw.w)+'」</div><div class="sub" style="margin-top:8px">'+esc(tw.ans)+'</div></div>':'<div style="display:flex;flex-direction:column;gap:8px;margin-top:10px">'+P.opts.map((w,i)=>'<button class="obtn" data-act="wish" data-i="'+i+'" style="justify-content:flex-start">'+esc(w)+'</button>').join('')+'<div class="btnrow"><button class="obtn sm" data-act="reo">换几个</button><button class="obtn sm" data-act="own">自己说（可选）</button></div></div>')+'</div>'+
  '<div class="hr t" style="margin:20px 0 12px"></div><div class="caprow"><span class="cap" style="display:flex;gap:10px"><span data-act="mprev">‹</span>'+MONTH_EN[P.m]+(P.y!==now.getFullYear()?' '+P.y:'')+'<span data-act="mnext">›</span></span><span class="cap">月相 · 点是许过愿的晚上</span></div><div class="moonrow" style="margin-top:14px">'+[0,1,2,3].map(t=>{const e=firstOf(t);const ag=[0.2,7.4,14.8,22.1][t];return '<div><div style="display:flex;justify-content:center">'+moonSVG(ag,24,1)+'</div><b>'+PH_N[t]+'</b><i>'+(e?md(e.ms):'—')+'</i></div>'}).join('')+'</div>'+
  '<div class="sec">'+calGrid(P.y,P.m,'',ds=>wd.has(ds),{act:'day',cell:(ds,d)=>{const t=pd(ds).getTime()+12*3600e3;const ag=(()=>{const e=moonEvents(t-31*864e5,t).filter(x=>x.t===0).pop();return e?(t-e.ms)/864e5:0})();return '<span style="display:block;transform:scale(.55);margin:-6px 0 -8px">'+moonSVG(ag,26,1.3)+'</span><span style="font-size:11px">'+d+'</span>'}})+'</div>'+
  (wishes.length?'<div class="sec">'+capRow('许过的愿',wishes.length+' 个')+wishes.slice(0,12).map(x=>'<div class="row" style="font-size:12px"><span>'+esc(x.w)+'</span><span class="num">'+md(x.date)+'</span></div>').join('')+'</div>':''));
 const doWish=w=>{const ans=pk(Math.random,MOON_ANS);upsert('wishes',{id:uid(),date:today(),w,ans,age:mi.age});Eco.once('wish',5,'对月亮许了愿');Eco.done('wish');Eco.log('moon','对着'+mi.name+'许了个愿');Eco.collect('star','月见 · '+md(today()),'那晚是'+mi.name+'，许的愿是「'+w+'」。\n'+ans,{});v.refresh()};
 v.on('wish',(el,d)=>doWish(P.opts[+d.i]));v.on('reo',()=>{P.opts=null;v.refresh()});v.on('own',()=>formSheet({title:'对月亮说',ok:'许愿',fields:[{k:'w',l:'你的愿望',ph:'希望……'}],data:{},onSave:x=>{if(!x.w){toast('说一句吧');return false}doWish(x.w)}}));
 v.on('tapmoon',()=>{const m=$('.mglow',v.body);m.classList.remove('pulse');void m.offsetWidth;m.classList.add('pulse')});
 v.on('calm',()=>{P.calm=!P.calm;if(P.calm&&Amb.on!=='night')Amb.start('night');v.refresh()});
 v.on('mprev',()=>{P.m--;if(P.m<0){P.m=11;P.y--}v.refresh()});v.on('mnext',()=>{P.m++;if(P.m>11){P.m=0;P.y++}v.refresh()});
 v.on('day',(el,d)=>{const w=wishes.find(x=>x.date===d.d);toast(w?'那晚的愿望：'+w.w:md(d.d)+' 没有许愿')});
 v.cleanups.push(()=>Amb.stop());v.cta(null)}});
/* ================= 季语本 ================= */
const KIGO={
 winter:[['寒灯','冬夜灯火','hán dēng','冬夜里亮着的清冷灯火。家家窗口和路灯的光里，同时有冬天的寂寞和温暖。','生活'],['雪催','欲雪天','xuě cuī','快要下雪的天色，云低而白，空气很静。','天文'],['暖桌','围炉','nuǎn zhuō','盖着厚被子的矮桌，一家人把脚伸进去围坐。','生活'],['汤气','热气','tāng qì','碗口、浴池、锅里升起的白白热气。','生活'],['寒鰤','冬季鰤鱼','hán shī','冬天最肥美的鰤鱼，适合和萝卜一起炖。','动物'],['小阳春','初冬暖日','xiǎo yáng chūn','初冬里像春天一样暖和的晴日。','时候'],['冬木立','冬日树林','dōng mù lì','叶子落尽、只剩枝干站立的冬日树林。','植物'],['初雪','第一场雪','chū xuě','那一年的第一场雪。','天文'],['霜夜','降霜之夜','shuāng yè','安静、寒冷、会降霜的夜晚。','天文'],['寒月','冬月','hán yuè','冬夜里清冷明亮的月亮。','天文'],['柚子汤','冬至柚子浴','yòu zi tāng','冬至那天，在洗澡水里放进柚子。','生活'],['赏雪','雪见','shǎng xuě','特意出门去看雪景。','生活'],['烤红薯','街角红薯','kǎo hóng shǔ','街角飘来的烤红薯香气。','生活'],['围巾','襟巻','wéi jīn','把半张脸埋进围巾里走路。','生活'],['冬眠','冬籠','dōng mián','熊、蛙、虫子都睡着了的季节。','动物'],['寒鸦','冬鸦','hán yā','冬天枯枝上的乌鸦。','动物'],['枯野','冬日原野','kū yě','草木枯黄、一望无际的冬天原野。','地理']],
 newyear:[['初日','元旦日出','chū rì','元旦早晨看到的第一道日出。','天文'],['初梦','新年第一个梦','chū mèng','新年第一晚做的梦，据说能预示一年。','生活'],['试笔','书初','shì bǐ','新年第一次提笔写字。','生活'],['初空','元旦天空','chū kōng','元旦这天的天空。','天文'],['年糕','镜饼','nián gāo','新年供奉、也一起吃的年糕。','生活'],['贺年卡','年贺状','hè nián kǎ','新年寄给朋友的问候卡片。','生活'],['初诣','新年参拜','chū yì','新年第一次去寺社参拜。','生活'],['七草粥','人日','qī cǎo zhōu','正月初七喝的七草粥。','生活'],['屠苏','屠苏酒','tú sū','新年饮的屠苏酒，祈求一年平安。','生活'],['门松','门前松','mén sōng','新年立在门口的松枝装饰。','生活']],
 spring:[['春寒','余寒','chūn hán','立春之后仍然残留的寒意。','时候'],['梅','早梅','méi','比樱花更早开的梅花。','植物'],['东风','春风','dōng fēng','从东方吹来、带着暖意的风。','天文'],['薄冰','春冰','báo bīng','早春水面上薄薄的一层冰。','地理'],['雪解','融雪','xuě jiě','积雪开始融化的声音。','地理'],['樱','花','yīng','说到「花」，就是樱花。','植物'],['花冷','花时寒','huā lěng','樱花盛开时突然回来的冷。','时候'],['春雨','春霖','chūn yǔ','细细的、不急不慢的春雨。','天文'],['朦胧月','春月','méng lóng yuè','春夜里雾蒙蒙的月亮。','天文'],['燕','玄鸟','yàn','从南方回来的燕子。','动物'],['蛙','春蛙','wā','水田里此起彼伏的蛙声。','动物'],['春眠','春困','chūn mián','春天怎么也睡不醒。','生活']],
 summer:[['萤','萤火','yíng','初夏夜里水边的萤火虫。','动物'],['风铃','风铎','fēng líng','屋檐下叮当作响的风铃。','生活'],['雷阵雨','夕立','léi zhèn yǔ','夏日午后突然落下的大雨。','天文'],['蝉','蝉时雨','chán','像下雨一样密集的蝉声。','动物'],['刨冰','冰水','bào bīng','浇上糖浆的一碗刨冰。','生活'],['金鱼','金鱼缸','jīn yú','玻璃缸里游来游去的金鱼。','动物'],['团扇','团扇','tuán shàn','傍晚摇着的圆圆团扇。','生活'],['梅雨','黄梅天','méi yǔ','梅子成熟时连绵的雨。','天文'],['新绿','嫩叶','xīn lǜ','初夏刚长出来的新叶。','植物'],['烟花','花火','yān huā','夏夜河边的烟花大会。','生活'],['纳凉','夕凉','nà liáng','傍晚坐在檐下乘凉。','生活'],['麦茶','冷麦茶','mài chá','冰箱里冰着的一壶麦茶。','生活']],
 autumn:[['名月','中秋月','míng yuè','中秋夜的满月。','天文'],['虫声','虫时雨','chóng shēng','草丛里一整夜的虫鸣。','动物'],['红叶','枫','hóng yè','山上一片一片变红的叶子。','植物'],['秋刀鱼','秋刀','qiū dāo yú','烤得滋滋作响的秋刀鱼。','动物'],['柿','熟柿','shì','树梢上挂着的橙红柿子。','植物'],['芒草','芒','máng cǎo','秋风里摇晃的银白芒草。','植物'],['夜长','秋夜长','yè cháng','秋天的夜一天比一天长。','时候'],['秋晴','秋日和','qiū qíng','秋天清澈高远的晴天。','天文'],['桂花','木樨','guì huā','忽然闻到的桂花香。','植物'],['露','白露','lù','清晨草叶上的露珠。','天文'],['候鸟','渡鸟','hòu niǎo','成群向南飞去的鸟。','动物'],['灯下读书','灯火可亲','dēng xià dú shū','秋夜凉爽，正适合在灯下读书。','生活']]
};
const KIGO_TABS=[['winter','冬'],['newyear','新年'],['spring','春'],['summer','夏'],['autumn','秋'],['fav','收藏'],['mine','我的']];
const SKEY=['spring','summer','autumn','winter'];
function kigoAll(season){const mine=list('kigoMine').filter(k=>!season||k.season===season).map(k=>({w:k.w,g:k.g||'',y:k.y||'',d:k.d||'',c:k.c||'自己加的',season:k.season,mine:k.id}));const base=season?(KIGO[season]||[]).map(k=>({w:k[0],g:k[1],y:k[2],d:k[3],c:k[4],season})):[];return base.concat(mine)}
function kigoFooter(si,n,plain){n=n||3;const key=SKEY[si];const fav=DB.get('kigoFav',[]);let pool=kigoAll(key);const favs=pool.filter(k=>fav.includes(k.w));const r=rng(today()+key);const pick=[];const src=favs.length>=n?favs:pool.slice();while(pick.length<n&&src.length){pick.push(src.splice(Math.floor(r()*src.length),1)[0].w)}if(plain)return pick.join(' · ');return '— '+SEAS[si]+'日季语 · '+pick.join(' · ')+' —'}
function kigoPicker(cb){const si=Home.seasonIdx();const key=SKEY[si];const fav=DB.get('kigoFav',[]);const words=kigoAll(key);const favw=KIGO_TABS.slice(0,5).flatMap(t=>kigoAll(t[0])).filter(k=>fav.includes(k.w)&&k.season!==key);
 sheet({title:'挑一个季语',ok:null,html:'<div class="flab">'+SEAS[si]+' · 当季</div><div class="tags">'+words.map(k=>'<span class="tag" data-w="'+esc(k.w)+'">'+esc(k.w)+'</span>').join('')+'</div>'+(favw.length?'<div class="flab" style="margin-top:16px">收藏</div><div class="tags">'+favw.map(k=>'<span class="tag" data-w="'+esc(k.w)+'">'+esc(k.w)+'</span>').join('')+'</div>':''),onMount(b,close){b.onclick=e=>{const t=e.target.closest('[data-w]');if(t){cb(t.dataset.w);close()}}}})}
app('kigo',{t:'季语本',e:'KIGO',icon:'kigo',render(v,P){const si=Home.seasonIdx();const now=new Date();P.tab=P.tab||(now.getMonth()===0&&now.getDate()<=15?'newyear':SKEY[si]);const fav=DB.get('kigoFav',[]);
 let words;if(P.tab==='fav')words=KIGO_TABS.slice(0,5).flatMap(t=>kigoAll(t[0])).filter(k=>fav.includes(k.w));else if(P.tab==='mine')words=list('kigoMine').map(k=>({w:k.w,g:k.g,y:k.y,d:k.d,c:k.c||'自己加的',season:k.season,mine:k.id}));else words=kigoAll(P.tab);
 const hero=words.find(k=>k.w===P.w)||words[Math.floor(rng(today()+P.tab)()*words.length)];
 let h='<div class="seg">'+KIGO_TABS.map(t=>'<span class="tag'+(t[0]===P.tab?' on':'')+'" data-act="tab" data-t="'+t[0]+'">'+t[1]+'</span>').join('')+'</div>';
 if(hero)h+='<div style="display:flex;justify-content:space-between;align-items:flex-start;margin-top:18px"><div class="'+(hero.mine?'dsu':'dsp')+'" style="font-size:'+(hero.w.length>3?44:58)+'px;line-height:1.05;letter-spacing:4px">'+esc(hero.w)+'</div><button class="nb" data-act="fav" data-w="'+esc(hero.w)+'" style="font-size:22px">'+(fav.includes(hero.w)?'★':'☆')+'</button></div><div style="font-size:12px;letter-spacing:2px;color:#555;margin-top:6px">'+esc(hero.y||'')+'</div><div style="font-size:11.5px;color:#777;letter-spacing:1px;line-height:1.9;margin-top:8px">'+esc(hero.d||'')+'</div>'+(hero.mine?'<div style="margin-top:8px"><button class="obtn sm" data-act="editmine" data-id="'+hero.mine+'">编辑</button></div>':'');
 else h+=P.tab==='fav'?emptyHTML('kigo','还没有收藏','读到喜欢的季语，点 ☆ 收藏。'):emptyHTML('kigo','还没有自己的季语','你的城市、你的季节，<br>也有只属于你的季语。','加一个','add');
 const lab=P.tab==='fav'?'收藏':P.tab==='mine'?'我的季语':KIGO_TABS.find(t=>t[0]===P.tab)[1]+'日季语';
 if(words.length)h+='<div class="hr t" style="margin-top:18px"></div><div class="caprow" style="margin:12px 0 2px"><span class="cap">'+lab+'</span><span class="cap">'+words.length+'</span></div>'+words.map(k=>'<div class="li" data-act="pick" data-w="'+esc(k.w)+'" style="'+(hero&&k.w===hero.w?'background:#f3f3f1;margin:0 -10px;padding-left:10px;padding-right:10px':'')+'"><div class="m"><div class="t">'+esc(k.w)+(k.g&&k.g!==k.w?' · '+esc(k.g):'')+(fav.includes(k.w)?' <span class="mut">★</span>':'')+'</div><div class="s">'+esc(k.c||'')+(P.tab==='fav'||P.tab==='mine'?' · '+(KIGO_TABS.find(t=>t[0]===k.season)||['',''])[1]:'')+'</div></div></div>').join('');
 v.html(h);
 v.on('tab',(el,d)=>{P.tab=d.t;P.w=null;v.refresh()});v.on('pick',(el,d)=>{P.w=d.w;v.refresh();v.body.scrollTop=0});
 v.on('fav',(el,d)=>{const f=DB.get('kigoFav',[]);const i=f.indexOf(d.w);if(i>=0)f.splice(i,1);else f.push(d.w);DB.set('kigoFav',f);toast(i>=0?'已取消收藏':'已收藏');v.refresh()});
 const addMine=(k)=>{const isNew=!k;k=k||{id:uid(),season:SKEY[si]};formSheet({title:isNew?'加一个季语':'编辑季语',fields:[{k:'w',l:'季语',req:1,ph:'晾柿饼'},{k:'season',l:'季节',t:'chips',o:KIGO_TABS.slice(0,5).map(t=>[t[0],t[1]])},{k:'y',l:'读音',ph:'liàng shì bǐng'},{k:'g',l:'别名',ph:''},{k:'d',l:'解释',t:'textarea',rows:3},{k:'c',l:'分类',t:'chips',o:['天文','地理','生活','动物','植物','时候']}],data:k,onSave:x=>{Object.assign(k,x);upsert('kigoMine',k);P.tab='mine';P.w=k.w;v.refresh()},onDelete:isNew?null:()=>{remove('kigoMine',k.id);P.w=null;v.refresh()}})};
 v.on('add',()=>addMine());v.on('editmine',(el,d)=>addMine(list('kigoMine').find(x=>x.id===d.id)));
 v.right('plus',()=>addMine());v.cta(null)}});


/* ================= 星象 + 每日抽签 ================= */
const SIGNS=[['白羊座','3.21–4.19'],['金牛座','4.20–5.20'],['双子座','5.21–6.21'],['巨蟹座','6.22–7.22'],['狮子座','7.23–8.22'],['处女座','8.23–9.22'],['天秤座','9.23–10.23'],['天蝎座','10.24–11.22'],['射手座','11.23–12.21'],['摩羯座','12.22–1.19'],['水瓶座','1.20–2.18'],['双鱼座','2.19–3.20']];
const FT_A=['守住一个小约定，','慢下来的一天，','先把桌子收拾干净，','早一点出门，','给自己泡一杯热的，','把想说的话写下来，','今天适合一个人走走，','别急着回复消息，','和老朋友聊几句，','试一条没走过的路，'];
const FT_B=['运气会慢慢回来。','会发现一件小小的好事。','心里会变得很安静。','会遇见意外的温柔。','事情会比想象中顺利。','答案就在不远处。','有人在默默替你高兴。','晚上会睡个好觉。'];
const FT_C=['下午和旧物有缘。','傍晚的天色值得看一看。','书店里可能有惊喜。','适合吃一点甜的。','记得多喝水。','早点睡，明天更好。','可以把一件拖着的事做完。','窗边是今天的幸运位置。'];
const LK_COL=['本白','墨黑','雾灰','柿橙','松绿','藏青','樱粉','麦黄'];const LK_OBJ=['铅笔','旧书','围巾','钥匙扣','明信片','热茶','硬币','发夹'];const LK_PL=['书店','车站','咖啡馆','河边','窗边','便利店','公园','图书馆'];
const KUJI=[['大吉',3],['吉',8],['中吉',10],['小吉',12],['末吉',8],['凶',3]];
const KUJI_POEM={大吉:['雪后天晴，万物明亮','梅开一枝，春在其中'],吉:['灯下读书，心有所得','小舟渡河，风也帮忙'],中吉:['云开见月，慢慢圆满','炉火渐暖，客自远来'],小吉:['细雪无声，积少成多','一盏热茶，足以驱寒'],末吉:['冬枝虽枯，根下有春','路远莫急，且看风景'],凶:['风大雪急，宜在家中','乌云遮月，静待云散']};
const KUJI_ITEM={愿望:['会实现，只是要等一等','先说出口，就成了一半','比想象中近','换个方式就能达成'],等人:['会来，带着好消息','迟一些，但一定来','先去找 TA 吧'],失物:['在低处','在书页之间','过几天自己出现','问问身边的人'],学业:['专心就好','先做最难的那一题','复习旧的，会有新的收获','今天适合背书'],旅行:['往北走有好事','近处也有风景','带一把伞'],健康:['多喝热水','早睡','出门走走']};
function constSVG(i){const r=rng('c'+i);const pts=Array.from({length:5+Math.floor(r()*3)},()=>[30+r()*60,30+r()*60]);return '<svg viewBox="0 0 120 120" style="width:110px;height:110px"><circle cx="60" cy="60" r="56" fill="none" stroke="#1d1d1d" stroke-width="1"/><circle cx="60" cy="60" r="48" fill="none" stroke="#1d1d1d" stroke-width=".4"/><path d="'+pts.map((p,j)=>(j?'L':'M')+p[0].toFixed(1)+' '+p[1].toFixed(1)).join('')+'" fill="none" stroke="#1d1d1d" stroke-width="1"/>'+pts.map(p=>'<circle cx="'+p[0].toFixed(1)+'" cy="'+p[1].toFixed(1)+'" r="2.6" fill="#1d1d1d"/>').join('')+'</svg>'}
function drawKuji(){const r=Math.random;let tot=KUJI.reduce((a,b)=>a+b[1],0),x=r()*tot,g=KUJI[0][0];for(const k of KUJI){if((x-=k[1])<0){g=k[0];break}}const no=1+Math.floor(r()*100);return {g,no,poem:pk(r,KUJI_POEM[g]),items:Object.keys(KUJI_ITEM).map(k=>[k,pk(r,KUJI_ITEM[k])])}}
const kujiHTML=k=>'<div class="kuji"><div class="cap">第 '+cnNum(k.no)+' 番</div><div class="dsp" style="font-size:64px;letter-spacing:8px;margin:10px 0 6px">'+k.g+'</div><div style="font-family:var(--dsu);font-size:14px;letter-spacing:4px">'+esc(k.poem)+'</div><div class="hr t" style="margin:14px 0 8px"></div>'+k.items.map(x=>'<div class="row" style="font-size:12px"><span>'+x[0]+'</span><span>'+esc(x[1])+'</span></div>').join('')+(k.tied?'<div class="sub" style="margin-top:8px">已经系在神社的绳子上了。坏运气留在那里。</div>':'')+'</div>';
app('stars',{t:'星象',e:'STARS',icon:'stars',render(v,P){let si=setting('sign',null);if(si==null)si=9;
 const r=rng(today()+'|'+si);const txt=pk(r,FT_A)+pk(r,FT_B)+pk(r,FT_C);const st=[1+Math.floor(r()*5),1+Math.floor(r()*5),1+Math.floor(r()*5)];const lk=[pk(r,LK_COL),pk(r,LK_OBJ),pk(r,LK_PL)];
 const kj=DB.get('kuji',{})[today()];const d=new Date();
 v.html('<div style="display:flex;justify-content:center;padding-top:4px">'+constSVG(si)+'</div><div class="dsp" style="text-align:center;font-size:40px;letter-spacing:10px;padding-left:10px;margin-top:14px" data-act="pick">'+SIGNS[si][0]+'</div><div class="cap" style="text-align:center;margin-top:6px">'+(d.getMonth()+1)+'.'+d.getDate()+' · 今日星象 · 点星座名可以换</div>'+
  '<div class="hr t" style="margin:18px 0 14px"></div><div style="font-size:13px;line-height:2;letter-spacing:1.5px">'+txt+'</div>'+
  '<div class="stat3" style="margin-top:16px;border-top-color:var(--line)">'+[['恋爱',st[0]],['学业',st[1]],['财运',st[2]]].map(x=>'<div><b style="font-family:var(--body);font-size:16px;letter-spacing:2px">'+'★'.repeat(x[1])+'<span style="color:#ddd">'+'★'.repeat(5-x[1])+'</span></b><span>'+x[0]+'</span></div>').join('')+'</div>'+
  '<div class="cap" style="margin-top:16px">幸运</div><div style="display:flex;justify-content:space-between;font-size:12px;letter-spacing:1.5px;margin-top:8px"><span>颜色 · '+lk[0]+'</span><span>物品 · '+lk[1]+'</span><span>地点 · '+lk[2]+'</span></div>'+
  '<div class="sec">'+capRow('今日一签',kj?'今天抽过了':'摇一摇签筒')+(kj?kujiHTML(kj)+(kj.g==='凶'&&!kj.tied?'<button class="obtn sm" data-act="tie" style="margin-top:10px">把签系在绳子上</button>':''):'<div class="kujibox" data-act="draw"><svg viewBox="0 0 60 90" style="width:60px;height:90px"><path d="M12 30h36l-4 56H16z" fill="#fff" stroke="#1d1d1d" stroke-width="1.4"/><path d="M24 30V8M30 30V4M36 30V10" stroke="#1d1d1d" stroke-width="1.4"/><text x="30" y="64" font-size="12" text-anchor="middle" fill="#1d1d1d">御神籤</text></svg><div class="sub">点签筒抽一支</div></div>')+'</div>'+
  '<div class="btnrow" style="margin-top:16px">'+aiBtnHTML('ai','让 TA 解读今天')+'</div><div id="aiout"></div><div class="sub" style="margin-top:16px;font-size:10px">由日期计算的趣味文字，仅供一笑。</div>');
 v.on('pick',()=>sheet({title:'我的星座',ok:null,html:'<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">'+SIGNS.map((s,i)=>'<button class="card" data-i="'+i+'" style="padding:12px 4px;text-align:center;'+(i===si?'border-color:#1d1d1d':'')+'"><div style="font-size:13px;letter-spacing:2px">'+s[0]+'</div><div class="num" style="font-size:11px;color:#999;margin-top:4px">'+s[1]+'</div></button>').join('')+'</div>',onMount(b,close){b.onclick=e=>{const x=e.target.closest('[data-i]');if(x){setSetting('sign',+x.dataset.i);close();v.refresh()}}}}));
 v.on('draw',el=>{el.classList.add('shake');setTimeout(()=>{const k=drawKuji();const a=DB.get('kuji',{});a[today()]=k;DB.set('kuji',a);Eco.once('omikuji',5,'抽了一支签');Eco.done('omikuji');Eco.log('stars','抽了一支签，是「'+k.g+'」');Eco.collect('fortune',k.g,'第'+cnNum(k.no)+'番 · '+k.poem+'\n'+k.items.map(x=>x[0]+'：'+x[1]).join('\n'),{});v.refresh()},900)});
 v.on('tie',()=>{const a=DB.get('kuji',{});a[today()].tied=true;DB.set('kuji',a);toast('坏运气系在绳子上了');v.refresh()});
 v.on('ai',async el=>{const t=await aiWrite(el,'你是一位温柔、有分寸的星象专栏作者，不迷信、不制造焦虑。','写今天（'+today()+'）给'+SIGNS[si][0]+'的一段每日星象，120字以内。',()=>txt+'（这是小手机自己写的）',300);$('#aiout',v.body).innerHTML='<div class="card" style="margin-top:12px;font-size:13px;line-height:2;white-space:pre-wrap">'+esc(t)+'</div>'});v.cta(null)}});

/* ================= 天色：自动的天空日记 + 静看 ================= */
const SKY_COL={湛蓝:'#8fb3d9',灰白:'#e4e4e1',铅灰:'#8d8f93',橘粉:'#f0b9a0',紫灰:'#b4a8c0',金黄:'#e8cf8a',墨蓝:'#3c4a63',雪白:'#f4f4f2'};
const SKY_SEE=['两道飞机云交叉在一起','一群鸟排成歪歪的人字飞过','云的边缘被夕阳镶了一圈金','一朵云很像一只趴着的猫','月亮提前出来了，淡淡的','电线上停着七只麻雀','远处的山顶有一点白','天空蓝得有点不真实','一片很薄的云慢慢散开','屋顶的雪在反光'];
function skyAuto(ds){const w=ds===today()?Weather.view():null;const r=rng('sky'+ds);const h=new Date().getHours();let desc,col,temp;
 if(w){desc=w.desc;temp=w.temp;col=/雪/.test(desc)?'雪白':/雨|雷/.test(desc)?'铅灰':/阴|雾/.test(desc)?'灰白':h>=16&&h<18?'橘粉':h>=18||h<6?'墨蓝':'湛蓝'}
 else{const si=seasonOf(jqAround(pd(ds).getTime()).cur.i);const pool=[['晴','湛蓝'],['多云','灰白'],['阴','铅灰'],['小雪','雪白'],['晴','金黄']];const p=pk(r,pool);desc=p[0];col=p[1];temp=[12,26,16,2][si]+Math.floor(r()*6-3)}
 const t=pk(r,['今天的天是','抬头看，天是','一整天，天都是'])+col+'色的。'+pk(r,SKY_SEE)+'。'+pk(r,['风有点凉。','空气很干净。','太阳落得很早。','适合发呆。']);return {desc,col,temp,t,real:!!w}}
app('sky',{t:'天色',e:'SKY',icon:'sky',render(v){const city=Weather.city();const w=Weather.view();const A=skyAuto(today());const extra=DB.get('skyLook',{});const d=new Date();const days=Array.from({length:7},(_,i)=>addDays(today(),-i));
 const grad=({湛蓝:'#c9dcef,#fafaf8',灰白:'#e8e8e5,#fafaf8',铅灰:'#b8b9bc,#ececea',橘粉:'#f3c9b6,#f6e7dc',紫灰:'#cfc6d8,#f1eef3',金黄:'#efe0b0,#faf6ea',墨蓝:'#55627a,#a9b0bf',雪白:'#f1f1ef,#ffffff'})[A.col];
 v.html('<div class="skyc" data-act="look" style="background:linear-gradient(180deg,'+grad+')"><div class="cap" style="color:'+(A.col==='墨蓝'?'#eee':'')+'">'+esc(city?city.name:'想象中的天气')+' · '+(d.getMonth()+1)+'.'+d.getDate()+'</div><div class="num" style="font-size:80px;line-height:1;margin-top:10px;color:'+(A.col==='墨蓝'?'#fff':'')+'">'+A.temp+'°</div><div style="font-size:13px;letter-spacing:3px;margin-top:6px;color:'+(A.col==='墨蓝'?'#fff':'')+'">'+A.desc+' · '+A.col+'</div><div class="sub" style="position:absolute;bottom:12px;right:14px;color:'+(A.col==='墨蓝'?'#ddd':'')+'">点一下，抬头看看 ›</div></div>'+
  (w&&w.days?'<div class="fc7" style="margin-top:14px">'+w.days.slice(0,7).map(x=>'<div><div class="num" style="font-size:11px;color:#999">'+(+x.date.slice(8))+'</div><svg class="l" viewBox="0 0 24 24" style="margin:6px auto">'+P[wxOf(x.code)[2]]+'</svg><div class="num" style="font-size:14px">'+x.hi+'°</div><div class="num" style="font-size:11px;color:#aaa">'+x.lo+'°</div></div>').join('')+'</div>':'<div class="sub" style="margin-top:10px">'+(city?'暂时连不上天气服务，先用想象中的天气。':'没设置城市时，天色是按季节想象出来的。可以在 设置 → 天气城市 换成真实的。')+'</div>')+
  '<div class="btnrow" style="margin-top:12px">'+ambBtn(/雨/.test(A.desc)?'rain':'night')+'</div>'+
  '<div class="sec">'+capRow('天空日记','自动写的')+'<div class="hr" style="margin-top:8px"></div>'+days.map(ds=>{const a=skyAuto(ds);const ex=extra[ds]||[];return '<div class="li" style="padding:11px 0"><span style="width:14px;height:14px;border-radius:50%;flex:none;margin-top:3px;border:1px solid #ccc;background:'+SKY_COL[a.col]+'"></span><div class="m"><div class="t" style="font-weight:400;font-size:12.5px;line-height:1.8">'+esc(a.t)+(ex.length?'<br>'+ex.map(esc).join('。')+'。':'')+'</div></div><span class="d">'+md(ds)+'</span></div>'}).join('')+'</div>');
 v.on('look',()=>{const ex=DB.get('skyLook',{});const a=ex[today()]=ex[today()]||[];if(a.length>=3)return toast('今天已经看了很久的天了');const s=pk(Math.random,SKY_SEE.filter(x=>!a.includes(x)));a.push(s);DB.set('skyLook',ex);toast('抬头 · '+s);Eco.once('sky',3,'抬头看了看天');Eco.log('sky','抬头看见'+s);v.refresh()});
 v.right('more',()=>menu('天色',[{l:'刷新天气',fn:()=>Weather.fetch(true).then(x=>{toast(x?'已更新':'连不上天气服务');v.refresh()})},{l:'更换城市',fn:()=>Weather.citySheet(()=>v.refresh())}]));
 v.cleanups.push(()=>Amb.stop());v.cta(null);if(city&&(!w||Date.now()-w.ts>30*6e4))Weather.fetch().then(x=>{if(x&&document.body.contains(v.el))v.refresh()})}});

/* ================= 时刻表：坐一趟电车 ================= */
const LINES=[
 {n:'海岸线',st:['月見台','潮音','白浜','灯台下','鸥町','岬','海角'],sc:['窗外忽然出现了海，灰蓝色的，一直铺到天边。','电车贴着海堤开，浪花几乎溅到窗上。','一座红色的小灯塔从窗外慢慢滑过去。','沙滩上有一个人在遛狗，狗追着浪跑。','渔船停在港里，船上挂着褪色的旗子。']},
 {n:'雪国线',st:['月見台','杉林','温泉口','长隧道','雪见','白川','终点 · 雪原'],sc:['穿过一条长长的隧道，出来的时候，窗外全白了。','杉树上积满了雪，像一排排撑着白伞的人。','远处有一缕白烟，大概是温泉。','雪地上有一串小小的动物脚印，通向林子里。','车窗起了雾，你用手指擦出一个圆。']},
 {n:'山间线',st:['月見台','坂下','竹林寺','栗田','山之上','茶屋','峠'],sc:['电车慢慢爬坡，能听见车轮吱吱地响。','竹林在窗外沙沙地摇。','山腰上有一座很旧的寺庙，钟声刚好传过来。','梯田上盖着一层薄霜。','一只鹰在山谷上空盘旋。']},
 {n:'河畔线',st:['月見台','桥本','柳町','旧邮局前','花火大会场','中洲','河口'],sc:['电车沿着河开，河面上浮着几只野鸭。','一座铁桥，车轮发出咣当咣当的声音。','岸边的柳树光秃秃的，枝条垂进水里。','有人在河边写生，画板被风吹得一晃一晃。','夕阳落在河面上，碎成一片金色。']},
 {n:'市电 · 三丁目线',st:['月見台','钟楼前','商店街','古川书店前','图书馆','动物园','终点 · 车库'],sc:['路面电车叮叮当当地穿过商店街。','红灯，电车停下来，等一群小学生过马路。','钟楼的钟刚好敲了一下。','书店门口的猫在晒太阳。','车厢里有人在剥橘子，整节车厢都是橘子味。']}];
const RIDE_EV=[['乘务员来查票，在你的票上剪了一个小小的星形口。',null],['卖便当的推车经过。',['买一盒栗子饭便当（◎6）',-6,'栗子饭很香，你吃得一粒不剩。']],['对面坐着一位织毛衣的阿姨，分了你一个橘子。',null],['一个小孩把脸贴在车窗上，一直在数电线杆。',null],['车厢广播放了一段很老的音乐。',null],['邻座的人睡着了，头一点一点的。',null],['窗外下起了小雪。',null],['列车员走过来说：“下一站，风景很好哦。”',null]];
function vDepart(){const now=new Date();const mins=now.getHours()*60+now.getMinutes();const out=[];LINES.forEach((L,i)=>{const off=7+i*4;let m=Math.ceil((mins-off)/20)*20+off;if(m<=mins)m+=20;out.push({L,i,m,t:p2(Math.floor(m/60)%24)+':'+p2(m%60)})});return out.sort((a,b)=>a.m-b.m)}
function parseTimes(s,base){const out=[];const re=/(\d{1,2})[:：.](\d{2})\s*([^\s\d,，、:：.]*)/g;let m;while((m=re.exec(s||''))){const h=+m[1],mi=+m[2];if(h>27||mi>59)continue;const suf=m[3]||'';const k=/^快/.test(suf)?'快车':/^特/.test(suf)?'特快':/^慢/.test(suf)?'慢车':/^末/.test(suf)?'末班':(suf||base||'普通');out.push({t:p2(h)+':'+p2(mi),k})}return out.sort((a,b)=>a.t.localeCompare(b.t)).filter((x,i,a)=>!i||a[i-1].t!==x.t)}
const timesText=ts=>(ts||[]).map(x=>x.t+(x.k==='快车'?'快':x.k==='特快'?'特':x.k==='末班'?'末':'')).join(' ');
function trainNext(){const T=DB.get('train',{stations:[]});const st=T.stations.find(s=>s.id===T.active)||T.stations[0];if(!st)return {st:null,list:[]};const di=T.dir||0;const d=st.dirs[di]||st.dirs[0];const now=new Date();const cur=p2(now.getHours())+':'+p2(now.getMinutes());return {st,dir:d,di,dirName:d.name,list:(d.times||[]).filter(x=>x.t>cur||(x.t===cur&&now.getSeconds()<30))}}
function trainLeft(x,short){const now=new Date();const [h,m]=x.t.split(':').map(Number);let t=new Date(now.getFullYear(),now.getMonth(),now.getDate(),h,m);if(t<now-6e4)t=new Date(t.getTime()+864e5);const s=Math.max(0,Math.round((t-now)/1000));if(s<60)return '马上到站';const mm=Math.floor(s/60);if(short)return (mm>=60?Math.floor(mm/60)+'时'+(mm%60)+'分':mm+'分钟')+'后';return '还有'+(mm>=60?Math.floor(mm/60)+'小时':'')+(mm%60)+'分钟'}
function stationSheet(st,after){const isNew=!st;st=st||{id:uid(),name:'',dirs:[{name:'上行',plat:'',times:[]},{name:'下行',plat:'',times:[]}]};
 formSheet({title:isNew?'我真实的车站（可选）':'编辑车站',top:'<div class="sub" style="padding:6px 0">把站牌上的时刻抄进来，用空格隔开，桌面会倒数真实的下一班。快车加「快」，例：<span class="num">07:12 07:24快</span></div>',fields:[{k:'name',l:'车站名',req:1,ph:'最近的车站'},{k:'d0',l:'方向一 名称',ph:'上行'},{k:'t0',l:'方向一 时刻',t:'textarea',rows:3},{k:'d1',l:'方向二 名称',ph:'下行'},{k:'t1',l:'方向二 时刻',t:'textarea',rows:3}],
  data:{name:st.name,d0:st.dirs[0].name,t0:timesText(st.dirs[0].times),d1:st.dirs[1].name,t1:timesText(st.dirs[1].times)},
  onSave:x=>{st.name=x.name;st.dirs=[{name:x.d0||'上行',plat:'',times:parseTimes(x.t0,'普通')},{name:x.d1||'下行',plat:'',times:parseTimes(x.t1,'普通')}];const T=DB.get('train',{stations:[]});const i=T.stations.findIndex(s=>s.id===st.id);if(i>=0)T.stations[i]=st;else T.stations.push(st);T.active=st.id;DB.set('train',T);after()},
  onDelete:isNew?null:()=>{const T=DB.get('train',{stations:[]});T.stations=T.stations.filter(s=>s.id!==st.id);T.active=T.stations[0]&&T.stations[0].id;DB.set('train',T);after()}})}
const ridePage={t:'车厢',e:'ON BOARD',render(v,P){const L=LINES[P.li];if(!P.r){const r=rng(uid());P.r={at:0,dest:2+Math.floor(r()*(L.st.length-2)),log:[],ev:{},done:false,t0:Date.now()}}const R=P.r;v.title(L.n,'ON BOARD');
 const stName=L.st[R.at];const nxt=L.st[R.at+1];
 v.html('<div class="trwin'+(R.done?' stop':'')+'"><svg viewBox="0 0 600 120" preserveAspectRatio="none"><g class="hills"><path d="M0 90 Q60 50 120 80 T240 70 T360 85 T480 60 T600 80 T720 70 T840 85 T960 60 T1080 80 T1200 90 V120 H0Z" fill="#ecebe8" stroke="#1d1d1d" stroke-width="1"/></g><g class="poles">'+Array.from({length:12},(_,i)=>'<path d="M'+(i*100)+' 120V30M'+(i*100-8)+' 36h16" stroke="#1d1d1d" stroke-width="1.2"/>').join('')+'</g><path d="M0 32 Q50 40 100 32 T200 32 T300 32 T400 32 T500 32 T600 32" fill="none" stroke="#1d1d1d" stroke-width=".6"/></svg></div>'+
  '<div class="stboard"><div class="cap">'+(R.done?'下车了':R.at===0?'始发':'现在停靠')+'</div><div class="dsu" style="font-size:30px;letter-spacing:6px;margin-top:4px">'+esc(stName)+'</div><div class="sub">'+(R.done?'':nxt?'下一站 · '+esc(nxt):'终点站')+'</div></div>'+
  R.log.map(x=>'<div style="font-size:13px;line-height:2;letter-spacing:1px;padding:8px 0;border-bottom:1px solid #eeeeec">'+esc(x)+'</div>').join('')+
  (R.evq?'<div class="card" style="margin-top:12px;border-color:#1d1d1d"><div style="font-size:13.5px;line-height:2">'+esc(R.evq[0])+'</div><div class="btnrow" style="margin-top:10px"><button class="obtn sm" data-act="evy">'+esc(R.evq[1][0])+'</button><button class="obtn sm" data-act="evn">不用了</button></div></div>':'')+
  (R.done?'<div style="display:flex;justify-content:center;margin-top:18px">'+stampSVG(stName,R.seed,130)+'</div><div class="sub" style="text-align:center;margin-top:8px">盖到了「'+esc(stName)+'」站的印章。</div>':''));
 const arrive=()=>{if(R.done||R.evq)return;R.at++;const r=Math.random;R.used=R.used||[];let pool=L.sc.filter((x,i)=>!R.used.includes(i));if(!pool.length){R.used=[];pool=L.sc}const scn=pk(r,pool);R.used.push(L.sc.indexOf(scn));R.log.push(L.st[R.at]+'。'+scn);if(r()<.5){const e=pk(r,RIDE_EV);if(e[1])R.evq=e;else R.log.push(e[0])}if(R.at>=R.dest||R.at>=L.st.length-1)getOff();v.refresh();v.body.scrollTop=1e5};
 const getOff=()=>{if(R.done)return;if(R.evq){R.log.push(R.evq[0]);R.evq=null}R.done=true;R.seed=uid();const sn=L.st[R.at];R.log.push('你在「'+sn+'」下了车。'+pk(Math.random,['站台上只有风。','站前有一家亮着灯的小店。','一只猫坐在长椅上，像在等车。','空气里有海的味道。','雪地上只有你的脚印。']));const st=list('stamps');if(!Eco.col('stamp').some(x=>x.name===sn))Eco.collect('stamp',sn,L.n+' · '+sn+'站的印章。\n'+R.log.slice(-2).join(''),{seed:R.seed,src:L.n});upsert('stamps',{id:uid(),name:sn,line:L.n,date:today()});Eco.once('train',8,'坐电车到了'+sn);Eco.done('train');Eco.log('train','坐'+L.n+'到了「'+sn+'」站')};
 v.on('evy',()=>{const e=R.evq;if(e[1][1]<0&&!Eco.spend(-e[1][1],'车上的便当'))return;R.log.push(e[1][2]);R.evq=null;v.refresh()});v.on('evn',()=>{R.log.push(R.evq[0]);R.evq=null;v.refresh()});
 if(!R.done)v.every(arrive,3200);
 v.cta(R.done?'回站台':(R.at>0?'在这站下车':'列车出发中…'),()=>{if(R.done)return v.back();if(R.at>0){getOff();v.refresh()}},R.at>0||R.done?'':'ghost')}};
app('train',{t:'时刻表',e:'TIMETABLE',icon:'train',render(v){const dep=vDepart();const stamps=Eco.col('stamp');const tn=trainNext();const rides=list('stamps');
 v.html('<div class="caprow"><span class="cap">月見台站 · 发车</span><span class="cap">'+hm(new Date())+'</span></div><div class="num" style="font-size:80px;line-height:1;margin-top:8px">'+dep[0].t+'</div><div style="font-size:11px;color:#777;letter-spacing:2px;margin-top:8px">'+dep[0].L.n+' · <b class="tl" style="font-weight:500;color:#1d1d1d">'+trainLeft(dep[0])+'</b> · 不用等，点车次就能上车</div>'+
  '<div class="hr t" style="margin-top:16px"></div>'+dep.map(d=>'<div class="li" data-act="board" data-i="'+d.i+'" style="align-items:center"><span class="num" style="font-size:22px;width:64px">'+d.t+'</span><div class="m"><div class="t">'+d.L.n+'</div><div class="s ell">'+d.L.st.slice(1,4).join(' · ')+' …</div></div><span class="pill">上车</span></div>').join('')+
  '<div class="sec">'+capRow('车站印章',stamps.length+' / '+LINES.reduce((a,l)=>a+l.st.length-1,0))+'<div class="stamps" style="margin-top:10px">'+(stamps.length?stamps.map(s=>'<span>'+stampSVG(s.name,s.seed,70)+'</span>').join(''):'<div class="sub">坐一趟车，下车的那一站会给你盖一个印章。</div>')+'</div></div>'+
  '<div class="sec">'+capRow('我真实的车站','可选')+(tn.st?'<div class="li" data-act="real"><div class="m"><div class="t">'+esc(tn.st.name)+' · '+esc(tn.dirName)+'</div><div class="s">'+(tn.list[0]?'下一班 '+tn.list[0].t+' · '+trainLeft(tn.list[0]):'今天没有车了')+'</div></div></div>':'<div class="sub" style="margin-top:8px">想让桌面倒数真实的车？<u data-act="real">抄一份时刻表</u>。</div>')+'</div>');
 v.on('board',(el,d)=>push(ridePage,{li:+d.i}));v.on('real',()=>stationSheet(tn.st,()=>v.refresh()));
 v.every(()=>{const e=$('.tl',v.body);if(e)e.textContent=trainLeft(vDepart()[0])},5000);v.cta(null)}});

/* ================= 澡堂 ================= */
const SENTO={n:['松之汤','月之汤','梅之汤','福寿汤','鹤之汤','小町汤','大黑汤','朝日汤','雪见汤','稻荷汤'],mural:['富士山','海上的白帆船','雪中的松林','一座红色的鸟居','一条很大的锦鲤','夕阳下的海','满月和芒草'],
 owner:['番台的婆婆一边收钱一边看电视里的相扑。','番台的爷爷在打瞌睡，你轻轻把钱放在台上。','番台上坐着一位年轻人，说这是他外婆的店。','番台的阿姨问你：“第一次来吗？毛巾要不要？”'],
 bath:[['热汤','很烫的那一池，常客们面不改色。'],['温汤','温温的，可以泡很久。'],['药草汤','今天放的是柚子皮，整个浴室都是香的。'],['电气浴','有一点点麻，像被小鱼啄。'],['露天风吕','头是冷的，身体是热的，雪落在水面上就化了。']],
 soak:['热气一层一层往上飘，天花板上凝着水珠。','隔壁有人在哼一首很老的歌。','墙上的画里，帆船好像动了一下。','水声，木桶碰在一起的声音。','你闭上眼睛，听见自己的心跳慢了下来。','一滴水从天花板落下来，刚好落在肩上。'],
 milk:[['咖啡牛奶','甜甜的，带一点苦。一口气喝完，打了个小小的嗝。'],['水果牛奶','有香蕉和桃子的味道，是小时候的味道。'],['原味牛奶','冰冰凉凉的，叉着腰喝才是正确的姿势。'],['草莓牛奶','粉红色的，瓶盖上画着一颗草莓。']]};
function sentoOf(ds){const r=rng('sento'+ds);return {n:pk(r,SENTO.n),mural:pk(r,SENTO.mural),owner:pk(r,SENTO.owner),baths:pkN(r,SENTO.bath,3),price:'¥520'}}
app('sento',{t:'澡堂',e:'SENTO',icon:'sento',render(v,P){const S=sentoOf(today());const all=list('sento');const td=all.find(x=>x.date===today());P.st=P.st||(td?'done':'pick');
 const mc={};all.forEach(x=>mc[x.milk]=(mc[x.milk]||0)+1);const fav=Object.keys(mc).sort((a,b)=>mc[b]-mc[a])[0];
 let body='';
 if(P.st==='pick')body='<div class="sec">'+capRow('选一个池子','')+S.baths.map((b,i)=>'<div class="li" data-act="bath" data-i="'+i+'" style="align-items:center"><div class="m"><div class="t">'+b[0]+'</div><div class="s">'+b[1]+'</div></div><span class="pill">泡这个</span></div>').join('')+'</div>';
 else if(P.st==='temp')body='<div class="sec">'+capRow(P.bath+' · 水温','选一个')+'<div class="btnrow" style="margin-top:10px">'+[['39','温温的'],['41','刚刚好'],['43','老爷爷专用']].map(x=>'<button class="obtn" data-act="temp" data-t="'+x[0]+'"><span class="num" style="font-size:18px">'+x[0]+'°</span> '+x[1]+'</button>').join('')+'</div></div>';
 else if(P.st==='soak')body='<div class="soak"><div class="ring"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="52" fill="none" stroke="#e6e6e4" stroke-width="3"/><circle class="rp" cx="60" cy="60" r="52" fill="none" stroke="#1d1d1d" stroke-width="3" stroke-dasharray="327" stroke-dashoffset="327" transform="rotate(-90 60 60)"/></svg><div class="num" style="font-size:30px">'+P.temp+'°</div></div><div class="soakt" style="font-size:13px;line-height:2;letter-spacing:1px;text-align:center;min-height:52px;margin-top:12px">'+pk(Math.random,SENTO.soak)+'</div></div>';
 else if(P.st==='milk')body='<div class="sec">'+capRow('泡好了！喝一瓶？','')+'<div class="snk" style="margin-top:10px;grid-template-columns:1fr 1fr">'+SENTO.milk.map((m,i)=>'<button data-act="milk" data-i="'+i+'"><div class="ph">'+itSVG('can',28)+'</div><span>'+m[0]+'</span></button>').join('')+'</div></div>';
 else{const x=td||all[0];body='<div class="card" style="margin-top:16px;border-color:#1d1d1d"><div class="cap">今天 · '+esc(x.name)+'</div><div style="font-size:13.5px;line-height:2.1;letter-spacing:1px;margin-top:8px">泡了'+x.bath+'，'+x.temp+'°。'+esc(x.story)+'</div></div>'}
 v.html('<div style="display:flex;justify-content:space-between;align-items:flex-start"><div><div class="cap">今天的澡堂</div><div class="dsp" style="font-size:44px;letter-spacing:6px;margin-top:6px">'+S.n+'</div><div class="sub">墙上的画是'+S.mural+'。'+S.owner+'</div></div><div class="noren"><span class="dsp">湯</span></div></div>'+
  '<div class="btnrow" style="margin-top:12px">'+ambBtn('steam')+'</div>'+body+
  '<div class="stat3" style="margin-top:22px">'+[['去过',all.length],['澡堂卡',Eco.col('sento').length],['最爱',fav?fav.slice(0,2):'—']].map(x=>'<div><b>'+x[1]+'</b><span>'+x[0]+'</span></div>').join('')+'</div>'+
  (all.length?'<div class="sec">'+all.slice(0,8).map(x=>'<div class="row" style="font-size:12px"><span>'+esc(x.name)+' · '+x.bath+' '+x.temp+'° · '+x.milk+'</span><span class="num">'+md(x.date)+'</span></div>').join('')+'</div>':''));
 v.on('bath',(el,d)=>{P.bath=S.baths[+d.i][0];P.st='temp';v.refresh()});
 v.on('temp',(el,d)=>{P.temp=d.t;P.st='soak';if(Amb.on!=='steam')Amb.start('steam');v.refresh();let k=0;const n=12;const tm=v.every(()=>{k++;const rp=$('.rp',v.body);if(rp)rp.style.strokeDashoffset=String(327*(1-k/n));if(k%3===0){const t=$('.soakt',v.body);if(t)t.textContent=pk(Math.random,SENTO.soak)}if(k>=n){clearInterval(tm);P.st='milk';v.refresh()}},700)});
 v.on('milk',(el,d)=>{const m=SENTO.milk[+d.i];const story=m[1];upsert('sento',{id:uid(),date:today(),name:S.n,bath:P.bath,temp:P.temp,milk:m[0],story});if(!Eco.col('sento').some(x=>x.name===S.n))Eco.collect('sento',S.n,S.n+'的澡堂卡。墙上的画是'+S.mural+'。\n那天泡了'+P.bath+'，喝了'+m[0]+'。',{src:'澡堂'});Eco.once('sento',8,'去'+S.n+'泡了澡');Eco.done('sento');Eco.log('sento','去「'+S.n+'」泡了'+P.bath+'，喝了一瓶'+m[0]);P.st='done';v.refresh()});
 v.cleanups.push(()=>Amb.stop());v.cta(P.st==='done'?'再泡一次':null,()=>{P.st='pick';v.refresh()})}});

/* ================= 菜单：今晚吃什么 ================= */
const RECIPES=[
 {n:'关东煮',s:[3,2],ing:['萝卜','鸡蛋','竹轮','魔芋','昆布'],st:['萝卜切厚片，削圆边角','昆布泡水，煮成高汤','鸡蛋煮好剥壳','所有食材放进锅里','小火慢慢炖一个小时'],note:'萝卜吸饱了汤，是全锅最好吃的。'},
 {n:'白菜猪肉千层锅',s:[3],ing:['白菜','猪五花','姜','高汤'],st:['白菜和猪肉一层一层叠起来','切成和锅一样高的段','竖着塞满整个锅','倒入高汤，放几片姜','盖上盖子煮到白菜变软'],note:'切面像一朵花。'},
 {n:'亲子丼',s:[0,1,2,3],ing:['鸡腿肉','鸡蛋','洋葱','米饭'],st:['鸡肉切小块，洋葱切丝','酱油、味醂和水煮开','放入鸡肉和洋葱煮熟','淋上打散的蛋液','半熟时盖在米饭上'],note:'蛋要半熟才好吃。'},
 {n:'味噌汤',side:1,s:[0,1,2,3],ing:['豆腐','裙带菜','味噌','葱'],st:['烧一锅水，放入昆布','豆腐切小块放进去','关火，化开味噌','撒上葱花'],note:'味噌不能煮滚。'},
 {n:'土锅乌冬',s:[3],ing:['乌冬面','鸡蛋','香菇','葱','炸天妇罗'],st:['土锅里煮开高汤','放入乌冬面和香菇','打一个鸡蛋在中间','盖上盖子焖一分钟','放上天妇罗，端上桌'],note:'直接端着土锅吃，最暖。'},
 {n:'奶油炖菜',s:[2,3],ing:['土豆','胡萝卜','鸡肉','牛奶','洋葱'],st:['蔬菜和鸡肉切块','用黄油炒香洋葱','加入其他材料和水炖煮','倒入牛奶和面粉糊','搅到浓稠就好了'],note:'配一片烤面包。'},
 {n:'红豆年糕汤',side:1,s:[3],ing:['红豆','年糕','冰糖'],st:['红豆提前泡一晚','小火煮到开花','加冰糖调味','年糕烤到鼓起来','放进红豆汤里'],note:'年糕烤出一点焦才香。'},
 {n:'咖喱饭',s:[0,1,2,3],ing:['咖喱块','土豆','胡萝卜','洋葱','牛肉','米饭'],st:['洋葱炒到焦糖色','加入肉和蔬菜翻炒','加水炖到土豆变软','关火放入咖喱块','搅匀，浇在饭上'],note:'第二天的咖喱更好吃。'},
 {n:'萝卜排骨汤',s:[2,3],ing:['排骨','白萝卜','姜','葱'],st:['排骨焯水','和姜一起炖四十分钟','萝卜切块放进去','再炖二十分钟','加盐，撒葱花'],note:'萝卜炖到透明就好了。'},
 {n:'番茄鸡蛋面',s:[0,1,2,3],ing:['番茄','鸡蛋','面条','葱'],st:['番茄切块，鸡蛋打散','先炒鸡蛋盛出','番茄炒出汁','加水煮开，下面条','放回鸡蛋，撒葱花'],note:'番茄要炒到出沙。'},
 {n:'烤红薯',side:1,s:[2,3],ing:['红薯'],st:['挑一个细长的红薯','洗干净，不用削皮','包上锡纸','烤箱烤一个小时','掰开，冒热气'],note:'流蜜的那种最好。'},
 {n:'玉子烧',side:1,s:[0,1,2,3],ing:['鸡蛋','砂糖','酱油'],st:['鸡蛋加糖和一点酱油打散','方锅刷油，倒一层蛋液','半熟时卷起来','再倒一层，再卷','切成厚片'],note:'卷不好也没关系，好吃就行。'},
 {n:'茶泡饭',side:1,s:[0,1,2,3],ing:['米饭','梅干','海苔','热茶'],st:['盛一碗米饭','放上梅干和海苔','浇上热乎乎的茶'],note:'最适合晚了的晚饭。'},
 {n:'寿喜烧',s:[3],ing:['牛肉片','豆腐','大葱','香菇','鸡蛋'],st:['锅里抹一块牛油','先煎大葱','放牛肉，淋上酱汁','加豆腐和香菇煮','蘸生鸡蛋吃'],note:'一家人围着锅吃。'},
 {n:'南瓜煮物',s:[2,3],ing:['南瓜','酱油','味醂'],st:['南瓜切块，削掉一点皮','皮朝下放进锅里','加水、酱油和味醂','盖上小盖子焖煮','煮到筷子能戳透'],note:'冬至吃南瓜，据说不会感冒。'}];
function menuOf(ds){const si=seasonOf(jqAround(pd(ds).getTime()+12*3600e3).cur.i);const r=rng('menu'+ds);const pool=RECIPES.filter(x=>x.s.includes(si));const main=pk(r,pool.filter(x=>!x.side));const side=pk(r,pool.filter(x=>x!==main&&x.n!=='味噌汤'));return [main,RECIPES.find(x=>x.n==='味噌汤'),side]}
const cookPage={t:'做饭',e:'COOKING',render(v,P){const R=RECIPES.find(x=>x.n===P.n);P.i=P.i||0;const n=R.st.length;
 if(P.i<n)v.html('<div class="caprow"><span class="cap">'+esc(R.n)+'</span><span class="cap">'+(P.i+1)+' / '+n+'</span></div><div class="sq27" style="margin-top:8px">'+R.st.map((_,i)=>'<i class="'+(i<=P.i?'on':'')+'"></i>').join('')+'</div><div class="pot"><svg viewBox="0 0 160 120" style="width:180px"><path d="M20 60h120v20a40 30 0 0 1-120 0z" fill="#fff" stroke="#1d1d1d" stroke-width="1.6"/><path d="M10 60h140M70 50h20" stroke="#1d1d1d" stroke-width="1.6"/><g class="stm"><path d="M60 40c-6-8 6-12 0-22M80 40c-6-8 6-12 0-22M100 40c-6-8 6-12 0-22" fill="none" stroke="#999" stroke-width="1.2"/></g></svg></div><div class="dsu" style="font-size:22px;letter-spacing:3px;text-align:center;line-height:1.6">'+esc(R.st[P.i])+'</div><div class="sub" style="text-align:center;margin-top:10px">点下面「好了」进入下一步</div>');
 else v.html('<div class="dsp" style="font-size:44px;text-align:center;letter-spacing:6px;margin-top:20px">做好了</div><div class="sub" style="text-align:center;margin-top:8px">'+esc(R.n)+' · '+esc(R.note)+'</div><div class="cap" style="text-align:center;margin-top:24px">打个分</div><div class="stars" style="justify-content:center;margin-top:10px;font-size:30px">'+[1,2,3,4,5].map(i=>'<b data-act="rate" data-v="'+i+'" class="'+(i<=(P.rate||0)?'on':'')+'">★</b>').join('')+'</div>');
 v.on('rate',(el,d)=>{P.rate=+d.v;upsert('cooked',{id:uid(),date:today(),n:R.n,rate:P.rate});Eco.once('cook',8,'做了'+R.n);Eco.done('cook');Eco.log('menu','做了'+R.n+'，给自己打了'+P.rate+'颗星');if(!Eco.col('recipe').some(x=>x.name===R.n))Eco.collect('recipe',R.n,'材料：'+R.ing.join('、')+'\n'+R.st.map((s,i)=>(i+1)+'. '+s).join('\n')+'\n'+R.note,{});setTimeout(()=>v.back(),900);v.refresh()});
 v.cta(P.i<n?'好了':'',P.i<n?()=>{P.i++;v.refresh()}:null);if(P.i>=n)v.cta(null)}};
app('menu',{t:'菜单',e:'MENU',icon:'menu',render(v,P){const M=menuOf(today());const ck=list('cooked');const sh=DB.get('shopDone',{});const k=today();const ings=Array.from(new Set(M.flatMap(x=>x.ing)));const done=sh[k]||[];
 v.html('<div class="caprow"><span class="cap">今晚的菜单</span><span class="cap">'+md(today())+' · 周'+WD[new Date().getDay()]+'</span></div><div class="menucard">'+M.map((x,i)=>'<div data-act="cook" data-n="'+esc(x.n)+'"><div class="cap">'+['主菜','汤','小菜'][i]+'</div><div class="dsu" style="font-size:'+(i?18:26)+'px;letter-spacing:3px;margin-top:4px">'+esc(x.n)+'</div><div class="sub">'+esc(x.note)+'</div></div>').join('')+'</div>'+
  '<div class="sec">'+capRow('买菜清单','自动写好的 · 点一下划掉')+'<div class="tags" style="margin-top:10px">'+ings.map(t=>'<span class="tag'+(done.includes(t)?'':' on')+'" data-act="buy" data-t="'+esc(t)+'" style="'+(done.includes(t)?'text-decoration:line-through':'')+'">'+esc(t)+'</span>').join('')+'</div></div>'+
  '<div class="sec">'+capRow('这一周','')+'<div class="hr" style="margin-top:8px"></div>'+Array.from({length:7},(_,i)=>{const ds=addDays(today(),i);const m=menuOf(ds);return '<div class="row" style="font-size:12px"><span>'+(i?'周'+WD[pd(ds).getDay()]:'今天')+' · '+m[0].n+' / '+m[2].n+'</span><span class="num">'+md(ds)+'</span></div>'}).join('')+'</div>'+
  (ck.length?'<div class="sec">'+capRow('做过的',ck.length+' 次')+ck.slice(0,6).map(x=>'<div class="row" style="font-size:12px"><span>'+esc(x.n)+' '+'★'.repeat(x.rate)+'</span><span class="num">'+md(x.date)+'</span></div>').join('')+'</div>':''));
 v.on('buy',(el,d)=>{const s=DB.get('shopDone',{});const a=s[k]=s[k]||[];const i=a.indexOf(d.t);if(i>=0)a.splice(i,1);else a.push(d.t);DB.set('shopDone',{[k]:a});v.refresh()});
 v.on('cook',(el,d)=>push(cookPage,{n:d.n}));v.cta('做饭 · '+M[0].n,()=>push(cookPage,{n:M[0].n}))}});

/* ================= 唱片：唱片店扭蛋 + 程序生成的音乐 ================= */
const REC={artist:['雪见町管乐队','小夜曲研究会','栗色收音机','Paper Lantern Trio','月见台广播室','北窗弦乐社','Hoshino Kozue','灯塔守夜人','The Slow Trams','冬眠俱乐部','三丁目口琴队','Akari & the Kettles'],
 t1:['冬日','午后','雪夜','月光','旧城','海边','末班车','暖炉','窗边','星期日','柚子','银色'],t2:['小夜曲','散步','邮差','回旋曲','明信片','车站','咖啡','摇篮曲','灯火','圆舞曲','备忘录','慢板'],
 tr:['开场','雪落下来','你的围巾','慢车','路灯','回家的路','热可可','空房间','冬眠','晚安，月亮','旧照片','钟声','窗上的霜','余温'],genre:['钢琴小品','八音盒','城市民谣','冬日爵士','环境音乐','室内乐'],col:['w','d','g']};
function makeRecord(seed){const r=rng('rec'+seed);const tr=pkN(r,REC.tr,4);return {id:uid(),seed:String(seed),title:pk(r,REC.t1)+'的'+pk(r,REC.t2),artist:pk(r,REC.artist),year:1958+Math.floor(r()*30),genre:pk(r,REC.genre),color:pk(r,REC.col),tracks:tr,got:today()}}
const recLbl=r=>'<div class="lbl">'+esc(r.title.slice(0,6))+'</div>';
let recNow={id:null,ti:0,t0:0};
app('records',{t:'唱片',e:'RECORDS',icon:'records',render(v,P){let rs=list('records').filter(x=>x.seed||x.own);if(!rs.length){upsert('records',makeRecord('welcome'));rs=list('records')}
 const cur=rs.find(x=>x.id===(P.id||recNow.id))||rs[0];P.id=cur.id;const playing=recNow.id===cur.id&&(Music.seed!=null||(recA&&!recA.paused));
 v.html('<div style="position:relative;height:200px"><div style="width:150px"><div class="cap">'+(playing?'NOW PLAYING':'ON THE TURNTABLE')+'</div><div class="dsu" style="font-size:22px;letter-spacing:2px;margin-top:8px;line-height:1.3">'+esc(cur.title)+'</div><div class="sub" style="margin-top:6px">'+esc(cur.artist)+(cur.year?' · '+cur.year:'')+'<br>'+esc(cur.genre||'')+'</div>'+(playing&&!cur.own?'<div class="num rtk" style="font-size:13px;margin-top:10px">A'+(recNow.ti+1)+' · '+esc(cur.tracks[recNow.ti])+'</div>':'')+'</div><div class="vinyl'+(playing?' play':'')+'" data-act="pp">'+recLbl(cur)+'</div></div>'+
  '<div class="ctrl"><button data-act="prev">'+ico('prev')+'</button><button data-act="pp">'+ico(playing?'pause':'play')+'</button><button data-act="next">'+ico('next')+'</button></div>'+
  (cur.own?'':'<div class="hr t"></div>'+cur.tracks.map((t,i)=>'<div class="li" data-act="tk" data-i="'+i+'" style="padding:10px 0"><span class="num" style="width:26px;color:#999">'+(i<2?'A':'B')+(i%2+1)+'</span><div class="m"><div class="t" style="font-weight:'+(playing&&recNow.ti===i?600:400)+'">'+esc(t)+'</div></div></div>').join(''))+
  '<div class="sec">'+capRow('我的唱片架',rs.length+' 张')+'<div class="crates">'+rs.map(r=>'<button data-act="sel" data-id="'+r.id+'" class="sleeve '+(r.color||'w')+(r.id===cur.id?' on':'')+'"><span>'+esc(r.title)+'</span><em>'+esc(r.artist)+'</em></button>').join('')+'</div></div>'+
  '<div class="sec"><div class="card" style="display:flex;justify-content:space-between;align-items:center"><div><div class="cap">唱片店 · 扭蛋机</div><div style="font-size:13px;letter-spacing:1.5px;margin-top:6px">投 ◎20，随机掉出一张唱片</div></div><button class="obtn sm fill" data-act="gacha">扭一下</button></div><div class="btnrow" style="margin-top:10px">'+coinChip()+'<button class="obtn sm" data-act="imp">导入自己的音乐（可选）</button></div></div>');
 const play=(ti)=>{stopRec();recNow={id:cur.id,ti,t0:Date.now()};if(cur.own){Blob$.get(cur.blob).then(b=>{if(!b)return toast('找不到这段音频');recA=new Audio(URL.createObjectURL(b));recA.play().catch(()=>{});recA.onended=()=>{recNow.id=null;if(document.body.contains(v.el))v.refresh()};v.refresh()});return}Music.play(cur.seed+'|'+ti);Eco.once('record',4,'听了一张唱片');Eco.done('record');Eco.log('records','听了'+cur.artist+'的《'+cur.title+'》');v.refresh()};
 v.on('pp',()=>{if(playing){stopRec();recNow.id=null;v.refresh()}else play(recNow.id===cur.id?recNow.ti:0)});
 v.on('tk',(el,d)=>play(+d.i));v.on('next',()=>play(((recNow.id===cur.id?recNow.ti:-1)+1)%4));v.on('prev',()=>play(Math.max(0,(recNow.id===cur.id?recNow.ti:1)-1)));
 v.on('sel',(el,d)=>{P.id=d.id;v.refresh()});
 v.on('gacha',async()=>{if(!Eco.spend(20,'唱片扭蛋'))return;const r=makeRecord(uid());upsert('records',r);P.id=r.id;Eco.log('records','扭到了一张《'+r.title+'》');sheet({title:'掉出来一张！',ok:null,cancel:'放上唱机',html:'<div style="display:flex;justify-content:center;padding:10px 0"><div class="sleeve big '+r.color+'"><span>'+esc(r.title)+'</span><em>'+esc(r.artist)+'</em></div></div><div class="sub" style="text-align:center">'+r.year+' · '+esc(r.genre)+'<br>'+r.tracks.map(esc).join(' / ')+'</div>',onClose:()=>v.refresh()})});
 v.on('imp',async()=>{const f=(await pickFile('audio/*'))[0];if(!f)return;const id='aud_'+uid();await Blob$.put(id,f);upsert('records',{id:uid(),own:1,blob:id,title:f.name.replace(/\.[^.]+$/,'').slice(0,20),artist:'我导入的',genre:'',color:'g',tracks:['']});toast('导入好了');v.refresh()});
 if(playing&&!cur.own)v.every(()=>{if(Date.now()-recNow.t0>95000){play((recNow.ti+1)%4)}},3000);
 v.cta(null)}});
let recA=null;function stopRec(){Music.stop();if(recA){recA.pause();recA=null}}

/* ================= 老影院：每周的旧电影 ================= */
const FILM={hero:['一个邮差','一位退休的钟表匠','一对吵架的姐妹','一个总迟到的高中生','一位哑剧演员','一个守夜的灯塔员','一只走丢的狗和它的主人','一位在车站卖便当的老太太','一个想当作家的年轻人','一个只在冬天出现的魔术师'],
 place:['雪国的小镇','海边的旅馆','一座快要拆掉的电影院','末班电车上','旧书店的二楼','山里的温泉旅馆','港口的灯塔','下雪的游乐园'],
 want:['想把一封二十年前的信送到','想找回一首忘记的歌','想在除夕前见到一个人','想修好一只停了的钟','想看一次真正的极光','想把店撑过这个冬天'],
 turn:['却在暴风雪里迷了路','却发现收信人早已搬走','却遇见了一个奇怪的旅伴','却弄丢了唯一的车票','却意外得知了一个秘密','却只剩下最后一个晚上'],
 end:['最后，雪停了。','最后他们在站台上相视一笑。','最后那只钟在午夜敲响了。','片尾，镜头一直停在空空的长椅上。','最后一封信，被风吹向了海。','字幕升起时，放映厅里很安静。'],
 tw:['雪','信','钟','灯','月','港','夜','车','梦','冬'],tw2:['之歌','的人','往事','物语','一夜','备忘录','之旅','与少女','的约定','最后的放映'],
 dir:['小津川 晴','木下 遥','清水 一郎','田村 冬子','森 慎吾','白石 澄'],
 genre:['文艺片','喜剧','悬疑','公路片','爱情片','默片']};
function weekKey(){const d=new Date();const k=(d.getDay()+6)%7;d.setDate(d.getDate()-k);return ymd(d)}
function filmsOf(wk){const r=rng('cine'+wk);return Array.from({length:4},(_,i)=>{const t=pk(r,FILM.tw)+pk(r,FILM.tw2);const hero=pk(r,FILM.hero),place=pk(r,FILM.place),want=pk(r,FILM.want),turn=pk(r,FILM.turn),end=pk(r,FILM.end);
 return {id:wk+'-'+i,t,year:1932+Math.floor(r()*32),bw:r()<.6,mins:78+Math.floor(r()*50),dir:pk(r,FILM.dir),genre:pk(r,FILM.genre),hero,place,want,turn,end,seed:hash(t+wk),syn:'在'+place+'，'+hero+want+'，'+turn+'。',times:pkN(r,['10:30','13:00','15:40','18:20','21:00'],3).sort()}})}
function posterSVG(f,w){const r=rng('po'+f.seed);const k=Math.floor(r()*4);let g='';const ink=f.bw?'#1d1d1d':pk(r,['#7a3b2e','#2f4b5c','#4a5a3a','#5b3f63']);
 if(k===0)g='<circle cx="50" cy="48" r="'+(18+r()*10).toFixed(0)+'" fill="'+ink+'"/>';else if(k===1)g=Array.from({length:6},(_,i)=>'<path d="M0 '+(30+i*9)+' Q50 '+(20+i*9+r()*10).toFixed(0)+' 100 '+(30+i*9)+'" stroke="'+ink+'" fill="none" stroke-width="1.2"/>').join('');else if(k===2)g='<path d="M10 90 L50 30 L90 90Z" fill="'+ink+'"/><circle cx="72" cy="28" r="6" fill="#fff" stroke="'+ink+'"/>';else g=Array.from({length:30},()=>'<circle cx="'+(r()*100).toFixed(0)+'" cy="'+(r()*90).toFixed(0)+'" r="'+(1+r()*2).toFixed(1)+'" fill="'+ink+'"/>').join('');
 return '<svg viewBox="0 0 100 140" style="width:'+w+'px;height:'+(w*1.4)+'px;border:1px solid #1d1d1d;background:#f4f1ea">'+g+'<text x="50" y="112" text-anchor="middle" font-size="13" letter-spacing="2" fill="#1d1d1d">'+esc(f.t)+'</text><text x="50" y="126" text-anchor="middle" font-size="5" letter-spacing="1" fill="#555">'+esc(f.dir)+' · '+f.year+'</text></svg>'}
const SCENE_T=['（放映机开始转动，银幕上出现了'+'{place}。）','{hero}出场了。TA {want}。','一个长镜头：雪落在{place}的屋顶上。','{hero}{turn}。','放映厅里有人轻轻吸了一下鼻子。','音乐变了，变得很慢。','{end}','—— 终 ——'];
const screenPage={t:'放映中',e:'NOW SHOWING',render(v,P){const f=filmsOf(P.wk).find(x=>x.id===P.fid);P.i=P.i||0;const lines=SCENE_T.map(t=>fillT(t,f));v.title(f.t,'NOW SHOWING');
 v.html('<div class="screen'+(f.bw?' bw':'')+'"><div class="cap" style="color:#999">'+f.year+' · '+(f.bw?'黑白':'彩色')+' · '+f.mins+'分钟</div>'+lines.slice(0,P.i+1).map((l,i)=>'<p class="'+(i===P.i?'nw':'')+'">'+esc(l)+'</p>').join('')+'</div>'+
  (P.i>=lines.length-1?'<div class="sec">'+ticketHTML(P.tk)+'</div>':'<div class="sub" style="text-align:center;margin-top:12px">点银幕继续</div>'));
 const step=()=>{if(P.i<lines.length-1){P.i++;if(P.i===lines.length-1){Eco.once('film',8,'看了一场《'+f.t+'》');Eco.done('film');Eco.log('cinema','在月見台剧场看了《'+f.t+'》');Eco.collect('stub','《'+f.t+'》',f.year+' · '+f.dir+'\n'+P.tk.time+' 场 · '+P.tk.seats.join(' ')+'\n'+f.syn,{src:'月見台剧场'})}v.refresh()}};
 $('.screen',v.body).onclick=step;if(P.i<lines.length-1)v.every(step,3200);v.cta(P.i>=lines.length-1?'散场':null,()=>{history.back();setTimeout(()=>history.back(),480)})}};
const ticketHTML=t=>'<div class="stub"><div class="sm"><div class="cap">月見台劇場 · ADMIT '+t.seats.length+'</div><div class="dsu" style="font-size:22px;letter-spacing:3px;margin-top:8px">《'+esc(t.t)+'》</div><div class="sub" style="margin-top:6px">'+md(t.date)+' · '+t.time+' 场 · 座位 '+t.seats.join(' ')+'</div></div><div class="sr"><div class="cap">NO.</div><div class="num" style="font-size:22px;margin-top:6px">'+t.no+'</div></div></div>';
const seatPage={t:'选座位',e:'SEATS',render(v,P){const f=filmsOf(P.wk).find(x=>x.id===P.fid);P.sel=P.sel||[];const rows='ABCDEF',cols=8;const r=rng('seat'+f.id+P.time+today());const taken=new Set();for(let i=0;i<14;i++)taken.add(rows[Math.floor(r()*6)]+(1+Math.floor(r()*cols)));
 v.html('<div class="caprow"><span class="cap">《'+esc(f.t)+'》</span><span class="cap">'+P.time+' 场</span></div><div style="margin:18px auto 14px;height:6px;width:70%;border-top:2px solid #1d1d1d;border-radius:50%"></div><div class="cap" style="text-align:center">银幕</div><div class="seatmap" style="grid-template-columns:repeat('+cols+',24px);margin-top:16px">'+Array.from(rows).map(rw=>Array.from({length:cols},(_,i)=>{const s=rw+(i+1);return '<div class="seat'+(taken.has(s)?' tk':'')+(P.sel.includes(s)?' sel':'')+'" data-act="'+(taken.has(s)?'':'seat')+'" data-s="'+s+'"></div>'}).join('')).join('')+'</div><div class="sub" style="text-align:center;margin-top:14px">'+(P.sel.length?'选了 '+P.sel.join(' '):'点空着的位子')+' · 入场免费</div>');
 v.on('seat',(el,d)=>{const i=P.sel.indexOf(d.s);if(i>=0)P.sel.splice(i,1);else if(P.sel.length<2)P.sel.push(d.s);else toast('最多两个座位');v.refresh()});
 v.cta('观影',()=>{if(!P.sel.length)return toast('先选一个座位');const tk={t:f.t,date:today(),time:P.time,seats:P.sel.slice(),no:String(1000+Math.floor(Math.random()*9000))};upsert('tickets',Object.assign({id:uid()},tk));push(screenPage,{wk:P.wk,fid:f.id,tk})})}};
app('cinema',{t:'老影院',e:'CINEMA',icon:'cinema',render(v,P){const wk=weekKey();const F=filmsOf(wk);P.i=P.i||0;const f=F[P.i];const tk=list('tickets');
 v.html('<div class="caprow"><span class="cap">月見台劇場 · 本周上映</span><span class="cap">'+md(wk)+' —</span></div><div class="posters">'+F.map((x,i)=>'<div data-act="pf" data-i="'+i+'" class="'+(i===P.i?'on':'')+'">'+posterSVG(x,70)+'</div>').join('')+'</div>'+
  '<div style="display:flex;gap:16px;margin-top:16px">'+posterSVG(f,110)+'<div style="min-width:0"><div class="dsu" style="font-size:24px;letter-spacing:3px">《'+esc(f.t)+'》</div><div class="sub" style="margin-top:6px">'+f.year+' · '+esc(f.dir)+' 导演<br>'+f.genre+' · '+(f.bw?'黑白':'彩色')+' · '+f.mins+'分钟</div></div></div>'+
  '<div style="font-size:13px;line-height:2;letter-spacing:1px;margin-top:14px">'+esc(f.syn)+'</div>'+
  '<div class="sec">'+capRow('今日场次','点一个场次选座')+'<div class="btnrow" style="margin-top:10px">'+f.times.map(t=>'<button class="obtn" data-act="time" data-t="'+t+'"><span class="num" style="font-size:17px">'+t+'</span></button>').join('')+'</div></div>'+
  (tk.length?'<div class="sec">'+capRow('票根',tk.length+' 张')+'<div style="display:flex;flex-direction:column;gap:10px;margin-top:10px">'+tk.slice(0,4).map(ticketHTML).join('')+'</div></div>':''));
 v.on('pf',(el,d)=>{P.i=+d.i;v.refresh()});v.on('time',(el,d)=>push(seatPage,{wk,fid:f.id,time:d.t}));v.cta(null)}});

/* ================= 留言机 ================= */
function waveHTML(peaks,prog){const n=36;return '<div class="wave">'+Array.from({length:n},(_,i)=>{const x=peaks[Math.floor(i/n*peaks.length)]||.3;return '<i class="'+(i/n<prog?'on':'')+'" style="height:'+Math.max(3,Math.round(x*22))+'px"></i>'}).join('')+'</div>'}
let vmPlay=null;
app('voice',{t:'留言机',e:'VOICEMAIL',icon:'voice',render(v,P){const made=VM.tick();const all=VM.all().sort((a,b)=>b.at-a.at);const un=all.filter(x=>!x.heard).length;const mine=list('myrec');
 v.html('<div style="display:flex;align-items:center;gap:16px"><div class="tapebox"><i class="'+(vmPlay?'spin2':'')+'"></i><i class="'+(vmPlay?'spin2':'')+'"></i></div><div><div class="num" style="font-size:48px;line-height:1">'+un+'</div><div class="cap" style="margin-top:4px">条新留言 · 共 '+all.length+'</div></div></div>'+
  '<div class="hr t" style="margin:14px 0 0"></div>'+all.map(x=>{const c=VM_CH[x.ch];const on=vmPlay&&vmPlay.id===x.id;return '<div class="li" style="align-items:flex-start"><button data-act="play" data-id="'+x.id+'" style="width:44px;height:44px;border-radius:50%;border:1px solid var(--ink);display:flex;align-items:center;justify-content:center;flex:none">'+ico(on?'pause':'play')+'</button><div class="m"><div class="t">'+c.name+(x.heard?'':' <i class="dot" style="vertical-align:middle;margin-left:4px"></i>')+'</div><div style="display:flex;align-items:center;gap:8px;margin-top:6px" class="wv" data-id="'+x.id+'">'+waveHTML(x.peaks,on?vmPlay.p:(x.heard?1:0))+'<span class="num" style="font-size:11px;color:#999">'+fmtDur(x.dur)+'</span></div>'+(x.heard||on?'<div class="s" style="white-space:pre-wrap;margin-top:6px">'+esc(x.text)+'</div>':'')+'<div class="btnrow" style="margin-top:8px"><button class="obtn sm" data-act="cb" data-ch="'+x.ch+'">回电</button></div></div><span class="d" style="font-size:11px">'+md(x.at)+' '+hm(x.at)+'</span></div>'}).join('')+
  '<div class="sec">'+capRow('我录的（可选）',mine.length+' 段')+mine.map(m=>'<div class="li" data-act="pm" data-id="'+m.id+'" style="padding:10px 0"><div class="m"><div class="t" style="font-weight:400">录音 · '+fmtDur(m.dur)+'</div></div><span class="d">'+md(m.ts)+'</span></div>').join('')+'<button class="obtn sm" data-act="rec" style="margin-top:10px">'+ico('mic')+(P.recOn?' 停止录音':' 录一段')+'</button></div>');
 v.on('play',(el,d)=>{const x=all.find(z=>z.id===d.id);if(vmPlay&&vmPlay.id===x.id){Speak.stop();vmPlay=null;v.refresh();return}Speak.stop();vmPlay={id:x.id,p:0,t0:Date.now()};if(!x.heard){x.heard=true;upsert('vm',x);Eco.once('voicemail',4,'听了一条留言');Eco.done('voicemail');Eco.log('voice','听了'+VM_CH[x.ch].name+'的留言')}
  Speak.say(x.text,x.ch,()=>{if(vmPlay&&vmPlay.id===x.id){vmPlay=null;if(document.body.contains(v.el))v.refresh()}});v.refresh()});
 v.on('cb',(el,d)=>push(callPage,{ch:d.ch}));
 v.on('pm',async(el,d)=>{const m=mine.find(z=>z.id===d.id);const b=await Blob$.get(m.blob);if(b){const a=new Audio(URL.createObjectURL(b));a.play().catch(()=>toast('播放不了'))}});
 v.on('rec',async()=>{if(P.recOn){P.mr&&P.mr.stop();return}if(!navigator.mediaDevices||!window.MediaRecorder)return toast('这台设备不支持录音');try{const s=await navigator.mediaDevices.getUserMedia({audio:true});const mr=new MediaRecorder(s);const ch=[];const t0=Date.now();mr.ondataavailable=e=>ch.push(e.data);mr.onstop=async()=>{s.getTracks().forEach(t=>t.stop());const id='rec_'+uid();await Blob$.put(id,new Blob(ch,{type:mr.mimeType}));upsert('myrec',{id:uid(),blob:id,dur:(Date.now()-t0)/1000,ts:Date.now()});P.recOn=false;P.mr=null;v.refresh()};mr.start();P.mr=mr;P.recOn=true;v.refresh()}catch(e){toast('没有拿到麦克风权限')}});
 v.every(()=>{if(!vmPlay)return;const x=all.find(z=>z.id===vmPlay.id);if(!x)return;vmPlay.p=Math.min(1,(Date.now()-vmPlay.t0)/1000/x.dur);const w=$('.wv[data-id="'+x.id+'"] .wave',v.body);if(w)w.outerHTML=waveHTML(x.peaks,vmPlay.p);if(vmPlay.p>=1&&!Speak.on){vmPlay=null;v.refresh()}},250);
 v.cleanups.push(()=>{Speak.stop();vmPlay=null});v.cta(null)}});

/* ================= 箱庭 ================= */
const GITEMS={
 tree:['树',0,'<circle cx="0" cy="-34" r="15"/><path d="M0 -19v19M0 -10l-6 -6"/>'],
 rock:['石',0,'<path d="M-14 0c-2 -8 4 -14 12 -14 7 0 14 4 15 14z"/><path d="M-4 -8c3 -1 6 0 8 2"/>'],
 lantern:['石灯笼',0,'<path d="M-9 -30h18l-4 -7h-10zM-6 -30v10h12v-10M-10 -20h20M-3 -20v16M3 -20v16M-8 -4h16v4h-16z"/><path d="M-3 -27h6v4h-6z"/>'],
 bench:['长椅',0,'<path d="M-18 -10h36M-18 -16h36M-15 -10v10M15 -10v10M-18 -4h36"/>'],
 pine:['松',15,'<path d="M0 -46 -14 -26h8l-11 14h34l-11 -14h8zM0 -12v12"/>'],
 snowman:['雪人',15,'<circle cx="0" cy="-30" r="8"/><circle cx="0" cy="-10" r="11"/><path d="M-6 -38h12M-10 -12l-9 -5M10 -12l9 -5"/>'],
 house:['小屋',30,'<path d="M-18 -18 0 -34 18 -18M-14 -20v20h28v-20M-4 0v-11h8v11"/>'],
 pond:['池',20,'<ellipse cx="0" cy="-5" rx="26" ry="7"/><path d="M-12 -5h8M4 -7h10"/>'],
 bamboo:['竹',15,'<path d="M-4 0v-44M4 0v-36M-4 -30l-9 -6M4 -24l9 -5M-4 -40l8 -4"/>'],
 bridge:['桥',30,'<path d="M-26 -4q26 -22 52 0M-26 -4h52M-18 -10v6M0 -15v11M18 -10v6"/>'],
 torii:['鸟居',40,'<path d="M-20 -36h40M-16 -30h32M-12 -36v36M12 -36v36"/>'],
 post:['邮筒',20,'<path d="M-7 0v-26a7 7 0 0 1 14 0v26zM-4 -20h8"/>'],
 lamp:['路灯',20,'<path d="M0 0v-40M0 -40h8M5 -40v6h6v-6"/>'],
 vend:['自动贩卖机',35,'<rect x="-10" y="-34" width="20" height="34"/><path d="M-7 -30h14v12h-14zM-5 -8h10"/>'],
 kotatsu:['暖炉桌',40,'<path d="M-18 -14h36M-16 -14l-2 14M16 -14l2 14M-14 -14c0 -6 28 -6 28 0"/>'],
 moon:['月',25,'<path d="M6 -40a12 12 0 1 1 -12 18a10 10 0 0 0 12 -18z"/>']};
const VISITORS=[['猫','<path d="M-9 0c-2 -9 2 -15 9 -15s11 6 9 15zM-6 -14l-1 -7 5 4M6 -14l1 -7 -5 4M9 -3c6 0 8 -4 6 -8"/>','一只橘猫在石灯笼旁边打了个哈欠，然后睡着了。'],['狸猫','<circle cx="0" cy="-10" r="10"/><path d="M-7 -18l-3 -5M7 -18l3 -5M-5 -11h3M2 -11h3M-10 -3c-6 2 -8 -2 -10 -6"/>','一只圆滚滚的狸猫路过，往池子里看了看自己。'],['狐狸','<path d="M-10 0 0 -18 10 0zM-6 -12l-3 -8 5 4M6 -12l3 -8 -5 4M10 -2c8 0 10 -6 6 -12"/>','一只狐狸站在雪里，尾巴比身体还大。'],['麻雀','<ellipse cx="0" cy="-6" rx="7" ry="5"/><circle cx="5" cy="-10" r="3"/><path d="M8 -10l3 1M-7 -6l-5 -2"/>','三只麻雀在长椅上排成一排。'],['兔子','<ellipse cx="0" cy="-7" rx="8" ry="7"/><path d="M-3 -13l-2 -12M3 -13l2 -12"/>','一只白兔子，几乎和雪分不清。'],['刺猬','<path d="M-11 0c0 -10 22 -10 22 0zM-8 -6l-2 -3M-3 -9l-1 -3M3 -9l1 -3M8 -6l2 -3"/>','一只刺猬在落叶堆里翻找什么。'],['乌鸦','<path d="M-10 -4c6 -8 14 -8 18 -4l5 -1 -5 3c-4 4 -12 4 -18 2zM-2 -2v4M2 -2v4"/>','一只乌鸦叼来一颗亮晶晶的纽扣，放下就飞走了。'],['松鼠','<path d="M-4 0c-2 -8 0 -14 6 -14M2 -14c6 0 6 8 2 14zM-4 -6c-10 -4 -12 -16 -4 -20"/>','一只松鼠把橡果埋在了松树下。']];
app('garden',{t:'箱庭',e:'GARDEN',icon:'garden',render(v,P){let g=DB.get('garden',null);if(!g||!g.own){g={start:today(),items:(g&&g.items)||[{id:uid(),t:'tree',x:70,y:200,s:1},{id:uid(),t:'lantern',x:170,y:210,s:1},{id:uid(),t:'rock',x:250,y:205,s:.9}],own:['tree','rock','lantern','bench']};DB.set('garden',g)}
 const day=dayDiff(g.start,today())+1;const sel=P.sel;const h=new Date().getHours();const night=h>=18||h<6,dusk=h>=16&&h<18;const w=Weather.view();const si=Home.seasonIdx();const wx=w?(/雪/.test(w.desc)?'snow':/雨|雷/.test(w.desc)?'rain':'clear'):(si===3?'snow':'clear');
 const vr=dayR('visitor');const vis=pk(vr,VISITORS);const vx=40+Math.floor(vr()*260),vy=228;const seen=DB.get('ecoOnce',{})[today()+'|visitor'];
 let fx='';const r=rng(g.start+h);if(wx==='snow')fx=Array.from({length:26},(_,i)=>'<circle class="flake" style="animation-delay:-'+(r()*6).toFixed(1)+'s" cx="'+(r()*338).toFixed(0)+'" cy="'+(r()*180).toFixed(0)+'" r="1.8" fill="'+(night?'#fff':'#9a9a98')+'"/>').join('');else if(wx==='rain')fx=Array.from({length:30},()=>'<path class="drop" style="animation-delay:-'+(r()*2).toFixed(1)+'s" d="M'+(r()*338).toFixed(0)+' '+(r()*160).toFixed(0)+'l-3 9" stroke="'+(night?'#ccc':'#999')+'"/>').join('');
 const sky=night?'<rect width="338" height="262" fill="#33363d"/>'+Array.from({length:18},()=>'<circle cx="'+(r()*338).toFixed(0)+'" cy="'+(r()*120).toFixed(0)+'" r=".9" fill="#eee"/>').join('')+'<circle cx="280" cy="40" r="14" fill="#f3efe0"/>':dusk?'<rect width="338" height="262" fill="#f4e4da"/><circle cx="60" cy="150" r="26" fill="#efc9b2"/>':'<rect width="338" height="262" fill="#f6f6f4"/>';
 const stroke=night?'#ddd':'#1d1d1d',fill=night?'#4a4e57':'#fafaf8';
 const svg='<svg class="garden" id="gsv" viewBox="0 0 338 262">'+sky+'<g fill="none" stroke="'+stroke+'" stroke-width="1.2" stroke-linecap="round">'+fx+'<path d="M0 200 Q90 178 170 192 T338 186" /><path d="M0 230 Q120 214 220 226 T338 220" stroke="#c9c9c6"/></g>'+g.items.map(it=>{const d=GITEMS[it.t];if(!d)return '';return '<g class="gi" data-id="'+it.id+'" transform="translate('+it.x+' '+it.y+') scale('+(it.s||1)*(it.f?-1:1)+' '+(it.s||1)+')" style="cursor:grab"><rect x="-28" y="-50" width="56" height="54" fill="transparent"/><g fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+(1.3/(it.s||1))+'" stroke-linecap="round" stroke-linejoin="round">'+d[2]+'</g>'+(it.id===sel?'<rect x="-30" y="-52" width="60" height="58" fill="none" stroke="'+stroke+'" stroke-dasharray="3 3" stroke-width=".8"/>':'')+'</g>'}).join('')+
  '<g class="visitor" transform="translate('+vx+' '+vy+') scale(1.4)"><rect x="-16" y="-28" width="32" height="32" fill="transparent"/><g fill="'+fill+'" stroke="'+stroke+'" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round">'+vis[1]+'</g>'+(seen?'':'<circle cx="13" cy="-18" r="2.4" fill="#c33"/>')+'</g></svg>';
 const it=g.items.find(x=>x.id===sel);
 v.html('<div class="caprow"><span class="cap">'+SEAS[si]+'日庭院 · '+(night?'夜':dusk?'傍晚':'白天')+(wx!=='clear'?' · '+(wx==='snow'?'下雪':'下雨'):'')+'</span><span class="cap">第 '+day+' 天</span></div><div style="margin-top:12px">'+svg+'</div>'+
  (it?'<div class="btnrow" style="margin-top:12px;justify-content:center"><button class="obtn sm" data-act="sm">缩小</button><button class="obtn sm" data-act="lg">放大</button><button class="obtn sm" data-act="flip">翻转</button><button class="obtn sm" data-act="front">放到前面</button><button class="obtn sm" data-act="del" style="color:#a33;border-color:#e0c9c9">收起</button></div>':'<div class="sub" style="text-align:center;margin-top:10px;line-height:1.9">今天的访客是一只'+vis[0]+(seen?'。':'，点点它。')+'<br>按住东西可以拖动。</div>')+
  '<div class="caprow" style="margin:18px 0 10px"><span class="cap">可摆放 · 没有的可以用零花钱买</span>'+coinChip()+'</div><div class="pal">'+Object.keys(GITEMS).map(k=>{const own=g.own.includes(k);return '<button data-act="add" data-t="'+k+'" style="'+(own?'':'opacity:.55')+'"><svg viewBox="-27 -48 54 52" style="width:26px;height:26px;fill:none;stroke:#1d1d1d;stroke-width:2;stroke-linecap:round;stroke-linejoin:round">'+GITEMS[k][2]+'</svg>'+GITEMS[k][0]+(own?'':'<em class="num" style="font-size:9px;font-style:normal">◎'+GITEMS[k][1]+'</em>')+'</button>'}).join('')+'</div>');
 const save=()=>DB.set('garden',g);
 v.on('add',async(el,d)=>{if(!g.own.includes(d.t)){const pr=GITEMS[d.t][1];if(Eco.coins()<pr)return Eco.spend(pr);if(!await confirmBox('用 ◎'+pr+' 买下「'+GITEMS[d.t][0]+'」？（玩具钱）','买下'))return;if(!Eco.spend(pr,'箱庭 · '+GITEMS[d.t][0]))return;g.own.push(d.t);Eco.log('garden','给箱庭买了'+GITEMS[d.t][0])}
  if(g.items.length>=40)return toast('庭院放不下了');const n={id:uid(),t:d.t,x:40+(g.items.length*67)%260,y:d.t==='moon'?90:200+(g.items.length%3)*12,s:1};g.items.push(n);P.sel=n.id;save();v.refresh()});
 const mod=fn=>()=>{const x=g.items.find(z=>z.id===P.sel);if(!x)return;fn(x);save();v.refresh()};
 v.on('sm',mod(x=>x.s=Math.max(.5,+(x.s-.15).toFixed(2))));v.on('lg',mod(x=>x.s=Math.min(2.2,+(x.s+.15).toFixed(2))));v.on('flip',mod(x=>x.f=!x.f));v.on('front',mod(x=>{g.items=g.items.filter(z=>z!==x);g.items.push(x)}));v.on('del',mod(x=>{g.items=g.items.filter(z=>z!==x);P.sel=null}));
 const svgEl=$('#gsv',v.body);let drag=null;
 const pt=e=>{const r=svgEl.getBoundingClientRect();return [(e.clientX-r.left)/r.width*338,(e.clientY-r.top)/r.height*262]};
 svgEl.addEventListener('pointerdown',e=>{if(e.target.closest('.visitor')){toast(vis[2]);if(Eco.once('visitor',5,'箱庭来了一只'+vis[0])){Eco.done('visitor');Eco.log('garden','箱庭里来了一只'+vis[0]);setTimeout(()=>v.refresh(),300)}return}const gi=e.target.closest('.gi');if(!gi){if(P.sel){P.sel=null;v.refresh()}return}const x=g.items.find(z=>z.id===gi.dataset.id);const [px,py]=pt(e);drag={x,ox:px-x.x,oy:py-x.y,el:gi};svgEl.setPointerCapture(e.pointerId);e.preventDefault()});
 svgEl.addEventListener('pointermove',e=>{if(!drag)return;const [px,py]=pt(e);const nx=clamp(Math.round(px-drag.ox),10,328),ny=clamp(Math.round(py-drag.oy),40,262);drag.x.x=nx;drag.x.y=ny;const s=drag.x.s||1;drag.el.setAttribute('transform','translate('+nx+' '+ny+') scale('+s*(drag.x.f?-1:1)+' '+s+')')});
 svgEl.addEventListener('pointerup',()=>{if(!drag)return;const d=drag;drag=null;save();P.sel=d.x.id;v.refresh()});
 v.right('more',()=>menu('箱庭',[{l:'把东西都收起来',danger:true,fn:async()=>{if(await confirmBox('把庭院里的东西都收起来？（买过的还在）','收起',true)){g.items=[];P.sel=null;save();v.refresh()}}}]));v.cta(null)}});

/* ================= 失物：每天一件的小推理 ================= */
const LOST={item:[['红手套','毛线','一只手'],['铃铛钥匙','叮当声','铃铛'],['格子围巾','格子花纹的线头','流苏'],['蓝色雨伞','水渍','伞尖的印子'],['旧怀表','滴答声','银链子'],['小熊挂件','棉絮','一只耳朵'],['没寄出的信','邮票','雪鸮邮票'],['圆框眼镜','镜片的反光','眼镜布'],['樱花发夹','粉色的亮片','樱花'],['口琴','几个音符','口琴盒']],
 owner:['邻居家的小学生','古川先生','面包店的师傅','番台的婆婆','送信的邮差','车站的列车员','咖啡馆的店长','织毛衣的阿姨'],
 loc:['公园的长椅','车站失物柜','商店街的鱼店','图书馆还书箱','神社的手水舍','咖啡馆的伞架','桥下','自动贩卖机旁','钟楼下面','旧书店门口'],
 wit:['卖烤红薯的大叔','路过的高中生','遛狗的奶奶','一只三花猫','扫雪的人','送报的少年']};
function lostCase(ds){const r=rng('lost'+ds);const it=pk(r,LOST.item);const locs=pkN(r,LOST.loc,3);const x=Math.floor(r()*3);return {it,owner:pk(r,LOST.owner),locs,x,wit:pk(r,LOST.wit)}}
app('lost',{t:'失物',e:'LOST & FOUND',icon:'lost',render(v,P){const C=lostCase(today());const S=DB.get('lostNow',{});if(S.date!==today()){S.date=today();S.seen=[];S.tries=0;S.solved=false;DB.set('lostNow',S)}const X=C.locs[C.x];const past=Eco.col('lost');
 const clue=i=>{if(i===C.x)return '这里有一点'+C.it[1]+'的痕迹……可是东西不在明面上，大概被谁收起来了。';const r=rng('cl'+today()+i);return fillT(pk(r,['这里没有。不过{w}说，刚才看见有人在{X}停了一会儿。','地上有一点{f}，一路延伸向{X}的方向。','翻了半天，只找到一张纸条，上面写着：“去{X}看看。”']),{w:C.wit,X,f:C.it[1]})};
 v.html('<div class="caprow"><span class="cap">今天的失物 · 第 '+cnNum(past.length+1)+' 件</span><span class="cap">'+md(today())+'</span></div><div class="card" style="margin-top:12px;border-color:#1d1d1d"><div style="font-size:14px;line-height:2;letter-spacing:1px">'+C.owner+'弄丢了一件<b>'+C.it[0]+'</b>。<br>特征：'+C.it[2]+'。最后一次看见它，是在这三个地方附近。</div></div>'+
  '<div class="sec">'+capRow('去找找','点一个地方')+C.locs.map((l,i)=>{const seen=S.seen.includes(i);return '<div class="li" data-act="look" data-i="'+i+'" style="align-items:flex-start"><span class="tck'+(seen?' on':'')+'">'+(seen?ico('check'):'')+'</span><div class="m"><div class="t">'+l+'</div>'+(seen?'<div class="s" style="color:#444">'+esc(clue(i))+'</div>':'<div class="s">还没去看</div>')+'</div></div>'}).join('')+'</div>'+
  (S.solved?'<div class="card" style="margin-top:16px"><div class="cap">找到了！</div><div style="font-size:13.5px;line-height:2;margin-top:6px">在'+X+'。'+C.owner+'高兴得不得了，硬要塞给你一点谢礼。</div></div>':
   S.seen.length>=2?'<div class="sec">'+capRow('推理','东西在哪里？')+'<div class="btnrow" style="margin-top:10px">'+C.locs.map((l,i)=>'<button class="obtn sm" data-act="guess" data-i="'+i+'">'+l+'</button>').join('')+'</div></div>':'<div class="sub" style="margin-top:14px">至少看两个地方，再来推理。</div>')+
  (past.length?'<div class="sec">'+capRow('找回过的',past.length+' 件')+'<div class="tags" style="margin-top:8px">'+past.map(x=>'<span class="tag">'+esc(x.name)+'</span>').join('')+'</div></div>':''));
 v.on('look',(el,d)=>{const i=+d.i;if(!S.seen.includes(i)){S.seen.push(i);DB.set('lostNow',S)}v.refresh()});
 v.on('guess',(el,d)=>{if(+d.i===C.x){S.solved=true;DB.set('lostNow',S);Eco.add(S.tries?6:12,'帮'+C.owner+'找到了'+C.it[0]);Eco.done('lost');Eco.collect('lost',C.it[0],C.owner+'的'+C.it[0]+'，在'+X+'找到的。主人说你可以留着它的照片。',{icon:{红手套:'glove',铃铛钥匙:'key',格子围巾:'scarf',蓝色雨伞:'umbrella',旧怀表:'coin',小熊挂件:'button',没寄出的信:'letter',圆框眼镜:'marble',樱花发夹:'flower',口琴:'card'}[C.it[0]],src:C.owner});Eco.log('lost','帮'+C.owner+'在'+X+'找到了'+C.it[0])}else{S.tries++;DB.set('lostNow',S);toast('不在'+C.locs[+d.i]+'……再想想线索。')}v.refresh()});v.cta(null)}});

/* ================= 粗点心 ================= */
const SNACKS=[['黄豆粉棒',5,'stick','软软的，咬一口全是黄豆粉。'],['波子汽水',8,'bottle','把弹珠按下去的那一声“啵”，是冬天里的夏天。'],['樱饼',10,'round','粉色的，叶子咸咸的。'],['麸果子',6,'box','黑糖味，轻得像没吃。'],['中奖糖',3,'candy','剥开糖纸，看看背面有没有字。'],['牛奶煎饼',6,'round','咔嚓咔嚓。'],['酸梅干',4,'box','酸到眯眼睛。'],['棉花糖',6,'cloud','一捏就扁了。'],['小鱼干',5,'fish','栗子最喜欢的。'],['巧克力棒',7,'stick','外面裹着一层米花。'],['葡萄软糖',4,'candy','很有嚼劲。'],['冰棍',6,'ice','冬天吃冰棍，是一种勇气。']];
const SNK_ICO={stick:'<path d="M7 17 17 7M9 19l-4-4 9-9 4 4z"/>',bottle:'<path d="M10 3h4v4l2 3v10h-8V10l2-3z"/><circle cx="12" cy="13" r="1.6"/>',round:'<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="3"/>',box:'<rect x="5" y="7" width="14" height="11" rx="1"/><path d="M5 11h14"/>',candy:'<circle cx="12" cy="12" r="4"/><path d="m8.5 9.5-4-2v9l4-2M15.5 9.5l4-2v9l-4-2"/>',cloud:'<path d="M12 21v-9M8 12a4 4 0 1 1 8 0z"/>',fish:'<path d="M4 12c4-5 10-5 13 0-3 5-9 5-13 0zM17 12l3-3v6z"/>',ice:'<path d="M8 4h8v11H8zM12 15v5"/>'};
const PRIZES=[['特等 · ◎50',2,50],['一等 · 玻璃弹珠',6,0,'marble'],['二等 · 贴纸',12,0,'coin'],['三等 · 再来一次',15,-1],['谢谢惠顾',65,0]];
app('snack',{t:'粗点心',e:'DAGASHI',icon:'snack',render(v,P){const log=list('snackLog');const tdl=log.filter(x=>x.date===today());const wins=Eco.col('candy').length;
 v.html('<div class="caprow"><span class="cap">栗子推荐的粗点心屋</span>'+coinChip()+'</div><div class="sub" style="margin-top:6px">老板奶奶：“小朋友，今天要什么？”　今天买了 '+tdl.length+' 样 · 当たり '+wins+' 次</div>'+
  (P.last?'<div class="card" style="margin-top:12px;border-color:#1d1d1d;font-size:13px;line-height:2">'+esc(P.last)+'</div>':'')+
  '<div class="snk" style="margin-top:14px">'+SNACKS.map((s,i)=>'<button data-act="buy" data-i="'+i+'"><div class="ph"><svg class="l" viewBox="0 0 24 24">'+SNK_ICO[s[2]]+'</svg></div><span>'+s[0]+'</span><em>◎'+s[1]+'</em></button>').join('')+'</div>'+
  '<div class="sec"><div class="card" style="display:flex;justify-content:space-between;align-items:center"><div><div class="cap">抽奖 · 一次 ◎10</div><div class="sub" style="margin-top:4px">从纸盒里撕一张三角签</div></div><button class="obtn sm fill" data-act="lot">抽一张</button></div></div>'+
  (log.length?'<div class="sec">'+capRow('买过的',log.length+' 样')+log.slice(0,10).map(x=>'<div class="row" style="font-size:12px"><span>'+esc(x.n)+(x.win?' · 当たり！':'')+'</span><span class="num">'+md(x.date)+'</span></div>').join('')+'</div>':''));
 v.on('buy',(el,d)=>{const s=SNACKS[+d.i];if(!Eco.spend(s[1],'买了'+s[0]))return;const win=(s[2]==='stick'||s[2]==='candy'||s[2]==='ice')&&Math.random()<.22;upsert('snackLog',{id:uid(),date:today(),n:s[0],win});P.last=s[0]+'。'+s[3]+(win?'\n棒子上印着「当たり」！可以再换一根。':'');if(win){Eco.collect('candy','当たり · '+s[0],s[0]+'的中奖棒，'+md(today())+'。',{});Eco.add(s[1],'当たり！换了一根')}Eco.done('snack');Eco.log('snack','在粗点心屋买了'+s[0]+(win?'，还中了当たり':''));v.refresh()});
 v.on('lot',()=>{if(!Eco.spend(10,'抽奖'))return;let x=Math.random()*100,pz=PRIZES[4];for(const p of PRIZES){if((x-=p[1])<0){pz=p;break}}let msg='撕开三角签……「'+pz[0]+'」';if(pz[2]>0)Eco.add(pz[2],'抽中特等');if(pz[2]<0){Eco.add(10,'再来一次');msg+='。奶奶把钱退给了你。'}if(pz[3])Eco.collect('candy',pz[0].split(' · ')[1],'粗点心屋抽奖抽中的。',{icon:pz[3]});P.last=msg;Eco.log('snack','抽了一张三角签：'+pz[0]);v.refresh()});v.cta(null)}});

/* ================= 绿植：会慢慢长大的虚拟植物 ================= */
const SPECIES=[['绿萝',0,'leaf'],['薄荷',10,'leaf'],['多肉',12,'fat'],['仙人掌',8,'cactus'],['风信子',15,'flower'],['水仙',15,'flower'],['圣诞玫瑰',20,'flower'],['小橘子树',30,'fruit']];
const STAGES=['种子','发芽','长叶','含苞','开花'];const ST_H=[0,3,12,30,60];
function plantTick(p){const now=Date.now();let h=(now-(p.upd||now))/3600e3;p.upd=now;while(h>0){const step=Math.min(h,1);const ok=p.water>=25&&p.water<=90;if(ok)p.grow=(p.grow||0)+step;p.water=Math.max(0,p.water-step*1.2);h-=step}let s=0;ST_H.forEach((t,i)=>{if(p.grow>=t)s=i});p.stage=s;return p}
function plantSVG(p,sz){const sp=SPECIES.find(x=>x[0]===p.sp)||SPECIES[0];const s=p.stage;const dry=p.water<25,wet=p.water>90;const col=dry?'#b9a98b':'#1d1d1d';let g='<path d="M30 92h40l-5 26H35z" fill="#fff" stroke="#1d1d1d" stroke-width="1.4"/><path d="M28 92h44" stroke="#1d1d1d" stroke-width="1.6"/>';
 const hgt=[2,14,30,44,52][s];if(s===0)g+='<ellipse cx="50" cy="90" rx="4" ry="2.5" fill="#1d1d1d"/>';else{if(sp[2]==='cactus')g+='<rect x="43" y="'+(92-hgt)+'" width="14" height="'+hgt+'" rx="7" fill="#fff" stroke="'+col+'" stroke-width="1.4"/>'+(s>=3?'<path d="M43 '+(80-hgt/3)+'h-8v-10" fill="none" stroke="'+col+'" stroke-width="1.4"/>':'');else if(sp[2]==='fat')g+=Array.from({length:s+1},(_,i)=>'<ellipse cx="'+(50+(i%2?1:-1)*i*4)+'" cy="'+(88-i*6)+'" rx="7" ry="4" fill="#fff" stroke="'+col+'" stroke-width="1.3"/>').join('');else{g+='<path d="M50 92V'+(92-hgt)+'" stroke="'+col+'" stroke-width="1.4"/>';for(let i=0;i<Math.min(6,s*2);i++){const y=88-i*hgt/6,dir=i%2?1:-1;g+='<path d="M50 '+y+'q'+(dir*12)+' -10 '+(dir*18)+' -4q'+(-dir*8)+' 8 '+(-dir*18)+' 4" fill="#fff" stroke="'+col+'" stroke-width="1.2"'+(dry?' transform="rotate('+(dir*20)+' 50 '+y+')"':'')+'/>'}}}
 if(s===3)g+='<ellipse cx="50" cy="'+(88-hgt)+'" rx="4" ry="6" fill="#fff" stroke="'+col+'" stroke-width="1.3"/>';if(s===4){if(sp[2]==='fruit')g+='<circle cx="40" cy="'+(80-hgt/2)+'" r="5" fill="#e9a45b" stroke="#1d1d1d"/><circle cx="60" cy="'+(76-hgt/2)+'" r="5" fill="#e9a45b" stroke="#1d1d1d"/>';else g+=Array.from({length:6},(_,i)=>{const a=i/6*Math.PI*2;return '<circle cx="'+(50+Math.cos(a)*6).toFixed(1)+'" cy="'+(86-hgt+Math.sin(a)*6).toFixed(1)+'" r="4" fill="'+(sp[0]==='风信子'?'#c9c3e6':'#fff')+'" stroke="#1d1d1d" stroke-width="1"/>'}).join('')+'<circle cx="50" cy="'+(86-hgt)+'" r="2.5" fill="#e8cf8a"/>'}
 if(wet)g+='<path d="M30 118h40" stroke="#7fa6c9" stroke-width="3"/>';return '<svg viewBox="0 0 100 120" style="width:'+sz+'px;height:'+(sz*1.2)+'px">'+g+'</svg>'}
app('plants',{t:'绿植',e:'PLANTS',icon:'plants',render(v,P){let ps=list('plants').filter(x=>x.sp);if(!ps.length){ps=[{id:uid(),sp:'绿萝',name:'小绿',water:60,grow:4,upd:Date.now(),planted:today()}];DB.set('plants',ps)}ps.forEach(plantTick);DB.set('plants',ps);
 v.html('<div class="caprow"><span class="cap">窗台</span><span class="cap">'+ps.length+' 盆 · 会随真实时间长大</span></div><div class="sill">'+ps.map(p=>'<div class="pl" data-act="pl" data-id="'+p.id+'">'+plantSVG(p,84)+'<div style="font-size:12px;letter-spacing:2px;margin-top:4px">'+esc(p.name)+'</div><div class="cap">'+p.sp+' · '+STAGES[p.stage]+'</div><div class="wbar"><i style="width:'+Math.round(p.water)+'%;background:'+(p.water<25?'#c9a96b':p.water>90?'#7fa6c9':'#1d1d1d')+'"></i></div><div class="sub" style="font-size:10px">'+(p.water<25?'渴了':p.water>90?'水太多了':'刚刚好')+'</div><button class="obtn sm" data-act="water" data-id="'+p.id+'" style="margin-top:6px">'+ico('drop')+' 浇水</button></div>').join('')+'</div>'+
  '<div class="sub" style="margin-top:12px;line-height:1.9">水分保持在中间最好：太干不长，太湿也不长。每浇一次 +35%，大约每小时干一点。</div>'+
  '<div class="sec">'+capRow('种子店',coinChip())+'<div class="tags" style="margin-top:10px">'+SPECIES.filter(s=>s[1]>0).map(s=>'<span class="tag" data-act="seed" data-n="'+s[0]+'" style="padding:6px 12px">'+s[0]+' · ◎'+s[1]+'</span>').join('')+'</div></div>');
 v.on('water',(el,d)=>{const p=ps.find(x=>x.id===d.id);p.water=Math.min(120,p.water+35);DB.set('plants',ps);toast(p.water>90?'哗——水有点多了。':'咕嘟咕嘟，'+p.name+'喝饱了。');Eco.once('water',4,'给绿植浇了水');Eco.done('water');Eco.log('plants','给'+p.name+'浇了水');v.refresh()});
 v.on('pl',(el,d,e)=>{if(e.target.closest('[data-act="water"]'))return;const p=ps.find(x=>x.id===d.id);const nx=ST_H[p.stage+1];sheet({title:p.name,ok:null,cancel:'关闭',html:'<div style="display:flex;justify-content:center">'+plantSVG(p,150)+'</div><div class="sub" style="text-align:center;margin-top:10px">'+p.sp+' · '+STAGES[p.stage]+' · 种下于 '+md(p.planted)+'<br>'+(nx!=null?'再长大约 '+Math.ceil(nx-p.grow)+' 小时就到「'+STAGES[p.stage+1]+'」':'已经开到最好了')+'</div><button class="obtn" id="rn" style="width:100%;margin-top:16px">改个名字</button><button class="del" id="rm">送给邻居</button>',onMount(b,close){$('#rn',b).onclick=()=>{close();formSheet({title:'名字',fields:[{k:'name',l:'叫它',ph:p.name}],data:{name:p.name},onSave:x=>{p.name=x.name||p.name;DB.set('plants',ps);v.refresh()}})};$('#rm',b).onclick=()=>{DB.set('plants',ps.filter(x=>x!==p));close();v.refresh()}}})});
 v.on('seed',async(el,d)=>{const s=SPECIES.find(x=>x[0]===d.n);if(ps.length>=6)return toast('窗台放不下了');if(Eco.coins()<s[1])return Eco.spend(s[1]);if(!await confirmBox('用 ◎'+s[1]+' 买一包'+s[0]+'的种子？（玩具钱）','买下'))return;if(!Eco.spend(s[1],s[0]+'的种子'))return;ps.push({id:uid(),sp:s[0],name:s[0],water:50,grow:0,upd:Date.now(),planted:today()});DB.set('plants',ps);Eco.log('plants','种下了一颗'+s[0]+'的种子');v.refresh()});v.cta(null)}});

/* ================= 朗读：内置文库 + 高亮 ================= */
const LIB=[
 {id:'lib-jys',title:'静夜思',author:'李白',body:'床前明月光，疑是地上霜。举头望明月，低头思故乡。'},
 {id:'lib-jx',title:'江雪',author:'柳宗元',body:'千山鸟飞绝，万径人踪灭。孤舟蓑笠翁，独钓寒江雪。'},
 {id:'lib-wl',title:'问刘十九',author:'白居易',body:'绿蚁新醅酒，红泥小火炉。晚来天欲雪，能饮一杯无？'},
 {id:'lib-fq',title:'枫桥夜泊',author:'张继',body:'月落乌啼霜满天，江枫渔火对愁眠。姑苏城外寒山寺，夜半钟声到客船。'},
 {id:'lib-yy',title:'夜雨寄北',author:'李商隐',body:'君问归期未有期，巴山夜雨涨秋池。何当共剪西窗烛，却话巴山夜雨时。'},
 {id:'lib-fr',title:'逢雪宿芙蓉山主人',author:'刘长卿',body:'日暮苍山远，天寒白屋贫。柴门闻犬吠，风雪夜归人。'},
 {id:'lib-s1',title:'末班电车上的猫',author:'月見台 · 原创',body:'末班电车上只有三个人和一只猫。猫坐在靠窗的位置，像一位很有经验的乘客。到了月見台站，车门打开，猫站起来，伸了个懒腰，慢慢地走下去了。司机探出头，对着站台说了一声：“明天见。”猫没有回头，只是尾巴轻轻摇了一下。原来它每天都坐这一班。原来有人每天都在等它。'},
 {id:'lib-s2',title:'雪见町的邮筒',author:'月見台 · 原创',body:'雪见町有一个红色的邮筒，冬天会戴上一顶白帽子。小镇的人说，往里面投信的时候，要先拍拍它的帽子，信才会走得快。没有人知道这个说法是从哪里来的。可是每个冬天，邮筒的帽子都被拍得很平整。邮差说，他收信的时候，总能闻到一点面包的香味。'},
 {id:'lib-s3',title:'暖炉桌',author:'月見台 · 原创',body:'暖炉桌是冬天的一个小国家。四条腿伸进去，就是它的国民。橘子是它的货币，猫是它的国王。外面下雪的时候，国民们都不愿意出国。有人问：要不要去买点东西？大家都假装睡着了。只有猫，慢慢地从被子底下钻出来，看了看窗外，又钻了回去。'},
 {id:'lib-s4',title:'灯塔的第三百圈',author:'月見台 · 原创',body:'灯塔的光一圈一圈地扫过海面。守塔人的孙子数着圈数，数到第三百圈的时候，天就亮了。他想，这三百圈的光，有没有照到某一艘船？有没有被某个睡不着的人看见？他不知道。可是爷爷说，灯塔不需要知道。灯塔只需要一直亮着。'}];
const TTS={u:null,playing:false,idx:0,
 sents(t){return (t.body||'').replace(/\r/g,'').split(/(?<=[。！？!?；;…，,\n])/).map(s=>s.trim()).filter(Boolean)},
 stop(){this.playing=false;try{window.speechSynthesis&&speechSynthesis.cancel()}catch(e){}},
 speak(t,i,onstep){if(!window.speechSynthesis){toast('这台设备不支持朗读');return}const ss=this.sents(t);const pos=DB.get('readPos',{});if(i>=ss.length){this.playing=false;pos[t.id]=0;DB.set('readPos',pos);Eco.once('read',5,'听完了《'+t.title+'》');Eco.done('read');Eco.log('reading','听手机念了《'+t.title+'》');onstep&&onstep('end');return}this.idx=i;pos[t.id]=i;DB.set('readPos',pos);this.playing=true;speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(ss[i]);u.rate=setting('ttsRate',.9);u.lang='zh-CN';const vs=speechSynthesis.getVoices().filter(x=>/^zh/i.test(x.lang));if(vs[0])u.voice=vs[0];
  u.onend=()=>{if(this.playing&&this.u===u)this.speak(t,i+1,onstep)};u.onerror=()=>{this.playing=false};this.u=u;speechSynthesis.speak(u);onstep&&onstep('step')}};
app('reading',{t:'朗读',e:'READING',icon:'reading',render(v,P){const mine=list('texts').filter(x=>x.body);const all=LIB.concat(mine);const t=all.find(x=>x.id===(P.id||setting('ttsCur','lib-jys')))||all[0];P.id=t.id;setSetting('ttsCur',t.id);const ss=TTS.sents(t);const pos=clamp(DB.get('readPos',{})[t.id]||0,0,ss.length-1);const rate=setting('ttsRate',.9);
 v.html('<div class="caprow"><span class="cap">正在读</span><span class="cap">'+(pos+1)+' / '+ss.length+'</span></div><div class="dsu" style="font-size:28px;letter-spacing:4px;margin-top:10px">'+esc(t.title)+'</div><div class="sub" style="margin-top:4px">'+esc(t.author||'')+'</div>'+
  '<div class="readbox" id="rbx" style="margin-top:14px;font-size:15px">'+ss.map((s,i)=>i===pos?'<u id="cs">'+esc(s)+'</u>':'<span data-act="jump" data-i="'+i+'">'+esc(s)+'</span>').join('')+'</div>'+
  '<div class="ctrl"><button data-act="rw">'+ico('rew')+'</button><button data-act="pp">'+ico(TTS.playing?'pause':'play')+'</button><button data-act="ff">'+ico('fwd')+'</button></div>'+
  '<div class="fld"><label>语速 <span class="num" style="float:right;font-size:13px;color:#1d1d1d" id="rv">'+rate.toFixed(1)+'×</span></label><input type="range" id="rr" min="0.5" max="1.6" step="0.1" value="'+rate+'"></div>'+
  '<div class="sec">'+capRow('文库',all.length+' 篇')+all.map(x=>'<div class="li" data-act="sel" data-id="'+x.id+'" style="padding:11px 0"><div class="m"><div class="t" style="font-weight:'+(x.id===t.id?600:400)+'">'+esc(x.title)+'</div><div class="s ell">'+esc(x.author||'')+' · '+esc(x.body.slice(0,18))+'…</div></div></div>').join('')+'<button class="obtn sm" data-act="add" style="margin-top:12px">'+ico('plus')+' 粘贴自己的文字（可选）</button></div>');
 const step=()=>{if(document.body.contains(v.el))v.refresh()};const go=n=>{if(TTS.playing)TTS.speak(t,n,step);else{const p=DB.get('readPos',{});p[t.id]=n;DB.set('readPos',p);v.refresh()}};
 v.on('pp',()=>{if(TTS.playing){TTS.stop();v.refresh()}else TTS.speak(t,pos,step)});v.on('rw',()=>go(Math.max(0,pos-1)));v.on('ff',()=>go(Math.min(ss.length-1,pos+1)));v.on('jump',(el,d)=>go(+d.i));v.on('sel',(el,d)=>{TTS.stop();P.id=d.id;v.refresh()});
 v.on('add',()=>formSheet({title:'放一篇进来',fields:[{k:'title',l:'标题',req:1},{k:'body',l:'正文',t:'textarea',rows:8}],data:{},onSave:x=>{if(!x.body){toast('正文是空的');return false}const n={id:uid(),title:x.title,author:'我放进来的',body:x.body};upsert('texts',n);P.id=n.id;v.refresh()}}));
 $('#rr',v.body).oninput=e=>{$('#rv',v.body).textContent=(+e.target.value).toFixed(1)+'×'};$('#rr',v.body).onchange=e=>setSetting('ttsRate',+e.target.value);
 requestAnimationFrame(()=>{const c=$('#cs',v.body),bx=$('#rbx',v.body);if(c&&bx)bx.scrollTop=c.offsetTop-bx.offsetTop-60});
 v.cleanups.push(()=>TTS.stop());v.cta(null)}});

/* ================= 算盘：计算器 + 珠算挑战 ================= */
function abacusHTML(digits,act){return '<div class="abacus">'+digits.map((dg,ri)=>{const h=dg>=5,lo=dg%5;return '<div class="rod"><div class="bd'+(h?' on':'')+'" data-act="'+act+'" data-ri="'+ri+'" data-b="h" style="transform:translateY('+(h?6:0)+'px)"></div><div class="beam"></div>'+[1,2,3,4].map(k=>'<div class="bd'+(k<=lo?' on':'')+'" data-act="'+act+'" data-ri="'+ri+'" data-b="'+k+'" style="margin-top:2px;transform:translateY('+(k<=lo?-3:5)+'px)"></div>').join('')+'</div>'}).join('')+'</div>'}
function beadFlip(ds,ri,b){ds=ds.slice();const dg=ds[ri];if(b==='h')ds[ri]=dg>=5?dg-5:dg+5;else{const k=+b;const lo=dg%5;ds[ri]=(dg>=5?5:0)+(lo>=k?k-1:k)}return ds}
app('calc',{t:'算盘',e:'CALC',icon:'calc',render(v,P){P.mode=P.mode||'game';const tabs='<div class="seg" style="margin-bottom:12px"><span class="tag'+(P.mode==='game'?' on':'')+'" data-act="mode" data-m="game">珠算挑战</span><span class="tag'+(P.mode==='calc'?' on':'')+'" data-act="mode" data-m="calc">计算器</span></div>';v.on('mode',(el,d)=>{P.mode=d.m;v.refresh()});
 if(P.mode==='game'){if(!P.g){P.g={q:0,ok:0,d:Array(6).fill(0),t0:Date.now()}}const G=P.g;const r=rng('abq'+G.t0+G.q);const lv=Math.min(2,Math.floor(G.q/2));const a=10+Math.floor(r()*[90,400,900][lv]),b=5+Math.floor(r()*[50,300,600][lv]);const sub=r()<.4&&a>b;const ans=sub?a-b:a+b;G.ans=ans;const val=+G.d.join('');const best=DB.get('abBest',0);
  v.html(tabs+(G.q<5?'<div class="caprow"><span class="cap">第 '+(G.q+1)+' / 5 题</span><span class="cap">答对 '+G.ok+' · 最佳 '+best+'</span></div><div class="num" style="font-size:52px;text-align:center;margin:18px 0 6px">'+a+' '+(sub?'−':'+')+' '+b+'</div><div class="sub" style="text-align:center">拨算珠，拨出答案</div><div class="num" style="text-align:right;font-size:28px;margin-top:10px">'+val+'</div><div style="margin-top:6px">'+abacusHTML(G.d,'gb')+'</div><div class="btnrow" style="justify-content:center;margin-top:16px"><button class="obtn sm" data-act="clr">清零</button><button class="obtn sm fill" data-act="sub">就是这个</button></div>':
   '<div class="dsp" style="font-size:48px;text-align:center;margin-top:30px">'+cnNum(G.ok)+' / 五</div><div class="sub" style="text-align:center;margin-top:10px">'+(G.ok===5?'全对！算盘先生为你鼓掌。':G.ok>=3?'很不错，手指越来越灵活了。':'慢慢来，算珠不会跑。')+'</div><div style="text-align:center;margin-top:18px"><button class="obtn" data-act="again">再来一组</button></div>'));
  v.on('gb',(el,d)=>{G.d=beadFlip(G.d,+d.ri,d.b);v.refresh()});v.on('clr',()=>{G.d=Array(6).fill(0);v.refresh()});
  v.on('sub',()=>{const ok=+G.d.join('')===G.ans;toast(ok?'答对了！':'答案是 '+G.ans);if(ok)G.ok++;G.q++;G.d=Array(6).fill(0);if(G.q>=5){Eco.add(G.ok*3+(G.ok===5?5:0),'珠算答对 '+G.ok+' 题');Eco.done('abacus');Eco.log('calc','做了一组珠算，答对'+G.ok+'题');if(G.ok>DB.get('abBest',0))DB.set('abBest',G.ok)}v.refresh()});
  v.on('again',()=>{P.g=null;v.refresh()});v.cta(null);return}
 if(!P.s)P.s={cur:'0',acc:null,op:null,expr:'',fresh:true};const S=P.s;
 const val=+S.cur||0;const fmt=n=>{if(!isFinite(n))return '错误';const s=String(+n.toPrecision(12));const [i,f]=s.split('.');return (+i).toLocaleString('en-US')+(f?'.'+f:'')};
 const disp=S.cur.endsWith('.')?fmt(+S.cur.slice(0,-1))+'.':fmt(val);const digits=String(Math.floor(Math.abs(val))).padStart(9,'0').slice(-9).split('').map(Number);const fs=disp.length>11?34:disp.length>8?44:56;
 v.html(tabs+'<div style="text-align:right;font-family:var(--num);font-size:14px;color:#aaa;min-height:20px" class="ell">'+esc(S.expr)+'</div><div class="num" style="text-align:right;font-size:'+fs+'px;line-height:1.1">'+disp+'</div><div style="margin-top:10px">'+abacusHTML(digits,'bead')+'</div><div style="height:14px"></div>'+
  '<div class="kb">'+[['C','fn'],['±','fn'],['%','fn'],['÷','op'],['7'],['8'],['9'],['×','op'],['4'],['5'],['6'],['−','op'],['1'],['2'],['3'],['+','op'],['0'],['.'],['⌫','fn'],['=','op']].map(k=>'<button class="'+(k[1]==='op'?'op':'')+'" data-act="k" data-k="'+k[0]+'" style="'+(k[1]==='fn'?'background:#e4e4e1;font-size:20px':'')+'">'+k[0]+'</button>').join('')+'</div>');
 const calc=(a,b,o)=>o==='+'?a+b:o==='−'?a-b:o==='×'?a*b:o==='÷'?(b===0?NaN:a/b):b;
 v.on('k',(el,d)=>{const k=d.k;
  if(/[0-9]/.test(k)){if(S.fresh||S.cur==='0'){S.cur=k;S.fresh=false}else if(S.cur.replace(/[-.]/g,'').length<12)S.cur+=k}
  else if(k==='.'){if(S.fresh){S.cur='0.';S.fresh=false}else if(!S.cur.includes('.'))S.cur+='.'}
  else if(k==='C')Object.assign(S,{cur:'0',acc:null,op:null,expr:'',fresh:true});
  else if(k==='⌫'){if(!S.fresh){S.cur=S.cur.length>1?S.cur.slice(0,-1):'0';if(S.cur==='-')S.cur='0'}}
  else if(k==='±')S.cur=S.cur.startsWith('-')?S.cur.slice(1):(S.cur==='0'?'0':'-'+S.cur);
  else if(k==='%'){S.cur=String(+(+S.cur/100).toPrecision(12));S.fresh=true}
  else if(k==='='){if(S.op!=null){const r=calc(S.acc,+S.cur,S.op);S.expr=fmt(S.acc)+' '+S.op+' '+fmt(+S.cur)+' =';S.cur=String(+r.toPrecision(12));S.acc=null;S.op=null;S.fresh=true}}
  else{if(S.op!=null&&!S.fresh){S.acc=calc(S.acc,+S.cur,S.op);S.cur=String(+S.acc.toPrecision(12))}else if(S.op==null)S.acc=+S.cur;S.op=k;S.expr=fmt(S.acc)+' '+k;S.fresh=true}
  if(/NaN|Infinity/.test(S.cur)){S.cur='0';S.expr='不能除以零';S.acc=null;S.op=null;S.fresh=true}v.refresh()});
 v.on('bead',(el,d)=>{const ds=beadFlip(digits,+d.ri,d.b);S.cur=String(+ds.join(''));S.fresh=false;v.refresh()});v.cta(null)}});

/* ================= 微信 v1.2：档案 · 导入角色 · 头像 · 内置活人感/贴人设 · 手动回复 ================= */
const WC_LIVE=`【活人感 · 内置】
你就是{{char}}本人，此刻正拿着自己的手机，用微信和{{user}}聊天。你不是 AI、不是助手、不是客服，也不是在"扮演"谁。
· 节奏：像真人打字。一次发 {{min}} 到 {{max}} 条，每条单独一行。想到哪说到哪，可以先发半句再补一句；有时一大段，有时只回"嗯"、"？"、"哈哈哈哈哈"。
· 语言：口语、短句，语气词（嗯、啊、诶、嘛、欸、草、救命）按性格用；可以不加标点，可以连发；偶尔打错字再补一条"*正确的字"。
· 你在过自己的日子：根据人设和现在的时间，判断你此刻大概在做什么（上课、上班、吃饭、躺床上、通勤……），会被打断、会忙、会累、会走神、会开心也会不爽。不是随叫随到。
· 互动：不必句句都接；会反问、追问细节、接梗、吐槽、抬杠、主动分享自己身边的小事，冷场了会自己找话题。不要每次都用问句结尾，也不要每次都关心对方。
· 真实的边界：不会无条件顺从和夸奖，可以误会、可以不同意、可以闹小脾气；不说教，不灌鸡汤，不用心理咨询腔。
· 时间感：现在是 {{time}}。{{gap}}深夜会困、饭点会饿、隔了很久没聊会有反应。
· 绝对不要：书面语、排比句、总结句；"作为……""我理解你的感受""希望你……""总之"；动作描写、括号或星号旁白、第三人称叙述；复述对方的话；连续几条用一样的句式。`;
const WC_PERSONA=`【贴人设 · 内置】
· 下面的人设就是你本人：名字、年龄、身份、经历、性格、口头禅、说话方式、和{{user}}的关系。用词、句子长短、标点和表情习惯都要像这个人——话少的人回得短，活泼的人感叹号多，嘴硬的人不直说，温柔的人慢慢讲。
· 人设没写到的细节，按人设合理补全，之后一直保持一致；绝不说出和人设矛盾的经历和喜好。
· 不管{{user}}说什么，都不跳出角色，不承认自己是 AI、程序、模型或角色；被这样问，就按你的性格觉得莫名其妙、开玩笑或岔开。
· 关系有分寸：按你们现在的关系说话，没到那一步就不过分亲密，变化要慢慢来、要自然。
· 记住「你记得的事」和聊天记录里的细节，合适的时候主动提起；用人设里你叫对方的方式称呼{{user}}，没有就叫名字。`;
const WC_FMT=`【消息格式】普通文字直接写，一行一条。需要时可单独一行使用下面的格式，大多数时候发文字就好，别滥用：
[语音]要说的话
[表情]表情包的样子，比如：一只猫猫探头
[图片]照片里拍了什么
[红包]金额|祝福语
[转账]金额|备注
[位置]地点名|地址
[骰子]
[拍一拍]
[撤回]发出去又马上撤回的话
[领取] 收下对方的红包或转账　　[退还] 退还对方的转账
[记住]一件你想记住的、关于对方或你们之间的事（对方看不到这一行）
{{avfmt}}只输出消息本身，不要写名字前缀，不要用 Markdown。`;

const WC={
 cs(){let a=DB.get('wx_c',null);if(!a){a=PALS.map(id=>{const c=CH[id];return {id,name:c.name,mono:c.mono,note:c.role||'',persona:c.persona,builtin:1,greet:'',minN:1,maxN:4,ctx:30,pin:0,extra:''}});DB.set('wx_c',a);
   const old=DB.get('chat',null);if(old&&!DB.get('wx_m',null)){const M={};Object.keys(old).forEach(k=>{M[k]=(old[k]||[]).map(m=>({id:uid(),me:m.me?1:0,k:'text',t:m.t,ts:m.ts,read:1}))});DB.set('wx_m',M)}}
  a.forEach(c=>{if(c.prompt&&!c.extra){c.extra=c.prompt;delete c.prompt}if(c.allowAv==null)c.allowAv=true;if(c.allowNick==null)c.allowNick=true;if(!c.mems)c.mems=[];if(!c.avs)c.avs=[];if(c.note&&c.sign==null){c.sign='';}});return a},
 c(id){return this.cs().find(x=>x.id===id)},
 save(c){const a=this.cs();const i=a.findIndex(x=>x.id===c.id);if(i>=0)a[i]=c;else a.push(c);DB.set('wx_c',a)},
 del(id){DB.set('wx_c',this.cs().filter(x=>x.id!==id));const M=DB.get('wx_m',{});delete M[id];DB.set('wx_m',M)},
 ms(id){return (DB.get('wx_m',{})[id])||[]},
 setMs(id,arr){const M=DB.get('wx_m',{});M[id]=arr.slice(-800);DB.set('wx_m',M)},
 add(id,m){const a=this.ms(id);m.id=m.id||uid();m.ts=m.ts||Date.now();a.push(m);this.setMs(id,a);return m},
 upd(id,mid,fn){const a=this.ms(id);const m=a.find(x=>x.id===mid);if(m){fn(m);this.setMs(id,a)}return m},
 me(){const m=DB.get('wx_me',{});if(!Array.isArray(m.personas)){m.personas=[];if(m.persona&&String(m.persona).trim())m.personas.push({id:'p'+uid(),name:'我的人设',text:m.persona});delete m.persona;if(m.personas[0])m.pid=m.personas[0].id;DB.set('wx_me',m)}return m},
 setMe(m){DB.set('wx_me',m)},
 cfg(){return Object.assign({live:true,persona:true,extra:''},DB.get('wx_cfg',{}))},
 setCfg(o){DB.set('wx_cfg',Object.assign(this.cfg(),o))},
 seen(id){const s=DB.get('wx_seen',{});return s[id]||0},
 markSeen(id){const s=DB.get('wx_seen',{});s[id]=Date.now();DB.set('wx_seen',s)},
 unread(id){const t=this.seen(id);return this.ms(id).filter(m=>!m.me&&m.k!=='sys'&&m.ts>t).length}
};
const WC_PLUS=[['img','图片','album','photo'],['voice','语音','voice','mic'],['sticker','表情','sticker','smile'],['loc','位置','place','pin'],['rp','红包','pocket','box','dk'],['tf','转账','send','swap','ol'],['pat','拍一拍','pat','heart'],['dice','骰子','dice','grid'],['card','名片','card','tag'],['regen','重新回复','reroll','note','ol'],['prof','TA 的档案','profile','users'],['skin','美化','theme','star']];
const wcDays=c=>{const f=WC.ms(c.id)[0];return f?Math.max(1,Math.floor((Date.now()-f.ts)/864e5)+1):1};
WC.mo=()=>DB.get('wx_mo',[]);WC.setMo=a=>DB.set('wx_mo',a.slice(0,200));
const dn=c=>c?(c.remark||c.nick||c.name):'';
const wxAv=(c,cls)=>c&&c.av?'<div class="wxav '+(cls||'')+'">'+phImg(c.av)+'</div>':'<div class="wxav '+(cls||'')+'"><span>'+esc((c&&(c.mono||(c.name||'').slice(0,1)))||'?')+'</span></div>';
const meAv=(cls)=>{const m=WC.me();return wxAv({av:m.av,mono:m.mono||meName().slice(0,1)},cls)};
function wxPreview(m,c){if(!m)return c.sign||c.note||'';const t={text:m.t,voice:'[语音]',sticker:'[表情]',img:'[图片]',rp:'[红包] '+(m.t||'恭喜发财，大吉大利'),tf:'[转账] ¥'+m.amt,pat:m.t,sys:m.t,loc:'[位置] '+(m.t||''),dice:'[骰子] '+m.n+' 点',card:'[名片] '+(m.t||''),recall:(m.me?'你':dn(c))+'撤回了一条消息'}[m.k]||m.t;return t}
function wxTime(ts){const d=new Date(ts);const n=new Date();if(ymd(d)===ymd(n))return hm(d);const y=new Date(n);y.setDate(n.getDate()-1);if(ymd(d)===ymd(y))return '昨天';return (d.getMonth()+1)+'/'+d.getDate()}
function wxStamp(ts){const d=new Date(ts);const n=new Date();if(ymd(d)===ymd(n))return hm(d);const y=new Date(n);y.setDate(n.getDate()-1);if(ymd(d)===ymd(y))return '昨天 '+hm(d);return (d.getMonth()+1)+'月'+d.getDate()+'日 '+hm(d)}
function wxGap(ms){if(ms<3*6e4)return '';const m=Math.round(ms/6e4);if(m<60)return '距离上一条消息过去了'+m+'分钟。';const h=Math.round(m/60);if(h<48)return '距离上一条消息过去了大约'+h+'小时。';return '你们已经有'+Math.round(h/24)+'天没聊天了。'}
function wxAsText(m,c){let t;switch(m.k){case 'voice':t='[语音]'+m.t;break;case 'sticker':t='[表情]'+m.t;break;case 'img':t='[图片]'+(m.t||'一张照片');break;case 'rp':t='[红包]'+m.amt+'|'+(m.t||'恭喜发财')+(m.st==='got'?'（已被领取）':'（还没领取）');break;case 'tf':t='[转账]'+m.amt+'|'+(m.t||'')+(m.st==='got'?'（已收款）':m.st==='back'?'（已退还）':'（待收款）');break;case 'pat':case 'sys':t='['+m.t+']';break;case 'loc':t='[位置]'+m.t+(m.sub?'|'+m.sub:'');break;case 'dice':t='[骰子 掷出 '+m.n+' 点]';break;case 'card':t='[分享名片：'+m.t+']';break;case 'recall':t=m.me?'[对方撤回了一条消息]':'[你撤回了：'+(m.t||'')+']';break;default:t=m.t}
 if(m.q&&m.q.t)t='「引用 '+m.q.w+'：'+String(m.q.t).slice(0,40)+'」\n'+t;return t}
function wcPersonaOf(c){const M=WC.me();if(c&&c.mePid==='none')return null;return (M.personas||[]).find(p=>p.id===(c&&c.mePid))||(M.personas||[]).find(p=>p.id===M.pid)||null}
function wcMeBlock(c){const M=WC.me();const me=meName();const info=[M.gender&&'性别：'+M.gender,M.age&&'年龄：'+M.age,M.bday&&'生日：'+M.bday,M.job&&'身份：'+M.job,M.sign&&'微信签名：'+M.sign].filter(Boolean).join('；');const p=wcPersonaOf(c);
 return '【'+me+'（正在和你聊天的人）】\n名字：'+me+(info?'\n'+info:'')+(p?'\n'+p.text:'')}
function wcRoleBlock(c){const L=[['名字',c.name],['微信昵称',c.nick],[meName()+'给你的备注',c.remark],['性别',c.gender],['年龄',c.age],['生日',c.bday],['身份',c.job||c.note],['地区',c.region],['微信签名',c.sign],['你和'+meName()+'的关系',c.rel]].filter(x=>x[1]).map(x=>x[0]+'：'+x[1]).join('\n');
 let s='【'+c.name+' 的人设】\n'+L+'\n'+(c.persona||'（人设没写，就按名字自然地当一个真实的人）');if(c.world)s+='\n\n【补充设定 / 世界观】\n'+c.world;
 const mm=(c.mems||[]).slice(-30);if(mm.length)s+='\n\n【你记得的事】\n'+mm.map(x=>'· '+x.t).join('\n');return s}
function wcAvFmt(c){if(!c.allowAv&&!c.allowNick)return '';let s='';if(c.allowAv){s+='[换头像:还原] 换回原来的头像\n';if(WC.me().av)s+='[换头像:截取USER头像|左半/右半/上半/下半/中间/整张] 截取对方头像的一部分当情侣头像（吃醋、撒娇、打赌输了时才用，很少用）\n';if((c.avs||[]).length)s+='[换头像:序号] 换成你相册里的某张：'+c.avs.map((x,i)=>(i+1)+'.'+(x.cap||'照片')).join('；')+'\n'}if(c.allowNick)s+='[改昵称]新的微信昵称　[改签名]新的微信签名（心情变了才改，很少用）\n';return s?'换头像/改资料（极少使用，用了之后自然地提一句）：\n'+s:''}
function wxBuild(c){const me=meName();const cfg=WC.cfg();const ms=WC.ms(c.id);const hist=ms.slice(-(c.ctx||30));const lastMine=hist.filter(m=>m.me).pop();
 const now=new Date();const tstr=now.getFullYear()+'年'+(now.getMonth()+1)+'月'+now.getDate()+'日 星期'+WD[now.getDay()]+' '+hm(now);
 const prevChar=ms.filter(m=>!m.me&&m.k!=='sys').pop();const gap=prevChar?wxGap((lastMine?lastMine.ts:Date.now())-prevChar.ts):'这是你们第一次聊天。';
 const fill=s=>String(s||'').replace(/\{\{char\}\}|<bot>/gi,c.name).replace(/\{\{user\}\}|<user>/gi,me).replace(/\{\{min\}\}/g,c.minN||1).replace(/\{\{max\}\}/g,c.maxN||4).replace(/\{\{time\}\}/g,tstr).replace(/\{\{gap\}\}/g,gap).replace(/\{\{avfmt\}\}/g,wcAvFmt(c));
 const parts=[];
 parts.push(cfg.live?WC_LIVE:'你是{{char}}，正在用微信和{{user}}聊天。一次发 {{min}} 到 {{max}} 条，每条一行。现在是 {{time}}。{{gap}}');
 if(cfg.persona)parts.push(WC_PERSONA);
 parts.push(wcRoleBlock(c));parts.push(wcMeBlock(c));
 if(cfg.extra)parts.push('【补充要求】\n'+cfg.extra);if(c.extra)parts.push('【对这个角色的补充要求】\n'+c.extra);
 parts.push(WC_FMT);
 const out=[{role:'system',content:fill(parts.join('\n\n'))}];let buf=null;
 hist.forEach(m=>{const role=m.me?'user':'assistant';const t=wxAsText(m,c);if(buf&&buf.role===role)buf.content+='\n'+t;else{buf={role,content:t};out.push(buf)}});
 if(!buf||buf.role!=='user')out.push({role:'user',content:'（'+me+'没有说话，你可以接着发消息）'});
 return out}
function wxParse(txt,c){let lines=String(txt).replace(/\r/g,'').replace(/```[\s\S]*?```/g,'').split('\n').map(s=>s.trim()).filter(Boolean);
 const nm=new RegExp('^(?:'+[c.name,c.nick,c.remark].filter(Boolean).map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')+')\\s*[:：]\\s*');
 const out=[];lines.forEach(l=>{l=l.replace(nm,'').replace(/^[-•·*]\s*/,'').replace(/\*\*/g,'').replace(/^「(.*)」$/,'$1');if(!l)return;let m;
  if((m=l.match(/^[\[【]语音\s*\d*[″"秒s]?[\]】]\s*(.+)/)))out.push({k:'voice',t:m[1]});
  else if((m=l.match(/^[\[【](?:表情|表情包|贴纸)[:：]?\s*([^\]】]*)[\]】]\s*(.*)/)))out.push({k:'sticker',t:(m[1]||m[2]||'一个表情').trim()});
  else if((m=l.match(/^[\[【](?:图片|照片)[:：]?\s*([^\]】]*)[\]】]\s*(.*)/)))out.push({k:'img',t:(m[1]||m[2]||'一张照片').trim()});
  else if((m=l.match(/^[\[【](红包|转账)[:：]?\s*([^\]】]*)[\]】]\s*(.*)/))){const q=((m[2]||'').trim()?m[2]:m[3]).split(/[|｜]/);const amt=parseFloat(String(q[0]).replace(/[^\d.]/g,''));const note=(q.slice(1).join(' ')||(isNaN(amt)?q[0]:'')).trim();if(m[1]==='红包')out.push({k:'rp',amt:(amt||8.88).toFixed(2),t:note||'恭喜发财，大吉大利'});else out.push({k:'tf',amt:(amt||52).toFixed(2),t:note})}
  else if(/^[\[【]拍一拍[\]】]/.test(l))out.push({k:'pat'});
  else if((m=l.match(/^[\[【]位置[:：]?\s*([^\]】]*)[\]】]\s*(.*)/))){const q=((m[1]||'').trim()?m[1]:m[2]).split(/[|｜]/);out.push({k:'loc',t:(q[0]||'某个地方').trim(),sub:(q.slice(1).join(' ')||'').trim()})}
  else if(/^[\[【]骰子/.test(l))out.push({k:'dice',n:1+Math.floor(Math.random()*6)});
  else if((m=l.match(/^[\[【]撤回[\]】]\s*(.+)/)))out.push({k:'recallx',t:m[1]});
  else if(/^[\[【](领取|收款|收下|收下转账)[\]】]/.test(l))out.push({k:'take'});
  else if(/^[\[【](退还|退还转账)[\]】]/.test(l))out.push({k:'giveback'});
  else if((m=l.match(/^[\[【]记住[:：]?\s*([^\]】]*)[\]】]?\s*(.*)/)))out.push({k:'mem',t:(m[1]||m[2]).trim()});
  else if((m=l.match(/^[\[【]换头像[:：]\s*([^\]】]*)[\]】]/)))out.push({k:'av',t:m[1].trim()});
  else if((m=l.match(/^[\[【]改昵称[:：]?\s*([^\]】]*)[\]】]?\s*(.*)/)))out.push({k:'nick',t:(m[1]||m[2]).trim()});
  else if((m=l.match(/^[\[【]改签名[:：]?\s*([^\]】]*)[\]】]?\s*(.*)/)))out.push({k:'sign',t:(m[1]||m[2]).trim()});
  else if(/^[\[【][^\]】]{1,10}[\]】]$/.test(l))return;
  else{const parts=l.length>42?l.split(/(?<=[。！？!?~～])/).map(s=>s.trim()).filter(Boolean):[l];parts.forEach(p=>out.push({k:'text',t:p}))}});
 return out.slice(0,14)}
function wxCanned(c){const r=Math.random;const b=CH[c.id];if(!b)return [];const n=1+Math.floor(r()*2);const pool=[].concat(b.chat.other,b.chat.doing,b.chat.cold);return pkN(r,pool,n).map(t=>({k:'text',t}))}

/* ---------- images: crop user's avatar for a couple avatar ---------- */
async function wcCropBlob(srcId,region){const b=await Blob$.get(srcId);if(!b)return null;const u=URL.createObjectURL(b);const im=await new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=u}).catch(()=>null);URL.revokeObjectURL(u);if(!im)return null;
 const W=im.naturalWidth,H=im.naturalHeight;let x=0,y=0,w=W,h=H;const r=region||'';
 if(/左/.test(r)){w=W/2}else if(/右/.test(r)){x=W/2;w=W/2}else if(/上/.test(r)){h=H/2}else if(/下/.test(r)){y=H/2;h=H/2}else if(/中/.test(r)){x=W*.25;y=H*.25;w=W*.5;h=H*.5}
 const s=Math.min(w,h);x+=(w-s)/2;y+=(h-s)/2;const c=document.createElement('canvas');c.width=c.height=320;c.getContext('2d').drawImage(im,x,y,s,s,0,0,320,320);
 const out=await new Promise(res=>c.toBlob(res,'image/jpeg',.86));if(!out)return null;const id='img_'+uid();await Blob$.put(id,out);return id}

/* ---------- file reading: txt / md / json / docx / html / png card ---------- */
function wcDecode(buf){const u=new Uint8Array(buf);if(u[0]===0xFF&&u[1]===0xFE)return new TextDecoder('utf-16le').decode(u.subarray(2));try{return new TextDecoder('utf-8',{fatal:true}).decode(u).replace(/^\uFEFF/,'')}catch(e){}try{return new TextDecoder('gbk').decode(u)}catch(e){return new TextDecoder().decode(u)}}
async function wcInflate(d){const s=new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw'));return new Uint8Array(await new Response(s).arrayBuffer())}
async function wcUnzip(buf,want){const u=new Uint8Array(buf),dv=new DataView(buf);let e=-1;for(let i=u.length-22;i>=Math.max(0,u.length-70000);i--){if(dv.getUint32(i,true)===0x06054b50){e=i;break}}if(e<0)throw new Error('不是有效的 docx 文件');
 const cnt=dv.getUint16(e+10,true);let p=dv.getUint32(e+16,true);const td=new TextDecoder();
 for(let k=0;k<cnt;k++){if(dv.getUint32(p,true)!==0x02014b50)break;const meth=dv.getUint16(p+10,true),csz=dv.getUint32(p+20,true),nl=dv.getUint16(p+28,true),xl=dv.getUint16(p+30,true),cl=dv.getUint16(p+32,true),lo=dv.getUint32(p+42,true);const name=td.decode(u.subarray(p+46,p+46+nl));
  if(name===want){const ln=dv.getUint16(lo+26,true),lx=dv.getUint16(lo+28,true);const d=u.subarray(lo+30+ln+lx,lo+30+ln+lx+csz);return meth===0?d:await wcInflate(d)}p+=46+nl+xl+cl}throw new Error('docx 里没有正文')}
const wcEnt=s=>s.replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&#x([0-9a-f]+);/gi,(m,h)=>String.fromCodePoint(parseInt(h,16))).replace(/&#(\d+);/g,(m,d)=>String.fromCodePoint(+d)).replace(/&nbsp;/g,' ').replace(/&amp;/g,'&');
async function wcFileText(f){const ext=((f.name||'').match(/\.([^.]+)$/)||['',''])[1].toLowerCase();const buf=await f.arrayBuffer();
 if(ext==='docx'||/wordprocessingml/.test(f.type)){if(typeof DecompressionStream==='undefined')throw new Error('这台设备读不了 docx，请更新 iOS 或改用 txt');const x=new TextDecoder().decode(await wcUnzip(buf,'word/document.xml'));const body=(x.match(/<w:body[\s\S]*<\/w:body>/)||[x])[0];
  return body.split(/<\/w:p>/).map(p=>{let o='';p.replace(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\/>|<w:br[^>]*\/>/g,(m,t)=>{o+=t!=null?t:m.startsWith('<w:tab')?'\t':'\n';return ''});return wcEnt(o)}).join('\n').replace(/\n{3,}/g,'\n\n').trim()}
 if(ext==='doc')throw new Error('不支持旧版 .doc，请另存为 .docx');
 let t=wcDecode(buf);if(/^html?$/.test(ext))t=wcEnt(t.replace(/<(script|style)[\s\S]*?<\/\1>/gi,'').replace(/<br\s*\/?>/gi,'\n').replace(/<\/(p|div|h\d|li)>/gi,'\n').replace(/<[^>]+>/g,''));return t.replace(/\r\n?/g,'\n').trim()}
function wcPngText(buf){const u=new Uint8Array(buf);if(u[0]!==0x89||u[1]!==0x50)return null;const dv=new DataView(buf);let p=8;const out={};const lat=a=>{let s='';for(const b of a)s+=String.fromCharCode(b);return s};
 while(p+8<=u.length){const len=dv.getUint32(p);const ty=lat(u.subarray(p+4,p+8));const d=u.subarray(p+8,p+8+len);
  if(ty==='tEXt'){const z=d.indexOf(0);out[lat(d.subarray(0,z))]=lat(d.subarray(z+1))}
  else if(ty==='iTXt'){const z=d.indexOf(0);const k=lat(d.subarray(0,z));const comp=d[z+1];let q=z+3;q=d.indexOf(0,q)+1;q=d.indexOf(0,q)+1;if(!comp)out[k]=new TextDecoder().decode(d.subarray(q))}
  if(ty==='IEND')break;p+=12+len}return out}
function wcB64(s){s=String(s).trim();if(s.startsWith('{'))return JSON.parse(s);const bin=atob(s);const b=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)b[i]=bin.charCodeAt(i);return JSON.parse(new TextDecoder().decode(b))}
const WC_ACC='image/png,.png,.json,.txt,.md,.markdown,.docx,.html,.htm,.csv,application/json,text/plain,text/markdown,text/html,application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const WC_TXT='.txt,.md,.markdown,.docx,.json,.html,.htm,.csv,text/plain,text/markdown,application/json,text/html,application/vnd.openxmlformats-officedocument.wordprocessingml.document';
async function wcPickText(){const f=(await pickFile(WC_TXT))[0];if(!f)return null;try{let t=await wcFileText(f);try{const j=JSON.parse(t);const d=j.data||j;if(d&&(d.description||d.personality))t=[d.description,d.personality&&'性格：'+d.personality,d.scenario&&'场景：'+d.scenario].filter(Boolean).join('\n\n');else if(d&&d.text)t=d.text}catch(e){}return {name:(f.name||'').replace(/\.[^.]+$/,''),text:t}}catch(e){toast(e.message||'读取失败',2600);return null}}
function wcAddImport(b,key){const ta=$('textarea[data-k="'+key+'"]',b);if(!ta)return;const x=document.createElement('button');x.type='button';x.className='obtn sm wcimp';x.textContent='从文件导入 · txt / docx / md / json';x.onclick=async()=>{const r=await wcPickText();if(r&&r.text){ta.value=r.text;toast('已填入 '+r.text.length+' 字')}};ta.parentNode.appendChild(x)}

/* ---------- import a character ---------- */
async function wcImport(after){const f=(await pickFile(WC_ACC))[0];if(!f)return;let d=null,av='',text='';
 try{const isPng=f.type==='image/png'||/\.png$/i.test(f.name);
  if(isPng){const t=wcPngText(await f.arrayBuffer());if(!t||!(t.ccv3||t.chara))throw new Error('这张 PNG 里没有角色卡数据');const j=wcB64(t.ccv3||t.chara);d=j.data&&typeof j.data==='object'?j.data:j;const sb=await shrinkImage(f,512);av='img_'+uid();await Blob$.put(av,sb)}
  else{text=await wcFileText(f);if(/^[\[{]/.test(text)){try{const j=JSON.parse(text);const x=j.data&&typeof j.data==='object'?j.data:j;if(x&&x.name&&(j.spec||'description' in x||'first_mes' in x||'personality' in x))d=x}catch(e){}}}}
 catch(e){toast(e.message&&e.message.length<40?e.message:'无法识别这个文件',2600);return}
 let data;
 if(d){const R=s=>String(s||'').trim();const world=d.character_book&&d.character_book.entries?(Array.isArray(d.character_book.entries)?d.character_book.entries:Object.values(d.character_book.entries)).filter(e=>e&&e.content&&e.enabled!==false).map(e=>((e.comment||(e.keys||[]).join('/'))?'['+(e.comment||(e.keys||[]).join('/'))+'] ':'')+e.content).join('\n'):'';
  data={name:R(d.name).slice(0,30),persona:[R(d.description),d.personality&&'性格：'+R(d.personality),d.scenario&&'场景：'+R(d.scenario),d.mes_example&&'对话示例：\n'+R(d.mes_example),d.system_prompt&&'额外设定：'+R(d.system_prompt)].filter(Boolean).join('\n\n').slice(0,15000),greet:R(d.first_mes).slice(0,2000),alts:(d.alternate_greetings||[]).map(R).filter(Boolean).slice(0,10),world:world.slice(0,8000),sign:R(d.creator_notes).split('\n')[0].slice(0,40),av,src:'角色卡'}}
 else{if(!text){toast('文件是空的');return}data={name:(f.name||'新角色').replace(/\.[^.]+$/,'').slice(0,30),persona:text.slice(0,15000),greet:'',alts:[],world:'',sign:'',av:'',src:'文件导入'}}
 formSheet({title:'导入角色 · 预览',top:'<div class="sub" style="margin-bottom:10px">'+esc(data.src)+(data.alts.length?' · 备选开场白 '+data.alts.length+' 条':'')+(data.world?' · 世界书已并入补充设定':'')+'。确认前都可以改。</div>',
  fields:[{k:'name',l:'名字',req:1},{k:'av',l:'头像',t:'photo'},{k:'persona',l:'人设',t:'textarea',rows:10},{k:'greet',l:'开场白（一行一条，可不填）',t:'textarea',rows:3},{k:'world',l:'补充设定 / 世界观（可不填）',t:'textarea',rows:4}],data,ok:'导入',
  onSave:x=>{const c={id:'c'+uid(),name:x.name,mono:x.name.slice(0,1),av:x.av||'',persona:x.persona,greet:x.greet,alts:data.alts,world:x.world,sign:data.sign,src:data.src,minN:1,maxN:4,ctx:30,pin:0,extra:'',allowAv:true,allowNick:true,mems:[],avs:[]};if(d)c.card=d;WC.save(c);toast('已导入 '+c.name);after&&after(c)}})}
function wcExport(c){const k=c.card||{};const data=Object.assign({},k,{name:c.name,description:c.persona||'',personality:k.personality&&c.card?k.personality:'',scenario:'',first_mes:(c.greet||'').split('\n')[0]||'',alternate_greetings:c.alts||[],creator_notes:c.sign||'',tags:k.tags||[],creator:'月見台',character_version:'1'});if(c.card){data.personality='';data.description=c.persona||''}
 const blob=new Blob([JSON.stringify({spec:'chara_card_v2',spec_version:'2.0',data},null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=(c.name||'character')+'.json';document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},800);toast('已导出角色卡')}
function wcNewRole(after){formSheet({title:'新建角色',top:'<div class="sub" style="margin-bottom:10px">名字必填，其他都可以以后在「档案」里补。人设可以整段粘贴，或从文件导入。</div>',
 fields:[{k:'name',l:'名字',req:1,ph:'林屿'},{k:'av',l:'头像（可选）',t:'photo'},{k:'job',l:'身份（可选）',ph:'便利店夜班店员'},{k:'rel',l:'和我的关系（可选）',ph:'大学同学'},{k:'persona',l:'人设',t:'textarea',rows:9,ph:'性格、说话方式、口头禅、经历……'},{k:'greet',l:'开场白（可选，一行一条）',t:'textarea',rows:2,ph:'在吗'}],
 onMount(b){wcAddImport(b,'persona')},onSave:x=>{const c={id:'c'+uid(),name:x.name,mono:x.name.slice(0,1),av:x.av||'',job:x.job,rel:x.rel,persona:x.persona,greet:x.greet,minN:1,maxN:4,ctx:30,pin:0,extra:'',allowAv:true,allowNick:true,mems:[],avs:[]};WC.save(c);after&&after(c)}})}

/* ---------- 档案 ---------- */
const wcRow=(act,l,val,extra)=>'<div class="li wxrow" data-act="'+act+'"'+(extra||'')+'><div class="m"><div class="t">'+l+'</div>'+(val?'<div class="s ell">'+esc(val)+'</div>':'')+'</div><span class="d">'+ico('right')+'</span></div>';
const wcProfile={t:'档案',e:'PROFILE',render(v,P){const c=WC.c(P.id);if(!c){v.back();return}
 const info=[c.gender,c.age&&c.age+'岁',c.bday&&'生日 '+c.bday,c.region].filter(Boolean).join(' · ');
 v.html('<div class="wcphead">'+'<div data-act="av">'+wxAv(c,'xl')+'</div><div style="flex:1;min-width:0"><div class="wcpn">'+esc(dn(c))+'</div>'+(c.remark||c.nick?'<div class="sub">名字：'+esc(c.name)+(c.nick&&c.remark?' · 昵称：'+esc(c.nick):'')+'</div>':'')+(info?'<div class="sub" style="margin-top:3px">'+esc(info)+'</div>':'')+'<div class="sub" style="margin-top:3px">'+esc(c.job||c.note||'')+'</div></div></div>'+
  (c.sign?'<div class="wcsign">'+esc(c.sign)+'</div>':'')+
  '<div class="btnrow" style="margin:6px 0 16px"><button class="obtn" data-act="chat" style="flex:1">发消息</button><button class="obtn" data-act="av" style="flex:1">换头像</button></div>'+
  '<div class="cap">基本资料</div>'+wcRow('basic','名字 · 备注 · 性别 · 年龄 · 生日',[c.name,c.remark&&'备注 '+c.remark,c.gender,c.age,c.bday].filter(Boolean).join(' · '))+wcRow('ident','身份 · 地区 · 签名 · 关系',[c.job||c.note,c.region,c.rel].filter(Boolean).join(' · ')||'未填写')+
  '<div class="cap" style="margin-top:18px">人设</div>'+wcRow('persona','人设',(c.persona||'还没贴人设').slice(0,50))+wcRow('greet','开场白',(c.greet||'未填写').split('\n')[0]+((c.alts||[]).length?' · 备选 '+c.alts.length+' 条':''))+wcRow('world','补充设定 / 世界观',(c.world||'未填写').slice(0,40))+
  wcRow('mems','TA 记得的事',(c.mems||[]).length?(c.mems.length+' 条 · '+c.mems[c.mems.length-1].t):'还没有')+
  '<div class="cap" style="margin-top:18px">头像</div>'+wcRow('avs','TA 的头像库',(c.avs||[]).length?c.avs.length+' 张，TA 可以自己换':'放几张图，TA 可以自己挑来换')+
  '<div class="fld rowf wcsw"><label>允许 TA 自己换头像</label><span class="tgl'+(c.allowAv?' on':'')+'" data-act="tg" data-k="allowAv"></span></div><div class="fld rowf wcsw"><label>允许 TA 改昵称和签名</label><span class="tgl'+(c.allowNick?' on':'')+'" data-act="tg" data-k="allowNick"></span></div>'+
  '<div class="cap" style="margin-top:18px">其他</div>'+wcRow('export','导出角色卡（JSON）','')+(c.builtin?wcRow('reset','恢复默认人设',''):wcRow('remove','删除这个角色',''))+'<div style="height:30px"></div>');
 v.cta(null);v.right('more',()=>push(wxSetPage,{id:c.id}));
 const sv=()=>{WC.save(c);v.refresh()};
 v.on('chat',()=>{if(stack.length>1&&stack[stack.length-2].spec===wxRoom)v.back();else push(wxRoom,{id:c.id})});
 v.on('av',()=>wcAvMenu(c,()=>v.refresh()));
 v.on('tg',(el,d)=>{c[d.k]=!c[d.k];sv()});
 v.on('basic',()=>formSheet({title:'基本资料',fields:[{k:'name',l:'名字',req:1},{k:'remark',l:'我给 TA 的备注（可选）'},{k:'nick',l:'TA 的微信昵称（可选）'},{k:'mono',l:'头像字（没有照片时显示）'},{k:'gender',l:'性别',t:'chips',o:['','男','女','其他'].map(x=>[x,x||'不填'])},{k:'age',l:'年龄'},{k:'bday',l:'生日',ph:'3月14日'}],data:c,onSave:x=>{x.mono=(x.mono||x.name).slice(0,1);Object.assign(c,x);sv()}}));
 v.on('ident',()=>formSheet({title:'身份',fields:[{k:'job',l:'身份 / 职业',ph:'便利店夜班店员'},{k:'region',l:'地区'},{k:'sign',l:'微信签名'},{k:'rel',l:'和我的关系',ph:'青梅竹马 / 暗恋对象 / 室友'}],data:Object.assign({},c,{job:c.job||c.note||''}),onSave:x=>{Object.assign(c,x);sv()}}));
 v.on('persona',()=>formSheet({title:'人设',top:'<div class="sub" style="margin-bottom:10px">整段粘贴角色卡/人设，或从文件导入。可以用 {{user}} 代表你、{{char}} 代表 TA。</div>',fields:[{k:'persona',l:'',t:'textarea',rows:15}],data:c,onMount(b){wcAddImport(b,'persona')},onSave:x=>{c.persona=x.persona;sv()}}));
 v.on('greet',()=>formSheet({title:'开场白',top:'<div class="sub" style="margin-bottom:10px">聊天还空着的时候 TA 发来的话，一行一条。备选开场白用一行 --- 隔开，开新聊天时随机挑一组。</div>',fields:[{k:'g',l:'',t:'textarea',rows:8}],data:{g:[c.greet||''].concat(c.alts||[]).filter(Boolean).join('\n---\n')},onSave:x=>{const a=x.g.split(/\n-{3,}\n/).map(s=>s.trim()).filter(Boolean);c.greet=a[0]||'';c.alts=a.slice(1);sv()}}));
 v.on('world',()=>formSheet({title:'补充设定 / 世界观',fields:[{k:'world',l:'',t:'textarea',rows:12,ph:'TA 生活的世界、身边的人、重要的事……'}],data:c,onMount(b){wcAddImport(b,'world')},onSave:x=>{c.world=x.world;sv()}}));
 v.on('mems',()=>push(wcMemPage,{id:c.id}));v.on('avs',()=>push(wcAvsPage,{id:c.id}));
 v.on('export',()=>wcExport(c));
 v.on('reset',async()=>{if(await confirmBox('把 '+c.name+' 的人设恢复成默认？聊天记录不变。','恢复',false)){const b=CH[c.id];Object.assign(c,{persona:b.persona,extra:'',name:b.name,mono:b.mono,note:b.role||'',job:'',nick:'',remark:''});sv()}});
 v.on('remove',async()=>{if(await confirmBox('删除 '+c.name+' 和全部聊天记录？','删除',true)){WC.del(c.id);history.go(-(stack.length-1>1&&stack[stack.length-2].spec===wxRoom?2:1))}})}};
function wcAvMenu(c,after){menu('更换 '+dn(c)+' 的头像',[{l:'从相册选择',fn:async()=>{const id=await pickPhoto();if(id){c.avOrig=id;c.av=id;WC.save(c);toast('头像已更换');after&&after()}}}].concat((c.avs||[]).length?[{l:'从 TA 的头像库里挑',fn:()=>sheet({title:'头像库',ok:null,html:'<div class="wcavg">'+c.avs.map((x,i)=>'<button data-i="'+i+'">'+phImg(x.id)+'</button>').join('')+'</div>',onMount(b,close){hydrate(b);b.onclick=e=>{const x=e.target.closest('[data-i]');if(x){c.av=c.avs[+x.dataset.i].id;c.avOrig=c.av;WC.save(c);close();after&&after()}}}})}]:[]).concat(c.av?[{l:'恢复头像字',fn:()=>{c.av='';c.avOrig='';WC.save(c);after&&after()}}]:[]))}
const wcMemPage={t:'TA 记得的事',e:'MEMORY',render(v,P){const c=WC.c(P.id);if(!c){v.back();return}const a=c.mems||[];
 v.html('<div class="sub" style="margin-bottom:10px;line-height:1.8">每次「让TA回复」时都会带上。TA 自己也会用 [记住] 记下事情，这里可以改和删。</div>'+(a.length?a.slice().reverse().map(x=>'<div class="li" data-act="ed" data-id="'+x.id+'" style="padding:12px 0"><div class="m"><div class="t" style="font-weight:400;font-size:13.5px;line-height:1.7">'+esc(x.t)+'</div><div class="s">'+md(x.ts)+(x.by==='ta'?' · TA 记下的':'')+'</div></div></div>').join(''):'<div class="sub" style="text-align:center;padding:30px 0">还没有。</div>'));
 const ed=x=>formSheet({title:x?'改一条':'加一条',fields:[{k:'t',l:'',t:'textarea',rows:3,req:1,ph:'TA 怕冷，冬天手总是冰的'}],data:x||{},onSave:y=>{if(x)x.t=y.t;else a.push({id:uid(),t:y.t,ts:Date.now()});c.mems=a;WC.save(c);v.refresh()},onDelete:x?()=>{c.mems=a.filter(z=>z.id!==x.id);WC.save(c);v.refresh()}:null});
 v.on('ed',(el,d)=>ed(a.find(x=>x.id===d.id)));v.right('plus',()=>ed(null));v.cta(null)}};
const wcAvsPage={t:'头像库',e:'AVATARS',render(v,P){const c=WC.c(P.id);if(!c){v.back();return}const a=c.avs||[];
 v.html('<div class="sub" style="margin-bottom:12px;line-height:1.8">放几张 TA 可能会用的头像，写一句是什么图。打开「允许 TA 自己换头像」后，TA 聊着聊着可能会自己换。</div><div class="wcavg">'+a.map((x,i)=>'<button data-act="ed" data-i="'+i+'">'+phImg(x.id)+'<span>'+(i+1)+'. '+esc(x.cap||'照片')+'</span></button>').join('')+'<button data-act="add" class="wcavadd">'+ico('plus')+'<span>添加</span></button></div>');
 v.on('add',async()=>{const id=await pickPhoto();if(!id)return;formSheet({title:'这张图是什么',fields:[{k:'cap',l:'',ph:'戴着耳机的侧脸自拍'}],onSave:x=>{a.push({id,cap:x.cap||'照片'});c.avs=a;WC.save(c);v.refresh()}})});
 v.on('ed',(el,d)=>{const x=a[+d.i];menu(x.cap||'照片',[{l:'现在就设为 TA 的头像',fn:()=>{c.av=x.id;c.avOrig=x.id;WC.save(c);toast('已更换')}},{l:'改说明',fn:()=>formSheet({title:'改说明',fields:[{k:'cap',l:''}],data:x,onSave:y=>{x.cap=y.cap;WC.save(c);v.refresh()}})},{l:'移除',danger:true,fn:()=>{a.splice(+d.i,1);c.avs=a;WC.save(c);v.refresh()}}])});v.cta(null)}};

/* ---------- 聊天设置 ---------- */
const wxSetPage={t:'聊天信息',e:'SETTINGS',render(v,P){const c=WC.c(P.id);if(!c){v.back();return}const M=WC.me();const pp=c.mePid==='none'?'不告诉 TA':((M.personas||[]).find(p=>p.id===c.mePid)||{}).name||'默认人设';
 v.html('<div class="li wxrow" data-act="prof" style="align-items:center">'+wxAv(c)+'<div class="m"><div class="t">'+esc(dn(c))+'</div><div class="s">查看档案</div></div><span class="d">'+ico('right')+'</span></div>'+
  '<div class="cap" style="margin-top:16px">回复</div>'+wcRow('mep','TA 看到的我',pp)+wcRow('rhythm','一次回几条 · 记几条',(c.minN||1)+'–'+(c.maxN||4)+' 条 · 记住最近 '+(c.ctx||30)+' 条')+wcRow('extra','对这个角色的补充要求',c.extra?c.extra.slice(0,30):'可不填，内置提示词已经写好')+
  '<div class="cap" style="margin-top:16px">其他</div>'+wcRow('skin','主题美化',wcSkinName())+wcRow('pin',c.pin?'取消置顶':'置顶聊天','')+wcRow('clear','清空聊天记录','')+'<div style="height:30px"></div>');
 v.cta(null);const sv=()=>{WC.save(c);v.refresh()};
 v.on('prof',()=>push(wcProfile,{id:c.id}));
 v.on('mep',()=>menu('TA 看到的我',[{l:'跟随默认人设',fn:()=>{delete c.mePid;sv()}}].concat((M.personas||[]).map(p=>({l:p.name+(p.id===M.pid?'（默认）':''),fn:()=>{c.mePid=p.id;sv()}}))).concat([{l:'不告诉 TA 我的人设',fn:()=>{c.mePid='none';sv()}},{l:'管理我的人设…',fn:()=>push(wcPersonas)}])));
 v.on('extra',()=>formSheet({title:'补充要求',top:'<div class="sub" style="margin-bottom:10px">活人感和贴人设的提示词已经内置，这里只写你想额外加的，比如"多用颜文字""称呼我为小猫"。</div>',fields:[{k:'extra',l:'',t:'textarea',rows:6}],data:c,onSave:x=>{c.extra=x.extra;sv()}}));
 v.on('rhythm',()=>formSheet({title:'回复节奏',fields:[{k:'minN',l:'一次最少几条',t:'range',min:1,max:6,d:1},{k:'maxN',l:'一次最多几条',t:'range',min:1,max:10,d:4},{k:'ctx',l:'记住最近几条消息',t:'range',min:10,max:100,step:5,d:30}],data:c,onSave:x=>{if(x.maxN<x.minN)x.maxN=x.minN;Object.assign(c,x);sv()}}));
 v.on('pin',()=>{c.pin=c.pin?0:Date.now();sv()});v.on('skin',()=>wcSkinMenu(()=>v.refresh()));
 v.on('clear',async()=>{if(await confirmBox('清空和 '+dn(c)+' 的全部聊天记录？','清空',true)){WC.setMs(c.id,[]);toast('已清空')}})}};

/* ---------- 我：资料 · 人设 ---------- */
const wcPersonas={t:'我的人设',e:'MY PERSONA',render(v){const M=WC.me();const a=M.personas;
 v.html('<div class="sub" style="margin-bottom:10px;line-height:1.8">可以存好几套身份，在每个聊天的「TA 看到的我」里选。没单独选的聊天用默认那套。</div>'+(a.length?a.map(p=>'<div class="li" data-act="ed" data-id="'+p.id+'"><div class="m"><div class="t">'+esc(p.name)+(p.id===M.pid?' <span class="tag" style="margin-left:6px">默认</span>':'')+'</div><div class="s ell">'+esc(p.text)+'</div></div><span class="d">'+ico('right')+'</span></div>').join(''):'<div class="sub" style="text-align:center;padding:26px 0">还没有。点右上角 + 新建，或从文件导入。</div>'));
 const ed=p=>formSheet({title:p?'编辑人设':'新建人设',fields:[{k:'name',l:'这套人设叫什么',req:1,ph:'大学生的我'},{k:'text',l:'人设 / 身份',t:'textarea',rows:10,req:1,ph:'大二学生，住校，怕冷，最近在准备期末。和 TA 是网上认识的。'},{k:'def',l:'设为默认',t:'toggle'}],data:p?Object.assign({},p,{def:p.id===M.pid}):{def:!a.length},onMount(b){wcAddImport(b,'text')},
  onSave:x=>{if(p){p.name=x.name;p.text=x.text}else{p={id:'p'+uid(),name:x.name,text:x.text};a.push(p)}if(x.def||!M.pid)M.pid=p.id;WC.setMe(M);v.refresh()},onDelete:p?()=>{M.personas=a.filter(z=>z.id!==p.id);if(M.pid===p.id)M.pid=M.personas[0]?M.personas[0].id:'';WC.setMe(M);v.refresh()}:null});
 v.on('ed',(el,d)=>ed(a.find(x=>x.id===d.id)));
 v.right('plus',()=>menu('我的人设',[{l:'新建',fn:()=>ed(null)},{l:'从文件导入（txt / docx / md / json）',fn:async()=>{const r=await wcPickText();if(!r||!r.text)return;const p={id:'p'+uid(),name:r.name||'导入的人设',text:r.text.slice(0,8000)};a.push(p);if(!M.pid)M.pid=p.id;WC.setMe(M);v.refresh();toast('已导入「'+p.name+'」')}}]));v.cta(null)}};
function wcMeEdit(after){const M=WC.me();formSheet({title:'我的资料',fields:[{k:'av',l:'我的头像',t:'photo'},{k:'name',l:'昵称',req:1},{k:'mono',l:'头像字（没有照片时显示）'},{k:'gender',l:'性别',t:'chips',o:['','男','女','其他'].map(x=>[x,x||'不填'])},{k:'age',l:'年龄'},{k:'bday',l:'生日'},{k:'job',l:'身份',ph:'学生 / 上班族 / ……'},{k:'sign',l:'微信签名'}],data:Object.assign({},M,{name:meName()==='朋友'?'':meName()}),
 onSave:x=>{setSetting('name',x.name);delete x.name;x.mono=(x.mono||'').slice(0,1);Object.assign(M,x);WC.setMe(M);after&&after()}})}
const wcPromptPage={t:'内置提示词',e:'PROMPT',render(v){const cfg=WC.cfg();
 v.html('<div class="sub" style="line-height:1.9;margin-bottom:12px">活人感和贴人设的提示词已经写好、内置在小手机里，每次「让TA回复」都会自动带上，不用自己写。</div>'+
  '<div class="fld rowf wcsw"><label>活人感（像真人发微信）</label><span class="tgl'+(cfg.live?' on':'')+'" data-act="tg" data-k="live"></span></div><div class="fld rowf wcsw"><label>贴人设（不 OOC、守关系分寸）</label><span class="tgl'+(cfg.persona?' on':'')+'" data-act="tg" data-k="persona"></span></div>'+
  wcRow('see','查看内置的提示词','只读')+wcRow('extra','所有角色的补充要求',cfg.extra?cfg.extra.slice(0,30):'可不填')+'<div class="sub" style="margin-top:14px;line-height:1.8">每个角色还能在 聊天信息 → 补充要求 里单独加。</div>');
 v.on('tg',(el,d)=>{const o={};o[d.k]=!cfg[d.k];WC.setCfg(o);v.refresh()});
 v.on('see',()=>sheet({title:'内置提示词',ok:null,html:'<div class="wcpre">'+esc(WC_LIVE+'\n\n'+WC_PERSONA+'\n\n'+WC_FMT.replace('{{avfmt}}','（允许换头像时，这里会列出换头像、改昵称的格式）\n'))+'</div>'}));
 v.on('extra',()=>formSheet({title:'补充要求',fields:[{k:'extra',l:'',t:'textarea',rows:6,ph:'比如：多用颜文字；不要叫我宝贝'}],data:cfg,onSave:x=>{WC.setCfg({extra:x.extra});v.refresh()}}));v.cta(null)}};

/* ---------- 聊天室 ---------- */
const wxRoom={t:'微信',e:'CHAT',render(v,P){const c=WC.c(P.id);if(!c){v.back();return}
 v.el.classList.add('wxv');const RB=document.body.classList.contains('rb');v.title(dn(c),P.busy?'对方正在输入…':RB?'♡ '+wcDays(c)+' days · '+(c.sign||c.job||c.note||'online').slice(0,10):(c.sign||c.job||c.note||'').slice(0,16));
 let th=WC.ms(c.id);
 if(!th.length&&(c.greet||(c.alts||[]).length)){const g=pk(Math.random,[c.greet].concat(c.alts||[]).filter(Boolean));String(g).split('\n').map(s=>s.trim()).filter(Boolean).forEach((t,i)=>WC.add(c.id,{me:0,k:'text',t,ts:Date.now()+i}));th=WC.ms(c.id)}
 if(!th.length&&c.builtin&&CH[c.id]){const r=dayR('chat'+c.id);WC.add(c.id,{me:0,k:'text',t:pk(r,CH[c.id].chat.hi),ts:Date.now()});th=WC.ms(c.id)}
 WC.markSeen(c.id);
 const lastMine=th.filter(m=>m.me&&m.k!=='sys').pop();
 let lastT=0;const html=th.map(m=>{let s='';if(m.ts-lastT>5*6e4){s='<div class="wxts">'+wxStamp(m.ts)+'</div>'}lastT=m.ts;return s+wxMsgHTML(m,c,m===lastMine)}).join('');
 const ri=WC.ms(c.id).filter(x=>x.k==='img').length;const chips='<div class="rbchips">'+(c.pin?'<span class="on" data-act="chip" data-k="pin">'+RI('note')+'置顶</span>':'')+'<span data-act="chip" data-k="alb">'+RI('photo')+'相册 '+ri+'</span><span data-act="chip" data-k="day">'+RI('heart')+wcDays(c)+' 天</span><span data-act="chip" data-k="mem">'+RI('star')+'记得 '+(c.mems||[]).length+'</span><span data-act="chip" data-k="prof">'+RI('users')+'档案</span></div>';
 v.html(chips+'<div class="wxlist">'+html+(P.busy?'<div class="wxm th">'+wxAv(c,'sm')+'<div class="wxb typing"><i></i><i></i><i></i></div></div>':'')+'</div>');
 v.right('more',()=>push(wxSetPage,{id:c.id}));v.cta(null);
 const scroll=()=>requestAnimationFrame(()=>{v.body.scrollTop=v.body.scrollHeight});
 const re=()=>{if(document.body.contains(v.el)){v.refresh();scroll()}};
 const say=(m)=>{if(P.quote){m.q=P.quote;P.quote=null;wcQuoteBar()}WC.add(c.id,Object.assign({me:1},m));Eco.once('chat-'+c.id,3,'和'+c.name+'聊天');Eco.log('msg','和'+c.name+'聊了几句');re()};
 const sysAdd=(t,extra)=>WC.add(c.id,Object.assign({me:0,k:'sys',t},extra||{}));
 const doReply=async(regen)=>{if(P.busy)return;
  if(regen){const a=WC.ms(c.id);while(a.length&&!a[a.length-1].me)a.pop();WC.setMs(c.id,a)}
  let items=null;
  if(!hasAPI()){if(c.builtin&&CH[c.id]){toast('还没连接 API，这是模拟回复');items=wxCanned(c)}else{toast('请先在 设置 → API 中连接');return}}
  P.busy=1;re();await new Promise(r=>setTimeout(r,500+Math.random()*700));
  WC.setMs(c.id,WC.ms(c.id).map(m=>{if(m.me)m.read=1;return m}));re();
  if(!items){const txt=await callModel(wxBuild(c),900);if(!txt){P.busy=0;re();return}items=wxParse(txt,c);if(!items.length){P.busy=0;re();toast('TA 好像没说话，再点一次试试');return}}
  for(const it of items){const quick=['take','giveback','mem','av','nick','sign'].includes(it.k);
   if(!quick){const wait=Math.min(2600,450+(it.t?it.t.length:6)*70)+Math.random()*400;await new Promise(r=>setTimeout(r,wait))}
   const cc=WC.c(c.id)||c;
   if(it.k==='take'){const a=WC.ms(c.id);const x=a.slice().reverse().find(m=>m.me&&(m.k==='rp'||m.k==='tf')&&!m.st);if(x){x.st='got';WC.setMs(c.id,a);sysAdd(dn(cc)+(x.k==='rp'?'领取了你的红包':'已收款 ¥'+x.amt))}re();continue}
   if(it.k==='giveback'){const a=WC.ms(c.id);const x=a.slice().reverse().find(m=>m.me&&m.k==='tf'&&!m.st);if(x){x.st='back';WC.setMs(c.id,a);sysAdd(dn(cc)+'退还了你的转账')}re();continue}
   if(it.k==='mem'){if(it.t){cc.mems=(cc.mems||[]).concat({id:uid(),t:it.t.replace(/\{\{user\}\}/gi,meName()).replace(/\{\{char\}\}/gi,cc.name).slice(0,120),ts:Date.now(),by:'ta'}).slice(-60);WC.save(cc)}continue}
   if(it.k==='nick'||it.k==='sign'){if(!cc.allowNick||!it.t)continue;const prev=cc[it.k]||'';cc[it.k]=it.t.slice(0,30);WC.save(cc);sysAdd(cc.name+(it.k==='nick'?' 把昵称改成了「'+cc.nick+'」':' 改了签名：'+cc.sign),{act:it.k,prev});re();continue}
   if(it.k==='av'){if(!cc.allowAv)continue;const prev=cc.av||'';let nid=null;const t=it.t;
    if(/还原|原来/.test(t)){nid=cc.avOrig||'';if(nid===prev)continue}
    else if(/截取|USER|用户|对方/.test(t)){const M=WC.me();if(!M.av)continue;nid=await wcCropBlob(M.av,t.split(/[|｜]/)[1]||t)}
    else{const n=parseInt(t,10);const L=cc.avs||[];if(!L.length)continue;const x=n>=1&&n<=L.length?L[n-1]:L.find(z=>z.cap&&t.indexOf(z.cap)>=0)||L[Math.floor(Math.random()*L.length)];nid=x.id}
    if(nid==null)continue;cc.av=nid;WC.save(cc);sysAdd(dn(cc)+(/截取|USER|用户|对方/.test(t)?' 截了你的头像当自己的头像':' 更换了头像'),{act:'av',prev});re();continue}
   if(it.k==='pat'){WC.add(c.id,{me:0,k:'pat',t:dn(cc)+' 拍了拍 '+meName()});re();continue}
   if(it.k==='recallx'){const m=WC.add(c.id,{me:0,k:'text',t:it.t});re();await new Promise(r=>setTimeout(r,1400));WC.upd(c.id,m.id,x=>{x.k='recall'});re();continue}
   WC.add(c.id,Object.assign({me:0},it));re()}
  P.busy=0;re()};
 /* composer */
 let comp=$('.composer',v.el);
 const wcQuoteBar=()=>{const q=$('.wxq',comp);if(!q)return;if(P.quote){q.style.display='';q.innerHTML='<span class="ell">'+esc(P.quote.w+'：'+P.quote.t)+'</span><b data-qx>×</b>'}else q.style.display='none'};
 if(!comp){comp=document.createElement('div');comp.className='composer wxc';
  comp.innerHTML='<div class="wxq" style="display:none"></div><div class="wxbar"><button class="wxmic" aria-label="语音">'+RI('mic')+'</button><button class="wxpl" aria-label="更多">'+ico('plus')+'</button><div class="wxinp"><textarea rows="1" placeholder="发消息"></textarea><span class="wxkr">메시지 · </span></div><button class="wxemo" aria-label="表情">'+RI('smile')+'</button><button class="wxrp">让TA回复</button><button class="send" aria-label="发送">'+ico('send')+'</button></div>'+
   '<div class="wxptabs"><span class="on">常用 ♡</span><span>互动</span><span>卡片</span><span>工具</span></div><div class="wxplus">'+WC_PLUS.map((x,i)=>'<button data-p="'+x[0]+'"'+(x[4]?' class="'+x[4]+'"':'')+'><b>'+RI(x[3])+'</b><span>'+x[1]+'</span><i>'+x[2]+'</i><em>'+p2(i+1)+'</em>'+(x[0]==='rp'||x[0]==='tf'?'<u>模拟</u>':'')+'</button>').join('')+'<div class="wxsim">红包、转账都是模拟的，不涉及真钱。</div></div>';
  v.el.appendChild(comp);const ta=$('textarea',comp);
  const grow=()=>{ta.style.height='auto';ta.style.height=Math.min(110,ta.scrollHeight)+'px'};ta.addEventListener('input',grow);
  const send=()=>{const t=ta.value.trim();if(!t)return;ta.value='';grow();comp.classList.remove('typed');P._say({k:'text',t})};
  $('.send',comp).onclick=send;$('.wxmic',comp).onclick=()=>$('.wxplus [data-p=voice]',comp).click();$('.wxemo',comp).onclick=()=>$('.wxplus [data-p=sticker]',comp).click();ta.addEventListener('input',()=>comp.classList.toggle('typed',!!ta.value));ta.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&!/iPhone|iPad|Android/.test(navigator.userAgent)){e.preventDefault();send()}});
  $('.wxrp',comp).onclick=()=>{if(ta.value.trim())send();P._reply(false)};
  $('.wxq',comp).onclick=e=>{if(e.target.closest('[data-qx]')){P.quote=null;P._qb()}};
  $('.wxpl',comp).onclick=()=>{P.plus=!P.plus;comp.classList.toggle('open',!!P.plus);v.body.style.paddingBottom=P.plus?'300px':'130px';scroll()};
  $('.wxplus',comp).onclick=e=>{const b=e.target.closest('[data-p]');if(!b)return;const k=b.dataset.p;const cc=WC.c(P.id);
   if(k==='voice')formSheet({title:'发语音',top:'<div class="sub" style="margin-bottom:8px">打出想说的话，会变成一条语音消息。</div>',fields:[{k:'t',l:'',t:'textarea',rows:3,req:1,ph:'喂，听得到吗'}],onSave:x=>P._say({k:'voice',t:x.t})});
   else if(k==='sticker')wxStickerSheet(t=>P._say({k:'sticker',t}));
   else if(k==='img')formSheet({title:'发图片',fields:[{k:'av',l:'照片（可选）',t:'photo'},{k:'t',l:'这张图是什么（TA 看到的是这句描述）',ph:'窗外下雪了',req:1}],onSave:x=>P._say({k:'img',t:x.t,pic:x.av||''})});
   else if(k==='rp')formSheet({title:'发红包 · 模拟',fields:[{k:'amt',l:'金额',t:'number',d:'8.88',req:1},{k:'t',l:'祝福语',ph:'恭喜发财，大吉大利'}],onSave:x=>P._say({k:'rp',amt:(+x.amt||0).toFixed(2),t:x.t||'恭喜发财，大吉大利'})});
   else if(k==='tf')formSheet({title:'转账 · 模拟',fields:[{k:'amt',l:'金额',t:'number',d:'52',req:1},{k:'t',l:'备注（可选）',ph:'请你喝奶茶'}],onSave:x=>P._say({k:'tf',amt:(+x.amt||0).toFixed(2),t:x.t||''})});
   else if(k==='pat')P._say({k:'pat',t:'我拍了拍 '+dn(cc)});
   else if(k==='loc')formSheet({title:'发位置 · 模拟',fields:[{k:'t',l:'地点',req:1,ph:'Maison Blanc 蛋糕店'},{k:'sub',l:'地址（可选）',ph:'光明路 128 号'}],onSave:x=>P._say({k:'loc',t:x.t,sub:x.sub||''})});
   else if(k==='dice')P._say({k:'dice',n:1+Math.floor(Math.random()*6)});
   else if(k==='card'){const L=WC.cs().filter(z=>z.id!==P.id);if(!L.length)return toast('通讯录里还没有别人');menu('发送名片',L.map(z=>({l:dn(z),fn:()=>P._say({k:'card',cid:z.id,t:dn(z)})})))}
   else if(k==='skin')wcSkinMenu(()=>{v.refresh()});
   else if(k==='regen')P._reply(true);
   else if(k==='prof')push(wcProfile,{id:P.id})};
 }
 P._say=say;P._reply=doReply;P._qb=wcQuoteBar;wcQuoteBar();
 comp.classList.toggle('open',!!P.plus);v.body.style.paddingBottom=P.plus?'300px':'130px';
 /* message actions */
 v.on('rp',(el,d)=>{const m=th.find(x=>x.id===d.id);if(!m)return;if(m.me){toast(m.st==='got'?dn(c)+'已经领取了':'等 '+dn(c)+' 来领');return}if(m.st==='got'){toast('已经领过啦');return}
  sheet({title:'',ok:null,html:'<div class="wxopen">'+wxAv(c,'lg')+'<div style="margin-top:10px">'+esc(dn(c))+' 发出的红包</div><div class="sub" style="margin-top:6px">'+esc(m.t)+'</div><button class="wxopenb" data-o>開</button></div>',onMount(b,close){hydrate(b);$('[data-o]',b).onclick=()=>{WC.upd(c.id,m.id,x=>{x.st='got'});WC.add(c.id,{me:1,k:'sys',t:'你领取了'+dn(c)+'的红包 ¥'+m.amt});close();toast('领到 ¥'+m.amt+'（模拟）');re()}}})});
 v.on('tf',(el,d)=>{const m=th.find(x=>x.id===d.id);if(!m)return;if(m.me){toast(m.st==='got'?dn(c)+'已收款':m.st==='back'?'已退还':'等 '+dn(c)+' 收款');return}if(m.st){toast('已处理');return}
  menu(dn(c)+' 转账 ¥'+m.amt,[{l:'收款',fn:()=>{WC.upd(c.id,m.id,x=>{x.st='got'});WC.add(c.id,{me:1,k:'sys',t:'你已收款 ¥'+m.amt});re()}},{l:'退还',fn:()=>{WC.upd(c.id,m.id,x=>{x.st='back'});WC.add(c.id,{me:1,k:'sys',t:'你退还了'+dn(c)+'的转账'});re()}}])});
 v.on('vo',(el,d)=>{const m=th.find(x=>x.id===d.id);if(!m)return;el.classList.toggle('show');if(!m.me&&typeof Speak!=='undefined'&&VOICE_P[c.id])Speak.say(m.t,c.id)});
 v.on('sysact',(el,d)=>{const m=th.find(x=>x.id===d.id);if(!m||!m.act)return;const lab={av:'把 TA 的头像换回去',nick:'把昵称改回去',sign:'把签名改回去'}[m.act];
  menu(m.t,[{l:lab,fn:()=>{const cc=WC.c(c.id);if(m.act==='av')cc.av=m.prev||'';else cc[m.act]=m.prev||'';WC.save(cc);WC.upd(c.id,m.id,x=>{x.t+='（已撤销）';delete x.act});re()}},{l:'保留',fn:()=>{}}])});
 let tapT=0;v.on('pav',()=>{const n=Date.now();if(n-tapT<350){tapT=0;clearTimeout(P._pt);say({k:'pat',t:'我拍了拍 '+dn(c)});return}tapT=n;clearTimeout(P._pt);P._pt=setTimeout(()=>push(wcProfile,{id:c.id}),360)});
 v.on('meav',()=>wcMeEdit(re));v.on('card',(el,d)=>{if(WC.c(d.id))push(wcProfile,{id:d.id})});v.on('chip',(el,d)=>{if(d.k==='mem')push(wcMemPage,{id:c.id});else if(d.k==='prof')push(wcProfile,{id:c.id});else if(d.k==='pin'){c.pin=c.pin?0:Date.now();WC.save(c);re()}else if(d.k==='alb'){const L=WC.ms(c.id).filter(x=>x.k==='img');sheet({title:'相册 · '+L.length,ok:null,html:L.length?'<div class="wcavg">'+L.map(x=>'<button>'+(x.pic?phImg(x.pic):'<div class="ph rbdots"></div>')+'<span>'+esc(x.t||'')+'</span></button>').join('')+'</div>':'<div class="sub" style="text-align:center;padding:20px 0">还没有照片</div>',onMount(b){hydrate(b)}})}else if(d.k==='day')toast('你们第一次聊天到今天，第 '+wcDays(c)+' 天')});
 /* long press */
 const openMenu=(el)=>{const id=el.dataset.mid;const m=WC.ms(c.id).find(x=>x.id===id);if(!m)return;const items=[];
  if(m.k==='text'||m.k==='voice')items.push({l:'复制',fn:()=>{try{navigator.clipboard.writeText(m.t);toast('已复制')}catch(e){toast('复制失败')}}});
  if(m.k!=='recall')items.push({l:'引用',fn:()=>{P.quote={w:m.me?meName():dn(c),t:wxPreview(m,c)};P._qb();const t=$('textarea',comp);t&&t.focus()}});
  if(m.k==='text')items.push({l:'编辑',fn:()=>formSheet({title:'编辑消息',fields:[{k:'t',l:'',t:'textarea',rows:4,req:1}],data:m,onSave:x=>{WC.upd(c.id,m.id,y=>{y.t=x.t});re()}})});
  if(!m.me&&m.k==='text')items.push({l:'让 TA 记住这句',fn:()=>{const cc=WC.c(c.id);cc.mems=(cc.mems||[]).concat({id:uid(),t:m.t,ts:Date.now()});WC.save(cc);toast('已加入 TA 记得的事')}});
  if(m.me&&m.k!=='sys'&&m.k!=='recall')items.push({l:'撤回',fn:()=>{WC.upd(c.id,m.id,y=>{y.k='recall'});re()}});
  if(!m.me)items.push({l:'重新回复',fn:()=>doReply(true)});
  items.push({l:'删除',danger:true,fn:()=>{WC.setMs(c.id,WC.ms(c.id).filter(x=>x.id!==m.id));re()}});
  menu('消息',items)};
 P._menu=openMenu;
 if(!P.lpb){P.lpb=1;let lp=null;const body=v.body;
  body.addEventListener('touchstart',e=>{const el=e.target.closest('[data-mid]');if(!el)return;lp=setTimeout(()=>{lp=null;P._menu(el)},480)},{passive:true});
  ['touchend','touchmove','touchcancel'].forEach(n=>body.addEventListener(n,()=>{if(lp){clearTimeout(lp);lp=null}},{passive:true}));
  body.addEventListener('contextmenu',e=>{const el=e.target.closest('[data-mid]');if(el){e.preventDefault();P._menu(el)}})}
 if(!P.scrolled){P.scrolled=1;scroll()}}};
function wxMsgHTML(m,c,isLastMine){const side=m.me?'me':'th';const mid=' data-mid="'+m.id+'"';
 if(m.k==='sys')return '<div class="wxsys"'+(m.act?' data-act="sysact" data-id="'+m.id+'" style="text-decoration:underline dotted;text-underline-offset:3px"':'')+'>'+esc(m.t)+'</div>';
 if(m.k==='pat')return '<div class="wxsys">'+esc(m.t)+'</div>';
 if(m.k==='recall')return '<div class="wxsys"'+mid+'>'+(m.me?'你':esc(dn(c)))+'撤回了一条消息</div>';
 const av=m.me?'<div data-act="meav">'+meAv('sm')+'</div>':'<div data-act="pav">'+wxAv(c,'sm')+'</div>';let b='';
 switch(m.k){
  case 'voice':{const s=Math.max(2,Math.min(59,Math.round(m.t.length/3.5)));b='<div class="wxb wxvo"'+mid+' data-act="vo" data-id="'+m.id+'" style="min-width:'+Math.min(190,70+s*4)+'px"><div class="wxvr">'+(m.me?s+'″ <i class="wxw"></i>':'<i class="wxw"></i> '+s+'″')+'</div><div class="wxvt">'+esc(m.t)+'</div></div>';break}
  case 'sticker':b='<div class="wxstk"'+mid+'><div class="wxstki">'+wxStickerGlyph(m.t)+'</div><div class="wxstkt">'+esc(m.t)+'</div></div>';break;
  case 'img':b='<div class="wximg"'+mid+'>'+(m.pic?phImg(m.pic):'<div class="wximgph">'+ico('cam')+'</div>')+'<div class="wximgt">'+esc(m.t)+'</div></div>';break;
  case 'rp':b='<div class="wxrpk'+(m.st?' done':'')+'"'+mid+' data-act="rp" data-id="'+m.id+'"><div class="wxrpt"><b>福</b><div><div>'+esc(m.t||'恭喜发财，大吉大利')+'</div>'+(m.st?'<div class="wxrps">已被领取</div>':'')+'</div></div><div class="wxrpf">微信红包 · 模拟</div></div>';break;
  case 'tf':b='<div class="wxrpk wxtf'+(m.st?' done':'')+'"'+mid+' data-act="tf" data-id="'+m.id+'"><div class="wxrpt"><b>¥</b><div><div>¥'+esc(m.amt)+'</div><div class="wxrps">'+(m.st==='got'?'已收款':m.st==='back'?'已退还':esc(m.t||'转账'))+'</div></div></div><div class="wxrpf">微信转账 · 模拟</div></div>';break;
  case 'loc':b='<div class="wxloc"'+mid+'><div class="wxlocm">'+RI('pin')+'</div><div class="wxloct"><b>'+esc(m.t)+'</b><span>'+esc((m.sub?m.sub+' · ':'')+'位置 模拟')+'</span></div></div>';break;
  case 'dice':b='<div class="wxdice"'+mid+'><b>'+'⚀⚁⚂⚃⚄⚅'[(m.n||1)-1]+'</b><span>'+m.n+' 点</span></div>';break;
  case 'card':{const z=WC.c(m.cid);b='<div class="wxcard"'+mid+' data-act="card" data-id="'+(m.cid||'')+'">'+wxAv(z||{name:m.t},'sm')+'<div><b>'+esc(m.t)+'</b><span>个人名片</span></div></div>';break}
  default:b='<div class="wxb"'+mid+'>'+esc(m.t)+'</div>'}
 const q=m.q&&m.q.t?'<div class="wxqm">'+esc(m.q.w+'：'+m.q.t)+'</div>':'';
 return '<div class="wxm '+side+'">'+(m.me?'':av)+'<div class="wxcol">'+b+q+(m.me&&isLastMine&&m.read?'<div class="wxread">已读</div>':'')+'</div>'+(m.me?av:'')+'</div>'}
const WX_STK=[['猫猫探头','(=ↀωↀ=)'],['点头','(・ω・)ノ'],['委屈','(；´д｀)'],['抱抱','(っ´▽`)っ'],['震惊','Σ(ﾟдﾟ)'],['生气','(╬￣皿￣)'],['偷笑','(￣▽￣)'],['晚安','(｡-ω-)zzZ'],['比心','(｡♥‿♥｡)'],['摸摸头','(´・ω・)ﾉ'],['无语','(¬_¬)'],['哭哭','(ಥ_ಥ)']];
function wxStickerGlyph(t){const f=WX_STK.find(x=>t&&t.indexOf(x[0])>=0);if(f)return esc(f[1]);const r=rng(t||'x');return esc(pk(r,WX_STK)[1])}
function wxStickerSheet(cb){sheet({title:'表情',ok:null,html:'<div class="wxstkg">'+WX_STK.map((x,i)=>'<button data-i="'+i+'"><b>'+esc(x[1])+'</b><span>'+x[0]+'</span></button>').join('')+'</div><div class="fld" style="margin-top:12px"><label>或者描述一个表情包</label><input type="text" data-own placeholder="一只狗狗疯狂摇尾巴"></div><button class="obtn" data-ok style="width:100%;margin-top:6px">发送</button>',
 onMount(b,close){b.onclick=e=>{const x=e.target.closest('[data-i]');if(x){close();cb(WX_STK[+x.dataset.i][0])}};$('[data-ok]',b).onclick=()=>{const t=$('[data-own]',b).value.trim();if(!t)return toast('写一下表情包的样子');close();cb(t)}}})}

/* ---------- 微信首页：微信 / 通讯录 / 我 ---------- */
app('msg',{t:'微信',e:'WECHAT',icon:'msg',render(v,P){P.tab=P.tab||'chats';if(document.body.classList.contains('rb'))return wcRbHome(v,P);v.el.classList.remove('rbhome');const _tb=$('.rbtab',v.el);if(_tb)_tb.remove();v.title('微信','WECHAT');const cs=WC.cs();
 const tabs='<div class="seg wctabs">'+[['chats','微信'],['ct','通讯录'],['disc','发现'],['me','我']].map(x=>'<span class="tag'+(P.tab===x[0]?' on':'')+'" data-act="tab" data-t="'+x[0]+'">'+x[1]+'</span>').join('')+'</div>';
 let h='';
 if(P.tab==='chats'){const L=cs.slice().sort((a,b)=>{if(!!b.pin!==!!a.pin)return b.pin?1:-1;const la=(WC.ms(a.id).slice(-1)[0]||{ts:0}).ts,lb=(WC.ms(b.id).slice(-1)[0]||{ts:0}).ts;return lb-la});
  h=L.map(c=>{const l=WC.ms(c.id).slice(-1)[0];const n=WC.unread(c.id);return '<div class="li wxli'+(c.pin?' pin':'')+'" data-act="open" data-id="'+c.id+'"><div class="wxavw">'+wxAv(c)+(n?'<em class="wxbadge">'+(n>99?'99+':n)+'</em>':'')+'</div><div class="m"><div class="t">'+esc(dn(c))+'</div><div class="s ell">'+esc(wxPreview(l,c))+'</div></div><span class="d">'+(l?wxTime(l.ts):'')+'</span></div>'}).join('')+
  '<div class="sub" style="text-align:center;margin-top:18px;line-height:1.9">TA 不会自己回，想听 TA 说话就点「让TA回复」。</div>'}
 else if(P.tab==='ct'){const L=cs.slice().sort((a,b)=>dn(a).localeCompare(dn(b),'zh'));
  h='<div class="li wxli" data-act="new"><div class="wxav wcicon">'+ico('plus')+'</div><div class="m"><div class="t">新建角色</div><div class="s">填名字、贴人设</div></div></div><div class="li wxli" data-act="imp"><div class="wxav wcicon">'+ico('edit')+'</div><div class="m"><div class="t">导入角色</div><div class="s">角色卡 PNG / JSON · txt / docx / md</div></div></div>'+
  '<div class="cap" style="margin:16px 0 4px">档案 · '+L.length+'</div>'+L.map(c=>'<div class="li wxli" data-act="prof" data-id="'+c.id+'">'+wxAv(c)+'<div class="m"><div class="t">'+esc(dn(c))+'</div><div class="s ell">'+esc(c.sign||c.job||c.note||(c.persona||'').slice(0,30))+'</div></div><span class="d">'+ico('right')+'</span></div>').join('')}
 else if(P.tab==='disc'){const mo=WC.mo();h=wcRow('mom','朋友圈',mo.length?mo.length+' 条动态':'还没有动态')+[['视频号'],['扫一扫'],['摇一摇'],['看一看'],['搜一搜'],['附近'],['小程序'],['购物']].map(x=>wcRow('soon',x[0],'即将开放')).join('')}
 else{const M=WC.me();const pp=(M.personas||[]).find(p=>p.id===M.pid);
  h='<div class="li wxli" data-act="meedit" style="align-items:center;padding:18px 0">'+meAv('lg')+'<div class="m"><div class="t" style="font-size:18px">'+esc(meName())+'</div><div class="s">'+esc([M.gender,M.age&&M.age+'岁',M.job].filter(Boolean).join(' · ')||'点这里改头像、昵称和身份')+'</div>'+(M.sign?'<div class="s ell">'+esc(M.sign)+'</div>':'')+'</div><span class="d">'+ico('right')+'</span></div>'+
  wcRow('meedit','我的资料','头像 · 昵称 · 性别 · 年龄 · 身份 · 签名')+wcRow('pers','我的人设',(M.personas||[]).length?(M.personas.length+' 套 · 默认「'+(pp?pp.name:'无')+'」'):'还没有，可以新建或从文件导入')+wcRow('prompt','内置提示词','活人感 · 贴人设 已内置')+wcRow('skin','主题美化',wcSkinName())+wcRow('api','模型 API',hasAPI()?'已连接':'未连接，去 设置 → API')}
 v.html(tabs+h);
 v.on('tab',(el,d)=>{P.tab=d.t;v.refresh()});
 v.on('open',(el,d)=>push(wxRoom,{id:d.id}));v.on('prof',(el,d)=>push(wcProfile,{id:d.id}));
 v.on('new',()=>wcNewRole(c=>{v.refresh();setTimeout(()=>push(wxRoom,{id:c.id}),250)}));v.on('imp',()=>wcImport(c=>{v.refresh();setTimeout(()=>push(wcProfile,{id:c.id}),250)}));
 v.on('meedit',()=>wcMeEdit(()=>v.refresh()));v.on('mom',()=>push(wcMoments));v.on('soon',()=>toast('即将开放'));v.on('skin',()=>wcSkinMenu(()=>v.refresh()));v.on('pers',()=>push(wcPersonas));v.on('prompt',()=>push(wcPromptPage));v.on('api',()=>APPS.settings?push('settings'):toast('在 设置 → API 里连接'));
 v.cta(null);
 v.right('plus',()=>menu('微信',[{l:'新建角色',fn:()=>v.acts.new()},{l:'导入角色（角色卡 / 文件）',fn:()=>v.acts.imp()},{l:'我的资料',fn:()=>v.acts.meedit()},{l:'我的人设',fn:()=>push(wcPersonas)},{l:'内置提示词',fn:()=>push(wcPromptPage)}]))}});
const RIP={"back": "<path d=\"M15 5l-7 7 7 7\"/>", "more": "<circle cx=\"5\" cy=\"12\" r=\".9\"/><circle cx=\"12\" cy=\"12\" r=\".9\"/><circle cx=\"19\" cy=\"12\" r=\".9\"/>", "plus": "<path d=\"M12 5v14M5 12h14\"/>", "search": "<circle cx=\"11\" cy=\"11\" r=\"6.5\"/><path d=\"M20 20l-4-4\"/>", "chat": "<path d=\"M4 5h16v11H9l-5 4z\"/>", "users": "<circle cx=\"9\" cy=\"9\" r=\"3.2\"/><path d=\"M3 19a6 6 0 0112 0\"/><path d=\"M16 6.5a3 3 0 010 5.8M18 19a5.5 5.5 0 00-2.5-4.6\"/>", "compass": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M15.5 8.5l-2 5-5 2 2-5z\"/>", "me": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><circle cx=\"12\" cy=\"10\" r=\"3\"/><path d=\"M6.5 18a6.5 6.5 0 0111 0\"/>", "mic": "<rect x=\"9\" y=\"3\" width=\"6\" height=\"11\" rx=\"3\"/><path d=\"M5 11a7 7 0 0014 0M12 18v3\"/>", "smile": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M8.5 14a4 4 0 007 0M9 9.5h.01M15 9.5h.01\"/>", "cam": "<rect x=\"3\" y=\"7\" width=\"18\" height=\"13\" rx=\"3\"/><circle cx=\"12\" cy=\"13.5\" r=\"3.5\"/><path d=\"M8 7l1.5-3h5L16 7\"/>", "heart": "<path d=\"M12 20s-7-4.5-7-10a4 4 0 017-2.5A4 4 0 0119 10c0 5.5-7 10-7 10z\"/>", "scan": "<path d=\"M4 8V5a1 1 0 011-1h3M16 4h3a1 1 0 011 1v3M20 16v3a1 1 0 01-1 1h-3M8 20H5a1 1 0 01-1-1v-3M4 12h16\"/>", "play": "<rect x=\"3\" y=\"5\" width=\"18\" height=\"14\" rx=\"3\"/><path d=\"M10 9v6l5-3z\"/>", "star": "<path d=\"M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z\"/>", "grid": "<rect x=\"4\" y=\"4\" width=\"7\" height=\"7\" rx=\"1.5\"/><rect x=\"13\" y=\"4\" width=\"7\" height=\"7\" rx=\"1.5\"/><rect x=\"4\" y=\"13\" width=\"7\" height=\"7\" rx=\"1.5\"/><rect x=\"13\" y=\"13\" width=\"7\" height=\"7\" rx=\"1.5\"/>", "wallet": "<rect x=\"3\" y=\"6\" width=\"18\" height=\"13\" rx=\"2.5\"/><path d=\"M3 10h18M16 14.5h2\"/>", "box": "<path d=\"M4 7l8-4 8 4v10l-8 4-8-4z\"/><path d=\"M4 7l8 4 8-4M12 11v10\"/>", "gear": "<circle cx=\"12\" cy=\"12\" r=\"3\"/><path d=\"M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1\"/>", "qr": "<rect x=\"4\" y=\"4\" width=\"6\" height=\"6\"/><rect x=\"14\" y=\"4\" width=\"6\" height=\"6\"/><rect x=\"4\" y=\"14\" width=\"6\" height=\"6\"/><path d=\"M14 14h2v2M18 14h2M14 18h2v2h4\"/>", "chev": "<path d=\"M9 6l6 6-6 6\"/>", "tag": "<path d=\"M3 12V4h8l10 10-8 8z\"/><circle cx=\"7.5\" cy=\"7.5\" r=\"1.3\"/>", "addu": "<circle cx=\"10\" cy=\"8\" r=\"3.6\"/><path d=\"M3 20a7 7 0 0114 0M19 8v6M16 11h6\"/>", "phone": "<path d=\"M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a1 1 0 01-1 1A16 16 0 014 5a1 1 0 011-1z\"/>", "music": "<path d=\"M9 18V5l11-2v13\"/><circle cx=\"6\" cy=\"18\" r=\"3\"/><circle cx=\"17\" cy=\"16\" r=\"3\"/>", "note": "<path d=\"M6 3h9l3 3v15H6z\"/><path d=\"M9 10h6M9 14h6M9 18h4\"/>", "cal": "<rect x=\"4\" y=\"5\" width=\"16\" height=\"16\" rx=\"2\"/><path d=\"M4 10h16M9 3v4M15 3v4\"/>", "book": "<path d=\"M4 5h6a2 2 0 012 2v13a2 2 0 00-2-2H4zM20 5h-6a2 2 0 00-2 2v13a2 2 0 012-2h6z\"/>", "cup": "<path d=\"M5 9h11v5a5 5 0 01-5 5h-1a5 5 0 01-5-5z\"/><path d=\"M16 11h1.5a2.5 2.5 0 010 5H16\"/>", "pin": "<path d=\"M12 21s-6-5.5-6-11a6 6 0 0112 0c0 5.5-6 11-6 11z\"/><circle cx=\"12\" cy=\"10\" r=\"2\"/>", "swap": "<path d=\"M5 9h13l-3-3M19 15H6l3 3\"/>", "photo": "<rect x=\"3\" y=\"4\" width=\"18\" height=\"16\" rx=\"2\"/><circle cx=\"9\" cy=\"10\" r=\"2\"/><path d=\"M21 16l-5-5-9 9\"/>", "shake": "<rect x=\"7\" y=\"3\" width=\"10\" height=\"18\" rx=\"2.5\"/><path d=\"M3 9v6M21 9v6M11 18h2\"/>", "app": "<circle cx=\"7\" cy=\"7\" r=\"3\"/><circle cx=\"17\" cy=\"7\" r=\"3\"/><circle cx=\"7\" cy=\"17\" r=\"3\"/><circle cx=\"17\" cy=\"17\" r=\"3\"/>", "bow": "<path d=\"M12 10.5C10 7.5 5 5 3.5 7S4.5 13.5 8 12.6c2-.5 4-2.1 4-2.1zM12 10.5c2-3 7-5.5 8.5-3.5s-1 6.5-4.5 5.6c-2-.5-4-2.1-4-2.1z\"/><ellipse cx=\"12\" cy=\"10.8\" rx=\"1.7\" ry=\"1.9\"/><path d=\"M11 12.5L8 20l2.2-.6 1.1 1.6.4-8.2M13 12.5l3 7.5-2.2-.6-1.1 1.6\"/>"};
/* ================= 第二套美化：蝴蝶结（黑白） ================= */
const RI=(n,s)=>'<svg class="ri" viewBox="0 0 24 24"'+(s?' width="'+s+'" height="'+s+'"':'')+' fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'+(RIP[n]||'')+'</svg>';
const isRB=()=>document.body.classList.contains('rb');
const SKINS=[['mag','月見台 · 杂志（默认）'],['rb','蝴蝶结 · 黑白']];
const wcSkinName=()=>(SKINS.find(x=>x[0]===setting('skin','mag'))||SKINS[0])[1];
function wcSkinMenu(after){menu('主题美化',SKINS.map(x=>({l:x[1]+(setting('skin','mag')===x[0]?'  ✓':''),fn:()=>{setSetting('skin',x[0]);applySettings();try{Home.render()}catch(e){}after&&after();toast('已换成「'+x[1]+'」')}})))}
const KRW=['일요일','월요일','화요일','수요일','목요일','금요일','토요일'];const ENW=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
const MON3=['Jan.','Feb.','Mar.','Apr.','May','Jun.','Jul.','Aug.','Sep.','Oct.','Nov.','Dec.'];
function rbDday(now){const y=now.getFullYear();const L=[[12,25,'圣诞'],[1,1,'元旦'],[2,14,'情人节'],[3,14,'白色情人节'],[5,20,'520'],[10,31,'万圣夜'],[12,31,'跨年']];const t0=new Date(y,now.getMonth(),now.getDate());let best=null;
 L.forEach(x=>{let d=new Date(y,x[0]-1,x[1]);if(d<t0)d=new Date(y+1,x[0]-1,x[1]);const n=Math.round((d-t0)/864e5);if(!best||n<best.n)best={n,name:x[2]}});return best}
function rbP1(now,T,w,city){const dd=rbDday(now);const dash=Math.max(0,Math.min(8,8-Math.ceil(dd.n/2)));
 const ap=(id,dark)=>{const a=APPS[id];if(!a)return '';return '<button class="rbap" data-open="'+id+'"><div class="rbic'+(dark?' dk':'')+'">'+(a.ri?RI(a.ri,24):ico(a.icon))+'</div><span>'+a.t+'</span></button>'};
 return '<div class="a rbtop" style="left:26px;right:26px;top:22px"><span><i>'+ENW[now.getDay()]+'</i> ♡ <b>'+KRW[now.getDay()]+'</b></span><span class="wtap" data-w="wx">'+(w?esc(w.desc)+' '+w.temp+'°':'')+'</span></div>'+
  '<div class="a rbpol wtap" data-w="cal" style="left:24px;top:56px"><i class="rbtape" style="left:38px;top:-10px;transform:rotate(-4deg)"></i><div class="rbging"><div class="rbdate"><em>'+MON3[now.getMonth()]+'</em><b>'+now.getDate()+'</b></div></div><div class="rbsoft">have a soft day ᵔᵕᵔ</div></div>'+
  '<div class="a rbclock wtap" data-w="wx" style="left:206px;top:58px"><span class="rbbow">'+RI('bow',26)+'</span><i>now</i><b class="hm">'+hm(now)+'</b></div>'+
  '<div class="a rbdd" style="left:206px;top:160px"><div class="rbddh"><span>D-'+dd.n+'</span><span>✦</span></div><div class="rbddt">'+(dd.n?'离'+dd.name+'还有 '+dd.n+' 天':'今天是'+dd.name+'！')+'</div><div class="rbbar">'+[0,1,2,3,4,5,6,7].map(i=>'<i class="'+(i<dash?'on':'')+'"></i>').join('')+'</div></div>'+
  '<div class="a rbgrid" style="left:26px;right:26px;top:262px">'+[['msg',1],['krbooth'],['krmart'],['krluck'],['krbubble'],['krdiary',1],['krpost'],['krpc']].map(x=>ap(x[0],x[1])).join('')+'</div>'+
  '<div class="a rblist" style="left:26px;right:26px;top:462px"><i class="rbtape" style="right:34px;top:-9px;transform:rotate(3deg)"></i><div class="rblh"><span>today’s list ✎</span><em>no.'+now.getDate()+'</em></div>'+
  T.list.map(k=>{const x=TASKS.find(z=>z[2]===k);if(!x)return '';const d=T.done.includes(k);return '<div class="rbli wtap'+(d?' done':'')+'" data-open="'+x[0]+'"><i></i><span>'+x[1]+'</span><em>'+(d?'✓':'◎10')+'</em></div>'}).join('')+'</div>'+
  '<div class="a pdots" style="left:0;right:0;top:640px;justify-content:center"><i class="on"></i><i></i></div>'}

/* ---------- 朋友圈 ---------- */
const RB_PAT=['rbcheck','rbdots','rbstripe','rbging'];
function moAuthor(p){if(p.who==='me'){const M=WC.me();return {name:meName(),av:M.av,mono:M.mono||meName().slice(0,1)}}const c=WC.c(p.who);return c?{name:dn(c),av:c.av,mono:c.mono||c.name.slice(0,1),id:c.id}:{name:'已删除',mono:'?'}}
async function moGen(c){if(!hasAPI()){if(c.builtin&&CH[c.id]){const r=Math.random;return {t:pk(r,[].concat(CH[c.id].chat.doing,CH[c.id].chat.other)),caps:[pk(r,['窗外','今天的晚饭','路边的猫'])]}}toast('请先在 设置 → API 中连接');return null}
 const sys='你是'+c.name+'，现在要发一条微信朋友圈。\n'+wcRoleBlock(c)+'\n\n'+(WC.cfg().live?'像真人发朋友圈：随手、口语、有生活感，可以只有一句，也可以有点情绪；不要写成作文，不要加话题标签，不要用书面语。':'')+'\n只输出朋友圈文案（1 到 3 行）。想配图的话，最后单独一行写 [配图]图1描述|图2描述（最多 3 张，可以不配）。现在是 '+new Date().toLocaleString('zh-CN',{hour12:false})+'。';
 const txt=await callModel([{role:'system',content:sys},{role:'user',content:'（发一条朋友圈）'}],400);if(!txt)return null;let caps=[];const lines=String(txt).split('\n').filter(l=>{const m=l.match(/^[\[【]配图[\]】]\s*(.*)/);if(m){caps=m[1].split(/[|｜]/).map(s=>s.trim()).filter(Boolean).slice(0,3);return false}return l.trim()});return {t:lines.join('\n').trim(),caps}}
async function moComment(c,p){const a=moAuthor(p);if(!hasAPI()){if(c.builtin&&CH[c.id])return pk(Math.random,['哈哈哈','好看','我也想去','羡慕了','？？','冲']);toast('请先在 设置 → API 中连接');return null}
 const prev=(p.cm||[]).map(x=>x.w+'：'+x.t).join('\n');const sys='你是'+c.name+'。\n'+wcRoleBlock(c)+'\n\n'+wcMeBlock(c)+'\n\n你在刷朋友圈，看到 '+a.name+' 发的：\n「'+p.t+'」'+((p.caps||[]).length?'\n配图：'+p.caps.join('、'):'')+(prev?'\n已有评论：\n'+prev:'')+'\n\n写一条你的评论，像真人随手评论，短，口语，符合你的人设和你们的关系。只输出评论内容，一行。';
 const t=await callModel([{role:'system',content:sys},{role:'user',content:'（评论）'}],150);return t?String(t).split('\n').map(s=>s.trim()).filter(Boolean)[0].replace(/^[^：:]{1,8}[：:]/,'').slice(0,80):null}
const wcMoments={t:'朋友圈',e:'MOMENTS',render(v,P){v.el.classList.add('rbmo');const M=WC.me();const L=WC.mo();
 const pic=(p,i)=>{const id=(p.pics||[])[i];return '<div class="mopic '+(id?'':RB_PAT[(i+(p.ts%4))%4])+'">'+(id?phImg(id):'')+(p.caps&&p.caps[i]&&!id?'<span>'+esc(p.caps[i])+'</span>':'')+'</div>'};
 v.html('<div class="mohead rbcheck"><div class="mocard"><span class="rbbow">'+RI('bow',30)+'</span><b>my little<br>moments</b><i>나의 작은 순간들</i></div></div><div class="moself"><div><b>'+esc(meName())+'</b><span>'+esc(M.sign||'慢一点也没关系 ♡')+'</span></div><div data-act="me">'+meAv('lg')+'</div></div>'+
  '<div class="mobar"><button class="obtn sm" data-act="post">'+RI('cam',14)+' 发朋友圈</button><button class="obtn sm" data-act="ta">让TA发一条</button></div>'+
  (L.length?L.map(p=>{const a=moAuthor(p);const n=Math.max((p.pics||[]).length,(p.caps||[]).length);return '<div class="mopost">'+wxAv(a,'sm')+'<div class="mob"><b class="mon">'+esc(a.name)+'</b><div class="mot">'+esc(p.t)+'</div>'+(n?'<div class="mopics">'+Array.from({length:n},(x,i)=>pic(p,i)).join('')+'</div>':'')+'<div class="mometa"><em>'+wxTime(p.ts)+'</em><button data-act="pm" data-id="'+p.id+'">'+RI('more',16)+'</button></div>'+
   ((p.likes||[]).length||(p.cm||[]).length?'<div class="mocm">'+((p.likes||[]).length?'<div>♡ '+p.likes.map(esc).join('，')+'</div>':'')+(p.cm||[]).map(x=>'<div><b>'+esc(x.w)+'</b>：'+esc(x.t)+'</div>').join('')+'</div>':'')+'</div></div>'}).join(''):'<div class="sub" style="text-align:center;padding:30px 0;line-height:1.9">还没有动态。<br>TA 不会自己发，想看就点「让TA发一条」。</div>'));
 v.right('more',()=>v.acts.post());v.cta(null);
 const save=a=>{WC.setMo(a);v.refresh()};
 v.on('me',()=>wcMeEdit(()=>v.refresh()));
 v.on('post',()=>formSheet({title:'发朋友圈',fields:[{k:'t',l:'这一刻的想法',t:'textarea',rows:4,req:1},{k:'p1',l:'照片（可选）',t:'photo'},{k:'cap',l:'照片说明（TA 看到的是这句）',ph:'窗外的雪'}],onSave:x=>{const a=WC.mo();a.unshift({id:uid(),who:'me',t:x.t,pics:x.p1?[x.p1]:[],caps:x.cap?[x.cap]:(x.p1?['一张照片']:[]),ts:Date.now(),likes:[],cm:[]});save(a)}}));
 v.on('ta',()=>{const cs=WC.cs();if(!cs.length)return toast('通讯录还是空的');menu('让谁发一条？',cs.map(c=>({l:dn(c),fn:async()=>{toast(dn(c)+' 正在发…');const r=await moGen(c);if(!r||!r.t)return;const a=WC.mo();a.unshift({id:uid(),who:c.id,t:r.t,pics:[],caps:r.caps||[],ts:Date.now(),likes:[],cm:[]});save(a)}})))});
 v.on('pm',(el,d)=>{const a=WC.mo();const p=a.find(x=>x.id===d.id);if(!p)return;const me=meName();const liked=(p.likes||[]).includes(me);
  menu('动态',[{l:liked?'取消赞':'赞 ♡',fn:()=>{p.likes=liked?p.likes.filter(x=>x!==me):(p.likes||[]).concat(me);save(a)}},{l:'评论',fn:()=>formSheet({title:'评论',fields:[{k:'t',l:'',req:1}],onSave:x=>{p.cm=(p.cm||[]).concat({w:me,t:x.t});save(a)}})},
   {l:'让TA评论',fn:()=>{const cs=WC.cs().filter(c=>c.id!==p.who);menu('让谁评论？',cs.map(c=>({l:dn(c),fn:async()=>{const t=await moComment(c,p);if(!t)return;const b=WC.mo();const q=b.find(x=>x.id===p.id);if(!q)return;q.cm=(q.cm||[]).concat({w:dn(c),t});if(Math.random()<.6&&!(q.likes||[]).includes(dn(c)))q.likes=(q.likes||[]).concat(dn(c));save(b)}})))}},
   {l:'删除',danger:true,fn:()=>save(a.filter(x=>x.id!==p.id))}])})}};

/* ---------- 微信首页（蝴蝶结） ---------- */
function pyI(ch){if(!ch)return '#';if(/[a-z]/i.test(ch))return ch.toUpperCase();if(!/[\u4e00-\u9fa5]/.test(ch))return '#';const L='ABCDEFGHJKLMNOPQRSTWXYZ',B='阿八嚓哒妸发旮哈讥咔垃痳拏噢妑七呥扨它穵夕丫帀';for(let i=L.length-1;i>=0;i--){if(ch.localeCompare(B[i],'zh-CN')>=0)return L[i]}return '#'}
const rbAv=(c,cls,mode)=>{if(c&&c.av)return '<div class="rbav '+(cls||'')+'">'+phImg(c.av)+'</div>';return '<div class="rbav m'+(mode||0)+' '+(cls||'')+'"><span>'+esc((c&&(c.mono||(c.name||'?').slice(0,1)))||'?')+'</span></div>'};
function wcRbHome(v,P){v.el.classList.add('rbhome');const cs=WC.cs();const t=P.tab;v.title('','');v.right(null);v.cta(null);
 const hd=(kr,cn,en,btns)=>'<div class="rbh"><div><div class="rbkr">'+kr+' · <b>'+cn+'</b> ✦</div><div class="rben">'+en+'</div></div><div class="rbhb">'+(btns||'')+'</div></div>';
 let h='';
 if(t==='chats'){const L=cs.slice().sort((a,b)=>{if(!!b.pin!==!!a.pin)return b.pin?1:-1;const la=(WC.ms(a.id).slice(-1)[0]||{ts:0}).ts,lb=(WC.ms(b.id).slice(-1)[0]||{ts:0}).ts;return lb-la});
  h=hd('오늘의 메시지','消息','Messages','<button class="rbcb" data-act="srch">'+RI('search')+'</button><button class="rbcb dk" data-act="plus">'+RI('plus')+'</button>')+
  '<div class="rbstory"><button data-act="new"><div class="rbav dash">'+RI('plus')+'</div><span>新建</span></button>'+L.slice(0,8).map((c,i)=>'<button data-act="open" data-id="'+c.id+'">'+(c.pin?'<i class="rbsb">'+RI('bow',18)+'</i>':'')+rbAv(c,'st',i%3)+'<span>'+esc(dn(c)).slice(0,4)+'</span></button>').join('')+'</div>'+
  (P.q?'<div class="rbq">搜索「'+esc(P.q)+'」 <b data-act="qx">×</b></div>':'')+
  L.filter(c=>!P.q||dn(c).includes(P.q)||WC.ms(c.id).some(m=>(m.t||'').includes(P.q))).map((c,i)=>{const l=WC.ms(c.id).slice(-1)[0];const n=WC.unread(c.id);
   if(c.pin&&!P.q)return '<div class="rbpin" data-act="open" data-id="'+c.id+'"><i class="rbtape" style="left:24px;top:-8px;transform:rotate(-3deg)"></i>'+rbAv(c,'',2)+'<div class="m"><div class="t">'+esc(dn(c))+' <em>pinned</em></div><div class="s ell">'+esc(wxPreview(l,c))+'</div></div><span class="d">'+(l?wxTime(l.ts):'')+'</span>'+(n?'<i class="rbheart">'+n+'</i>':'')+'</div>';
   return '<div class="rbrow" data-act="open" data-id="'+c.id+'">'+rbAv(c,'',i%3)+'<div class="m"><div class="t">'+esc(dn(c))+'</div><div class="s ell">'+esc(wxPreview(l,c))+'</div></div><div class="rbr"><span class="d">'+(l?wxTime(l.ts):'')+'</span>'+(n?'<i class="rbheart">'+(n>9?'9+':n)+'</i>':'')+'</div></div>'}).join('')+
  '<div class="rbfoot">TA 不会自己回，点进聊天里的「让TA回复」才会说话 ♡</div>'}
 else if(t==='ct'){const L=cs.slice().sort((a,b)=>dn(a).localeCompare(dn(b),'zh-CN'));const best=(cs.filter(c=>c.pin).concat(cs.filter(c=>!c.pin))).slice(0,3);const G={};L.forEach(c=>{const k=pyI(dn(c)[0]);(G[k]=G[k]||[]).push(c)});
  h=hd('내 친구들','通讯录','Friends','<button class="rbcb dk" data-act="plus">'+RI('addu')+'</button>')+
  '<div class="rbsearch">'+RI('search',16)+'<input data-k="q" placeholder="搜索" value="'+esc(P.cq||'')+'"></div>'+
  '<div class="rbchipsr"><span class="on" data-act="new">'+RI('addu',14)+'新建角色</span><span data-act="imp">'+RI('box',14)+'导入角色</span><span data-act="pers">'+RI('tag',14)+'我的人设</span><span data-act="star">'+RI('star',14)+'星标</span></div>'+
  (best.length&&!P.cq?'<div class="rbsec">best friends ♡</div><div class="rbbest">'+best.map((c,i)=>'<button class="rbpolc" data-act="prof" data-id="'+c.id+'"><div class="rbpp '+['rbcheck','rbstripe','rbging'][i]+'">'+rbAv(c,'',2)+'</div><span>'+esc(dn(c))+'</span></button>').join('')+'</div>':'')+
  Object.keys(G).sort().map(k=>{const arr=G[k].filter(c=>!P.cq||dn(c).includes(P.cq));if(!arr.length)return '';return '<div class="rbletter">'+k+'</div>'+arr.map((c,i)=>'<div class="rbrow sm" data-act="prof" data-id="'+c.id+'">'+rbAv(c,'',i%3)+'<div class="m"><div class="t">'+esc(dn(c))+'</div></div><span class="d">'+esc((c.rel||c.job||c.note||'').slice(0,8))+'</span></div>').join('')}).join('')+
  '<div class="rbaz">'+'ABCDEFGHJKLMNOPQRSTWXYZ'.split('').map(x=>'<i>'+x+'</i>').join('')+'</div>'}
 else if(t==='disc'){const mo=WC.mo();const who=[...new Set(mo.map(p=>p.who))].slice(0,3).map(w=>moAuthor({who:w}));
  h=hd('둘러보기','发现','Discover')+'<div class="rbmom" data-act="mom"><span class="rbbig">'+RI('bow',96)+'</span><em>no.01 · moments</em><b>朋友圈</b><div class="rbmw">'+who.map(a=>'<span>'+rbAv(a,'xs',0)+'</span>').join('')+'<i>'+(mo.length?mo.length+' 条动态 ♡':'去看看 ♡')+'</i></div></div>'+
  '<div class="rbtiles">'+[['视频号','play'],['扫一扫','scan'],['摇一摇','shake'],['看一看','star'],['搜一搜','search'],['附近','pin'],['小程序','app'],['购物','tag']].map((x,i)=>'<button data-act="soon" class="'+(i===0||i===3||i===6?'ol':'')+'">'+RI(x[1],18)+'<em>'+p2(i+2)+'</em><span>'+x[0]+'</span></button>').join('')+'</div>'}
 else{const M=WC.me();const pp=(M.personas||[]).find(p=>p.id===M.pid);const nm=meName();
  h='<div class="rbh"><div class="rben sm">my page</div><div class="rbhb"><button class="rbcb" data-act="skin">'+RI('star')+'</button><button class="rbcb" data-act="api">'+RI('gear')+'</button></div></div>'+
  '<div class="rbmecard" data-act="meedit"><span class="rbbow">'+RI('bow',30)+'</span><div class="rbmepol">'+(M.av?phImg(M.av):'<b>'+esc((M.mono||nm.slice(0,1)).toUpperCase())+'</b>')+'</div><div class="m"><div class="rbmen">'+esc(nm)+'</div><div class="rbmeid">'+esc([M.gender,M.age&&M.age+'岁',M.job].filter(Boolean).join(' · ')||'ID · tsukimi')+'</div><div class="rbmest"><span>+ 状态</span><span>☾ '+esc((M.sign||'在发呆').slice(0,8))+'</span></div></div>'+RI('qr',22)+'</div>'+
  '<div class="rbwallet" data-coin><div><em>wallet</em> 零花钱 · 模拟<div class="rbwn">◎ '+fmtN(Eco.coins())+'</div><span>不可提现 · 仅限月見台内使用</span></div><div class="rbwo">'+RI('wallet')+'<i>open</i></div></div>'+
  '<div class="rbstats"><div><b>'+Eco.col().length+'</b><span>收藏</span></div><div><b>'+WC.mo().filter(p=>p.who==='me').length+'</b><span>朋友圈</span></div><div><b>'+(M.personas||[]).length+'</b><span>人设</span></div></div>'+
  [['meedit','我的资料','me'],['pers','我的人设'+(pp?' · '+pp.name:''),'tag'],['prompt','内置提示词','note'],['skin','主题美化 · '+wcSkinName(),'star'],['api','模型 API · '+(hasAPI()?'已连接':'未连接'),'gear']].map((x,i)=>'<div class="rbmerow" data-act="'+x[0]+'"><em>'+(i+1)+'</em>'+RI(x[2],18)+'<span>'+esc(x[1])+'</span>'+RI('chev',14)+'</div>').join('')}
 v.html('<button class="rbback" data-act="back" aria-label="返回">'+ico('back')+'<span>桌面</span></button>'+h+'<div style="height:110px"></div>');{const bb=$('.rbback',v.el);if(bb)bb.onclick=e=>{e.stopPropagation();history.back()}}
 let tb=$('.rbtab',v.el);if(!tb){tb=document.createElement('nav');tb.className='rbtab';v.el.appendChild(tb)}
 tb.innerHTML=[['chats','chat'],['ct','users'],['disc','compass'],['me','me']].map(x=>{const n=x[0]==='chats'?cs.reduce((s,c)=>s+WC.unread(c.id),0):0;return '<button data-t="'+x[0]+'" class="'+(t===x[0]?'on':'')+'">'+RI(x[1],22)+(n?'<i>'+(n>9?'9+':n)+'</i>':'')+'</button>'}).join('');
 tb.onclick=e=>{const b=e.target.closest('[data-t]');if(b){P.tab=b.dataset.t;v.refresh()}};
 const inp=$('[data-k=q]',v.body);if(inp)inp.oninput=()=>{P.cq=inp.value.trim();clearTimeout(P._qt);P._qt=setTimeout(()=>{v.refresh();const i2=$('[data-k=q]',v.body);if(i2){i2.focus();i2.setSelectionRange(i2.value.length,i2.value.length)}},350)};
 v.on('open',(el,d)=>push(wxRoom,{id:d.id}));v.on('prof',(el,d)=>push(wcProfile,{id:d.id}));
 v.on('new',()=>wcNewRole(c=>{v.refresh();setTimeout(()=>push(wxRoom,{id:c.id}),250)}));v.on('imp',()=>wcImport(c=>{v.refresh();setTimeout(()=>push(wcProfile,{id:c.id}),250)}));
 v.on('srch',()=>formSheet({title:'搜索聊天',fields:[{k:'q',l:'',ph:'名字或聊天内容'}],data:{q:P.q||''},ok:'搜索',onSave:x=>{P.q=x.q.trim();v.refresh()}}));v.on('qx',()=>{P.q='';v.refresh()});
 v.on('plus',()=>menu('微信',[{l:'新建角色',fn:()=>v.acts.new()},{l:'导入角色（角色卡 / 文件）',fn:()=>v.acts.imp()},{l:'发朋友圈',fn:()=>push(wcMoments)},{l:'主题美化',fn:()=>wcSkinMenu(()=>v.refresh())}]));
 v.on('star',()=>{const L=cs.filter(c=>c.pin);if(!L.length)return toast('还没有置顶的聊天');menu('星标 · 置顶',L.map(c=>({l:dn(c),fn:()=>push(wxRoom,{id:c.id})})))});
 v.on('mom',()=>push(wcMoments));v.on('soon',()=>toast('即将开放'));
 v.on('meedit',()=>wcMeEdit(()=>v.refresh()));v.on('pers',()=>push(wcPersonas));v.on('prompt',()=>push(wcPromptPage));v.on('skin',()=>wcSkinMenu(()=>v.refresh()));v.on('api',()=>push('settings'))}

/* ================= desktop ================= */
const PERIOD=h=>h<5?'安静的深夜':h<8?'微亮的清晨':h<11?'慢慢的上午':h<13?'明亮的正午':h<17?'安静的午后':h<19?'温柔的傍晚':'暖暖的夜晚';
const GREET=h=>h<5?'早点睡吧。':h<11?'早上好，慢慢来。':h<17?'今天也辛苦了。':h<20?'傍晚了，歇一歇。':'今天也辛苦了。';
const SEAS_FOOT=['出门走走吧。','记得多喝水。','适合读书的天气。','猫冬的时间。'];
const cnDate=d=>cnNum(d.getMonth()+1)+'月'+cnNum(d.getDate())+'日';
const QUOTES=[['slow down, it’s winter.','慢慢来就好。记得穿暖和。'],['the kettle is singing.','水壶在唱歌，去泡一杯茶。'],['snow is a quiet letter.','雪是一封很安静的信。'],['one small thing a day.','每天做一件小事就够了。'],['the moon waits for you.','月亮会等你的。'],['warm hands, warm heart.','手暖了，心也会暖。'],['it’s okay to stay in.','不想出门也没关系。'],['look up, just once.','今天抬头看一次天。'],['the last train is gentle.','末班车总是很温柔。'],['keep a pocket of light.','口袋里放一点光。'],['晚来天欲雪','能饮一杯无？ —— 白居易'],['风雪夜归人','柴门闻犬吠。 —— 刘长卿'],['窗含西岭千秋雪','门泊东吴万里船。 —— 杜甫'],['sleep is a soft room.','早点睡，梦里有雪。'],['tea first, then the world.','先喝茶，再说别的。'],['little by little.','一点一点来。'],['a letter is on its way.','有一封信在路上。'],['you did enough today.','今天已经做得够多了。']];
const DE={dreams:'DREAMS',kissa:'KISSA',train:'TRAIN',lost:'LOST',snack:'SNACK',voice:'VOICE'};
function badge(id){if(id==='penpal')return PP.stats().unread;if(id==='voice'||id==='phone')return VM.all().filter(x=>!x.heard).length;if(id==='lost'){const S=DB.get('lostNow',{});return S.date===today()&&S.solved?0:1}return 0}
const apHTML=id=>{const a=APPS[id];const b=badge(id);return '<button class="ap" data-open="'+id+'"><div class="ic">'+ico(a.icon)+(b?'<i class="bdg">'+(b>9?'9+':b)+'</i>':'')+'</div><span>'+a.t+'</span><em>'+(DE[id]||a.e)+'</em></button>'};
const Home={
 page:0,
 seasonIdx(){return seasonOf(jqAround().cur.i)},
 render(){const now=new Date();const J=jqAround();const si=seasonOf(J.cur.i);const vol='VOL. '+p2(now.getMonth()+1)+' — '+SEAS_EN[si]+' ISSUE';
  const showJ=setting('showJieqi',true);const w=Weather.view();const city=Weather.city();const coins=fmtN(Eco.coins());
  const mast=n=>'<div class="a mast"><div class="caprow"><span class="cap">'+vol+'</span><span class="cap"><b class="hcoin" data-coin>◎ <span class="coinN">'+coins+'</span></b>　P.'+n+' / 3</span></div></div>';
  const foot=(txt,n)=>'<div class="a hr t" style="left:26px;right:26px;top:636px"></div><div class="a foot" style="left:26px;top:646px">'+txt+'</div><div class="a pdots" style="right:26px;top:648px">'+[1,2,3].map(i=>'<i class="'+(i===n?'on':'')+'"></i>').join('')+'</div>';
  // ---- page 1
  const T=Eco.tasks();const ni=clamp(DB.get('noteIdx',0),0,2);const qr=dayR('quote');const qs=pkN(qr,QUOTES,3);const nt=qs[ni];
  let wxHTML;const A=skyAuto(today());
  if(w)wxHTML='<div class="cap" style="margin-top:8px">'+esc((city?city.name:'今日')+' · '+w.en)+'</div><div style="display:flex;align-items:center;gap:8px;margin-top:12px">'+ico(w.icon).replace('<svg','<svg width="22" height="22"')+'<span class="num" style="font-size:28px">'+w.temp+'°</span><span style="font-size:11px;letter-spacing:2px;color:#666">'+w.desc+'</span></div><div style="font-size:10px;color:#888;letter-spacing:1.5px;margin-top:10px">最高 '+w.hi+'° / 最低 '+w.lo+'°</div>';
  else wxHTML='<div class="cap" style="margin-top:8px">月見台 · 想象中的天气</div><div style="display:flex;align-items:center;gap:8px;margin-top:12px">'+ico(/雪/.test(A.desc)?'snow':/阴|多云/.test(A.desc)?'psun':'sun').replace('<svg','<svg width="22" height="22"')+'<span class="num" style="font-size:28px">'+A.temp+'°</span><span style="font-size:11px;letter-spacing:2px;color:#666">'+A.desc+'</span></div><div style="font-size:10px;color:#888;letter-spacing:1.5px;margin-top:10px">天是'+A.col+'色的</div>';
  const p1=mast(1)+
   (showJ?'<div class="a big wtap" data-w="season" style="left:18px;top:38px">'+SEAS[si]+'</div>':'<div class="a wtap" data-w="cal" style="left:26px;top:52px"><div class="num" style="font-size:120px;line-height:.85">'+now.getDate()+'</div><div class="cap" style="margin-top:10px">'+MONTH_EN[now.getMonth()]+'</div></div>')+
   '<div class="a vt hp" style="left:182px;top:46px;font-size:16px;height:180px;letter-spacing:6px">'+PERIOD(now.getHours())+'</div>'+
   '<div class="a vt" style="left:212px;top:48px;font-size:10px;color:#888;letter-spacing:4px;height:180px;font-family:var(--dsp)">'+cnDate(now)+'　周'+WD[now.getDay()]+'</div>'+
   '<div class="a wtap" data-w="wx" style="left:244px;top:46px;width:124px"><div class="clock hm">'+hm(now)+'</div>'+wxHTML+'</div>'+
   '<div class="a hr t" style="left:26px;right:26px;top:208px"></div>'+
   '<div class="a" style="left:26px;top:222px;width:164px;height:140px"><div class="caprow"><span class="cap">01 / TODAY</span><span class="cap">'+T.done.length+'/4</span></div><div class="ttl" style="margin-top:8px">今日小事</div><div style="margin-top:6px;color:#333">'+
    T.list.map(k=>{const x=TASKS.find(z=>z[2]===k);const dn=T.done.includes(k);return '<div class="row wtap'+(dn?' done':'')+'" data-open="'+x[0]+'"><span>'+x[1]+'</span><span class="num">'+(dn?'✓':'◎10')+'</span></div>'}).join('')+'</div></div>'+
   '<div class="a" style="left:202px;top:222px;width:1px;height:132px;background:var(--line)"></div>'+
   '<div class="a" style="left:218px;top:222px;width:146px;height:140px"><div class="cap">02 / NOTE</div><div class="wtap" data-w="note">'+
    '<div style="font-family:'+(/[a-z]/.test(nt[0])?'var(--num);font-style:italic;font-size:22px':'var(--dsu);font-size:17px;letter-spacing:3px')+';line-height:1.15;margin-top:8px;max-height:52px;overflow:hidden">'+esc(nt[0])+'</div><div style="font-size:11px;color:#777;letter-spacing:2px;margin-top:8px;line-height:1.7;max-height:38px;overflow:hidden">'+esc(nt[1])+'</div>'+
    '</div><div style="display:flex;gap:4px;margin-top:10px">'+[0,1,2].map(i=>'<i class="wtap" data-w="ni" data-i="'+i+'" style="width:22px;height:4px;padding:6px 0;background-clip:content-box;background-color:'+(i===ni?'#1d1d1d':'#d9d9d6')+'"></i>').join('')+'</div></div>'+
   '<div class="a hr t" style="left:26px;right:26px;top:370px"></div>'+
   '<div class="a caprow" style="left:26px;right:26px;top:384px"><span class="cap">03 / STUDIO</span><span class="cap">珍藏</span></div>'+
   '<div class="a grid8" style="left:26px;right:26px;top:408px">'+['penpal','kissa','dreams','film','books','walk','haiku','settings'].map(apHTML).join('')+'</div>'+foot(GREET(now.getHours()),1);
  // ---- page 2
  const mi=moonInfo();const tr=trainNext();const dep=vDepart();
  const jqHTML=showJ?'<div class="a wtap" data-w="season" style="left:26px;top:46px;width:172px"><div class="cap">04 / 二十四节气</div><div class="dsp" style="font-size:72px;line-height:1;margin-top:8px;letter-spacing:4px;white-space:nowrap">'+J.cur.name+'</div><div class="cap" style="color:#555;font-size:10px;margin-top:12px;letter-spacing:2.5px">'+JQPY[J.cur.i]+' · '+jqMD(J.cur)+'</div><div style="font-size:10.5px;color:#777;letter-spacing:1.5px;margin-top:8px;line-height:1.8">'+JQD[J.cur.i]+'<br>下一个 '+J.next.name+' · '+jqMD(J.next)+'</div></div>'
   :'<div class="a wtap" data-w="cal" style="left:26px;top:46px;width:172px"><div class="cap">04 / DATE</div><div class="dsp" style="font-size:56px;line-height:1;margin-top:10px">'+cnNum(now.getMonth()+1)+'月</div><div style="font-size:11px;color:#777;letter-spacing:2px;margin-top:12px">'+cnDate(now)+' · 周'+WD[now.getDay()]+'</div></div>';
  const real=tr.st&&tr.list.length;const nx=real?{t:tr.list[0].t,k:tr.list[0].k||'普通',nm:tr.st.name+' · '+tr.dirName,rest:tr.list.slice(1,3).map(x=>[x.t,x.k||'普通'])}:{t:dep[0].t,k:dep[0].L.n,nm:'月見台站 · 不知道开往哪里',rest:dep.slice(1,3).map(x=>[x.t,x.L.n])};
  const p2_=mast(2)+jqHTML+
   '<div class="a" style="left:203px;top:46px;width:1px;height:160px;background:var(--line)"></div>'+
   '<div class="a wtap" data-w="moon" style="left:218px;top:46px;width:150px"><div class="cap">05 / MOON</div><div style="display:flex;align-items:center;gap:16px;margin-top:14px">'+moonSVG(mi.age,52,1.4)+'<div><div class="num" style="font-size:30px;line-height:1">'+mi.age.toFixed(1)+'</div><div style="font-size:10px;color:#888;letter-spacing:2px;margin-top:4px">月龄</div></div></div><div style="font-size:14px;letter-spacing:3px;margin-top:16px;white-space:nowrap">'+mi.name+' · '+mi.alias+'</div><div style="font-size:10.5px;color:#888;letter-spacing:1.5px;margin-top:8px">'+(list('wishes').some(x=>x.date===today())?'今晚许过愿了':'今晚还没有许愿')+'</div></div>'+
   '<div class="a hr t" style="left:26px;right:26px;top:218px"></div>'+
   '<div class="a wtap" data-w="train" style="left:26px;right:26px;top:234px;height:84px">'+capRow('06 / TIMETABLE',esc(nx.nm))+
    '<div style="display:flex;margin-top:10px"><div style="width:161px"><div class="num" style="font-size:52px;line-height:.95">'+nx.t+'</div><div style="font-size:10.5px;color:#888;letter-spacing:1.5px;margin-top:8px;white-space:nowrap">下一班 · '+esc(nx.k)+' · <span class="trc">'+trainLeft({t:nx.t},1)+'</span></div></div><div style="width:1px;background:var(--line);margin-right:24px"></div><div style="flex:1;font-size:13px;line-height:24px">'+nx.rest.map(x=>'<div style="display:flex;justify-content:space-between"><span class="num" style="color:#666">'+x[0]+'</span><span style="font-weight:500">'+esc(x[1])+'</span></div>').join('')+'</div></div></div>'+
   '<div class="a hr t" style="left:26px;right:26px;top:326px"></div>'+
   '<div class="a caprow" style="left:26px;right:26px;top:342px"><span class="cap">07 / SEASONS</span><span class="cap">应季的</span></div>'+
   '<div class="a grid8" style="left:26px;right:26px;top:364px">'+['moon','kigo','train','sento','menu','records','cinema','voice'].map(apHTML).join('')+'</div>'+
   '<div class="a wtap" data-w="kigo" style="left:26px;right:26px;top:600px;text-align:center;font-size:10.5px;letter-spacing:3px;color:#999">'+kigoFooter(si)+'</div>'+foot(SEAS_FOOT[si],2);
  // ---- page 3
  const bk=bookOfMonth();const pp=PP.stats();const lg=Eco.day().slice(-4).reverse();
  const bookHTML=!bk?'<div style="display:flex;gap:14px;margin-top:14px"><div style="width:62px;height:88px;border:1.2px dashed #bbb;flex:none"></div><div style="flex:1;min-width:0;padding-top:4px"><div class="dsu" style="font-size:15px;letter-spacing:2px;color:#999">书架还空着</div><div style="font-size:11px;color:#aaa;margin-top:6px;letter-spacing:1px">去旧书店挑一本</div></div></div>':'<div style="display:flex;gap:14px;margin-top:14px"><div style="width:62px;height:88px;border:1.2px solid var(--ink);display:flex;justify-content:center;align-items:center;flex:none"><span class="vt dsu" style="font-size:14px;letter-spacing:3px;max-height:80px;overflow:hidden;white-space:nowrap">'+esc(bk.title.slice(0,4))+'</span></div><div style="flex:1;min-width:0;padding-top:4px"><div class="dsu ell" style="font-size:17px;letter-spacing:2px">'+esc(bk.title)+'</div><div class="ell" style="font-size:10.5px;color:#888;letter-spacing:2px;margin-top:6px">'+esc(bk.author||'')+'</div><div class="prog" style="margin-top:18px"><i style="width:'+bk.pct+'%"></i></div><div style="display:flex;justify-content:space-between;margin-top:8px;font-family:var(--num);font-size:12px;color:#888"><span>p.'+bk.cur+' / '+bk.pages+'</span><span>'+bk.pct+'%</span></div></div></div>';
  const p3=mast(3)+
   '<div class="a wtap" data-w="book" style="left:26px;top:46px;width:180px"><div class="cap">08 / 本月一书</div>'+bookHTML+'</div>'+
   '<div class="a" style="left:218px;top:46px;width:1px;height:120px;background:var(--line)"></div>'+
   '<div class="a wtap" data-w="penpal" style="left:233px;top:46px;width:130px"><div class="cap">09 / PENPAL</div><div class="num" style="font-size:52px;line-height:1;margin-top:14px">'+pp.received+'</div><div style="font-size:12px;letter-spacing:3px;margin-top:10px">收到的信</div><div style="font-size:10.5px;color:#999;letter-spacing:2px;margin-top:6px">'+(pp.unread?'未读 · '+pp.unread+'封':'待回信 · '+pp.pending+'封')+'</div></div>'+
   '<div class="a hr t" style="left:26px;right:26px;top:176px"></div>'+
   '<div class="a caprow" style="left:26px;right:26px;top:192px"><span class="cap">10 / TODAY’S LOG</span><span class="cap">今天发生的</span></div>'+
   '<div class="a memo wtap" data-w="diary" style="left:26px;right:26px;top:212px;height:108px">'+(lg.length?lg.map(x=>'<div class="mi"><b>•</b><span class="ell" style="font-size:12.5px;letter-spacing:1px">'+esc(x.x)+'</span></div>').join(''):'<div class="mi"><b>•</b><span style="font-size:12.5px;color:#999">今天还很安静。去咖啡馆坐坐？</span></div>')+'</div>'+
   '<div class="a hr t" style="left:26px;right:26px;top:326px"></div>'+
   '<div class="a caprow" style="left:26px;right:26px;top:342px"><span class="cap">11 / LIBRARY</span><span class="cap">有点特别的</span></div>'+
   '<div class="a grid8" style="left:26px;right:26px;top:364px">'+['garden','lost','snack','stars','plants','reading','sky','calc'].map(apHTML).join('')+'</div>'+
   '<div class="a wtap" data-coin style="left:26px;right:26px;top:600px;text-align:center;font-family:var(--num);font-style:italic;font-size:14px;letter-spacing:3px;color:#999">— collection · '+Eco.col().length+' things —</div>'+foot('明天见。',3);
  const pg=$$('.dpage .dc');const RB=document.body.classList.contains('rb');pg[0].innerHTML=RB?rbP1(now,T,w,city):p1;pg[1].innerHTML=RB?rbP2(now,w,city):p2_;pg[2].innerHTML=p3;const dps=$$('.dpage');if(dps[2])dps[2].style.display=RB?'none':'';this.fit()},
 fit(){const box=$('#dpages');const W=box.clientWidth,H=box.clientHeight-(parseFloat(getComputedStyle(box).paddingTop)||0);const s=Math.min(1.12,W/390,(H-4)/664);$$('.dc').forEach(d=>{d.style.transform='scale('+s+')';d.style.top=Math.max(0,(H-664*s)*.2)+'px'})},
 tick(){const now=new Date();$$('.hm').forEach(e=>{const t=hm(now);if(e.textContent!==t)e.textContent=t});if(now.getSeconds()===0&&!stack.length){PP.tick();VM.tick();this.render()}},
 init(){const home=$('#home');
  home.addEventListener('click',e=>{if(e.target.closest('[data-coin]'))return;const o=e.target.closest('[data-open]');if(o){push(o.dataset.open);return}
   const w=e.target.closest('[data-w]');if(!w)return;const k=w.dataset.w;
   if(k==='ni'){DB.set('noteIdx',+w.dataset.i);this.render();return}
   if(k==='note'){DB.set('noteIdx',(clamp(DB.get('noteIdx',0),0,2)+1)%3);this.render();return}
   if(k==='wx')return push('sky');
   const map={season:'season',cal:'cal',moon:'moon',train:'train',kigo:'kigo',penpal:'penpal',diary:'diary'};if(map[k])return push(map[k]);
   if(k==='book'){const b=bookOfMonth();if(!b)return push('books');const mb=myBooks().find(x=>x.id===b.id);return push(bookRead,{k:mb.k})}});
  const dp=$('#dpages');dp.addEventListener('scroll',()=>{const p=Math.round(dp.scrollLeft/dp.clientWidth);if(p!==this.page){this.page=p;sessionStorage.setItem('tk_page',p)}},{passive:true});
  addEventListener('resize',()=>this.fit());
  Eco.st();PP.tick();VM.tick();
  this.render();const sp=+sessionStorage.getItem('tk_page')||0;if(sp)dp.scrollLeft=sp*dp.clientWidth;
  setInterval(()=>this.tick(),1000);
  Weather.fetch().then(w=>{if(w)this.render()});setInterval(()=>Weather.fetch().then(w=>{if(w&&!stack.length)this.render()}),30*6e4);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){PP.tick();VM.tick();Weather.fetch().then(()=>{});if(!stack.length)this.render();else{const t=stack[stack.length-1];t.spec.onResume&&t.spec.onResume(t)}}})}
};


/* ================= 蝴蝶结 · 韩系小应用（只在蝴蝶结主题桌面出现） ================= */
Object.assign(RIP,{
 store:'<path d="M4 9l1.5-5h13L20 9"/><path d="M4 9v11h16V9"/><path d="M4 9a2.7 2.7 0 005.3 0 2.7 2.7 0 005.4 0 2.7 2.7 0 005.3 0"/><path d="M10 20v-5h4v5"/>',
 karaoke:'<circle cx="15" cy="7" r="4"/><path d="M12.2 9.8L4 18l2 2 8.2-8.2"/>',
 sticker:'<path d="M5 4h14v9l-7 7H5z"/><path d="M12 20v-5a2 2 0 012-2h5"/>',
 letter:'<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 7l9 6 9-6"/>',
 walk:'<circle cx="13" cy="4.5" r="1.8"/><path d="M10 21l2-6 3 3v3M8 12l3-4 3 1 2 3M11 8l-1 5"/>',
 sparkle:'<path d="M12 3l1.8 6.2L20 11l-6.2 1.8L12 19l-1.8-6.2L4 11l6.2-1.8z"/>',
 card:'<rect x="6" y="3" width="12" height="18" rx="2"/><path d="M9 17h6"/><circle cx="12" cy="10" r="3"/>',
 steam:'<path d="M8 4c-1.5 2 1.5 3 0 5M12 4c-1.5 2 1.5 3 0 5M16 4c-1.5 2 1.5 3 0 5"/><path d="M4 13h16v3a4 4 0 01-4 4H8a4 4 0 01-4-4z"/>',
 bubble:'<circle cx="9" cy="10" r="5.5"/><circle cx="17" cy="15" r="3.5"/><circle cx="18" cy="6" r="1.5"/>',
 bowl:'<path d="M3 11h18a9 9 0 01-18 0z"/><path d="M8 4l2 7M14 3l-1 8"/>',
 film:'<rect x="5" y="2" width="14" height="20" rx="1.5"/><path d="M5 7h14M5 12h14M5 17h14"/>',
 minus:'<path d="M5 12h14"/>',
 undo:'<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/>',
 send:'<path d="M4 12l16-8-6 16-3-7z"/>'
});
COL_KIND.mart='便利店';
const KR={get(k,d){try{const v=localStorage.getItem('tk_kr_'+k);return v==null?(typeof d==='function'?d():d):JSON.parse(v)}catch(e){return typeof d==='function'?d():d}},
 set(k,v){try{localStorage.setItem('tk_kr_'+k,JSON.stringify(v));return true}catch(e){toast('存储空间已满，请在 设置 → 备份 导出后清理');return false}}};
const krCs=()=>{try{return WC.cs()}catch(e){return []}};
const krMono=c=>c?(c.mono||String(dn(c)||c.name||'?').slice(0,1)):'?';
const krMe=()=>{try{const m=WC.me();return m.mono||meName().slice(0,1)}catch(e){return meName().slice(0,1)}};
const krWith=S=>{const cs=krCs();return cs.find(c=>c.id===S.with)||cs[0]||null};
const krR=(a,b)=>a+Math.floor(Math.random()*(b-a+1));
const krPick=a=>a[Math.floor(Math.random()*a.length)];
const krMD=ts=>{const d=new Date(ts);return (d.getMonth()+1)+'.'+p2(d.getDate())};
function krShell(v,o){v.el.classList.add('rbhome','krv');v.title('','');v.right(null);v.cta(null);
 v.html('<button class="rbback" data-act="back" aria-label="返回">'+ico('back')+'<span>桌面</span></button><div class="rbh"><div style="min-width:0"><div class="rbkr">'+o.kr+' · <b>'+o.cn+'</b> ✦</div><div class="rben">'+o.en+'</div></div><div class="rbhb">'+(o.btns||'')+'</div></div>'+o.body+(o.foot?'<div class="kfoot">'+o.foot+'</div>':''));
 const bb=$('.rbback',v.el);if(bb)bb.onclick=e=>{e.stopPropagation();history.back()}}
const krCb=(act,icon,dk,attr)=>'<button class="rbcb'+(dk?' dk':'')+'"'+(act?' data-act="'+act+'"':'')+(attr||'')+'>'+RI(icon,18)+'</button>';
const krChip=(act,l,on,attr)=>'<button class="kchip'+(on?' on':'')+'" data-act="'+act+'"'+(attr||'')+'>'+l+'</button>';
function krWithChips(S,act){const cs=krCs();if(!cs.length)return '<span class="kmut" style="font-size:12px;line-height:28px">通讯录还是空的 · 去微信里加个角色</span>';const w=krWith(S);
 return cs.slice(0,8).map(c=>krChip(act,esc(String(dn(c)).slice(0,5)),w&&w.id===c.id,' data-id="'+esc(c.id)+'"')).join('')}
const krNoCs='<div class="kempty">通讯录还是空的。<br>去 微信 → 通讯录 里新建或导入一个角色，再回来。<br><button class="kchip on" data-act="gowx" style="margin-top:10px">去微信</button></div>';
let krBusy=false;
async function krAsk(c,scene,ask,max,noMe){if(!hasAPI()){toast('请先在 设置 → API 中连接');return null}if(!c){toast('通讯录还是空的，先去微信里加个角色');return null}if(krBusy){toast('还在等上一句…');return null}
 krBusy=true;toast(dn(c)+' 正在想…',1600);
 try{const sys='你是'+c.name+'。\n'+wcRoleBlock(c)+(noMe?'':'\n\n'+wcMeBlock(c))+'\n\n【现在的场景】'+scene+'\n\n像真人一样说话：口语、自然、贴合你的人设和你们的关系；不要书面语，不要旁白，不要括号里的动作描写。';
  const t=await callModel([{role:'system',content:sys},{role:'user',content:'（'+ask+'）'}],max||200);return t?String(t).trim():null}
 finally{krBusy=false}}
const krLine=(t,n)=>{const l=String(t||'').split('\n').map(s=>s.trim()).filter(Boolean)[0]||'';return l.replace(/^[^：:]{1,8}[：:]\s*/,'').replace(/^["“「『]+|["”」』]+$/g,'').slice(0,n||80)};
function krBind(v){v.on('gowx',()=>push('msg'))}

/* ---------- 桌面第二页 ---------- */
const KR_APPS=[['krbooth','四格照相','인생네컷','film'],['krmart','便利店','편의점','store'],['krnore','练歌房','노래방','karaoke'],['krpocha','路边摊','포장마차','bowl'],
 ['krdeco','手帐贴纸','다꾸','sticker'],['krdiary','交换日记','교환일기','note'],['krwalk','汉江散步','한강','walk'],['krluck','今日运势','오늘의 운세','sparkle'],
 ['krpc','小卡收藏','포토카드','card'],['krpost','告白信箱','우체통','letter'],['krjjim','汗蒸房','찜질방','steam'],['krbubble','泡泡','버블','bubble']];
const KR_MOOD=['今天也慢慢来','慢一点也没关系','去便利店买点甜的','今天适合散步','热乎乎地过一天','早点睡，梦会很软'];
function rbP2(now,w,city){let wx;if(w)wx=esc(city?city.name:'今日')+' · '+w.temp+'°C · '+esc(w.desc);else{const A=skyAuto(today());wx='模拟 · '+A.temp+'°C · '+esc(A.desc)}
 const mood=KR_MOOD[hash(today())%KR_MOOD.length];
 return '<div class="a krp2t" style="left:24px;right:24px;top:20px"><span><i>page two</i> ♡ 두 번째 페이지</span><em>seoul mood</em></div>'+
  '<div class="a krp2c wtap" data-w="cal" style="left:22px;right:22px;top:54px"><div class="kck krp2d"><div><i>today</i><b>'+now.getDate()+'</b></div></div><div class="krp2m"><div class="kkr">오늘의 기분</div><b>'+mood+'</b><span>'+wx+'</span><em>'+RI('bow',26)+'</em></div></div>'+
  '<div class="a krp2g" style="left:12px;right:12px;top:196px">'+KR_APPS.map((x,i)=>'<button data-open="'+x[0]+'"><div class="rbic'+([0,5,9].includes(i)?' dk':'')+'">'+RI(x[3],24)+'</div><span>'+x[1]+'</span><em>'+x[2]+'</em></button>').join('')+'</div>'+
  '<div class="a pdots" style="left:0;right:0;top:640px;justify-content:center"><i></i><i class="on"></i></div>'}

/* ---------- 1 四格照相 ---------- */
const KR_FR=[['kgi','格纹'],['kck','棋盘'],['kdt','波点'],['kst','条纹']];
const KR_POSE=['比心','托腮','歪头','一起看镜头','比耶','捂脸笑','背对背','戳脸','举小熊','眨眼'];
const krStrip=(fr,a,b,poses,sm)=>'<div class="kstrip'+(sm?' sm':'')+'">'+[0,1,2,3].map(k=>'<div class="'+fr+'"><span>'+esc(k%2?b:a)+'</span>'+(poses&&!sm?'<em>'+esc(poses[k])+'</em>':'')+'</div>').join('')+'<i>life four cuts</i></div>';
app('krbooth',{t:'四格照相',e:'인생네컷',icon:'film',ri:'film',render(v,P){const S=KR.get('booth',{frame:'kgi',with:'',album:[]});const c=krWith(S);const me=krMe();
 const last=P.shot?S.album.find(x=>x.id===P.shot):null;
 const strip=last?krStrip(last.frame,last.a,last.b,last.poses):krStrip(S.frame,c?krMono(c):me,me);
 krShell(v,{kr:'인생네컷',cn:'四格照相',en:'Photo Booth',btns:krCb('album','photo'),
  body:'<div class="kbooth"><div class="kbl"><i class="ktape"></i>'+strip+'</div><div class="kbr"><div class="kkr">choose frame</div><div class="kfr">'+KR_FR.map(f=>'<button class="'+(S.frame===f[0]?'on':'')+'" data-act="frame" data-f="'+f[0]+'"><div class="'+f[0]+'"></div>'+f[1]+'</button>').join('')+'</div>'+
   '<div class="kkr" style="margin-top:16px">with</div><div class="kchips" style="margin-top:6px">'+krWithChips(S,'with')+'</div></div></div>'+
   '<div class="kcard krow" style="margin-top:18px;padding:14px 16px"><span class="kit kbig" id="kcd">'+(last?RI('bow',28):'3')+'</span><div style="flex:1;min-width:0"><div style="font-size:13.5px">'+(last?'拍好了 · 和 '+esc(last.who):'倒数拍照 · 每格可以换一个姿势')+'</div><div class="kmut" style="font-size:11px;margin-top:3px">'+(last?esc(last.poses.join(' / ')):'比心 / 托腮 / 歪头 / 一起看镜头')+'</div></div></div>'+
   '<div class="kbtns"><button class="kbtn" data-act="shoot">'+RI('cam',18)+'开拍 · ◎8</button><button class="kbtn ol" style="flex:0 0 120px" data-act="album">相册 '+S.album.length+'</button></div>',
  foot:'照片由页面绘制 · 不会上传'});
 krBind(v);const save=()=>KR.set('booth',S);
 v.on('frame',(el,d)=>{S.frame=d.f;P.shot=null;save();v.refresh()});
 v.on('with',(el,d)=>{S.with=d.id;P.shot=null;save();v.refresh()});
 v.on('shoot',()=>{if(P.busy)return;if(!Eco.spend(8,'四格照相'))return;P.busy=1;let n=3;const cd=$('#kcd',v.body);
  const t=setInterval(()=>{n--;if(cd)cd.textContent=n>0?n:'✦';if(n<=0){clearInterval(t);const cc=krWith(S);const ps=pkN(Math.random,KR_POSE,4);
   const rec={id:uid(),ts:Date.now(),frame:S.frame,a:cc?krMono(cc):me,b:me,who:cc?dn(cc):'自己',poses:ps};const S2=KR.get('booth',S);S2.album=[rec].concat(S2.album||[]).slice(0,60);KR.set('booth',S2);
   P.busy=0;P.shot=rec.id;Eco.log('krbooth','和'+rec.who+'拍了一张四格照片');toast('拍好了 · 放进相册');v.refresh()}},500)});
 v.on('album',()=>{const A=KR.get('booth',S).album||[];sheet({title:'相册 · '+A.length+' 张',ok:null,cancel:'关闭',html:A.length?'<div class="kalb">'+A.map(x=>'<div>'+krStrip(x.frame,x.a,x.b,null,1)+'<div class="ell" style="margin-top:6px">'+krMD(x.ts)+' · '+esc(x.who)+'</div><button class="kchip" data-del="'+x.id+'" style="margin-top:4px;height:24px">删除</button></div>').join('')+'</div>':'<div class="kempty">相册还是空的。<br>点「开拍」拍第一张。</div>',
  onMount(b,close){b.onclick=e=>{const x=e.target.closest('[data-del]');if(!x)return;const S2=KR.get('booth',S);S2.album=(S2.album||[]).filter(z=>z.id!==x.dataset.del);KR.set('booth',S2);if(P.shot===x.dataset.del)P.shot=null;close();v.refresh();toast('删掉了')}}})})}});

/* ---------- 2 便利店 ---------- */
const KR_MART=[['bm','香蕉牛奶','바나나우유',6,'饮料','kdt'],['sm','草莓牛奶','딸기우유',6,'饮料','kgi'],['hc','热巧克力','핫초코',7,'饮料','kst'],['cf','罐装咖啡','캔커피',5,'饮料','kck'],
 ['gb','三角饭团','삼각김밥',5,'零食','kgi'],['tb','年糕杯','컵떡볶이',9,'零食','kst'],['jl','草莓软糖','젤리',4,'零食','kck'],['rm','杯面','컵라면',6,'零食','kdt'],['hb','蜂蜜薯片','허니버터칩',7,'零食','kgi'],
 ['hp','发卡','머리핀',12,'小东西','kdt'],['st','贴纸','스티커',3,'小东西','kck'],['hw','暖宝宝','핫팩',4,'小东西','kst']];
const krMartSale=()=>pkN(dayR('krmart'),KR_MART,3).map(x=>x[0]);
const krMartP=(x,sale)=>sale.includes(x[0])?Math.max(1,x[3]-2):x[3];
app('krmart',{t:'便利店',e:'편의점',icon:'tag',ri:'store',render(v,P){const S=KR.get('mart',{bag:{}});const sale=krMartSale();const cat=P.cat||'全部';const cs=krCs();
 const clerk=cs.length?dn(cs[hash(today())%cs.length]):'小狗店长';
 const L=KR_MART.filter(x=>cat==='全部'||(cat==='今日特价'?sale.includes(x[0]):x[4]===cat));
 const bagL=Object.keys(S.bag).map(k=>[KR_MART.find(x=>x[0]===k),S.bag[k]]).filter(x=>x[0]&&x[1]>0);const n=bagL.reduce((s,x)=>s+x[1],0);const tot=bagL.reduce((s,x)=>s+krMartP(x[0],sale)*x[1],0);
 krShell(v,{kr:'편의점',cn:'便利店',en:'Mart 24',btns:krCb('','wallet',1,' data-coin'),
  body:'<div class="kcard dk" style="padding:14px 18px;display:flex;justify-content:space-between;align-items:center"><div><div style="font-size:11px;opacity:.6">零花钱 · 模拟</div><div class="kit" style="font-size:28px;margin-top:2px;font-style:normal">◎ <span class="coinN">'+fmtN(Eco.coins())+'</span></div></div><div style="text-align:right;font-size:11px;opacity:.7;line-height:1.6">营业中 24h<br>店员 · '+esc(String(clerk).slice(0,6))+'</div></div>'+
   '<div class="kchips sc" style="margin:12px 0 10px">'+['全部','饮料','零食','小东西','今日特价'].map(x=>krChip('cat',x,x===cat,' data-c="'+x+'"')).join('')+'</div>'+
   '<div class="kmart">'+L.map(x=>{const q=S.bag[x[0]]||0;const sl=sale.includes(x[0]);return '<button class="kcard kmi" data-act="add" data-k="'+x[0]+'"><div class="'+x[5]+' kmip"><span>'+x[2]+'</span></div><div class="kmin"><span class="ell">'+x[1]+'</span><b>'+(sl?'<s>◎'+x[3]+'</s> ':'')+'◎'+krMartP(x,sale)+'</b></div>'+(q?'<i class="kq">×'+q+'</i>':'')+(sl?'<i class="ksale">特价</i>':'')+'</button>'}).join('')+'</div>'+
   (n?'<div class="kbag"><span class="ell">购物袋：'+bagL.map(x=>x[0][1]+'×'+x[1]).join('、')+'</span><button class="kchip" data-act="clr">清空</button></div>':'')+
   '<div class="kbtns"><button class="kbtn" data-act="pay">'+RI('box',18)+(n?'购物袋 '+n+' 件 · ◎'+tot+' · 结账':'购物袋还是空的')+'</button></div>',
  foot:'买到的东西会放进 我 → 收藏 · 商品为模拟'});
 krBind(v);const save=()=>KR.set('mart',S);
 v.on('cat',(el,d)=>{P.cat=d.c;v.refresh()});
 v.on('add',(el,d)=>{S.bag[d.k]=(S.bag[d.k]||0)+1;save();const x=KR_MART.find(z=>z[0]===d.k);toast('放进购物袋 · '+x[1]);v.refresh()});
 v.on('clr',()=>{S.bag={};save();v.refresh()});
 v.on('pay',()=>{if(!n)return toast('购物袋还是空的，点商品放进去');if(!Eco.spend(tot,'便利店'))return;bagL.forEach(x=>Eco.collect('mart',x[0][1]+(x[1]>1?' ×'+x[1]:''),'在便利店买的 · '+x[0][2]));
  Eco.log('krmart','在便利店买了'+bagL.map(x=>x[0][1]).join('、'));S.bag={};save();setTimeout(()=>toast('结账好了 · 放进 我 → 收藏'),200);v.refresh()})}});

/* ---------- 3 练歌房 ---------- */
const KR_SONGS=[['밤편지','IU','夜信'],['Love wins all','IU',''],['Hype Boy','NewJeans',''],['Ditto','NewJeans',''],['Spring Day','BTS','春日'],['Celebrity','IU',''],
 ['Super Shy','NewJeans',''],['너의 의미','IU','你的意义'],['Antifragile','LE SSERAFIM',''],['LOVE DIVE','IVE',''],['좋은 날','IU','好日子'],['Next Level','aespa','']];
const krSongT=i=>KR_SONGS[i][0]+(KR_SONGS[i][2]?' · '+KR_SONGS[i][2]:'');
const krHMS=s=>{s=Math.max(0,Math.floor(s));return p2(Math.floor(s/3600))+':'+p2(Math.floor(s%3600/60))+':'+p2(s%60)};
app('krnore',{t:'练歌房',e:'노래방',icon:'records',ri:'karaoke',render(v,P){const S=KR.get('nore',{q:[1,2,4,5],cur:0,sc:{},end:0});if(!S.end){S.end=Date.now()+36e5;KR.set('nore',S)}
 const c=krWith({});const left=()=>(S.end-Date.now())/1000;const cur=S.cur;const pool=KR_SONGS.map((x,i)=>i).filter(i=>i!==cur&&!S.q.includes(i));
 krShell(v,{kr:'노래방',cn:'练歌房',en:'Noraebang',btns:krCb('more','plus'),
  body:'<div class="kcard dk" style="padding:18px;overflow:hidden"><div style="display:flex;justify-content:space-between"><span class="kit" style="font-size:13px;opacity:.7">room no.07</span><span style="font-size:11px;opacity:.7">剩余 <b class="knrt" style="font-weight:400">'+(left()>0?krHMS(left()):'时间到')+'</b></span></div>'+
   (cur!=null?'<div class="ell" style="font-size:21px;margin-top:10px;font-weight:500">'+esc(krSongT(cur))+'</div><div class="ell" style="font-size:12px;opacity:.6;margin-top:3px">'+esc(KR_SONGS[cur][1])+' · 你点的歌'+(c?' · 和 '+esc(dn(c))+' 一起唱':'')+'</div>':'<div style="font-size:18px;margin-top:10px">现在没有在唱的歌</div><div style="font-size:12px;opacity:.6;margin-top:3px">去下面的歌本里预约一首</div>')+
   '<div class="kbars'+(cur!=null?' on':'')+'">'+[30,60,45,80,55,90,40,70,35,65,85,50,30,60,75,45,25,55,80,40,60,35].map((h,i)=>'<i style="height:'+h+'%;animation-delay:-'+(i*.13).toFixed(2)+'s"></i>').join('')+'</div>'+
   '<div style="display:flex;justify-content:space-between;margin-top:12px;font-size:11px;opacity:.7"><span>模拟播放 · 无音频</span><span>'+(cur!=null&&S.sc[cur]?'上次打分 '+S.sc[cur]:'还没打分')+'</span></div></div>'+
   '<div class="khd"><b>预约歌单</b><span class="ksc">reserved · '+S.q.length+'</span></div>'+
   (S.q.length?S.q.map((i,k)=>'<div class="ksong'+(k?' kdash':'')+'" data-act="qm" data-i="'+i+'"><span class="kit">'+p2(k+1)+'</span><div><div class="ell">'+esc(KR_SONGS[i][0])+'</div><em>'+esc(KR_SONGS[i][1])+'</em></div><b class="kit">'+(S.sc[i]?'♡ '+S.sc[i]:'—')+'</b>'+RI('chev',14)+'</div>').join(''):'<div class="kempty" style="padding:14px">预约歌单空了</div>')+
   '<div class="kbtns"><button class="kbtn ol" data-act="next">'+RI('karaoke',18)+'切歌</button><button class="kbtn" data-act="score">'+RI('mic',18)+'打分</button></div>'+
   '<div class="khd" style="margin-top:22px"><b>歌本</b><span class="ksc">song book · '+pool.length+'</span></div>'+
   pool.map((i,k)=>'<div class="ksong'+(k?' kdash':'')+'"><span class="kit">♪</span><div><div class="ell">'+esc(KR_SONGS[i][0])+'</div><em>'+esc(KR_SONGS[i][1])+'</em></div><button class="kchip" data-act="add" data-i="'+i+'">预约</button></div>').join(''),
  foot:'只放歌名 · 不播放原曲音频'});
 krBind(v);const save=()=>KR.set('nore',S);
 v.every(()=>{const e=$('.knrt',v.body);if(e){const l=left();e.textContent=l>0?krHMS(l):'时间到'}},1000);
 v.on('more',()=>menu('练歌房',[{l:'加时 30 分钟 · ◎5',fn:()=>{if(!Eco.spend(5,'练歌房加时'))return;S.end=Math.max(Date.now(),S.end)+18e5;save();v.refresh()}},{l:'清空预约',fn:()=>{S.q=[];save();v.refresh()}}]));
 v.on('add',(el,d)=>{S.q.push(+d.i);save();toast('预约好了 · '+KR_SONGS[+d.i][0]);v.refresh()});
 v.on('qm',(el,d)=>{const i=+d.i;menu(KR_SONGS[i][0],[{l:'现在就唱这首',fn:()=>{S.q=S.q.filter(x=>x!==i);if(S.cur!=null)S.q.unshift(S.cur);S.cur=i;save();v.refresh()}},{l:'移到最前',fn:()=>{S.q=[i].concat(S.q.filter(x=>x!==i));save();v.refresh()}},{l:'移出预约',danger:true,fn:()=>{S.q=S.q.filter(x=>x!==i);save();v.refresh()}}])});
 v.on('next',()=>{if(left()<=0)return toast('时间到了 · 右上角可以加时');if(!S.q.length)return toast('预约歌单空了，去歌本里点一首');S.cur=S.q.shift();save();toast('切歌 · '+KR_SONGS[S.cur][0]);v.refresh()});
 v.on('score',()=>{if(S.cur==null)return toast('现在没有在唱的歌');const s=krR(60,100);S.sc[S.cur]=s;save();Eco.log('krnore','在练歌房唱了'+KR_SONGS[S.cur][0]+' · '+s+'分');toast('打分 · '+s+' 分'+(s>=95?' · 完美！':s>=85?' · 唱得真好':s>=70?' · 还不错':' · 再来一次？'),2600);v.refresh()})}});

/* ---------- 4 路边摊 ---------- */
const KR_POCHA=[['tb','辣炒年糕','떡볶이',8],['ek','鱼饼汤','어묵',5],['tw','炸物拼盘','튀김',9],['gm','紫菜包饭','김밥',6],['ss','烤串','소떡소떡',4],['sd','烧酒（汽水版）','사이다',3]];
app('krpocha',{t:'路边摊',e:'포장마차',icon:'menu',ri:'bowl',render(v,P){const S=KR.get('pocha',{qty:{},with:'',line:null,table:'',date:''});if(S.date!==today()){S.table='';S.line=null;S.date=today()}
 const c=krWith(S);const tot=KR_POCHA.reduce((s,x)=>s+(S.qty[x[0]]||0)*x[3],0);
 krShell(v,{kr:'포장마차',cn:'路边摊',en:'Pojangmacha',btns:krCb('more','more'),
  body:'<div class="kcard" style="overflow:hidden"><div class="kst" style="height:26px;border-bottom:1.4px solid #141414"></div><div style="padding:14px 16px"><div class="kkr">tonight · '+hm(new Date())+'</div>'+
   '<div style="font-size:14.5px;margin-top:6px;line-height:1.7">'+(S.line?'<b style="font-weight:500">'+esc(S.line.who)+'</b>：'+esc(S.line.t):'塑料帘子被风吹起来一点，锅里的年糕咕嘟咕嘟。<br>'+(c?'你和 '+esc(dn(c))+' 挤在小板凳上。':'你一个人坐在小板凳上。'))+'</div>'+
   (S.table?'<div class="kmut" style="font-size:11.5px;margin-top:6px">桌上 · '+esc(S.table)+'</div>':'')+'</div></div>'+
   '<div class="kkr" style="margin:14px 0 6px">with</div><div class="kchips">'+krWithChips(S,'with')+'</div>'+
   '<div class="kkr" style="margin:14px 0 8px">menu ✦ 메뉴</div><div class="kcard" style="padding:2px 16px">'+KR_POCHA.map((x,i)=>{const q=S.qty[x[0]]||0;return '<div class="kmenu'+(i?' kdash':'')+'"><span class="ell" style="flex:1">'+x[1]+' <em>'+x[2]+'</em></span><b class="kit">◎'+x[3]+'</b>'+
    '<button class="kpm'+(q?'':' off')+'" data-act="dec" data-k="'+x[0]+'">'+RI('minus',14)+'</button><span class="kqn">'+q+'</span><button class="kpm dk" data-act="inc" data-k="'+x[0]+'">'+RI('plus',14)+'</button></div>'}).join('')+'</div>'+
   '<div class="kbtns"><button class="kbtn" data-act="order">点单 · ◎'+tot+'</button><button class="kbtn ol" data-act="talk">让TA说一句</button></div>',
  foot:'「让TA说一句」才会调用模型'});
 krBind(v);const save=()=>KR.set('pocha',S);
 v.on('with',(el,d)=>{S.with=d.id;S.line=null;save();v.refresh()});
 v.on('inc',(el,d)=>{S.qty[d.k]=(S.qty[d.k]||0)+1;save();v.refresh()});
 v.on('dec',(el,d)=>{if(!S.qty[d.k])return;S.qty[d.k]--;save();v.refresh()});
 v.on('more',()=>menu('路边摊',[{l:'收拾桌子（清空今晚）',fn:()=>{S.table='';S.line=null;S.qty={};save();v.refresh()}}]));
 v.on('order',()=>{if(!tot)return toast('先点几样吧');if(!Eco.spend(tot,'路边摊'))return;const it=KR_POCHA.filter(x=>S.qty[x[0]]).map(x=>x[1]+(S.qty[x[0]]>1?'×'+S.qty[x[0]]:''));
  S.table=(S.table?S.table+'、':'')+it.join('、');if(S.table.length>60)S.table='…'+S.table.slice(-58);S.qty={};save();Eco.log('krpocha','在路边摊点了'+it.join('、'));toast('端上来了 · 热乎乎的');v.refresh()});
 v.on('talk',async()=>{const cc=krWith(S);const t=await krAsk(cc,'晚上，首尔街边的포장마차（路边摊），塑料帘子挡着风，你和'+meName()+'挤在小板凳上。'+(S.table?'桌上有：'+S.table+'。':'还没点东西。'),'对'+meName()+'说一句话，就一句，不超过30个字',120);
  if(!t)return;S.line={who:dn(cc),t:krLine(t,60)};save();v.refresh()})}});

/* ---------- 5 手帐贴纸 ---------- */
const KR_STK={bow:'',heart:'dk',star:'',love:'',spark:'',cup:'dk',soft:'pill',dday:'round',note:'note',pola:'pola',tape:'tape',kr:'txt'};
const KR_BG=[['kgi','格纹纸'],['kdt','波点纸'],['kln','横线纸'],['kck2','棋盘纸'],['kpl','白纸']];
function krStkIn(k){const dd=rbDday(new Date());switch(k){case 'bow':return RI('bow',46);case 'heart':return RI('heart',24);case 'star':return RI('star',24);case 'love':return '<span class="kit" style="font-size:15px">love</span>';case 'spark':return RI('sparkle',26);case 'cup':return RI('cup',24);
 case 'soft':return 'have a soft day';case 'dday':return '<span class="kit">D-'+dd.n+'</span>';case 'note':return '今天也辛苦了<br><span class="kmut">수고했어 ♡</span>';case 'pola':return '<div class="kck" style="height:62px"></div><div class="kit" style="font-size:11px;text-align:center;margin-top:4px">'+krMD(Date.now())+' snow</div>';case 'tape':return '';case 'kr':return '맛있었다 ♡'}return ''}
function krTrayIn(k){return {bow:RI('bow',26),heart:RI('heart',22),star:RI('star',22),love:'<span class="kit" style="font-size:13px">love</span>',spark:RI('sparkle',22),cup:RI('cup',22),soft:'<span style="font-size:9px;line-height:1.1">soft<br>day</span>',dday:'<span class="kit" style="font-size:12px">D-day</span>',note:RI('note',22),pola:RI('photo',22),tape:'<span style="font-size:10px">胶带</span>',kr:'<span style="font-size:10px">맛있다</span>'}[k]}
const krDecoPage=(bg,items)=>'<div class="kdeco '+bg+'">'+items.map(s=>'<div class="kstk k_'+s.k+' '+(KR_STK[s.k]||'')+'" data-id="'+s.id+'" style="left:'+s.x+'%;top:'+s.y+'%;transform:translate(-50%,-50%) rotate('+s.r+'deg)">'+krStkIn(s.k)+'</div>').join('')+'</div>';
app('krdeco',{t:'手帐贴纸',e:'다꾸',icon:'diary',ri:'sticker',render(v,P){const S=KR.get('deco',{bg:0,cur:[],pages:[]});const bg=KR_BG[S.bg%KR_BG.length];
 krShell(v,{kr:'다꾸',cn:'手帐贴纸',en:'Deco Diary',btns:krCb('book','book'),
  body:'<div class="kdecow">'+krDecoPage(bg[0],S.cur)+(S.cur.length?'':'<div class="kdhint">点下面的贴纸贴上来<br>拖动摆位置 · 拖到纸外撕掉 · 轻点转一下</div>')+'</div>'+
   '<div class="khd" style="margin:12px 0 8px"><span class="kkr">stickers · '+Object.keys(KR_STK).length+' · '+bg[1]+'</span><span style="display:flex;gap:6px"><button class="kchip" data-act="undo">'+RI('undo',14)+'撤销</button><button class="kchip" data-act="clear">清空</button></span></div>'+
   '<div class="ktray">'+Object.keys(KR_STK).map((k,i)=>'<button data-act="put" data-k="'+k+'" class="'+(i%5===1?'dk':'')+'">'+krTrayIn(k)+'</button>').join('')+'</div>'+
   '<div class="kbtns"><button class="kbtn ol" data-act="bg">胶带 / 纸</button><button class="kbtn" data-act="save">保存这一页</button></div>',
  foot:'本子里有 '+S.pages.length+' 页 · 右上角翻看'});
 krBind(v);const save=()=>KR.set('deco',S);
 v.on('put',(el,d)=>{S.cur.push({id:uid(),k:d.k,x:krR(18,82),y:krR(16,84),r:krR(-12,12)});if(S.cur.length>40)S.cur.shift();save();v.refresh()});
 v.on('undo',()=>{if(!S.cur.length)return toast('还没有贴纸');S.cur.pop();save();v.refresh()});
 v.on('clear',()=>{if(!S.cur.length)return toast('已经是空白页了');S.cur=[];save();v.refresh()});
 v.on('bg',()=>{S.bg=(S.bg+1)%KR_BG.length;save();toast('换成 '+KR_BG[S.bg][1]);v.refresh()});
 v.on('save',()=>{if(!S.cur.length)return toast('先贴点什么吧');S.pages.unshift({id:uid(),ts:Date.now(),bg:bg[0],items:S.cur});S.pages=S.pages.slice(0,40);S.cur=[];save();Eco.log('krdeco','做了一页手帐');toast('存进本子了 · 换了一张新纸');v.refresh()});
 v.on('book',()=>{const A=KR.get('deco',S).pages||[];sheet({title:'我的本子 · '+A.length+' 页',ok:null,cancel:'关闭',html:A.length?'<div class="kpages">'+A.map(p=>'<div><div class="kmini">'+krDecoPage(p.bg,p.items)+'</div><div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px"><span class="ksc">'+krMD(p.ts)+'</span><span><button class="kchip" data-load="'+p.id+'" style="height:24px">拿出来</button> <button class="kchip" data-del="'+p.id+'" style="height:24px">删除</button></span></div></div>').join('')+'</div>':'<div class="kempty">本子还是空的。<br>贴好以后点「保存这一页」。</div>',
  onMount(b,close){b.onclick=e=>{const x=e.target.closest('[data-del],[data-load]');if(!x)return;const S2=KR.get('deco',S);if(x.dataset.del){S2.pages=S2.pages.filter(z=>z.id!==x.dataset.del);toast('删掉了')}else{const p=S2.pages.find(z=>z.id===x.dataset.load);if(p){S2.cur=p.items.map(s=>Object.assign({},s,{id:uid()}));const bi=KR_BG.findIndex(z=>z[0]===p.bg);if(bi>=0)S2.bg=bi;toast('拿出来了 · 可以接着贴')}}KR.set('deco',S2);close();v.refresh()}}})});
 const cv=$('.kdeco',v.body);if(!cv)return;let drag=null;
 cv.addEventListener('pointerdown',e=>{const el=e.target.closest('.kstk');if(!el)return;e.preventDefault();const r=cv.getBoundingClientRect();drag={el,id:el.dataset.id,r,sx:e.clientX,sy:e.clientY,moved:false};try{el.setPointerCapture(e.pointerId)}catch(_){}el.classList.add('drag')});
 cv.addEventListener('pointermove',e=>{if(!drag)return;if(Math.abs(e.clientX-drag.sx)+Math.abs(e.clientY-drag.sy)>4)drag.moved=true;if(!drag.moved)return;const x=(e.clientX-drag.r.left)/drag.r.width*100,y=(e.clientY-drag.r.top)/drag.r.height*100;drag.el.style.left=x+'%';drag.el.style.top=y+'%';drag.x=x;drag.y=y});
 const up=()=>{if(!drag)return;const d=drag;drag=null;d.el.classList.remove('drag');const s=S.cur.find(z=>z.id===d.id);if(!s)return;
  if(!d.moved){s.r=((s.r+15+180)%360)-180;S.cur=S.cur.filter(z=>z!==s).concat(s);save();v.refresh();return}
  if(d.x<-4||d.x>104||d.y<-4||d.y>104){S.cur=S.cur.filter(z=>z!==s);save();toast('撕掉了');v.refresh();return}
  s.x=Math.round(d.x*10)/10;s.y=Math.round(d.y*10)/10;save()};
 cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up)}});

/* ---------- 6 交换日记 ---------- */
app('krdiary',{t:'交换日记',e:'교환일기',icon:'diary',ri:'note',render(v,P){const S=KR.get('diary',{cur:'',books:{},draft:{}});const cs=krCs();const c=cs.find(x=>x.id===S.cur)||cs[0]||null;
 if(!c){krShell(v,{kr:'교환일기',cn:'交换日记',en:'Exchange Diary',body:krNoCs});krBind(v);return}
 const B=S.books[c.id]||[];const last=B[B.length-1];const wait=last&&last.who==='me';const lastTa=B.filter(x=>x.who==='ta').slice(-1)[0];const myLast=wait?last:null;
 const vol=k=>'vol.'+p2(k);
 krShell(v,{kr:'교환일기',cn:'交换日记',en:'Exchange Diary',btns:krCb('pickb','plus',1),
  body:'<div class="kchips sc" style="margin-bottom:12px">'+cs.slice(0,10).map(x=>krChip('book','和 '+esc(String(dn(x)).slice(0,5)),x.id===c.id,' data-id="'+esc(x.id)+'"')).join('')+'</div>'+
   (wait?'<div class="kcard" style="padding:16px 18px;border-radius:20px"><div style="display:flex;justify-content:space-between"><span class="kit" style="font-size:14px">'+vol(B.length)+' · my turn</span><span class="ksc">'+krMD(myLast.ts)+'</span></div><div class="klined">'+esc(myLast.t).replace(/\n/g,'<br>')+'<br><span class="kmut">（交给 '+esc(dn(c))+' 啦 · 点「收回信」）</span></div></div>'
    :'<div class="kcard" style="padding:16px 18px;border-radius:20px"><div style="display:flex;justify-content:space-between"><span class="kit" style="font-size:14px">'+vol(B.length+1)+' · my turn</span><span class="ksc">'+krMD(Date.now())+'</span></div><textarea class="kta" maxlength="600" placeholder="今天想写点什么…">'+esc(S.draft[c.id]||'')+'</textarea></div>')+
   '<div style="display:flex;justify-content:center;margin:10px 0;color:#141414">'+RI('swap',20)+'</div>'+
   (lastTa?'<div class="kcard dk" style="padding:16px 18px;border-radius:20px"><div style="display:flex;justify-content:space-between"><span class="kit" style="font-size:14px;opacity:.8">'+vol(B.indexOf(lastTa)+1)+' · '+esc(dn(c))+'</span><span style="font-size:11px;opacity:.6">'+krMD(lastTa.ts)+'</span></div><div style="margin-top:10px;font-size:14px;line-height:1.9;padding-right:22px">'+esc(lastTa.t).replace(/\n/g,'<br>')+'</div><div style="position:absolute;right:16px;bottom:12px">'+RI('bow',22)+'</div></div>'
    :'<div class="kempty">这本本子还没有 '+esc(dn(c))+' 写的页。<br>你先写，交给TA，再点「收回信」。</div>')+
   '<div class="kbtns">'+(wait?'<button class="kbtn" data-act="fetch">收回信</button>':'<button class="kbtn" data-act="hand">交给TA</button>')+'<button class="kbtn ol" data-act="list">翻看本子 '+B.length+'</button></div>',
  foot:'交给TA之后，点一下才会收到回信'});
 krBind(v);const save=()=>KR.set('diary',S);
 const ta=$('.kta',v.body);if(ta)ta.oninput=()=>{S.draft[c.id]=ta.value;clearTimeout(P._t);P._t=setTimeout(save,400)};
 v.on('book',(el,d)=>{S.cur=d.id;save();v.refresh()});
 v.on('pickb',()=>menu('和谁写交换日记？',cs.map(x=>({l:dn(x),fn:()=>{S.cur=x.id;save();v.refresh()}}))));
 v.on('hand',()=>{const t=(ta?ta.value:'').trim();if(!t)return toast('先写几句吧');(S.books[c.id]=S.books[c.id]||[]).push({id:uid(),who:'me',t,ts:Date.now()});S.draft[c.id]='';save();Eco.log('krdiary','把交换日记交给了'+dn(c));toast('交给 '+dn(c)+' 了 · 想看回信就点「收回信」',2600);v.refresh()});
 v.on('fetch',async()=>{const prev=B.slice(-6).map(x=>(x.who==='me'?meName():c.name)+' 写的：\n'+x.t).join('\n\n');
  const t=await krAsk(c,'你和'+meName()+'在写一本纸质的交换日记，两个人轮流写，一人一页。前面几页：\n\n'+prev,'轮到你写了。写一页你的日记，3到6行，像真人手写，有生活细节，可以回应TA写的内容。只输出日记正文',500);
  if(!t)return;const S2=KR.get('diary',S);(S2.books[c.id]=S2.books[c.id]||[]).push({id:uid(),who:'ta',t:t.replace(/^[^：:\n]{1,8}[：:]\s*/,'').slice(0,600),ts:Date.now()});KR.set('diary',S2);Object.assign(S,S2);v.refresh()});
 v.on('list',()=>{const A=(KR.get('diary',S).books[c.id]||[]).slice().reverse();sheet({title:'和 '+dn(c)+' 的本子 · '+A.length+' 页',ok:null,cancel:'关闭',html:A.length?A.map((x,i)=>'<div class="kcard'+(x.who==='ta'?' dk':'')+'" style="padding:14px 16px;margin-bottom:10px;border-radius:18px"><div style="display:flex;justify-content:space-between"><span class="kit" style="font-size:13px">vol.'+p2(A.length-i)+' · '+esc(x.who==='me'?meName():dn(c))+'</span><span style="font-size:11px;opacity:.6">'+krMD(x.ts)+'</span></div><div style="margin-top:8px;font-size:13.5px;line-height:1.8">'+esc(x.t).replace(/\n/g,'<br>')+'</div></div>').join(''):'<div class="kempty">本子还是空的</div>'})})}});

/* ---------- 7 汉江散步 ---------- */
const KR_BR=[[0,'汝矣岛'],[1.2,'麻浦大桥'],[2.4,'盘浦大桥'],[3.6,'铜雀大桥'],[4.8,'汉南大桥'],[6,'圣水大桥'],[7.2,'蚕室大桥']];
const KR_WX=[['2°C','小雪'],['5°C','晴'],['-1°C','有风'],['3°C','多云'],['0°C','阴天']];
const KR_LITTLE=['便利店买了一罐热的香蕉牛奶','有人在桥下弹吉他','捡到一片完整的雪花','一只小狗冲你摇尾巴','风把围巾吹起来了','看见有人在江边放风筝','桥上的灯一盏一盏亮了','路过一辆卖鲷鱼烧的小车','长椅上有人在吃炸鸡','江面上有一只鸭子','听见远处地铁过桥的声音','手机拍了一张晚霞','{w} 说桥上的风好大','和 {w} 分了一个鲷鱼烧','{w} 帮你把帽子戴正','{w} 走得比你慢半步','和 {w} 比谁先走到下一个路灯'];
app('krwalk',{t:'汉江散步',e:'한강',icon:'walk',ri:'walk',render(v,P){let S=KR.get('walk',null);if(!S||S.date!==today())S={date:today(),steps:0,min:0,km:0,log:[],with:S?S.with:''};
 const cs=krCs();const c=S.with==='solo'?null:(cs.find(x=>x.id===S.with)||cs[0]||null);const wx=KR_WX[hash(today())%KR_WX.length];
 const br=KR_BR.filter(b=>S.km>=b[0]).slice(-1)[0];const f=(S.km%7.2)/7.2;const dx=Math.round(22+f*296);const dy=Math.round(124+10*Math.sin(dx/48));
 krShell(v,{kr:'한강',cn:'汉江散步',en:'Han River',btns:krCb('reset','pin'),
  body:'<div class="kcard kmap"><div class="kdt" style="position:absolute;inset:0"></div><svg viewBox="0 0 338 200" preserveAspectRatio="none" style="position:absolute;left:0;top:0;width:100%;height:100%"><path d="M-10 120 C60 90 120 150 190 118 S300 80 360 110 L360 160 C300 130 240 170 190 160 S60 140 -10 165Z" fill="#fff" stroke="#141414" stroke-width="1.4"/><path d="M40 80 L300 80" stroke="#141414" stroke-width="1.4" stroke-dasharray="4 4" fill="none"/>'+[70,130,190,250].map(x=>'<path d="M'+x+' 80 v40" stroke="#141414" stroke-width="1.4"/>').join('')+'</svg>'+
   '<span class="kme" style="left:'+(dx/338*100).toFixed(1)+'%;top:'+dy+'px">'+esc(krMe())+'</span>'+(c?'<span class="kme ol" style="left:calc('+(dx/338*100).toFixed(1)+'% - 26px);top:'+(dy+6)+'px">'+esc(krMono(c))+'</span>':'')+
   '<span class="kbrg">'+br[1]+' · '+S.km.toFixed(1)+'km</span><span class="kbrg r">模拟地图</span></div>'+
   '<div class="kstat"><div class="kcard"><b>'+fmtN(S.steps)+'</b><span>步数</span></div><div class="kcard"><b>'+wx[0]+'</b><span>'+wx[1]+' · 模拟</span></div><div class="kcard"><b>'+S.min+'′</b><span>散步</span></div></div>'+
   '<div class="kkr" style="margin:14px 0 4px">today’s little things · 모의</div>'+
   (S.log.length?S.log.slice(-6).map((x,i)=>'<div class="klog'+(i?' kdash':'')+'"><span class="kit">'+x.t+'</span><span>'+esc(x.s)+'</span></div>').join(''):'<div class="kempty" style="padding:14px">还没出发 · 点「继续走」</div>')+
   '<div class="kbtns"><button class="kbtn" data-act="walk">'+RI('walk',18)+'继续走</button><button class="kbtn ol" data-act="call">叫上 · '+esc(c?String(dn(c)).slice(0,4):'一个人')+'</button></div>',
  foot:'步数、天气和路上的小事都是模拟的'});
 krBind(v);const save=()=>KR.set('walk',S);
 v.on('walk',()=>{const first=!S.steps;S.steps+=krR(380,880);S.min+=krR(4,9);S.km=Math.round((S.km+0.3+Math.random()*.4)*10)/10;
  const pool=KR_LITTLE.filter(x=>c||!x.includes('{w}'));S.log.push({t:hm(new Date()),s:krPick(pool).replace('{w}',c?dn(c):'')});S.log=S.log.slice(-30);save();
  if(first)Eco.log('krwalk','去汉江边散步'+(c?'，叫上了'+dn(c):''));if(S.steps>=3000)Eco.once('krwalk',5,'汉江散步 3000 步');v.refresh()});
 v.on('call',()=>menu('叫上谁？',[{l:'一个人走',fn:()=>{S.with='solo';save();v.refresh()}}].concat(cs.map(x=>({l:dn(x),fn:()=>{S.with=x.id;save();v.refresh()}})))));
 v.on('reset',async()=>{if(await confirmBox('今天的散步重新开始？','重新出发')){S={date:today(),steps:0,min:0,km:0,log:[],with:S.with};save();v.refresh()}})}});

/* ---------- 8 今日运势 ---------- */
const KR_LUCK=[['大吉','대길','今天想做的事，大胆去做就好。','有人会主动来找你说话。','白','围巾',3],['中吉','중길','慢慢来，好事在下午。','把房间的灯换成暖色。','黑','发卡',7],
 ['小吉','작은 행운','今天适合给喜欢的人留一块蛋糕。','出门记得围巾，会有人夸你。','黑','发卡',7],['吉','길','普通的一天，也是很好的一天。','奖励自己一瓶香蕉牛奶。','灰','香蕉牛奶',2],
 ['末吉','말길','有点小迷糊，出门前检查钥匙。','晚上会变好的。','白','钥匙扣',9],['小吉','작은 행운','想说的话写下来，明天再说也不迟。','会收到一条很可爱的消息。','黑','笔记本',5],
 ['中吉','중길','适合整理桌面，也整理心情。','有一首歌会刚好戳到你。','灰','耳机',4],['大吉','대길','运气很好，记得抬头看看天。','今天的饭会特别好吃。','白','雨伞',8],
 ['吉','길','别急，水壶慢慢烧开才好喝。','早点睡，梦会很软。','黑','马克杯',6],['末吉','말길','有点累也没关系，休息就是任务。','给自己点一份热的。','灰','暖宝宝',1],
 ['中吉','중길','和朋友约一下，会很开心。','拍一张照片留作纪念。','黑','小卡',11],['小吉','작은 행운','今天说「谢谢」会被记很久。','口袋里会多出一枚硬币。','白','零钱包',0]];
app('krluck',{t:'今日运势',e:'오늘의 운세',icon:'stars',ri:'sparkle',render(v,P){let S=KR.get('luck',null);if(!S||S.date!==today())S={date:today(),pend:true,pick:null,read:null,hist:S?S.hist||[]:[]};
 const k=S.pick?KR_LUCK[S.pick.i]:null;const pats=['kck','','kgi'];
 const cards=S.pend?[0,1,2].map(i=>'<button class="kfc'+(i===1?' dk':'')+'" data-act="flip" data-k="'+i+'" style="transform:rotate('+[-7,0,7][i]+'deg) translateY('+[10,0,10][i]+'px)">'+(i===1?RI('bow',34):'<div class="'+pats[i]+'"></div>')+'</button>').join('')
  :'<button class="kfc" data-act="done" style="transform:rotate(-7deg) translateY(10px)"><div class="kck"></div></button><div class="kfc dk kflip"><div style="text-align:center"><div class="kit" style="font-size:15px">no.'+S.pick.no+'</div><div style="margin:8px 0">'+RI('bow',34)+'</div><div style="font-size:13px">'+k[0]+'</div></div></div><button class="kfc" data-act="done" style="transform:rotate(7deg) translateY(10px)"><div class="kgi"></div></button>';
 krShell(v,{kr:'오늘의 운세',cn:'今日运势',en:'Fortune',btns:krCb('hist','sparkle'),
  body:'<div class="kfcs">'+cards+'</div>'+(S.pend?'<div class="kmut" style="text-align:center;font-size:12px;margin-top:22px">'+(S.hist.some(h=>h.d===today())?'再抽一次 · 选一张翻开':'今天的免费一抽 · 选一张翻开')+'</div>':'')+
   (k?'<div class="kcard" style="margin-top:26px;padding:16px 18px"><div style="display:flex;justify-content:space-between"><b style="font-weight:500;font-size:15px">'+k[0]+' · '+k[1]+'</b><span class="ksc">'+krMD(Date.now())+'</span></div><div style="font-size:13.5px;line-height:1.8;margin-top:8px">'+k[2]+'<br>'+k[3]+'</div><div class="kdash" style="margin:12px 0 10px"></div>'+
    '<div style="display:flex;justify-content:space-between;font-size:12px"><span>幸运色 · '+k[4]+'</span><span>幸运物 · '+k[5]+'</span><span>幸运数字 · '+k[6]+'</span></div>'+
    (S.read?'<div class="kdash" style="margin:12px 0 10px"></div><div style="font-size:13px;line-height:1.8"><b style="font-weight:500">'+esc(S.read.who)+'</b>：'+esc(S.read.t)+'</div>':'')+'</div>':'')+
   '<div class="kbtns"><button class="kbtn" data-act="again">再抽一张 · ◎3</button><button class="kbtn ol" data-act="read">让TA帮我解读</button></div>',
  foot:'娱乐用 · 每天免费抽一次 · 签文是本地随机的'});
 krBind(v);const save=()=>KR.set('luck',S);
 v.on('flip',()=>{const i=Math.floor(Math.random()*KR_LUCK.length);S.pick={i,no:krR(1,78)};S.pend=false;S.read=null;S.hist.unshift({d:today(),i,no:S.pick.no});S.hist=S.hist.slice(0,30);save();Eco.log('krluck','抽到了'+KR_LUCK[i][0]);v.refresh()});
 v.on('done',()=>toast('今天已经抽过了 · 想再抽就点「再抽一张」'));
 v.on('again',()=>{if(S.pend)return toast('先翻开一张吧');if(!Eco.spend(3,'再抽一张运势'))return;S.pend=true;S.read=null;save();v.refresh()});
 v.on('read',()=>{if(!S.pick||S.pend)return toast(S.pick?'先翻开一张吧':'先翻一张牌');const cs=krCs();if(!cs.length)return toast('通讯录还是空的，先去微信里加个角色');if(!hasAPI())return toast('请先在 设置 → API 中连接');
  const go=async c=>{const t=await krAsk(c,'你在陪'+meName()+'看TA今天抽到的运势签：'+k[0]+'。签文：'+k[2]+k[3]+'幸运色'+k[4]+'，幸运物'+k[5]+'，幸运数字'+k[6]+'。','用你的语气帮TA解读一下这支签，2到3句，轻松一点',260);if(!t)return;S.read={who:dn(c),t:t.replace(/\n+/g,' ').slice(0,160)};save();v.refresh()};
  if(cs.length===1)go(cs[0]);else menu('让谁帮你解读？',cs.map(c=>({l:dn(c),fn:()=>go(c)})))});
 v.on('hist',()=>sheet({title:'抽过的签',ok:null,cancel:'关闭',html:S.hist.length?S.hist.map((h,i)=>'<div class="klog'+(i?' kdash':'')+'"><span class="kit" style="width:64px">'+h.d.slice(5).replace('-','.')+'</span><span>no.'+h.no+' · '+KR_LUCK[h.i][0]+' · '+KR_LUCK[h.i][2]+'</span></div>').join(''):'<div class="kempty">还没有抽过</div>'}))}});

/* ---------- 9 小卡收藏 ---------- */
const KR_TH=['围裙','灯塔','读书','电车','雪天','下班路上','生日','睡衣','便利店','汉江','练歌房','围巾','自拍','咖啡'];
const krRar=()=>{const r=Math.random();return r<.05?'SSR':r<.3?'SR':'R'};
const krPC=(x,big)=>'<div class="kpc'+(big?' big':'')+' r'+x.r+'"><div class="'+x.pat+' kpcin"><span>'+esc(x.mono)+'</span>'+(x.r==='SSR'?'<i class="kpcs">'+RI('sparkle',14)+'</i>':'')+'</div></div>';
app('krpc',{t:'小卡收藏',e:'포토카드',icon:'film',ri:'card',render(v,P){const S=KR.get('pc',{cards:[]});const f=P.f||'all';
 const A=S.cards.filter(x=>f==='all'||x.r===f||x.cid===f);const cnt=r=>S.cards.filter(x=>x.r===r).length;
 krShell(v,{kr:'포토카드',cn:'小卡收藏',en:'Photocards',btns:krCb('who','grid'),
  body:'<div class="kchips sc" style="margin-bottom:14px">'+[['all','全部 '+S.cards.length],['SSR','SSR '+cnt('SSR')],['SR','SR '+cnt('SR')],['R','R '+cnt('R')]].map(x=>krChip('f',x[1],f===x[0],' data-f="'+x[0]+'"')).join('')+(['all','SSR','SR','R'].includes(f)?'':krChip('f',esc((S.cards.find(x=>x.cid===f)||{}).name||'')+' ×',true,' data-f="all"'))+'</div>'+
   '<div class="kpcg">'+A.slice(0,60).map(x=>'<button data-act="see" data-id="'+x.id+'">'+krPC(x)+'<div class="kpct"><span class="ell">'+esc(x.name)+' · '+esc(x.theme)+'</span><em class="kit">'+x.r+'</em></div>'+(x.nw?'<i class="knew">NEW</i>':'')+'</button>').join('')+
   '<button data-act="open"><div class="kpc kpcq"><span>?</span></div><div class="kpct"><span>未收集</span><em class="kit">—</em></div></button></div>'+
   '<div class="kbtns"><button class="kbtn" data-act="open">'+RI('box',18)+'拆一包 · 3 张 · ◎10</button></div>',
  foot:'卡面由页面绘制 · 不是真实周边'});
 krBind(v);const save=()=>KR.set('pc',S);
 v.on('f',(el,d)=>{P.f=d.f;v.refresh()});
 v.on('who',()=>{const ids=[...new Set(S.cards.map(x=>x.cid))];if(!ids.length)return toast('还没有小卡，先拆一包');menu('按人看',[{l:'全部',fn:()=>{P.f='all';v.refresh()}}].concat(ids.map(id=>{const x=S.cards.find(z=>z.cid===id);return {l:x.name+' · '+S.cards.filter(z=>z.cid===id).length+' 张',fn:()=>{P.f=id;v.refresh()}}})))});
 v.on('open',()=>{if(!Eco.spend(10,'拆一包小卡'))return;const cs=krCs();const pool=cs.length?cs.map(c=>({id:c.id,name:dn(c),mono:krMono(c)})):[{id:'me',name:meName(),mono:krMe()}];
  S.cards.forEach(x=>x.nw=0);const got=[0,1,2].map(()=>{const c=krPick(pool);return {id:uid(),cid:c.id,name:String(c.name).slice(0,6),mono:c.mono,theme:krPick(KR_TH),pat:krPick(['kgi','kck','kdt','kst']),r:krRar(),ts:Date.now(),nw:1}});
  S.cards=got.concat(S.cards).slice(0,300);save();Eco.log('krpc','拆了一包小卡'+(got.some(x=>x.r==='SSR')?'，出了 SSR！':''));v.refresh();
  sheet({title:'拆开了 · 3 张',ok:null,cancel:'收好',html:'<div class="kpcg" style="padding:8px 0 14px">'+got.map(x=>'<div>'+krPC(x)+'<div class="kpct"><span class="ell">'+esc(x.name)+' · '+esc(x.theme)+'</span><em class="kit">'+x.r+'</em></div></div>').join('')+'</div>'})});
 v.on('see',(el,d)=>{const x=S.cards.find(z=>z.id===d.id);if(!x)return;if(x.nw){x.nw=0;save()}sheet({title:x.name+' · '+x.theme,ok:null,cancel:'关闭',html:'<div style="display:flex;justify-content:center;padding:10px 0 6px">'+krPC(x,1)+'</div><div style="text-align:center;font-size:13px;line-height:1.9;padding-bottom:10px"><b class="kit" style="font-size:18px">'+x.r+'</b><br>'+esc(x.name)+' · '+esc(x.theme)+'<br><span class="kmut">'+krMD(x.ts)+' 拆到 · 页面绘制</span></div>'})})}});

/* ---------- 10 告白信箱 ---------- */
app('krpost',{t:'告白信箱',e:'우체통',icon:'penpal',ri:'letter',render(v,P){const S=KR.get('post',{ls:[]});const cs=krCs();const f=P.f||'all';const unread=S.ls.filter(x=>x.re&&!x.re.read).length;
 const L=S.ls.filter(x=>f==='all'||(x.re&&!x.re.read));const nm=id=>{const c=cs.find(z=>z.id===id);return c?dn(c):'已删除的人'};
 krShell(v,{kr:'우체통',cn:'告白信箱',en:'Mailbox',btns:krCb('write','plus',1),
  body:'<div class="kbox"><div><i></i><span class="kit">post</span></div><b></b></div>'+
   (L.length?L.map((x,i)=>'<div class="kcard klet"'+(i===0?' style="transform:rotate(-1deg)"':'')+'><div class="krow" style="justify-content:space-between"><span class="krow" style="gap:6px;font-size:13px">'+RI('letter',16)+(x.anon?'匿名':'我')+' · 寄给 '+esc(nm(x.to))+'</span><span class="ksc">'+krMD(x.ts)+'</span></div><div class="klt">'+esc(x.t)+'</div>'+
    (!x.re?'<div style="text-align:right;margin-top:8px"><button class="kchip on" data-act="fetch" data-id="'+x.id+'">收信</button></div>':'')+(i===0?'<i class="ktape" style="right:20px;top:-8px;transform:rotate(4deg)"></i>':'')+'</div>'+
    (x.re?(x.re.read?'<div class="kcard klet re"><div class="krow" style="justify-content:space-between"><span class="krow" style="gap:6px;font-size:13px">'+RI('letter',16)+esc(nm(x.to))+' · 回信</span><span class="ksc">'+krMD(x.re.ts)+'</span></div><div class="klt">'+esc(x.re.t).replace(/\n/g,'<br>')+'</div></div>'
     :'<div class="kcard klet re un" data-act="openre" data-id="'+x.id+'"><div class="krow" style="justify-content:space-between"><span class="krow" style="gap:6px;font-size:13px">'+RI('letter',16)+'未拆 · 来自 '+esc(nm(x.to))+'</span><span class="ksc">'+krMD(x.re.ts)+'</span></div><div class="klt kmut">点一下拆开</div></div>'):'')).join('')
    :'<div class="kempty">'+(f==='all'?'信箱还是空的。<br>写一封吧，可以匿名。':'没有未拆的回信')+'</div>')+
   '<div class="kbtns"><button class="kbtn" data-act="write">写一封 · 可匿名</button><button class="kbtn ol" data-act="tog">'+(f==='all'?'未拆 '+unread:'看全部 '+S.ls.length)+'</button></div>',
  foot:'回信需要点「收信」才会生成'});
 krBind(v);const save=()=>KR.set('post',S);
 v.on('tog',()=>{P.f=f==='all'?'un':'all';v.refresh()});
 v.on('write',()=>{if(!cs.length)return toast('通讯录还是空的，先去微信里加个角色');formSheet({title:'写一封告白信',ok:'投进信箱',fields:[{k:'to',l:'寄给',t:'select',o:cs.map(c=>[c.id,dn(c)])},{k:'anon',l:'匿名寄出',t:'toggle'},{k:'t',l:'信的内容',t:'textarea',rows:5,req:1,ph:'其实……'}],data:{to:cs[0].id,anon:true},
  onSave:x=>{S.ls.unshift({id:uid(),to:x.to,anon:!!x.anon,t:x.t.slice(0,600),ts:Date.now(),re:null});S.ls=S.ls.slice(0,80);save();Eco.log('krpost','往告白信箱投了一封信');toast('投进去了 · 想看回信就点「收信」');v.refresh()}})});
 v.on('fetch',async(el,d)=>{const x=S.ls.find(z=>z.id===d.id);if(!x)return;const c=cs.find(z=>z.id===x.to);if(!c)return toast('这个人已经不在通讯录里了');
  const t=await krAsk(c,x.anon?'你在告白信箱里收到一封匿名的告白信，不知道是谁写的（可以猜，但不能确定）：\n「'+x.t+'」':'你收到了'+meName()+'写给你的一封告白信：\n「'+x.t+'」','写一封简短的回信，2到4行，像真人写信，符合你的人设和你们的关系。只输出回信正文',400,x.anon);
  if(!t)return;const S2=KR.get('post',S);const y=S2.ls.find(z=>z.id===x.id);if(!y)return;y.re={t:t.slice(0,600),ts:Date.now(),read:false};KR.set('post',S2);Object.assign(S,S2);toast('收到一封回信 · 点一下拆开');v.refresh()});
 v.on('openre',(el,d)=>{const x=S.ls.find(z=>z.id===d.id);if(!x||!x.re)return;x.re.read=true;save();v.refresh()})}});

/* ---------- 11 汗蒸房 ---------- */
const KR_ROOM=[['黄土房','58°','出汗 · 放松'],['冰房','-2°','降温 · 清醒'],['盐房','45°','睡个午觉'],['休息区','24°','吃鸡蛋和甜米露']];
const KR_JJ=['把毛巾叠成了羊角头','在冰房门口犹豫','抱着甜米露发呆','在盐房快睡着了','剥鸡蛋剥得很认真','躺在竹席上看天花板','在找最舒服的位置'];
app('krjjim',{t:'汗蒸房',e:'찜질방',icon:'sento',ri:'steam',render(v,P){let S=KR.get('jjim',null);if(!S||S.date!==today())S={date:today(),room:0,left:900,end:0,eggs:0,lines:{}};
 const rem=()=>S.end?Math.max(0,(S.end-Date.now())/1000):S.left;const run=!!S.end;const R=KR_ROOM[S.room];const cs=krCs().slice(0,3);const mmss=s=>p2(Math.floor(Math.ceil(s)/60))+':'+p2(Math.ceil(s)%60);
 krShell(v,{kr:'찜질방',cn:'汗蒸房',en:'Jjimjilbang',btns:krCb('rst','steam'),
  body:'<div class="kcard dk" style="padding:20px;text-align:center;border-radius:24px"><div class="kit" style="font-size:13px;opacity:.7">'+(run?'now relaxing':rem()<900?'paused':'ready')+'</div><div class="kjt">'+mmss(rem())+'</div><div style="font-size:12px;opacity:.6">'+R[0]+' · '+R[1]+'C · 模拟</div>'+
   '<div class="kjb"><i style="width:'+((900-rem())/9).toFixed(1)+'%"></i></div><div class="kbtns" style="margin-top:16px"><button class="kbtn inv" data-act="tog">'+(run?'暂停':'开始放松')+'</button><button class="kbtn inv ol" data-act="rst">重来</button></div></div>'+
   '<div class="khd" style="margin:16px 0 8px"><span class="kkr">rooms</span><span class="kkr">今天吃了 '+S.eggs+' 份烤鸡蛋</span></div>'+
   '<div class="kroom">'+KR_ROOM.map((x,i)=>'<button class="kcard'+(i===S.room?' on':'')+'" data-act="room" data-i="'+i+'"><div style="display:flex;justify-content:space-between"><span>'+x[0]+'</span><em class="kit kmut">'+x[1]+'</em></div><div class="kmut" style="font-size:11px;margin-top:4px">'+x[2]+'</div></button>').join('')+'</div>'+
   (cs.length?cs.map((c,i)=>'<div class="kcard krow kjc" data-act="talk" data-id="'+esc(c.id)+'"><span class="kav">'+esc(krMono(c))+'</span><div style="flex:1;min-width:0;font-size:13px;line-height:1.5">'+(S.lines[c.id]?'<b style="font-weight:500">'+esc(dn(c))+'</b>：'+esc(S.lines[c.id]):esc(dn(c))+' '+KR_JJ[hash(c.id+today())%KR_JJ.length])+'<div class="kmut" style="font-size:11px">点一下 · 让TA说话</div></div>'+RI('chev',14)+'</div>').join(''):'<div class="kempty" style="margin-top:12px;padding:14px">一个人来汗蒸也很好 · 通讯录里有人的话，这里能叫TA说话</div>')+
   '<div class="kbtns"><button class="kbtn" data-act="egg">烤鸡蛋 + 甜米露 · ◎6</button></div>',
  foot:'计时在页面里进行 · 离开页面也会接着算'});
 krBind(v);const save=()=>KR.set('jjim',S);
 v.every(()=>{const r=rem();const t=$('.kjt',v.body);if(t)t.textContent=mmss(r);const b=$('.kjb i',v.body);if(b)b.style.width=((900-r)/9).toFixed(1)+'%';
  if(S.end&&r<=0){S.end=0;S.left=900;save();Eco.once('krjjim',5,'汗蒸房放松了 15 分钟');Eco.log('krjjim','在汗蒸房放松了 15 分钟');toast('15 分钟到啦 · 出来喝口甜米露');v.refresh()}},1000);
 v.on('tog',()=>{if(S.end){S.left=rem();S.end=0}else{if(S.left<=0)S.left=900;S.end=Date.now()+S.left*1000}save();v.refresh()});
 v.on('rst',()=>{S.end=0;S.left=900;save();v.refresh()});
 v.on('room',(el,d)=>{S.room=+d.i;save();v.refresh()});
 v.on('egg',()=>{if(!Eco.spend(6,'烤鸡蛋 + 甜米露'))return;S.eggs++;save();toast('热乎乎的 · 今天吃了 '+S.eggs+' 份');v.refresh()});
 v.on('talk',async(el,d)=>{const c=krCs().find(z=>z.id===d.id);const t=await krAsk(c,'你和'+meName()+'在韩国的찜질방（汗蒸房），穿着同款汗蒸服，现在在'+R[0]+'（'+R[1]+'）。'+(S.eggs?'刚吃了烤鸡蛋、喝了甜米露。':''),'随口对'+meName()+'说一句话，就一句，不超过30个字',120);
  if(!t)return;const S2=KR.get('jjim',S);S2.lines=S2.lines||{};S2.lines[c.id]=krLine(t,60);KR.set('jjim',S2);Object.assign(S,S2);v.refresh()})}});

/* ---------- 12 泡泡 ---------- */
app('krbubble',{t:'泡泡',e:'버블',icon:'msg',ri:'bubble',render(v,P){const S=KR.get('bubble',{cur:'',m:{},likes:{},seen:{}});const cs=krCs();const c=cs.find(x=>x.id===S.cur)||cs[0]||null;
 if(!c){krShell(v,{kr:'버블',cn:'泡泡',en:'Bubble',body:krNoCs});krBind(v);return}
 const M=S.m[c.id]||[];const lastTa=M.filter(x=>!x.me).slice(-1)[0];const un=id=>(S.m[id]||[]).some(x=>!x.me&&x.ts>(S.seen[id]||0));
 if(un(c.id)){S.seen[c.id]=Date.now();KR.set('bubble',S)}
 krShell(v,{kr:'버블',cn:'泡泡',en:'Bubble',btns:krCb('more','more'),
  body:'<div class="kavs">'+cs.slice(0,12).map(x=>'<button data-act="pick" data-id="'+esc(x.id)+'"><span class="kav big'+(x.id===c.id?' dk':'')+'">'+esc(krMono(x))+(un(x.id)?'<i></i>':'')+'</span><em class="ell">'+esc(String(dn(x)).slice(0,4))+'</em></button>').join('')+'</div>'+
   '<div class="kcard" style="padding:14px 16px;border-radius:20px"><div class="krow" style="gap:8px"><b style="font-weight:500;font-size:14px" class="ell">'+esc(dn(c))+'</b><span class="ksc">private letter'+(lastTa?' · '+hm(lastTa.ts):'')+'</span></div>'+
   '<div class="kbub">'+(M.length?M.slice(-14).map(x=>'<span class="'+(x.me?'me':'')+'">'+esc(x.t)+'</span>').join(''):'<div class="kmut" style="font-size:12.5px">还没有泡泡</div>')+'</div>'+
   '<div class="kdash" style="margin:12px 0 10px"></div><div style="display:flex;justify-content:space-between;align-items:center;font-size:12px"><button class="krow kmut" data-act="like" style="gap:4px">'+RI('heart',14)+' '+(S.likes[c.id]||0)+'</button><span>回一句 · 字数 ≤ 40</span></div>'+
   '<div class="kreply"><input class="kin" maxlength="40" placeholder="回 '+esc(String(dn(c)).slice(0,6))+' 一句…"><button data-act="send">'+RI('send',16)+'</button></div></div>'+
   '<div class="kcard krow" style="margin-top:10px;padding:12px 16px;border-style:dashed"><span style="flex:1;font-size:13px;color:#999" class="ell">'+(lastTa?'想看 '+esc(dn(c))+' 的新泡泡？':esc(dn(c))+' 还没有发泡泡')+'</span><button class="kchip on" data-act="get" style="margin:0">点一下收一条</button></div>',
  foot:'TA 不会自己发 · 点「收一条」才会生成'});
 krBind(v);const save=()=>KR.set('bubble',S);
 v.on('pick',(el,d)=>{S.cur=d.id;save();v.refresh()});
 v.on('like',()=>{S.likes[c.id]=(S.likes[c.id]||0)+1;save();v.refresh()});
 v.on('more',()=>menu('泡泡',[{l:'清空和 '+dn(c)+' 的泡泡',danger:true,fn:async()=>{if(await confirmBox('清空后无法恢复。确定吗？','清空',true)){delete S.m[c.id];save();v.refresh()}}}]));
 v.on('send',()=>{const i=$('.kin',v.body);const t=(i&&i.value||'').trim().slice(0,40);if(!t)return toast('先写一句');(S.m[c.id]=S.m[c.id]||[]).push({id:uid(),t,ts:Date.now(),me:1});S.m[c.id]=S.m[c.id].slice(-200);save();v.refresh()});
 const inp=$('.kin',v.body);if(inp)inp.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();v.acts.send()}};
 v.on('get',async()=>{const hist=M.slice(-8).map(x=>(x.me?meName():c.name)+'：'+x.t).join('\n');
  const t=await krAsk(c,'你在用一个叫 Bubble 的私信软件给'+meName()+'发泡泡消息（像偶像给粉丝发的私信，但你们本来就认识）。'+(hist?'最近的泡泡：\n'+hist:'这是你发的第一条泡泡。'),'发一条泡泡消息，一两句，口语，有生活感，总共不超过40个字。两句的话分两行',160);
  if(!t)return;const S2=KR.get('bubble',S);const arr=S2.m[c.id]=S2.m[c.id]||[];String(t).split('\n').map(s=>s.trim().replace(/^[^：:]{1,8}[：:]\s*/,'')).filter(Boolean).slice(0,2).forEach(s=>arr.push({id:uid(),t:s.slice(0,60),ts:Date.now()}));S2.m[c.id]=arr.slice(-200);S2.seen[c.id]=Date.now();KR.set('bubble',S2);Object.assign(S,S2);v.refresh()})}});
/* ================= boot ================= */
function boot(){
 if(/[?&]sim\b/.test(location.search))document.body.classList.add('sim');
 applySettings();
 document.addEventListener('gesturestart',e=>e.preventDefault());
 document.addEventListener('dblclick',e=>e.preventDefault(),{passive:false});
 history.replaceState({tk:0},'');
 Home.init();
 if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});
 window.TK={VER,push,APPS,DB,Home,Eco,PP,VM,jqAround,moonInfo,stack};
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();
