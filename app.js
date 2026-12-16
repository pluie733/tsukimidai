(function(){'use strict';
const VER='1.0.0';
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
function hydrate(root){$$('[data-blob]',root).forEach(el=>{const id=el.getAttribute('data-blob');if(!id)return;const set=u=>{if(el.tagName==='IMG')el.src=u;else if(el.tagName==='AUDIO')el.src=u;else el.style.backgroundImage='url('+u+')'};if(urlCache[id])return set(urlCache[id]);Blob$.get(id).then(b=>{if(b){urlCache[id]=URL.createObjectURL(b);set(urlCache[id])}})})}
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

/* ================= desktop ================= */
const PERIOD=h=>h<5?'安静的深夜':h<8?'微亮的清晨':h<11?'慢慢的上午':h<13?'明亮的正午':h<17?'安静的午后':h<19?'温柔的傍晚':'暖暖的夜晚';
const GREET=h=>h<5?'早点睡吧。':h<11?'早上好，慢慢来。':h<17?'今天也辛苦了。':h<20?'傍晚了，歇一歇。':'今天也辛苦了。';
const SEAS_FOOT=['出门走走吧。','记得多喝水。','适合读书的天气。','猫冬的时间。'];
const cnDate=d=>cnNum(d.getMonth()+1)+'月'+cnNum(d.getDate())+'日';
const DE={dreams:'DREAMS',kissa:'KISSA',train:'TRAIN',lost:'LOST',snack:'SNACK',voice:'VOICE'};
const apHTML=id=>{const a=APPS[id];return '<button class="ap" data-open="'+id+'"><div class="ic">'+ico(a.icon)+'</div><span>'+a.t+'</span><em>'+(DE[id]||a.e)+'</em></button>'};
const Home={
 page:0,
 seasonIdx(){return seasonOf(jqAround().cur.i)},
 render(){const now=new Date();const J=jqAround();const si=seasonOf(J.cur.i);const vol='VOL. '+p2(now.getMonth()+1)+' — '+SEAS_EN[si]+' ISSUE';
  const showJ=setting('showJieqi',true);const w=Weather.view();const city=Weather.city();
  const mast=n=>'<div class="a mast">'+capRow(vol,'P.'+n+' / 3')+'</div>';
  const foot=(txt,n)=>'<div class="a hr t" style="left:26px;right:26px;top:636px"></div><div class="a foot" style="left:26px;top:646px">'+txt+'</div><div class="a pdots" style="right:26px;top:648px">'+[1,2,3].map(i=>'<i class="'+(i===n?'on':'')+'"></i>').join('')+'</div>';
  // ---- page 1
  const ev=list('cal').filter(e=>e.date===today()).sort((a,b)=>(a.time||'99').localeCompare(b.time||'99'));
  const notes=DB.get('notes',[]);const ni=clamp(DB.get('noteIdx',0),0,2);const nt=notes[ni]||{};
  let wxHTML;
  if(w){wxHTML='<div class="cap" style="margin-top:8px">'+esc((city?city.name:'今日')+' · '+w.en)+'</div><div style="display:flex;align-items:center;gap:8px;margin-top:12px">'+ico(w.icon).replace('<svg','<svg width="22" height="22"')+'<span class="num" style="font-size:28px">'+w.temp+'°</span><span style="font-size:11px;letter-spacing:2px;color:#666">'+w.desc+'</span></div><div style="font-size:10px;color:#888;letter-spacing:1.5px;margin-top:10px">最高 '+w.hi+'° / 最低 '+w.lo+'°</div>'}
  else wxHTML='<div class="cap" style="margin-top:8px">'+(city?esc(city.name)+' · …':'WEATHER')+'</div><div style="display:flex;align-items:center;gap:8px;margin-top:12px">'+ico('sky').replace('<svg','<svg width="22" height="22"')+'<span class="num" style="font-size:28px;color:#bbb">—°</span></div><div style="font-size:10px;color:#888;letter-spacing:1.5px;margin-top:10px">'+(city?'正在获取天气…':'点这里设置城市')+'</div>';
  const p1=mast(1)+
   (showJ?'<div class="a big wtap" data-w="season" style="left:18px;top:38px">'+SEAS[si]+'</div>':'<div class="a wtap" data-w="cal" style="left:26px;top:52px"><div class="num" style="font-size:120px;line-height:.85">'+now.getDate()+'</div><div class="cap" style="margin-top:10px">'+MONTH_EN[now.getMonth()]+'</div></div>')+
   '<div class="a vt hp" style="left:182px;top:46px;font-size:16px;height:180px;letter-spacing:6px">'+PERIOD(now.getHours())+'</div>'+
   '<div class="a vt" style="left:212px;top:48px;font-size:10px;color:#888;letter-spacing:4px;height:180px;font-family:var(--dsp)">'+cnDate(now)+'　周'+WD[now.getDay()]+'</div>'+
   '<div class="a wtap" data-w="wx" style="left:244px;top:46px;width:124px"><div class="clock hm">'+hm(now)+'</div>'+wxHTML+'</div>'+
   '<div class="a hr t" style="left:26px;right:26px;top:208px"></div>'+
   '<div class="a wtap" data-w="cal" style="left:26px;top:222px;width:160px;height:140px"><div class="cap">01 / TODAY</div><div class="ttl" style="margin-top:8px">今日安排</div><div style="margin-top:6px;color:#333">'+
    (ev.length?ev.slice(0,4).map(e=>'<div class="row'+(e.done?' done':'')+'"><span>'+esc(e.title)+'</span><span class="num">'+esc(e.time||'全天')+'</span></div>').join('')+(ev.length>4?'<div class="sub">还有 '+(ev.length-4)+' 项…</div>':''):'<div class="sub" style="margin-top:4px;line-height:2">今天还没有安排。<br><u>去日历添加 →</u></div>')+'</div></div>'+
   '<div class="a" style="left:202px;top:222px;width:1px;height:132px;background:var(--line)"></div>'+
   '<div class="a" style="left:218px;top:222px;width:146px;height:140px"><div class="cap">02 / NOTE</div><div class="wtap" data-w="note">'+
    (nt.q||nt.t?'<div style="font-family:var(--num);font-style:italic;font-size:22px;line-height:1.1;margin-top:8px;max-height:50px;overflow:hidden">'+esc(nt.q||'')+'</div><div style="font-size:11px;color:#777;letter-spacing:2px;margin-top:8px;line-height:1.7;max-height:38px;overflow:hidden;white-space:pre-line">'+esc(nt.t||'')+'</div>':'<div style="font-family:var(--num);font-style:italic;font-size:22px;line-height:1.1;margin-top:8px;color:#bbb">“write<br>something.”</div><div style="font-size:11px;color:#aaa;letter-spacing:2px;margin-top:8px;line-height:1.7">写一句给今天的话。</div>')+
    '</div><div style="display:flex;gap:4px;margin-top:10px">'+[0,1,2].map(i=>'<i class="wtap" data-w="ni" data-i="'+i+'" style="width:22px;height:4px;padding:6px 0;background-clip:content-box;background-color:'+(i===ni?'#1d1d1d':'#d9d9d6')+'"></i>').join('')+'</div></div>'+
   '<div class="a hr t" style="left:26px;right:26px;top:370px"></div>'+
   '<div class="a caprow" style="left:26px;right:26px;top:384px"><span class="cap">03 / STUDIO</span><span class="cap">珍藏</span></div>'+
   '<div class="a grid8" style="left:26px;right:26px;top:408px">'+['penpal','kissa','dreams','film','books','walk','haiku','settings'].map(apHTML).join('')+'</div>'+foot(GREET(now.getHours()),1);
  // ---- page 2
  const mi=moonInfo();const tr=trainNext();
  const jqHTML=showJ?'<div class="a wtap" data-w="season" style="left:26px;top:46px;width:172px"><div class="cap">04 / 二十四节气</div><div class="dsp" style="font-size:72px;line-height:1;margin-top:8px;letter-spacing:4px;white-space:nowrap">'+J.cur.name+'</div><div class="cap" style="color:#555;font-size:10px;margin-top:12px;letter-spacing:2.5px">'+JQPY[J.cur.i]+' · '+jqMD(J.cur)+' — '+(()=>{const e=new Date(J.next.ms+8*3600e3-864e5);return (e.getUTCMonth()+1)+'.'+e.getUTCDate()})()+'</div><div style="font-size:10.5px;color:#777;letter-spacing:1.5px;margin-top:8px;line-height:1.8">'+JQD[J.cur.i]+'<br>下一个 '+J.next.name+' · '+jqMD(J.next)+'</div></div>'
   :'<div class="a wtap" data-w="cal" style="left:26px;top:46px;width:172px"><div class="cap">04 / DATE</div><div class="dsp" style="font-size:56px;line-height:1;margin-top:10px">'+cnNum(now.getMonth()+1)+'月</div><div style="font-size:11px;color:#777;letter-spacing:2px;margin-top:12px">'+cnDate(now)+' · 周'+WD[now.getDay()]+'</div></div>';
  const p2_=mast(2)+jqHTML+
   '<div class="a" style="left:203px;top:46px;width:1px;height:160px;background:var(--line)"></div>'+
   '<div class="a wtap" data-w="moon" style="left:218px;top:46px;width:150px"><div class="cap">05 / MOON</div><div style="display:flex;align-items:center;gap:16px;margin-top:14px">'+moonSVG(mi.age,52,1.4)+'<div><div class="num" style="font-size:30px;line-height:1">'+mi.age.toFixed(1)+'</div><div style="font-size:10px;color:#888;letter-spacing:2px;margin-top:4px">月龄</div></div></div><div style="font-size:14px;letter-spacing:3px;margin-top:16px;white-space:nowrap">'+mi.name+' · '+mi.alias+'</div><div style="font-size:10.5px;color:#888;letter-spacing:1.5px;margin-top:8px">'+mi.nextTxt+'</div></div>'+
   '<div class="a hr t" style="left:26px;right:26px;top:218px"></div>'+
   '<div class="a wtap" data-w="train" style="left:26px;right:26px;top:234px;height:84px">'+capRow('06 / TIMETABLE',tr.st?esc(tr.st.name)+' · '+esc(tr.dirName):'我的车站')+
    (tr.st&&tr.list.length?'<div style="display:flex;margin-top:10px"><div style="width:161px"><div class="num" style="font-size:52px;line-height:.95">'+tr.list[0].t+'</div><div style="font-size:10.5px;color:#888;letter-spacing:1.5px;margin-top:8px;white-space:nowrap">下一班 · '+esc(tr.list[0].k||'普通')+' · <span class="trc">'+trainLeft(tr.list[0],1)+'</span></div></div><div style="width:1px;background:var(--line);margin-right:24px"></div><div style="flex:1;font-size:13px;line-height:24px">'+tr.list.slice(1,3).map(x=>'<div style="display:flex;justify-content:space-between"><span class="num" style="color:#666">'+x.t+'</span><span style="font-weight:500">'+esc(x.k||'普通')+'</span></div>').join('')+'</div></div>'
     :'<div style="margin-top:14px;display:flex;align-items:baseline;gap:14px"><span class="num" style="font-size:52px;line-height:.95;color:#ccc">--:--</span><span class="sub">'+(tr.st?'今天没有更多车次了':'添加我常坐的车站 →')+'</span></div>')+'</div>'+
   '<div class="a hr t" style="left:26px;right:26px;top:326px"></div>'+
   '<div class="a caprow" style="left:26px;right:26px;top:342px"><span class="cap">07 / SEASONS</span><span class="cap">应季的</span></div>'+
   '<div class="a grid8" style="left:26px;right:26px;top:364px">'+['moon','kigo','train','sento','menu','records','cinema','voice'].map(apHTML).join('')+'</div>'+
   '<div class="a wtap" data-w="kigo" style="left:26px;right:26px;top:600px;text-align:center;font-size:10.5px;letter-spacing:3px;color:#999">'+kigoFooter(si)+'</div>'+foot(SEAS_FOOT[si],2);
  // ---- page 3
  const bk=bookOfMonth();const pp=penpalStats();const memo=DB.get('memo',[]);
  const bookHTML=bk?'<div style="display:flex;gap:14px;margin-top:14px"><div style="width:62px;height:88px;border:1.2px solid var(--ink);display:flex;justify-content:center;align-items:center;flex:none"><span class="vt dsu" style="font-size:15px;letter-spacing:5px;max-height:76px;overflow:hidden">'+esc(bk.title.slice(0,4))+'</span></div><div style="flex:1;min-width:0;padding-top:4px"><div class="dsu ell" style="font-size:17px;letter-spacing:2px">'+esc(bk.title)+'</div><div class="ell" style="font-size:10.5px;color:#888;letter-spacing:2px;margin-top:6px">'+esc(bk.author||'')+'</div><div class="prog" style="margin-top:18px"><i style="width:'+bookPct(bk)+'%"></i></div><div style="display:flex;justify-content:space-between;margin-top:8px;font-family:var(--num);font-size:12px;color:#888"><span>p.'+(bk.cur||0)+'</span><span>'+bookPct(bk)+'%</span></div></div></div>'
   :'<div style="display:flex;gap:14px;margin-top:14px"><div style="width:62px;height:88px;border:1px dashed #bbb;display:flex;align-items:center;justify-content:center;flex:none">'+ico('plus')+'</div><div style="padding-top:6px;font-size:11px;color:#888;letter-spacing:1.5px;line-height:1.9">选一本<br>这个月读的书</div></div>';
  const p3=mast(3)+
   '<div class="a wtap" data-w="book" style="left:26px;top:46px;width:180px"><div class="cap">08 / 本月一书</div>'+bookHTML+'</div>'+
   '<div class="a" style="left:218px;top:46px;width:1px;height:120px;background:var(--line)"></div>'+
   '<div class="a wtap" data-w="penpal" style="left:233px;top:46px;width:130px"><div class="cap">09 / PENPAL</div><div class="num" style="font-size:52px;line-height:1;margin-top:14px">'+pp.received+'</div><div style="font-size:12px;letter-spacing:3px;margin-top:10px">收到的信</div><div style="font-size:10.5px;color:#999;letter-spacing:2px;margin-top:6px">'+(pp.pals?'待回信 · '+pp.pending+'封':'还没有笔友')+'</div></div>'+
   '<div class="a hr t" style="left:26px;right:26px;top:176px"></div>'+
   '<div class="a caprow" style="left:26px;right:26px;top:192px"><span class="cap">10 / GRID MEMO</span><span class="cap">方格</span></div>'+
   '<div class="a memo" id="memo" style="left:26px;right:26px;top:212px;height:108px">'+memo.map((m,i)=>'<div class="mi'+(m.done?' done':'')+'" data-i="'+i+'"><b class="mb">•</b><input type="text" value="'+esc(m.t)+'" enterkeyhint="next"></div>').join('')+'<div class="mi" data-i="new"><b style="color:#ccc">+</b><input type="text" placeholder="写点什么…" enterkeyhint="done"></div></div>'+
   '<div class="a hr t" style="left:26px;right:26px;top:326px"></div>'+
   '<div class="a caprow" style="left:26px;right:26px;top:342px"><span class="cap">11 / LIBRARY</span><span class="cap">有点特别的</span></div>'+
   '<div class="a grid8" style="left:26px;right:26px;top:364px">'+['garden','lost','snack','stars','plants','reading','sky','calc'].map(apHTML).join('')+'</div>'+
   '<div class="a" style="left:26px;right:26px;top:600px;text-align:center;font-family:var(--num);font-style:italic;font-size:14px;letter-spacing:3px;color:#999">— end of issue —</div>'+foot('明天见。',3);
  const pg=$$('.dpage .dc');pg[0].innerHTML=p1;pg[1].innerHTML=p2_;pg[2].innerHTML=p3;this.bindMemo();this.fit()},
 fit(){const box=$('#dpages');const W=box.clientWidth,H=box.clientHeight-(parseFloat(getComputedStyle(box).paddingTop)||0);const s=Math.min(1.12,W/390,(H-4)/664);$$('.dc').forEach(d=>{d.style.transform='scale('+s+')';d.style.top=Math.max(0,(H-664*s)*.5)+'px'})},
 tick(){const now=new Date();$$('.hm').forEach(e=>{const t=hm(now);if(e.textContent!==t)e.textContent=t});$$('.trc').forEach(e=>{const tr=trainNext();if(tr.list[0])e.textContent=trainLeft(tr.list[0],1)});if(now.getSeconds()===0&&!stack.length&&!document.activeElement.closest?.('#memo'))this.render()},
 bindMemo(){const box=$('#memo');if(!box)return;const save=()=>{const arr=$$('.mi',box).filter(x=>x.dataset.i!=='new').map(x=>({t:$('input',x).value,done:x.classList.contains('done')})).filter(x=>x.t.trim());DB.set('memo',arr)};
  box.oninput=e=>{const row=e.target.closest('.mi');if(row&&row.dataset.i!=='new')save()};
  box.onclick=e=>{const b=e.target.closest('.mb');if(b){b.parentNode.classList.toggle('done');save()}};
  box.addEventListener('keydown',e=>{const row=e.target.closest('.mi');if(!row)return;
   if(e.key==='Enter'){e.preventDefault();const inp=e.target;if(row.dataset.i==='new'){const tv=inp.value.trim();inp.value='';if(tv){const arr=DB.get('memo',[]);arr.push({t:tv,done:false});DB.set('memo',arr);this.render();setTimeout(()=>{const n=$('#memo .mi[data-i="new"] input');n&&n.focus()},30)}else inp.blur()}else{save();const n=$('#memo .mi[data-i="new"] input');n&&n.focus()}}
   if(e.key==='Backspace'&&row.dataset.i!=='new'&&e.target.value===''){e.preventDefault();row.remove();save();const n=$('#memo .mi[data-i="new"] input');n&&n.focus()}});
  box.addEventListener('focusout',e=>{const row=e.target.closest('.mi');if(row&&row.dataset.i==='new'&&e.target.value.trim()){const arr=DB.get('memo',[]);arr.push({t:e.target.value.trim(),done:false});DB.set('memo',arr);setTimeout(()=>this.render(),50)}else if(row&&row.dataset.i!=='new'&&!e.target.value.trim()){save();setTimeout(()=>this.render(),50)}})},
 noteSheet(){const notes=DB.get('notes',[]);const ni=clamp(DB.get('noteIdx',0),0,2);formSheet({title:'便签 '+(ni+1)+' / 3',fields:[{k:'q',l:'一句引语（显示为大字斜体）',t:'text',ph:'slow down, it’s winter.'},{k:'t',l:'想对自己说的话',t:'textarea',rows:3,ph:'慢慢来就好。\n记得穿暖和。'}],data:notes[ni]||{},onSave:v=>{notes[ni]=v;DB.set('notes',notes);this.render()},onDelete:(notes[ni]&&(notes[ni].q||notes[ni].t))?()=>{notes[ni]={};DB.set('notes',notes);this.render()}:null})},
 init(){const home=$('#home');
  home.addEventListener('click',e=>{const o=e.target.closest('[data-open]');if(o){push(o.dataset.open);return}
   const w=e.target.closest('[data-w]');if(!w)return;const k=w.dataset.w;
   if(k==='ni'){DB.set('noteIdx',+w.dataset.i);this.render();return}
   if(k==='note')return this.noteSheet();
   if(k==='wx'){if(!Weather.city()&&!Weather.get())return menu('天气',[{l:'设置天气城市',fn:()=>Weather.citySheet(()=>this.render())},{l:'手动填写今天的天气',fn:()=>Weather.manualSheet(()=>this.render())}]);return push('sky')}
   const map={season:'season',cal:'cal',moon:'moon',train:'train',kigo:'kigo',penpal:'penpal'};if(map[k])return push(map[k]);
   if(k==='book'){const b=bookOfMonth();return b?push(APPS.books.detail,{id:b.id}):push('books')}});
  const dp=$('#dpages');dp.addEventListener('scroll',()=>{const p=Math.round(dp.scrollLeft/dp.clientWidth);if(p!==this.page){this.page=p;sessionStorage.setItem('tk_page',p)}},{passive:true});
  addEventListener('resize',()=>this.fit());
  this.render();const sp=+sessionStorage.getItem('tk_page')||0;if(sp)dp.scrollLeft=sp*dp.clientWidth;
  setInterval(()=>this.tick(),1000);
  Weather.fetch().then(w=>{if(w)this.render()});setInterval(()=>Weather.fetch().then(w=>{if(w&&!stack.length)this.render()}),30*6e4);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){Weather.fetch().then(()=>{});if(!stack.length)this.render();else{const t=stack[stack.length-1];t.spec.onResume&&t.spec.onResume(t)}}})}
};

/* ================= dock: 日历 ================= */
function calGrid(y,m,sel,dotFn,opt){opt=opt||{};const first=new Date(y,m,1);const n=new Date(y,m+1,0).getDate();let h='<div class="cal7">'+'日一二三四五六'.split('').map(x=>'<div class="wd">'+x+'</div>').join('');for(let i=0;i<first.getDay();i++)h+='<div></div>';const td=today();
 for(let d=1;d<=n;d++){const ds=y+'-'+p2(m+1)+'-'+p2(d);const dot=dotFn?dotFn(ds):false;h+='<div class="cd'+(ds===sel?' sel':'')+(ds===td?' tod':'')+(opt.dimFuture&&ds>td?' fut':'')+'" data-act="'+(opt.act||'day')+'" data-d="'+ds+'">'+(opt.cell?opt.cell(ds,d):d)+'<i class="dot'+(dot?'':' n')+'"></i></div>'}return h+'</div>'}
function monthNav(y,m,label){return '<div style="display:flex;align-items:center;justify-content:space-between;margin:4px 0 14px"><button class="nb" data-act="mprev" style="width:36px">'+ico('left')+'</button><div style="text-align:center"><div class="dsp" style="font-size:26px;letter-spacing:4px">'+cnNum(m+1)+'月</div><div class="cap" style="margin-top:4px">'+(label||MONTH_EN[m]+' · '+y)+'</div></div><button class="nb" data-act="mnext" style="width:36px">'+ico('right')+'</button></div>'}
function bindMonthNav(v,P){v.on('mprev',()=>{P.m--;if(P.m<0){P.m=11;P.y--}v.refresh()});v.on('mnext',()=>{P.m++;if(P.m>11){P.m=0;P.y++}v.refresh()})}
function eventSheet(ev,after,date){const isNew=!ev;ev=ev||{id:uid(),date:date||today(),time:'',title:'',note:'',done:false};
 formSheet({title:isNew?'添加安排':'编辑安排',fields:[{k:'title',l:'做什么',ph:'图书馆写作业',req:1},{k:'date',l:'日期',t:'date'},{k:'time',l:'时间（可不填 = 全天）',t:'time'},{k:'note',l:'备注',t:'textarea',rows:2}],data:ev,onSave:x=>{Object.assign(ev,x);upsert('cal',ev);after()},onDelete:isNew?null:()=>{remove('cal',ev.id);after()}})}
app('cal',{t:'日历',e:'CALENDAR',icon:'cal',render(v,P){const now=new Date();if(P.y==null){P.y=now.getFullYear();P.m=now.getMonth();P.sel=today()}
 const evs=list('cal');const has=new Set(evs.map(e=>e.date));const day=evs.filter(e=>e.date===P.sel).sort((a,b)=>(a.time||'99').localeCompare(b.time||'99'));
 const d=pd(P.sel);
 v.html(monthNav(P.y,P.m)+calGrid(P.y,P.m,P.sel,ds=>has.has(ds))+'<div class="sec">'+capRow(md(P.sel)+' · 周'+WD[d.getDay()],P.sel===today()?'今日安排':day.length+' 项')+'<div class="hr" style="margin-top:8px"></div>'+
  (day.length?day.map(e=>'<div class="li" data-act="edit" data-id="'+e.id+'"><button data-act="done" data-id="'+e.id+'" style="width:22px;height:22px;border-radius:50%;border:1px solid var(--ink);flex:none;display:flex;align-items:center;justify-content:center;'+(e.done?'background:var(--ink)':'')+'">'+(e.done?ico('check').replace('class="l "','class="l" style="stroke:#fff;width:14px;height:14px"'):'')+'</button><div class="m"><div class="t" style="'+(e.done?'text-decoration:line-through;color:#aaa':'')+'">'+esc(e.title)+'</div>'+(e.note?'<div class="s">'+esc(e.note)+'</div>':'')+'</div><span class="d">'+esc(e.time||'全天')+'</span></div>').join(''):'<div class="sub" style="padding:22px 0;text-align:center">这一天还空着。<br>写下一件想做的小事吧。</div>')+'</div>');
 bindMonthNav(v,P);
 v.on('day',(el,ds)=>{P.sel=ds.d;v.refresh()});
 v.on('edit',(el,ds,e)=>{if(e.target.closest('[data-act="done"]'))return;eventSheet(evs.find(x=>x.id===ds.id),()=>v.refresh())});
 v.on('done',(el,ds,e)=>{e.stopPropagation();const x=evs.find(z=>z.id===ds.id);x.done=!x.done;upsert('cal',x);v.refresh()});
 v.cta('添加安排',()=>eventSheet(null,()=>v.refresh(),P.sel));
 v.right('plus',()=>eventSheet(null,()=>v.refresh(),P.sel));
}});

/* ================= dock: 日记 ================= */
const MOODS=['晴朗','平静','有点累','低落','开心','想念'];
const diaryRead={t:'日记',e:'DIARY',render(v,P){const e=list('diary').find(x=>x.id===P.id);if(!e){v.html('<div class="sub">这篇日记已删除。</div>');return}const d=pd(e.date);
 v.html('<div class="caprow"><span class="cap">'+MONTH_EN[d.getMonth()]+' '+d.getDate()+' · '+d.getFullYear()+'</span><span class="cap">'+esc([e.weather,e.mood].filter(Boolean).join(' · '))+'</span></div><div class="dsu" style="font-size:26px;letter-spacing:3px;margin:16px 0 18px;line-height:1.4">'+esc(e.title||cnDate(d))+'</div><div style="font-size:15px;line-height:2.1;letter-spacing:1px;white-space:pre-wrap;word-break:break-word">'+esc(e.body)+'</div>');
 v.right('more',()=>menu('这篇日记',[{l:'编辑',fn:()=>push(diaryEdit,{id:e.id})},{l:'删除',danger:true,fn:async()=>{if(await confirmBox('删除这篇日记？','删除',true)){remove('diary',e.id);history.back()}}}]));v.cta(null)}};
const diaryEdit={t:'写日记',e:'NEW ENTRY',render(v,P){const e=P.id?list('diary').find(x=>x.id===P.id):null;const w=Weather.view();
 const d=e||{date:today(),title:'',body:'',mood:'',weather:w?w.desc+' '+w.temp+'°':''};
 v.html('<div class="fld"><label>日期</label><input type="date" data-k="date" value="'+d.date+'"></div><div class="fld"><label>标题</label><input type="text" data-k="title" value="'+esc(d.title)+'" placeholder="今天的题目（可不写）"></div>'+fieldHTML({k:'mood',l:'心情',t:'chips',o:MOODS},d.mood)+'<div class="fld"><label>天气</label><input type="text" data-k="weather" value="'+esc(d.weather)+'" placeholder="多云 8°"></div><div class="fld" style="border:0"><label>正文</label><textarea data-k="body" class="paperta line" style="min-height:340px" placeholder="今天发生了什么……">'+esc(d.body)+'</textarea></div>');
 const F=[{k:'date'},{k:'title'},{k:'mood',t:'chips'},{k:'weather'},{k:'body'}];bindFields(v.body,F);
 v.cta('保存日记',()=>{const x=readFields(v.body,F);if(!x.body&&!x.title){toast('写点什么再保存吧');return}const item=Object.assign(e||{id:uid(),created:Date.now()},x);upsert('diary',item);toast('日记已保存');history.back()})}};
app('diary',{t:'日记',e:'DIARY',icon:'diary',render(v){const a=list('diary').sort((x,y)=>y.date.localeCompare(x.date)||(y.created||0)-(x.created||0));
 if(!a.length)v.html(emptyHTML('diary','日记本还是空的','今天过得怎么样？<br>哪怕一句话，也值得记下来。','写第一篇','new'));
 else{let last='';v.html('<div class="caprow"><span class="cap">MY DIARY</span><span class="cap">'+a.length+' 篇</span></div>'+a.map(e=>{const d=pd(e.date);const g=ym(d);let s='';if(g!==last){last=g;s='<div class="cap" style="margin:22px 0 4px;color:#555">'+d.getFullYear()+' · '+cnNum(d.getMonth()+1)+'月</div>'}
  return s+'<div class="li" data-act="open" data-id="'+e.id+'"><div style="width:40px;text-align:center;flex:none"><div class="num" style="font-size:28px;line-height:1">'+d.getDate()+'</div><div style="font-size:9px;color:#999;letter-spacing:1px;margin-top:2px">周'+WD[d.getDay()]+'</div></div><div class="m"><div class="t ell">'+esc(e.title||(e.body||'').slice(0,16))+'</div><div class="s" style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">'+esc((e.body||'').slice(0,80))+'</div></div><span class="d" style="font-family:var(--body);font-size:10px">'+esc(e.mood||'')+'</span></div>'}).join(''))}
 v.on('new',()=>push(diaryEdit));v.on('open',(el,d)=>push(diaryRead,{id:d.id}));v.cta('写日记',()=>push(diaryEdit));v.right('plus',()=>push(diaryEdit))}});

/* ================= dock: 电话 / 消息 (contacts shared) ================= */
function contactSheet(c,after){const isNew=!c;c=c||{id:uid(),name:'',phone:'',note:''};formSheet({title:isNew?'新联系人':'编辑联系人',fields:[{k:'name',l:'名字',req:1,ph:'妈妈'},{k:'phone',l:'电话（可不填）',t:'text',ph:'138 0000 0000'},{k:'note',l:'备注',t:'textarea',rows:2}],data:c,onSave:x=>{Object.assign(c,x);upsert('contacts',c);after&&after(c)},onDelete:isNew?null:()=>{remove('contacts',c.id);const m=DB.get('msgs',{});delete m[c.id];DB.set('msgs',m);DB.set('calls',list('calls').filter(x=>x.cid!==c.id));after&&after(null)}})}
const cName=id=>{const c=list('contacts').find(x=>x.id===id);return c?c.name:'（已删除）'};
const monoOf=n=>esc((n||'?').trim().charAt(0).toUpperCase());
const CALL_T={out:'打出',in:'接听',miss:'未接'};
function callSheet(cid,after){const cs=list('contacts');if(!cs.length){toast('先添加一位联系人');return}formSheet({title:'记录一次通话',fields:[{k:'cid',l:'和谁',t:'select',o:cs.map(c=>[c.id,c.name])},{k:'dir',l:'类型',t:'chips',o:[['out','打出'],['in','接听'],['miss','未接']],d:'out'},{k:'mins',l:'通话时长（分钟）',t:'number',ph:'5'},{k:'note',l:'聊了什么',t:'textarea',rows:3,ph:'说信收到了，晚上回电。'}],data:{cid:cid||cs[0].id},onSave:x=>{upsert('calls',{id:uid(),cid:x.cid,dir:x.dir||'out',mins:x.mins||0,note:x.note,ts:Date.now()});after&&after()}})}
const contactPage={t:'联系人',e:'CONTACT',render(v,P){const c=list('contacts').find(x=>x.id===P.id);if(!c){v.html('<div class="sub">联系人已删除。</div>');v.cta(null);return}const calls=list('calls').filter(x=>x.cid===c.id);
 v.html('<div style="text-align:center;padding:10px 0 20px"><div class="mono" style="width:72px;height:72px;font-size:32px;margin:0 auto">'+monoOf(c.name)+'</div><div style="font-size:20px;letter-spacing:4px;margin-top:14px">'+esc(c.name)+'</div><div class="num" style="font-size:15px;color:#888;margin-top:6px;letter-spacing:1px">'+esc(c.phone||'未填号码')+'</div>'+(c.note?'<div class="sub" style="margin-top:8px">'+esc(c.note)+'</div>':'')+'<div class="btnrow" style="justify-content:center;margin-top:18px">'+(c.phone?'<a class="obtn" href="tel:'+esc(c.phone.replace(/\s/g,''))+'">'+ico('phone')+'拨打</a>':'')+'<button class="obtn" data-act="msg">'+ico('msg')+'消息</button><button class="obtn" data-act="log">'+ico('plus')+'记录通话</button></div></div>'+
  '<div class="sec">'+capRow('CALL LOG',calls.length+' 次')+'<div class="hr" style="margin-top:8px"></div>'+(calls.length?calls.map(x=>'<div class="li" data-act="del" data-id="'+x.id+'"><div class="m"><div class="t">'+CALL_T[x.dir]+(x.mins?' · '+x.mins+' 分钟':'')+'</div>'+(x.note?'<div class="s">'+esc(x.note)+'</div>':'')+'</div><span class="d">'+md(x.ts)+' '+hm(x.ts)+'</span></div>').join(''):'<div class="sub" style="padding:18px 0">还没有通话记录。</div>')+'</div>');
 v.on('msg',()=>push(threadPage,{id:c.id}));v.on('log',()=>callSheet(c.id,()=>v.refresh()));
 v.on('del',async(el,d)=>{if(await confirmBox('删除这条通话记录？','删除',true)){remove('calls',d.id);v.refresh()}});
 v.right('edit',()=>contactSheet(c,x=>{if(!x)history.back();else v.refresh()}));v.cta(null)}};
app('phone',{t:'电话',e:'PHONE',icon:'phone',render(v,P){P.tab=P.tab||'recent';const cs=list('contacts').sort((a,b)=>a.name.localeCompare(b.name,'zh'));const calls=list('calls');
 let h='<div class="seg" style="margin-bottom:6px"><span class="tag'+(P.tab==='recent'?' on':'')+'" data-act="tab" data-t="recent">最近通话</span><span class="tag'+(P.tab==='ct'?' on':'')+'" data-act="tab" data-t="ct">联系人</span></div>';
 if(!cs.length)h+=emptyHTML('phone','还没有联系人','把常打电话的人加进来，<br>之后可以记下每一次通话。','添加联系人','add');
 else if(P.tab==='recent')h+=calls.length?calls.map(x=>'<div class="li" data-act="open" data-id="'+x.cid+'"><div class="mono">'+monoOf(cName(x.cid))+'</div><div class="m"><div class="t" style="'+(x.dir==='miss'?'color:#a33':'')+'">'+esc(cName(x.cid))+'</div><div class="s">'+CALL_T[x.dir]+(x.mins?' · '+x.mins+'分钟':'')+(x.note?' · '+esc(x.note):'')+'</div></div><span class="d">'+md(x.ts)+'</span></div>').join(''):'<div class="sub" style="padding:30px 0;text-align:center">还没有通话记录。<br>打完电话后，点下面记一笔。</div>';
 else h+=cs.map(c=>'<div class="li" data-act="open" data-id="'+c.id+'"><div class="mono">'+monoOf(c.name)+'</div><div class="m"><div class="t">'+esc(c.name)+'</div><div class="s num">'+esc(c.phone||'')+'</div></div></div>').join('');
 v.html(h);v.on('tab',(el,d)=>{P.tab=d.t;v.refresh()});v.on('add',()=>contactSheet(null,()=>{P.tab='ct';v.refresh()}));v.on('open',(el,d)=>push(contactPage,{id:d.id}));
 v.right('plus',()=>contactSheet(null,()=>{P.tab='ct';v.refresh()}));v.cta(cs.length?'记录通话':null,()=>callSheet(null,()=>{P.tab='recent';v.refresh()}))}});
const threadPage={t:'消息',e:'MESSAGES',render(v,P){const c=list('contacts').find(x=>x.id===P.id);if(!c){v.html('');return}v.title(c.name,'MESSAGES');const all=DB.get('msgs',{});const th=all[c.id]||[];P.me=P.me!==false;
 let last='';v.html((th.length?'':'<div class="sub" style="text-align:center;padding:40px 0">和 '+esc(c.name)+' 的对话从这里开始。<br>可以切换「我 / TA」，两边都由你来写。</div>')+th.map(m=>{const d=md(m.ts);let s='';if(d!==last){last=d;s='<div class="cap" style="text-align:center;margin:14px 0 6px">'+d+' '+hm(m.ts)+'</div>'}return s+'<div class="bubble '+(m.me?'me':'th')+'" data-act="msg" data-id="'+m.id+'">'+esc(m.t)+'</div>'}).join('')+'<div style="height:70px"></div>');
 v.cta(null);v.body.style.paddingBottom='90px';
 let comp=$('.composer',v.el);if(!comp){comp=document.createElement('div');comp.className='composer';comp.innerHTML='<button class="who"></button><textarea rows="1" placeholder="写一条消息…"></textarea><button class="send">'+ico('send')+'</button>';v.el.appendChild(comp);
  const ta=$('textarea',comp);ta.oninput=()=>{ta.style.height='auto';ta.style.height=Math.min(110,ta.scrollHeight)+'px'};
  $('.who',comp).onclick=()=>{P.me=!P.me;$('.who',comp).textContent=P.me?'我':c.name.slice(0,4)};
  $('.send',comp).onclick=()=>{const t=ta.value.trim();if(!t)return;const a=DB.get('msgs',{});(a[c.id]=a[c.id]||[]).push({id:uid(),me:P.me,t,ts:Date.now()});DB.set('msgs',a);ta.value='';ta.style.height='auto';v.refresh();ta.focus()}}
 $('.who',comp).textContent=P.me?'我':c.name.slice(0,4);
 requestAnimationFrame(()=>{v.body.scrollTop=v.body.scrollHeight});
 v.on('msg',(el,d)=>menu('这条消息',[{l:'删除',danger:true,fn:()=>{const a=DB.get('msgs',{});a[c.id]=(a[c.id]||[]).filter(x=>x.id!==d.id);DB.set('msgs',a);v.refresh()}}]));
 v.right('more',()=>menu(c.name,[{l:'联系人资料',fn:()=>push(contactPage,{id:c.id})},{l:'清空这段对话',danger:true,fn:async()=>{if(await confirmBox('清空和 '+c.name+' 的全部消息？','清空',true)){const a=DB.get('msgs',{});delete a[c.id];DB.set('msgs',a);v.refresh()}}}]))}};
function pickContact(after){const cs=list('contacts');sheet({title:'和谁聊',ok:null,html:'<div class="menu">'+cs.map(c=>'<button class="mi2" data-id="'+c.id+'"><span>'+esc(c.name)+'</span>'+ico('right')+'</button>').join('')+'<button class="mi2" data-id="new"><span>+ 新联系人</span>'+ico('right')+'</button></div>',onMount(b,close){b.onclick=e=>{const x=e.target.closest('[data-id]');if(!x)return;close();if(x.dataset.id==='new')setTimeout(()=>contactSheet(null,c=>c&&after(c.id)),200);else after(x.dataset.id)}}})}
app('msg',{t:'消息',e:'MESSAGES',icon:'msg',render(v){const all=DB.get('msgs',{});const cs=list('contacts');const th=cs.map(c=>({c,m:all[c.id]||[]})).filter(x=>x.m.length).sort((a,b)=>b.m[b.m.length-1].ts-a.m[a.m.length-1].ts);
 v.html(th.length?th.map(x=>{const l=x.m[x.m.length-1];return '<div class="li" data-act="open" data-id="'+x.c.id+'"><div class="mono">'+monoOf(x.c.name)+'</div><div class="m"><div class="t">'+esc(x.c.name)+'</div><div class="s ell">'+(l.me?'我：':'')+esc(l.t)+'</div></div><span class="d">'+md(l.ts)+'</span></div>'}).join(''):emptyHTML('msg','还没有对话','这里是一本对话记录本：<br>你来写下你和 TA 说的话。','开始一段对话','new'));
 const go=()=>pickContact(id=>push(threadPage,{id}));v.on('new',go);v.on('open',(el,d)=>push(threadPage,{id:d.id}));v.right('plus',go);v.cta(th.length?'新对话':null,go)}});

/* ================= 二十四节气 detail ================= */
app('season',{t:'二十四节气',e:'SEASONS',icon:'season',render(v,P){const J=jqAround();const t=P.k!=null?J.all[P.k]:J.cur;const k=J.all.indexOf(t);const nxt=J.all[k+1];const si=seasonOf(t.i);
 const ord=((t.i-21+24)%24)+1;const daysTo=Math.ceil((nxt.ms-Date.now())/864e5);const isCur=t===J.cur;
 const houIdx=Math.min(2,Math.floor((Date.now()-t.ms)/((nxt.ms-t.ms)/3)));
 const startK=J.all.findIndex((x,j)=>j>=k-6&&seasonOf(x.i)===si&&(j===0||seasonOf(J.all[j-1].i)!==si));const six=J.all.slice(startK,startK+6);
 const notes=DB.get('jqnotes',{});const nk=t.y+'-'+t.name;
 v.html('<div style="display:flex;justify-content:space-between;align-items:flex-start"><div class="dsp" style="font-size:96px;line-height:1;letter-spacing:6px">'+t.name+'</div><div class="vt" style="font-size:11px;letter-spacing:4px;color:#666;font-family:var(--dsp)">第'+cnNum(ord)+'个节气</div></div>'+
  '<div style="font-size:12.5px;letter-spacing:1.5px;line-height:1.9;margin-top:22px;color:#333">'+JQL[t.i]+(isCur?'距'+nxt.name+'还有'+cnNum(daysTo)+'天。':(t.ms>Date.now()?'　'+t.y+'.'+jqMD(t)+' 开始。':'　'+t.y+'.'+jqMD(t)+' 已过。'))+'</div>'+
  '<div class="hr t" style="margin:18px 0 12px"></div><div class="cap">七十二候</div><div style="margin-top:8px">'+[0,1,2].map(j=>{const st=new Date(t.ms+(nxt.ms-t.ms)*j/3+8*3600e3);return '<div class="row" style="font-size:12px;line-height:2.2;'+(isCur&&j===houIdx?'font-weight:500;color:#1d1d1d':'color:#999')+'"><span>'+HOU[t.i*3+j]+'</span><span>'+(isCur&&j===houIdx?'现在':(st.getUTCMonth()+1)+'.'+st.getUTCDate())+'</span></div>'}).join('')+'</div>'+
  '<div class="hr t" style="margin:14px 0 12px"></div><div class="cap" style="margin-bottom:12px">'+SEAS_EN[si]+'</div><div class="tline">'+six.map(x=>{const j=J.all.indexOf(x);return '<div class="'+(x===t?'cur':'')+(x.ms>Date.now()&&x!==J.cur?' f':'')+'" data-act="go" data-k="'+j+'"><i class="'+(x.ms>Date.now()?'f':'')+'"></i>'+x.name+'<em>'+jqMD(x)+'</em></div>'}).join('')+'</div>'+
  '<div class="hr t" style="margin:16px 0 12px"></div>'+capRow('时令','季语')+'<div style="display:flex;justify-content:space-between;font-size:12.5px;letter-spacing:1.5px;margin-top:10px;gap:10px"><span>'+JQF[t.i]+'</span><span class="mut">'+kigoFooter(si,2,true)+'</span></div>'+
  '<div class="sec">'+capRow('我的'+t.name+'笔记',notes[nk]?'已记':'')+'<textarea id="jqn" class="paperta line" style="min-height:140px;margin-top:10px" placeholder="这个节气里，你吃了什么、看到了什么？">'+esc(notes[nk]||'')+'</textarea></div>');
 const ta=$('#jqn',v.body);ta.oninput=()=>{const n=DB.get('jqnotes',{});n[nk]=ta.value;DB.set('jqnotes',n)};
 v.on('go',(el,d)=>{P.k=+d.k;v.refresh();v.body.scrollTop=0});
 v.right('more',()=>menu('节气',[{l:'回到当前节气',fn:()=>{P.k=null;v.refresh()}},{l:'上一个节气',fn:()=>{P.k=k-1;v.refresh()}},{l:'下一个节气',fn:()=>{P.k=k+1;v.refresh()}}]));v.cta(null)}});

/* ================= 笔友 ================= */
const PAPERS=[['grid','方格'],['line','横线'],['vert','竖排']];
const DELAYS=[[0,'立刻'],[60,'1小时'],[360,'6小时'],[1440,'1天'],[4320,'3天']];
function penpalStats(){const pals=list('pals');const L=list('letters');let pending=0;pals.forEach(p=>{const ls=L.filter(x=>x.pid===p.id&&(x.dir==='in'||x.arriveAt<=Date.now())).sort((a,b)=>b.sentAt-a.sentAt);if(ls[0]&&ls[0].dir==='in')pending++});return {pals:pals.length,received:L.filter(x=>x.dir==='in').length,pending}}
function palSheet(p,after){const isNew=!p;p=p||{id:uid(),name:'',city:'',persona:'',since:today()};formSheet({title:isNew?'新笔友':'编辑笔友',fields:[{k:'name',l:'笔友的名字',req:1,ph:'Mio'},{k:'city',l:'寄自哪里',ph:'札幌'},{k:'persona',l:'TA 是个怎样的人（AI 回信时参考）',t:'textarea',rows:3,ph:'在旧书店打工的大学生，喜欢雪和猫，说话温柔。'}],data:p,onSave:x=>{Object.assign(p,x);upsert('pals',p);after&&after(p)},onDelete:isNew?null:()=>{remove('pals',p.id);DB.set('letters',list('letters').filter(l=>l.pid!==p.id));after&&after(null)}})}
const letterHTML=(l)=>'<div class="letter '+(l.paper||'grid')+'">'+esc(l.body)+'</div>';
const letterRead={t:'信',e:'LETTER',render(v,P){const l=list('letters').find(x=>x.id===P.id);if(!l){v.html('');return}const p=list('pals').find(x=>x.id===l.pid)||{name:'?'};
 if(l.dir==='in'&&!l.read){l.read=true;upsert('letters',l)}
 v.title(l.dir==='in'?'来自 '+p.name:'寄给 '+p.name,'LETTER');
 v.html('<div class="caprow" style="margin-bottom:14px"><span class="cap">'+(l.dir==='in'?'FROM '+esc(p.name):'TO '+esc(p.name))+'</span><span class="cap">'+md(l.sentAt)+' · '+(l.body||'').length+' 字'+(l.ai?' · AI':'')+'</span></div>'+letterHTML(l));
 v.right('more',()=>menu('这封信',[{l:'换成'+(l.paper==='vert'?'方格':'竖排')+'信纸',fn:()=>{l.paper=l.paper==='vert'?'grid':'vert';upsert('letters',l);v.refresh()}},{l:'删除这封信',danger:true,fn:async()=>{if(await confirmBox('删除这封信？','删除',true)){remove('letters',l.id);history.back()}}}]));v.cta(null)}};
const letterCompose={t:'写信',e:'WRITING',render(v,P){const p=list('pals').find(x=>x.id===P.pid);if(!p){v.html('');return}const asPal=!!P.asPal;
 v.title(asPal?p.name+' 的回信':'写给 '+p.name,asPal?'REPLY (BY YOU)':'WRITING');
 P.paper=P.paper||'grid';P.delay=P.delay==null?(asPal?0:60):P.delay;
 const draftK='draft_'+p.id+(asPal?'_r':'');const draft=P.text!=null?P.text:DB.get(draftK,'');
 v.html(fieldHTML({k:'paper',l:'信纸',t:'chips',o:PAPERS},P.paper)+'<div class="fld" style="border:0"><label style="text-transform:none">'+(asPal?'以 '+esc(p.name)+' 的口吻写':'亲爱的 '+esc(p.name)+'：')+'<span class="cnt" id="wc" style="float:right">0 字</span></label><textarea id="lt" class="paperta '+(P.paper==='vert'?'line':P.paper)+'" placeholder="'+(asPal?'替 TA 写下回信……':'最近好吗？这里开始下雪了……')+'">'+esc(draft)+'</textarea></div><div id="vprev" style="'+(P.paper==='vert'?'':'display:none')+'"><div class="flab">竖排预览</div><div class="letter vert" id="vp" style="height:300px"></div></div>'+
  (asPal?'':fieldHTML({k:'delay',l:'多久送到',t:'chips',o:DELAYS.map(x=>[String(x[0]),x[1]])},String(P.delay))+'<div class="sub" style="margin-top:8px">信寄出后要等一段时间才会送到。送到之后，可以请 TA 回信。</div>'));
 const ta=$('#lt',v.body),wc=$('#wc',v.body),vp=$('#vp',v.body);const upd=()=>{P.text=ta.value;wc.textContent=ta.value.length+' 字';vp.textContent=ta.value;DB.set(draftK,ta.value)};ta.oninput=upd;upd();
 bindFields(v.body,[]);v.body.addEventListener('change',e=>{const g=e.target.closest('[data-k]');if(!g)return;if(g.dataset.k==='paper'){P.paper=g.dataset.v;ta.className='paperta '+(P.paper==='vert'?'line':P.paper);$('#vprev',v.body).style.display=P.paper==='vert'?'':'none'}if(g.dataset.k==='delay')P.delay=+g.dataset.v});
 v.cta(asPal?'放进信箱':'寄出',()=>{const t=ta.value.trim();if(t.length<2){toast('多写几个字吧');return}const now=Date.now();
  upsert('letters',{id:uid(),pid:p.id,dir:asPal?'in':'out',body:t,paper:P.paper,sentAt:now,arriveAt:asPal?now:now+P.delay*6e4,read:false,byUser:asPal});DB.del(draftK);
  toast(asPal?'回信已放进信箱':(P.delay?'信寄出了，大约 '+DELAYS.find(x=>x[0]===P.delay)[1]+' 后送到':'信已经送到了'));history.back()})}};
async function aiReply(p,btn,after){const L=list('letters').filter(x=>x.pid===p.id).sort((a,b)=>a.sentAt-b.sentAt).slice(-8);const me=setting('name','')||'我';
 const sys='你是「'+p.name+'」'+(p.city?'，住在'+p.city:'')+'。'+(p.persona?p.persona:'')+'\n你和「'+me+'」是笔友，正在用书信交流。请用中文写一封自然、温暖、真诚的回信：回应对方信里具体提到的事，也分享一点你自己的生活和季节里的小事。语气像真人手写的信，300字以内，不要使用 Markdown，不要提到自己是 AI。只输出信的正文。';
 const msgs=[{role:'system',content:sys}].concat(L.map(l=>({role:l.dir==='out'?'user':'assistant',content:l.body})));
 const old=btn.innerHTML;btn.innerHTML='<span class="spin" style="border-color:#1d1d1d;border-right-color:transparent"></span> 正在写回信…';btn.disabled=true;
 const txt=await callModel(msgs,800);btn.innerHTML=old;btn.disabled=false;if(!txt)return;
 upsert('letters',{id:uid(),pid:p.id,dir:'in',body:txt,paper:'grid',sentAt:Date.now(),arriveAt:Date.now(),read:false,ai:true});toast(p.name+' 的回信到了');after()}
const palPage={t:'笔友',e:'PENPAL',render(v,P){const p=list('pals').find(x=>x.id===P.id);if(!p){v.html('');v.cta(null);return}v.title(p.name,'PENPAL');const now=Date.now();
 const L=list('letters').filter(x=>x.pid===p.id).sort((a,b)=>b.sentAt-a.sentAt);const lastOut=L.find(x=>x.dir==='out');const lastIn=L.find(x=>x.dir==='in');
 const awaiting=lastOut&&(!lastIn||lastIn.sentAt<lastOut.sentAt);
 let st='';if(awaiting){st=lastOut.arriveAt>now?'<div class="card" style="margin-bottom:6px"><div class="cap">IN TRANSIT</div><div style="font-size:13px;letter-spacing:1.5px;margin-top:8px">你的信正在路上，还有 <b class="lft">'+relLeft(lastOut.arriveAt-now)+'</b> 送到。</div><div class="sub" style="margin-top:6px">送到之后才能请 TA 回信。</div></div>':'<div class="card" style="margin-bottom:6px"><div class="cap">DELIVERED</div><div style="font-size:13px;letter-spacing:1.5px;margin-top:8px">你的信已经送到 '+esc(p.name)+' 手里了。</div><div class="btnrow" style="margin-top:12px"><button class="obtn fill sm" data-act="ai">请 TA 回信（AI）</button><button class="obtn sm" data-act="self">自己代写回信</button></div></div>'}
 v.html('<div style="display:flex;gap:14px;align-items:center;padding-bottom:16px"><div class="mono" style="width:52px;height:52px;font-size:24px">'+monoOf(p.name)+'</div><div style="flex:1;min-width:0"><div class="num" style="font-size:30px;line-height:1">'+esc(p.name)+'</div><div class="sub" style="margin-top:4px">'+esc(p.city?'寄自 '+p.city:'')+(p.city?' · ':'')+L.length+' 封往来</div></div></div>'+st+
  '<div class="sec">'+capRow('LETTERS','')+'<div class="hr" style="margin-top:8px"></div>'+(L.length?L.map(l=>{const tr=l.dir==='out'&&l.arriveAt>now;return '<div class="li" data-act="read" data-id="'+l.id+'"><div style="width:26px;flex:none;font-size:11px;letter-spacing:1px;color:'+(l.dir==='in'?'#1d1d1d':'#aaa')+'">'+(l.dir==='in'?'来信':'去信')+'</div><div class="m"><div class="t ell" style="font-weight:'+(l.dir==='in'&&!l.read?'600':'400')+'">'+(l.dir==='in'&&!l.read?'<i class="dot" style="margin-right:6px;vertical-align:middle"></i>':'')+esc(l.body.slice(0,30))+'</div><div class="s">'+(tr?'寄送中 · 还有 '+relLeft(l.arriveAt-now):(l.dir==='out'?'已送达':'')+(l.ai?'AI 回信':l.byUser?'代写':''))+' · '+l.body.length+' 字</div></div><span class="d">'+md(l.sentAt)+'</span></div>'}).join(''):'<div class="sub" style="padding:20px 0">还没有往来的信。给 '+esc(p.name)+' 写第一封吧。</div>')+'</div>');
 v.on('read',(el,d)=>{const l=L.find(x=>x.id===d.id);if(l.dir==='out'&&l.arriveAt>now){toast('信还在路上，送到前就不偷看啦');}push(letterRead,{id:d.id})});
 v.on('ai',el=>aiReply(p,el,()=>v.refresh()));v.on('self',()=>push(letterCompose,{pid:p.id,asPal:true}));
 if(awaiting&&lastOut.arriveAt>now)v.every(()=>{const e=$('.lft',v.body);if(lastOut.arriveAt<=Date.now())v.refresh();else if(e)e.textContent=relLeft(lastOut.arriveAt-Date.now())},20000);
 v.right('more',()=>menu(p.name,[{l:'编辑笔友资料',fn:()=>palSheet(p,x=>x?v.refresh():history.back())}]));
 v.cta('写信',()=>push(letterCompose,{pid:p.id}))}};
app('penpal',{t:'笔友',e:'PENPAL',icon:'penpal',render(v){const pals=list('pals');const L=list('letters');const now=Date.now();
 if(!pals.length){v.html(emptyHTML('penpal','还没有笔友','写下一位笔友的名字和 TA 住的地方，<br>然后慢慢地，给 TA 写第一封信。','添加笔友','add'));v.on('add',()=>palSheet(null,p=>push(palPage,{id:p.id})));v.cta('打开信纸',()=>palSheet(null,p=>push(letterCompose,{pid:p.id})));v.right('plus',()=>palSheet(null,()=>v.refresh()));return}
 const vis=L.filter(l=>l.dir==='in'||l.arriveAt<=now||true).sort((a,b)=>b.sentAt-a.sentAt);const feat=vis.find(l=>l.dir==='in')||vis[0];const fp=feat&&pals.find(p=>p.id===feat.pid);
 const season=SEAS_EN[Home.seasonIdx()];let hero='';
 if(feat&&fp){const tr=feat.dir==='out'&&feat.arriveAt>now;const lastOfPal=L.filter(x=>x.pid===fp.id).sort((a,b)=>b.sentAt-a.sentAt)[0];const status=tr?'寄送中':(feat.dir==='in'?(lastOfPal===feat?'待回信':'已回信'):'已送达');
  hero='<div style="display:flex;gap:16px;padding:14px 0 18px;border-bottom:1px solid var(--line)" data-act="read" data-id="'+feat.id+'"><div style="width:100px;height:122px;overflow:hidden;flex:none;border-left:1px solid var(--line);display:flex;justify-content:flex-end"><div class="vt dsu" style="font-size:13px;letter-spacing:4px;line-height:1.75;height:120px;font-weight:400">'+esc(tr?'（信在路上）':feat.body.replace(/\s+/g,'').slice(0,20))+'</div></div><div style="flex:1;min-width:0"><div class="cap">'+(feat.dir==='in'?'FROM':'TO')+'</div><div class="num ell" style="font-size:30px;line-height:1.2;margin-top:4px">'+esc(fp.name)+'</div><div class="sub" style="font-size:10.5px">'+md(feat.sentAt)+(fp.city?' · 寄自'+esc(fp.city):'')+'</div><div class="hr t" style="margin:10px 0"></div><div class="sub" style="font-size:10.5px;line-height:2">信纸 · '+PAPERS.find(x=>x[0]===(feat.paper||'grid'))[1]+'<br>字数 · '+feat.body.length+'</div><span class="pill '+(status==='待回信'?'on':'')+'" style="margin-top:8px;height:22px">'+status+'</span></div></div>'}
 v.html(capRow('THIS '+season,L.length+' LETTERS')+hero+pals.map(p=>{const pl=L.filter(x=>x.pid===p.id).sort((a,b)=>b.sentAt-a.sentAt)[0];const unread=L.some(x=>x.pid===p.id&&x.dir==='in'&&!x.read);return '<div class="li" data-act="pal" data-id="'+p.id+'"><div class="mono">'+monoOf(p.name)+'</div><div class="m"><div class="t">'+esc(p.name)+(unread?' <i class="dot" style="vertical-align:middle;margin-left:4px"></i>':'')+'</div><div class="s ell">'+esc(pl?(pl.dir==='out'&&pl.arriveAt>now?'寄送中…':pl.body.slice(0,24)):'还没有写过信')+'</div></div><span class="d">'+(pl?md(pl.sentAt):'')+'</span></div>'}).join(''));
 v.on('pal',(el,d)=>push(palPage,{id:d.id}));v.on('read',(el,d)=>{const l=L.find(x=>x.id===d.id);if(l.dir==='out'&&l.arriveAt>now)return push(palPage,{id:l.pid});push(letterRead,{id:d.id})});
 v.right('plus',()=>palSheet(null,()=>v.refresh()));
 v.cta('打开信纸',()=>{if(pals.length===1)return push(letterCompose,{pid:pals[0].id});sheet({title:'写给谁',ok:null,html:'<div class="menu">'+pals.map(p=>'<button class="mi2" data-id="'+p.id+'"><span>'+esc(p.name)+'</span>'+ico('right')+'</button>').join('')+'</div>',onMount(b,close){b.onclick=e=>{const x=e.target.closest('[data-id]');if(x){close();push(letterCompose,{pid:x.dataset.id})}}}})})}});

/* ================= 咖啡馆 ================= */
function kissaSheet(e,after){const isNew=!e;e=e||{id:uid(),date:today(),rating:4};formSheet({title:isNew?'记一杯':'编辑',fields:[{k:'name',l:'店名',req:1,ph:'河畔咖啡馆'},{k:'drink',l:'喝了什么',ph:'综合咖啡 · 硬布丁'},{k:'date',l:'日期',t:'date'},{k:'rating',l:'喜欢程度',t:'stars'},{k:'price',l:'花了多少（¥）',t:'number',ph:'38'},{k:'note',l:'一句话',t:'textarea',rows:2,ph:'靠窗的位子，唱片声音很轻。'},{k:'photo',l:'照片（可选）',t:'photo'}],data:e,onSave:x=>{if(e.photo&&e.photo!==x.photo)Blob$.del(e.photo);Object.assign(e,x);upsert('kissa',e);after()},onDelete:isNew?null:()=>{Blob$.del(e.photo);remove('kissa',e.id);after()}})}
app('kissa',{t:'咖啡馆',e:'KISSA LOG',icon:'kissa',render(v,P){const all=list('kissa');const now=new Date();if(P.y==null){P.y=now.getFullYear();P.m=now.getMonth()}const key=P.y+'-'+p2(P.m+1);const mon=all.filter(e=>e.date.startsWith(key)).sort((a,b)=>b.date.localeCompare(a.date));
 const top=(arr,k)=>{const c={};arr.forEach(e=>{const x=(e[k]||'').split(/[·・,，]/)[0].trim();if(x)c[x]=(c[x]||0)+1});return Object.keys(c).sort((a,b)=>c[b]-c[a])[0]||'—'};
 const sum=mon.reduce((s,e)=>s+(+e.price||0),0);const nd=new Date(P.y,P.m+1,0).getDate();const per=Array(nd).fill(0);mon.forEach(e=>per[+e.date.slice(8)-1]++);const mx=Math.max(1,...per);
 if(!all.length){v.html(emptyHTML('kissa','还没有记录','去过哪家咖啡馆、点了什么、坐在哪个位子，<br>都可以记下来。','记下第一杯','add'));v.on('add',()=>kissaSheet(null,()=>v.refresh()));v.right('plus',()=>kissaSheet(null,()=>v.refresh()));v.cta(null);return}
 v.html('<div style="display:flex;align-items:flex-end;justify-content:space-between;gap:10px"><div><div class="cap" style="display:flex;gap:8px;align-items:center"><span data-act="mprev" style="padding:4px">‹</span>'+MONTH_EN[P.m]+(P.y!==now.getFullYear()?' '+P.y:'')+'<span data-act="mnext" style="padding:4px">›</span></div><div class="dsp" style="font-size:'+(mon.length>19?46:56)+'px;line-height:1;margin-top:6px;white-space:nowrap">'+cnNum(mon.length)+'杯</div></div><div style="text-align:right;font-size:10.5px;color:#888;letter-spacing:1.5px;line-height:1.9;min-width:0"><div class="ell">最常去 · '+esc(top(mon,'name'))+'</div><div class="ell">常点 · '+esc(top(mon,'drink'))+'</div>合计 · <span class="num" style="font-size:13px;color:#1d1d1d">¥'+fmtN(sum)+'</span></div></div>'+
  '<div style="display:flex;gap:3px;margin-top:18px;align-items:flex-end;height:40px">'+per.map((c,i)=>'<i style="flex:1;height:'+(c?Math.max(6,c/mx*36):1)+'px;background:'+(c?(i===now.getDate()-1&&key===ym()?'#1d1d1d':'#cfcfcc'):'#eee')+'"></i>').join('')+'</div><div style="display:flex;justify-content:space-between;font-family:var(--num);font-size:10px;color:#aaa;margin-top:4px"><span>1</span><span>'+Math.ceil(nd/2)+'</span><span>'+nd+'</span></div>'+
  '<div class="hr t" style="margin-top:14px"></div>'+(mon.length?mon.map(e=>'<div class="li" data-act="edit" data-id="'+e.id+'">'+phImg(e.photo,'','width:74px;height:74px')+'<div class="m"><div class="t ell">'+esc(e.name)+'</div><div class="s ell">'+esc(e.drink||'')+(e.price?' · ¥'+e.price:'')+'</div><div style="margin:6px 0 4px">'+segBars(e.rating||0)+'</div><div class="s ell" style="margin-top:2px">'+esc(e.note||'')+'</div></div><span class="d">'+md(e.date)+'</span></div>').join(''):(all.length?'<div class="sub" style="padding:24px 0;text-align:center">这个月还没有去喝咖啡。</div>':emptyHTML('kissa','还没有记录','去过哪家咖啡馆、点了什么、坐在哪个位子，<br>都可以记下来。','记下第一杯','add'))));
 v.on('mprev',()=>{P.m--;if(P.m<0){P.m=11;P.y--}v.refresh()});v.on('mnext',()=>{P.m++;if(P.m>11){P.m=0;P.y++}v.refresh()});
 v.on('edit',(el,d)=>kissaSheet(all.find(x=>x.id===d.id),()=>v.refresh()));v.on('add',()=>kissaSheet(null,()=>v.refresh()));
 v.right('plus',()=>kissaSheet(null,()=>v.refresh()));v.cta(mon.length||all.length?'记一杯':null,()=>kissaSheet(null,()=>v.refresh()))}});

/* ================= 梦日记 ================= */
const DREAM_TAGS=['海','电车','飞','学校','旧家','奇妙','重复','追逐','雪','猫','陌生人','清醒梦'];
function dreamSheet(e,after){const isNew=!e;const now=new Date();e=e||{id:uid(),date:today(),time:hm(now),clarity:50,mood:3,tags:[]};formSheet({title:isNew?'记录梦境':'编辑梦境',fields:[{k:'title',l:'梦的题目',ph:'在海面上奔跑的电车',req:1},{k:'body',l:'梦见了什么',t:'textarea',rows:5,ph:'趁还记得，把细节写下来……'},{k:'tags',l:'标签',t:'tags',sug:DREAM_TAGS},{k:'clarity',l:'清晰度（模糊 — 清晰）',t:'range',min:0,max:100,step:5,unit:''},{k:'mood',l:'醒来时的心情（低落 — 愉快）',t:'dots'},{k:'date',l:'日期',t:'date'},{k:'time',l:'醒来时间',t:'time'}],data:e,onSave:x=>{Object.assign(e,x);upsert('dreams',e);after(e)},onDelete:isNew?null:()=>{remove('dreams',e.id);after(null)}})}
app('dreams',{t:'梦日记',e:'DREAM DIARY',icon:'dreams',render(v,P){const all=list('dreams').sort((a,b)=>(b.date+b.time).localeCompare(a.date+a.time));const now=new Date();if(P.y==null){P.y=now.getFullYear();P.m=now.getMonth()}
 const sel=P.id?all.find(x=>x.id===P.id):all[0];const no=sel?all.length-all.indexOf(sel):0;const days=new Set(all.map(x=>x.date));
 let h='';if(sel){const [H,M]=(sel.time||'00:00').split(':').map(Number);const isLast=sel===all[0]&&dayDiff(sel.date,today())<=1;
  h='<div class="caprow"><span class="cap">'+(isLast?'LAST NIGHT':md(sel.date))+' · '+p2(H%12||12)+':'+p2(M)+' '+(H<12?'AM':'PM')+'</span><span class="cap">No.'+no+'</span></div><div class="dsu" style="font-size:26px;letter-spacing:5px;line-height:1.5;margin-top:14px;word-break:break-all">'+esc(sel.title)+'</div><div style="font-size:12.5px;line-height:2.1;letter-spacing:1px;color:#444;margin-top:14px;white-space:pre-wrap;word-break:break-word">'+esc(sel.body||'')+'</div><div class="tags" style="margin-top:14px">'+(sel.tags||[]).map((t,i)=>'<span class="tag'+(i===0?' on':'')+'">'+esc(t)+'</span>').join('')+'</div>'+
  '<div class="hr t" style="margin:18px 0 14px"></div><div style="display:flex;justify-content:space-between;align-items:flex-end"><div style="width:52%"><div class="cap">CLARITY</div><div class="prog" style="margin-top:12px"><i style="width:'+(sel.clarity||0)+'%"></i></div><div style="font-size:10px;color:#888;letter-spacing:1.5px;margin-top:8px">模糊 — 清晰</div></div><div style="text-align:right"><div class="cap">MOOD</div><div class="dots5" style="margin-top:10px;gap:6px">'+[1,2,3,4,5].map(i=>'<b style="width:16px;height:16px;cursor:default" class="'+(i===sel.mood?'on':'')+'"></b>').join('')+'</div></div></div>'+
  '<div style="text-align:right;margin-top:10px"><button class="obtn sm" data-act="edit">'+ico('edit')+'编辑</button></div>'}
 else h=emptyHTML('dreams','还没有记过梦','醒来的第一分钟，梦还在。<br>把它写下来，攒成一本只属于你的梦日记。');
 h+='<div class="hr t" style="margin:18px 0 14px"></div><div class="caprow" style="margin-bottom:8px"><span class="cap" style="display:flex;gap:10px"><span data-act="mprev">‹</span>'+MONTH_EN[P.m]+(P.y!==now.getFullYear()?' '+P.y:'')+'<span data-act="mnext">›</span></span><span class="cap">'+all.filter(x=>x.date.startsWith(P.y+'-'+p2(P.m+1))).length+' 个梦</span></div>'+calGrid(P.y,P.m,sel?sel.date:'',ds=>days.has(ds),{dimFuture:true});
 v.html(h);
 v.on('mprev',()=>{P.m--;if(P.m<0){P.m=11;P.y--}v.refresh()});v.on('mnext',()=>{P.m++;if(P.m>11){P.m=0;P.y++}v.refresh()});
 v.on('day',(el,d)=>{const ds=all.filter(x=>x.date===d.d);if(!ds.length){if(d.d<=today())dreamSheet({id:uid(),date:d.d,time:'07:00',clarity:50,mood:3,tags:[]},x=>{P.id=x&&x.id;v.refresh()});return}const i=ds.findIndex(x=>x.id===(sel&&sel.id));P.id=ds[(i+1)%ds.length].id;v.refresh();v.body.scrollTop=0});
 v.on('edit',()=>dreamSheet(sel,x=>{P.id=x?x.id:null;v.refresh()}));
 v.right('more',()=>menu('梦日记',[{l:'全部梦境（'+all.length+'）',fn:()=>push({t:'全部梦境',e:'ALL DREAMS',render(w){w.html(all.length?all.map(x=>'<div class="li" data-act="o" data-id="'+x.id+'"><div class="m"><div class="t">'+esc(x.title)+'</div><div class="s">'+esc((x.tags||[]).join(' · '))+'</div></div><span class="d">'+md(x.date)+'</span></div>').join(''):'<div class="sub">还没有梦。</div>');w.on('o',(el,d)=>{P.id=d.id;history.back()});w.cta(null)}})}]));
 v.cta('记录梦境',()=>dreamSheet(null,x=>{P.id=x&&x.id;v.refresh()}))}});

/* ================= 胶片机 ================= */
const ROLL=27;
const DEV_OPTS=[[60,'1小时'],[1440,'1天'],[4320,'3天']];
function curRoll(){const rs=list('rolls');let r=rs.find(x=>!x.devStart);return r}
app('film',{t:'胶片机',e:'FILM',icon:'film',render(v){const rs=list('rolls');let r=rs.find(x=>!x.collected);const devMins=setting('devMins',4320);
 const no=r?rs.length-rs.indexOf(r):rs.length+1;
 const done=rs.filter(x=>x.collected);
 const shoot=async()=>{const f=(await pickFile('image/*'))[0];if(!f)return;const b=await shrinkImage(f,1200);const id='film_'+uid();await Blob$.put(id,b);let rr=list('rolls');let cur=rr.find(x=>!x.collected&&!x.devStart);if(!cur){cur={id:uid(),iso:400,shots:[],created:Date.now()};rr.unshift(cur)}cur.shots.push({id,ts:Date.now()});DB.set('rolls',rr);const left=ROLL-cur.shots.length;toast(left?'咔嚓。还剩 '+cnNum(left)+' 张':'这卷拍完了，送去冲洗吧');v.refresh()};
 const sendDev=()=>{sheet({title:'送去冲洗',ok:null,html:'<div class="sub" style="margin-bottom:10px">冲洗需要时间。照片要等冲好才看得到。</div><div class="menu">'+DEV_OPTS.map(o=>'<button class="mi2" data-m="'+o[0]+'"><span>等 '+o[1]+'</span>'+ico('right')+'</button>').join('')+'</div>',onMount(b,close){b.onclick=e=>{const x=e.target.closest('[data-m]');if(!x)return;const rr=list('rolls');const c=rr.find(z=>z.id===r.id);c.devStart=Date.now();c.devReady=Date.now()+(+x.dataset.m)*6e4;DB.set('rolls',rr);setSetting('devMins',+x.dataset.m);close();toast('胶卷送去冲洗了');v.refresh()}}})};
 const n=r?r.shots.length:0;const dev=r&&r.devStart;const ready=dev&&Date.now()>=r.devReady;
 let h='<div class="caprow"><span class="cap">ROLL '+p2(no)+' · ISO '+(r?r.iso:400)+'</span><span class="cap">'+(dev?(ready?'冲好了':'冲洗中'):'')+'</span></div>'+
  '<div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:6px"><div><span class="num" style="font-size:80px;line-height:.9">'+n+'</span><span class="num" style="font-size:22px;color:#999"> / '+ROLL+'</span><div style="font-size:11px;color:#888;letter-spacing:2px;margin-top:8px">'+(dev?(ready?'可以取照片了':'还要等 <b class="dl">'+relLeft(r.devReady-Date.now())+'</b>'):(n<ROLL?'还剩'+cnNum(ROLL-n)+'张':'拍完了'))+'</div></div><div style="text-align:right;font-size:10.5px;color:#888;letter-spacing:1.5px;line-height:1.9">拍完后<br>冲洗要 <span style="font-size:14px;color:#1d1d1d">'+DEV_OPTS.find(o=>o[0]===devMins)[1]+'</span></div></div>'+
  '<div class="sq27" style="margin-top:16px">'+Array.from({length:ROLL},(_,i)=>'<i class="'+(i<n?'on':'')+'"></i>').join('')+'</div><div class="hr t" style="margin:16px 0 12px"></div>'+
  capRow('CONTACT SHEET',ready?'已冲洗 · '+n:'未冲洗 · '+n)+'<div class="sheet27" style="margin-top:10px">'+Array.from({length:ROLL},(_,i)=>i<n?'<div class="fr">'+(ready?'':'<b>'+(i+1)+'</b>')+'</div>':'<div class="fr no"></div>').join('')+'</div><div style="text-align:center;font-size:10.5px;color:#999;letter-spacing:2px;margin-top:10px">'+(n?'冲洗之前，看不到照片。':'按下快门，拍下第一张。')+'</div>';
 if(done.length)h+='<div class="sec">'+capRow('冲好的胶卷',done.length+' 卷')+'<div class="hr" style="margin-top:8px"></div>'+done.map(x=>'<div class="li" data-act="roll" data-id="'+x.id+'"><div class="ph" style="width:64px;height:48px"><img data-blob="'+(x.shots[0]&&x.shots[0].id)+'"></div><div class="m"><div class="t">ROLL '+p2(rs.length-rs.indexOf(x))+'</div><div class="s">'+x.shots.length+' 张 · 取回于 '+md(x.collected)+'</div></div></div>').join('')+'</div>';
 v.html(h);
 if(dev&&!ready)v.every(()=>{if(Date.now()>=r.devReady)v.refresh();else{const e=$('.dl',v.body);e&&(e.textContent=relLeft(r.devReady-Date.now()))}},15000);
 v.on('roll',(el,d)=>push(contactSheet27,{id:d.id}));
 if(!dev&&n<ROLL)v.cta(ico('cam')+'按快门',shoot);
 else if(!dev)v.cta('送去冲洗',sendDev);
 else if(!ready)v.cta('冲洗中 · '+relLeft(r.devReady-Date.now()),()=>toast('还在冲洗，再等等'),'ghost');
 else v.cta('取回照片',()=>{const rr=list('rolls');const c=rr.find(z=>z.id===r.id);c.collected=Date.now();DB.set('rolls',rr);push(contactSheet27,{id:c.id})});
 const items=[{l:'设置冲洗时间',fn:()=>sheet({title:'冲洗时间',ok:null,html:'<div class="menu">'+DEV_OPTS.map(o=>'<button class="mi2" data-m="'+o[0]+'"><span>'+o[1]+(o[0]===devMins?' ✓':'')+'</span></button>').join('')+'</div>',onMount(b,close){b.onclick=e=>{const x=e.target.closest('[data-m]');if(x){setSetting('devMins',+x.dataset.m);close();v.refresh()}}}})}];
 if(!dev&&n>0&&n<ROLL)items.push({l:'没拍完，提前冲洗',fn:sendDev});
 if(dev&&!ready)items.push({l:'取消冲洗（继续拍）',fn:()=>{const rr=list('rolls');const c=rr.find(z=>z.id===r.id);delete c.devStart;delete c.devReady;DB.set('rolls',rr);v.refresh()}});
 v.right('more',()=>menu('胶片机',items))}});
const contactSheet27={t:'印样',e:'CONTACT SHEET',render(v,P){const rs=list('rolls');const r=rs.find(x=>x.id===P.id);if(!r){v.html('');return}const no=rs.length-rs.indexOf(r);
 v.html(capRow('ROLL '+p2(no)+' · ISO '+r.iso,r.shots.length+' 张')+'<div class="sheet27" style="margin-top:12px;grid-template-columns:repeat(3,1fr)">'+r.shots.map((s,i)=>'<div class="fr" data-act="v" data-i="'+i+'"><img data-blob="'+s.id+'"><b style="color:#fff;text-shadow:0 0 2px #000">'+(i+1)+'</b></div>').join('')+'</div><div style="text-align:center;font-size:10.5px;color:#999;letter-spacing:2px;margin-top:10px">'+md(r.shots[0]?r.shots[0].ts:Date.now())+' — '+md(r.shots.length?r.shots[r.shots.length-1].ts:Date.now())+'</div>');
 v.on('v',(el,d)=>{const s=r.shots[+d.i];sheet({title:'No.'+(+d.i+1)+' · '+md(s.ts),ok:null,cancel:'关闭',html:'<img data-blob="'+s.id+'" style="width:100%;display:block;filter:sepia(.18) contrast(1.05) saturate(.8)"><div class="btnrow" style="margin-top:14px;justify-content:center"><button class="obtn sm" id="sv">存到相册 / 分享</button></div>',onMount(b){$('#sv',b).onclick=async()=>{const bl=await Blob$.get(s.id);const file=new File([bl],'tsukimidai_'+(+d.i+1)+'.jpg',{type:'image/jpeg'});if(navigator.canShare&&navigator.canShare({files:[file]})){navigator.share({files:[file]}).catch(()=>{})}else{const a=document.createElement('a');a.href=URL.createObjectURL(bl);a.download=file.name;a.click()}}}})});
 v.cta(null);v.right('more',()=>menu('这卷胶卷',[{l:'删除这卷',danger:true,fn:async()=>{if(await confirmBox('删除这卷胶卷和里面所有照片？','删除',true)){r.shots.forEach(s=>Blob$.del(s.id));remove('rolls',r.id);history.back()}}}]))}};

/* ================= 旧书 ================= */
const bookPct=b=>b.pages?clamp(Math.round((b.cur||0)/b.pages*100),0,100):(b.status==='done'?100:0);
function bookOfMonth(){const bs=list('books');return bs.find(b=>b.month===ym())||null}
function bookSheet(b,after){const isNew=!b;b=b||{id:uid(),status:'reading',cur:0,color:'w',foundDate:today(),notes:[],added:Date.now()};
 formSheet({title:isNew?'上架一本书':'编辑书',fields:[{k:'title',l:'书名',req:1,ph:'雪国'},{k:'author',l:'作者',ph:'川端康成'},{k:'pages',l:'总页数',t:'number',ph:'172'},{k:'cur',l:'读到第几页',t:'number'},{k:'status',l:'状态',t:'chips',o:[['reading','在读'],['done','读完'],['want','想读']]},{k:'color',l:'书脊颜色',t:'chips',o:[['w','白'],['g','灰'],['k','黑']]},{k:'where',l:'在哪里淘到',ph:'神保町 · 街角旧书店'},{k:'price',l:'价格（¥）',t:'number'},{k:'foundDate',l:'淘到的日期',t:'date'},{k:'extra',l:'这本书的特别之处',ph:'有笔记 · 铅笔'},{k:'isMonth',l:'设为本月一书',t:'toggle'}],data:Object.assign({},b,{isMonth:b.month===ym()}),
  onSave:x=>{if(x.isMonth){const bs=list('books');bs.forEach(o=>{if(o.month===ym()&&o.id!==b.id){o.month='';upsert('books',o)}})}const m=x.isMonth?ym():(b.month===ym()?'':b.month);delete x.isMonth;Object.assign(b,x,{month:m});if(b.pages&&b.cur>b.pages)b.cur=b.pages;upsert('books',b);after(b)},onDelete:isNew?null:()=>{remove('books',b.id);after(null)}})}
const bookDetail={t:'旧书',e:'BOOKS',render(v,P){const b=list('books').find(x=>x.id===P.id);if(!b){v.html('');v.cta(null);return}const pct=bookPct(b);
 v.html('<div style="display:flex;gap:18px"><div style="width:84px;height:120px;border:1.2px solid var(--ink);display:flex;align-items:center;justify-content:center;flex:none;'+(b.color==='k'?'background:#1d1d1d;color:#fff':b.color==='g'?'background:#e9e9e6':'')+'"><span class="vt dsu" style="font-size:18px;letter-spacing:6px;max-height:104px;overflow:hidden">'+esc(b.title.slice(0,5))+'</span></div><div style="flex:1;min-width:0"><div class="dsu" style="font-size:24px;letter-spacing:3px;line-height:1.3">'+esc(b.title)+'</div><div class="sub" style="margin-top:6px">'+esc(b.author||'')+'</div><div class="tags" style="margin-top:10px"><span class="tag on">'+({reading:'在读',done:'读完',want:'想读'})[b.status||'reading']+'</span>'+(b.month===ym()?'<span class="tag">本月一书</span>':'')+'</div></div></div>'+
  '<div class="sec"><div class="caprow"><span class="cap">PROGRESS</span><span class="num" style="font-size:13px">p.'+(b.cur||0)+(b.pages?' / '+b.pages:'')+' · '+pct+'%</span></div><div class="prog" style="margin-top:10px"><i style="width:'+pct+'%"></i></div><div style="display:flex;gap:8px;margin-top:12px;align-items:center"><input class="inp" id="pg" type="number" inputmode="numeric" placeholder="读到第几页" style="border-bottom:1px solid #ddd;flex:1"><button class="obtn sm fill" data-act="pg">更新</button><button class="obtn sm" data-act="plus10">+10 页</button></div></div>'+
  '<div class="sec">'+capRow('FOUND',md(b.foundDate))+'<div style="font-size:12.5px;letter-spacing:1px;line-height:2;margin-top:6px">'+esc(b.where||'—')+(b.price?' · ¥'+b.price:'')+(b.extra?'<br><span class="mut">'+esc(b.extra)+'</span>':'')+'</div></div>'+
  '<div class="sec">'+capRow('NOTES · 摘抄与笔记',(b.notes||[]).length+' 条')+'<div class="hr" style="margin-top:8px"></div>'+((b.notes||[]).length?b.notes.map((n,i)=>'<div class="li" data-act="note" data-i="'+i+'"><div class="m"><div style="font-size:13px;line-height:1.9;letter-spacing:1px;white-space:pre-wrap">'+esc(n.t)+'</div><div class="s">'+(n.page?'p.'+n.page+' · ':'')+md(n.date)+'</div></div></div>').join(''):'<div class="sub" style="padding:16px 0">读到喜欢的句子，抄下来吧。</div>')+'</div>');
 const setPg=n=>{b.cur=b.pages?clamp(n,0,b.pages):Math.max(0,n);if(b.pages&&b.cur>=b.pages)b.status='done';else if(b.status==='want'&&b.cur>0)b.status='reading';upsert('books',b);v.refresh()};
 v.on('pg',()=>{const x=$('#pg',v.body).value;if(x==='')return toast('填个页数');setPg(+x)});v.on('plus10',()=>setPg((b.cur||0)+10));
 const noteSheet=(i)=>{const n=i==null?{t:'',page:b.cur||'',date:today()}:b.notes[i];formSheet({title:i==null?'抄一段':'编辑笔记',fields:[{k:'t',l:'句子 / 想法',t:'textarea',rows:5,req:1},{k:'page',l:'页码',t:'number'}],data:n,onSave:x=>{Object.assign(n,x);b.notes=b.notes||[];if(i==null)b.notes.unshift(n);upsert('books',b);v.refresh()},onDelete:i==null?null:()=>{b.notes.splice(i,1);upsert('books',b);v.refresh()}})};
 v.on('note',(el,d)=>noteSheet(+d.i));
 v.right('edit',()=>bookSheet(b,x=>x?v.refresh():history.back()));v.cta('抄一段',()=>noteSheet(null))}};
app('books',{t:'旧书',e:'BOOKS',icon:'books',detail:bookDetail,render(v){const bs=list('books');
 if(!bs.length){v.html(emptyHTML('books','书架还空着','在旧书店淘到的、正在读的、想读的，<br>一本一本放上来。','上架第一本','add'));v.on('add',()=>bookSheet(null,b=>v.refresh()));v.right('plus',()=>bookSheet(null,()=>v.refresh()));v.cta(null);return}
 const sorted=bs.slice().sort((a,b)=>(a.added||0)-(b.added||0));
 const sp=sorted.map(b=>{const r=rng(b.id);const h=86+Math.floor(r()*36),w=22+Math.floor(r()*12)+(b.title.length>4?4:0);return '<div class="spine '+(b.color==='k'?'dk':b.color==='g'?'gy':'')+'" style="height:'+h+'px;width:'+w+'px" data-act="open" data-id="'+b.id+'"><span>'+esc(b.title)+'</span></div>'}).join('');
 const finds=bs.slice().sort((a,b)=>(b.foundDate||'').localeCompare(a.foundDate||''));
 v.html(capRow('SHELF',bs.length+' 本')+'<div class="spines" style="margin-top:12px">'+sp+'</div><div class="sec">'+capRow('RECENT FINDS','')+finds.slice(0,30).map(b=>'<div class="li" data-act="open" data-id="'+b.id+'"><div class="m"><div class="t ell">'+esc(b.title)+(b.author?' · '+esc(b.author):'')+'</div><div class="s ell">'+esc([b.where,b.price?'¥'+b.price:'',b.extra].filter(Boolean).join(' · ')||({reading:'在读',done:'读完',want:'想读'})[b.status||'reading'])+'</div><div class="prog" style="margin-top:8px;width:60%"><i style="width:'+bookPct(b)+'%"></i></div></div><span class="d">'+md(b.foundDate)+'</span></div>').join('')+'</div>');
 v.on('open',(el,d)=>push(bookDetail,{id:d.id}));v.right('plus',()=>bookSheet(null,()=>v.refresh()));v.cta('上架一本书',()=>bookSheet(null,()=>v.refresh()))}});

/* ================= 散步 ================= */
const WALK_TAGS=['白猫','旧信箱','鲷鱼烧店','晚霞','落叶','路灯','小狗','河','神社','面包香'];
function geoDist(a,b){const R=6371000,dl=(b[0]-a[0])*RAD,dn=(b[1]-a[1])*RAD;const x=Math.sin(dl/2)**2+Math.cos(a[0]*RAD)*Math.cos(b[0]*RAD)*Math.sin(dn/2)**2;return 2*R*Math.asin(Math.sqrt(x))}
let walkWatch=null;
function walkStartGeo(){if(!navigator.geolocation||walkWatch!=null)return;walkWatch=navigator.geolocation.watchPosition(p=>{const w=DB.get('walkNow',null);if(!w)return;const pt=[+p.coords.latitude.toFixed(6),+p.coords.longitude.toFixed(6)];if(p.coords.accuracy>60)return;const r=w.route||[];const last=r[r.length-1];if(!last||geoDist(last,pt)>6){if(last)w.dist=(w.dist||0)+geoDist(last,pt);r.push(pt);w.route=r;w.geo=true;DB.set('walkNow',w)}},e=>{const w=DB.get('walkNow',null);if(w&&!w.geoErr){w.geoErr=e.code===1?'没有定位权限，结束时手动填步数':'定位不可用';DB.set('walkNow',w)}},{enableHighAccuracy:true,maximumAge:5000,timeout:20000})}
function walkStopGeo(){if(walkWatch!=null&&navigator.geolocation)navigator.geolocation.clearWatch(walkWatch);walkWatch=null}
function routeSVG(route,w,h){if(!route||route.length<2)return '';let mnx=1e9,mxx=-1e9,mny=1e9,mxy=-1e9;const pts=route.map(p=>[p[1]*Math.cos(p[0]*RAD),-p[0]]);pts.forEach(p=>{mnx=Math.min(mnx,p[0]);mxx=Math.max(mxx,p[0]);mny=Math.min(mny,p[1]);mxy=Math.max(mxy,p[1])});const s=Math.min((w-40)/Math.max(1e-9,mxx-mnx),(h-40)/Math.max(1e-9,mxy-mny));const ox=(w-(mxx-mnx)*s)/2,oy=(h-(mxy-mny)*s)/2;const xy=pts.map(p=>[(p[0]-mnx)*s+ox,(p[1]-mny)*s+oy]);
 const d=xy.map((p,i)=>(i?'L':'M')+p[0].toFixed(1)+' '+p[1].toFixed(1)).join('');const a=xy[0],b=xy[xy.length-1];
 return '<path d="'+d+'" fill="none" stroke="#e1e1de" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"/><path d="'+d+'" fill="none" stroke="#1d1d1d" stroke-width="1.4" stroke-dasharray="3 4" stroke-linecap="round"/><circle cx="'+a[0]+'" cy="'+a[1]+'" r="4" fill="#fafaf8" stroke="#1d1d1d" stroke-width="1.4"/><circle cx="'+b[0]+'" cy="'+b[1]+'" r="4.5" fill="#1d1d1d"/>'}
app('walk',{t:'散步',e:'WALK',icon:'walk',render(v){const ws=list('walks');const now=DB.get('walkNow',null);const goal=setting('walkGoal',10000);
 const td=ws.filter(w=>w.date===today());const steps=td.reduce((s,w)=>s+(w.steps||0),0);const dist=td.reduce((s,w)=>s+(w.dist||0),0);const mins=td.reduce((s,w)=>s+Math.round((w.dur||0)/60),0);
 const last=ws[0];let h;
 if(now){walkStartGeo();const el=(Date.now()-now.start)/1000;const est=Math.round((now.dist||0)/0.7);
  h='<div class="caprow"><span class="cap">WALKING</span><span class="cap">'+hm(now.start)+' 出发</span></div><div class="num wt" style="font-size:80px;line-height:1;margin-top:10px">'+fmtDur(el)+'</div><div class="sub" style="margin-top:6px">'+(now.geo?'GPS 记录中 · <b class="wd">'+((now.dist||0)/1000).toFixed(2)+'</b> km · 约 <b class="we">'+fmtN(est)+'</b> 步':esc(now.geoErr||'正在请求定位…（不允许也没关系，结束时手动填步数）'))+'</div>'+
   '<div class="sec">'+capRow('ROUTE','')+'<svg viewBox="0 0 338 150" style="width:100%;background:#f3f3f1;margin-top:8px;display:block">'+(routeSVG(now.route,338,150)||'<text x="169" y="80" text-anchor="middle" font-size="11" fill="#aaa" letter-spacing="2">走一走，路线会出现在这里</text>')+'</svg></div>'+
   '<div class="sec">'+capRow('发现的东西',(now.tags||[]).length+'')+'<div class="tags" style="margin-top:10px">'+(now.tags||[]).map(t=>'<span class="tag on">'+esc(t)+'</span>').join('')+'</div><div style="display:flex;gap:8px;margin-top:12px"><input class="inp" id="ft" type="text" placeholder="看到了什么？" enterkeyhint="done" style="border-bottom:1px solid #ddd;flex:1"><button class="obtn sm" data-act="ft">记下</button></div><div class="tags" style="margin-top:10px">'+WALK_TAGS.filter(t=>!(now.tags||[]).includes(t)).slice(0,6).map(t=>'<span class="tag" data-act="qt" data-t="'+t+'">+ '+t+'</span>').join('')+'</div></div>';
  v.html(h);
  const addT=t=>{t=(t||'').trim();if(!t)return;const w=DB.get('walkNow',null);w.tags=w.tags||[];if(!w.tags.includes(t))w.tags.push(t);DB.set('walkNow',w);v.refresh()};
  v.on('ft',()=>addT($('#ft',v.body).value));$('#ft',v.body).onkeydown=e=>{if(e.key==='Enter')addT(e.target.value)};v.on('qt',(el,d)=>addT(d.t));
  let lastLen=(now.route||[]).length;v.every(()=>{const w=DB.get('walkNow',null);if(!w)return;const e=$('.wt',v.body);e&&(e.textContent=fmtDur((Date.now()-w.start)/1000));if((w.route||[]).length!==lastLen||(!!w.geoErr!==!!now.geoErr)){lastLen=(w.route||[]).length;v.refresh()}},1000);
  v.cta('结束散步',()=>{const w=DB.get('walkNow',null);const dur=(Date.now()-w.start)/1000;const est=w.geo?Math.round((w.dist||0)/0.7):'';
   formSheet({title:'散步结束 · '+fmtDur(dur),fields:[{k:'steps',l:w.geo?'步数（按 GPS 距离估算，可以改）':'走了多少步（看看手机的健康 App）',t:'number',ph:'3000'},{k:'tags',l:'发现的东西',t:'tags',sug:WALK_TAGS},{k:'name',l:'给这条路起个名字',ph:'河边小路'},{k:'note',l:'一句话',t:'textarea',rows:2}],data:{steps:est,tags:w.tags||[]},ok:'保存',onSave:x=>{walkStopGeo();upsert('walks',{id:uid(),date:ymd(new Date(w.start)),start:w.start,dur,dist:w.dist||(x.steps?x.steps*0.7:0),steps:+x.steps||0,route:w.route||[],tags:x.tags,name:x.name,note:x.note,geo:!!w.geo});DB.del('walkNow');toast('散步记下了');v.refresh()}})});
  v.right('more',()=>menu('散步中',[{l:'放弃这次散步',danger:true,fn:async()=>{if(await confirmBox('不保存这次散步？','放弃',true)){walkStopGeo();DB.del('walkNow');v.refresh()}}}]));return}
 h='<div class="caprow"><span class="cap">TODAY</span><span class="cap">'+hm(new Date())+'</span></div><div style="margin-top:8px"><span class="num" style="font-size:72px;line-height:1">'+fmtN(steps)+'</span><span style="font-size:11px;color:#888;margin-left:6px">步</span></div><div class="prog" style="margin-top:12px"><i style="width:'+clamp(steps/goal*100,0,100)+'%"></i></div><div class="sub" style="margin-top:8px">目标 '+fmtN(goal)+' 步 · '+(dist/1000).toFixed(1)+' km · '+mins+' 分钟</div>';
 if(last)h+='<div class="sec">'+capRow('ROUTE',esc(last.name||md(last.date)))+'<svg viewBox="0 0 338 150" style="width:100%;background:#f3f3f1;margin-top:8px;display:block">'+(routeSVG(last.route,338,150)||'<text x="169" y="80" text-anchor="middle" font-size="11" fill="#aaa" letter-spacing="2">这次没有 GPS 路线</text>')+'</svg></div><div class="sec">'+capRow('发现的东西','')+'<div class="tags" style="margin-top:10px">'+((last.tags||[]).length?last.tags.map(t=>'<span class="tag">'+esc(t)+'</span>').join(''):'<span class="sub">这次什么也没记</span>')+'</div></div>';
 h+=ws.length?'<div class="sec">'+capRow('散步记录',ws.length+' 次')+'<div class="hr" style="margin-top:8px"></div>'+ws.slice(0,40).map(w=>'<div class="li" data-act="w" data-id="'+w.id+'"><div class="m"><div class="t">'+esc(w.name||'散步')+' · '+fmtN(w.steps)+' 步</div><div class="s">'+Math.round(w.dur/60)+' 分钟 · '+((w.dist||0)/1000).toFixed(1)+' km'+((w.tags||[]).length?' · '+esc(w.tags.join('、')):'')+'</div></div><span class="d">'+md(w.date)+'</span></div>').join('')+'</div>':'<div class="sub" style="text-align:center;padding:40px 0 0;line-height:2">还没有散步记录。<br>出门走走，看看路上会遇见什么。</div>';
 v.html(h);
 v.on('w',(el,d)=>{const w=ws.find(x=>x.id===d.id);formSheet({title:'散步 · '+md(w.date),fields:[{k:'name',l:'路名'},{k:'steps',l:'步数',t:'number'},{k:'tags',l:'发现的东西',t:'tags',sug:WALK_TAGS},{k:'note',l:'一句话',t:'textarea',rows:2}],data:w,onSave:x=>{Object.assign(w,x);upsert('walks',w);v.refresh()},onDelete:()=>{remove('walks',w.id);v.refresh()}})});
 v.right('more',()=>menu('散步',[{l:'设置每日目标（'+fmtN(goal)+' 步）',fn:()=>formSheet({title:'每日目标',fields:[{k:'g',l:'步数',t:'number'}],data:{g:goal},onSave:x=>{if(x.g>0)setSetting('walkGoal',x.g);v.refresh()}})},{l:'不出门，直接补记一次',fn:()=>formSheet({title:'补记散步',fields:[{k:'date',l:'日期',t:'date'},{k:'mins',l:'走了多少分钟',t:'number'},{k:'steps',l:'步数',t:'number',req:1},{k:'tags',l:'发现的东西',t:'tags',sug:WALK_TAGS},{k:'name',l:'路名'}],data:{date:today()},onSave:x=>{upsert('walks',{id:uid(),date:x.date,start:pd(x.date).getTime(),dur:(x.mins||0)*60,dist:(x.steps||0)*0.7,steps:+x.steps||0,route:[],tags:x.tags,name:x.name});v.refresh()}})}]));
 v.cta('开始散步',()=>{DB.set('walkNow',{start:Date.now(),route:[],dist:0,tags:[]});walkStartGeo();v.refresh()})}});

/* ================= 俳句本 ================= */
function moraCount(s){s=(s||'').replace(/\s+/g,' ').trim();if(!s)return 0;let n=0;const small='ゃゅょぁぃぅぇぉゎャュョァィゥェォヮ';const words=s.match(/[A-Za-z']+/g)||[];words.forEach(w=>{const g=w.toLowerCase().replace(/e$/,'').match(/[aeiouy]+/g);n+=Math.max(1,g?g.length:1)});
 for(const ch of s.replace(/[A-Za-z']+/g,'')){if(/[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff]/.test(ch)&&!small.includes(ch))n++;else if(/[0-9]/.test(ch))n++}return n}
app('haiku',{t:'俳句本',e:'HAIKU',icon:'haiku',render(v){const hs=list('haiku');const J=jqAround();const si=seasonOf(J.cur.i);const top=hs[0];
 let h=capRow('今日一句',SEAS[si]+' · '+J.cur.name);
 if(top)h+='<div class="hk" style="margin-top:22px" data-act="view" data-id="'+top.id+'"><div>'+esc(top.l1)+'</div><div>'+esc(top.l2)+'</div><div>'+esc(top.l3)+'</div></div><div style="text-align:center;font-size:10.5px;letter-spacing:3px;color:#888;margin-top:18px">'+moraCount(top.l1)+' · '+moraCount(top.l2)+' · '+moraCount(top.l3)+'　　季语 · '+esc(top.kigo||'无')+'</div>';
 else h+=emptyHTML('haiku','还没有写过俳句','五 · 七 · 五，再放进一个季语。<br>把今天看到的一瞬间，留成三行。');
 if(hs.length)h+='<div class="sec">'+capRow('俳句本',hs.length+' 句')+'<div class="hr t" style="margin-top:8px"></div>'+hs.map(x=>'<div class="li" data-act="view" data-id="'+x.id+'"><div class="m"><div class="t" style="letter-spacing:2px">'+esc(x.l1)+' '+esc(x.l2)+' '+esc(x.l3)+'</div><div class="s">'+md(x.date)+(x.kigo?' · 季语 '+esc(x.kigo):'')+'</div></div></div>').join('')+'</div>';
 v.html(h);
 v.on('view',(el,d)=>{const x=hs.find(z=>z.id===d.id);sheet({title:md(x.date),ok:null,cancel:'关闭',html:'<div class="hk" style="margin:20px 0;font-size:22px;min-height:220px"><div>'+esc(x.l1)+'</div><div>'+esc(x.l2)+'</div><div>'+esc(x.l3)+'</div></div><div style="text-align:center" class="sub">季语 · '+esc(x.kigo||'无')+'</div><div class="btnrow" style="justify-content:center;margin-top:18px"><button class="obtn sm" id="he">编辑</button><button class="obtn sm" id="hd" style="color:#a33;border-color:#e0c9c9">删除</button></div>',onMount(b,close){$('#he',b).onclick=()=>{close();push(haikuEdit,{id:x.id})};$('#hd',b).onclick=async()=>{if(await confirmBox('删除这一句？','删除',true)){remove('haiku',x.id);close();v.refresh()}}}})});
 v.cta('写一句',()=>push(haikuEdit))}});
const haikuEdit={t:'写一句',e:'HAIKU',render(v,P){const x=P.id?list('haiku').find(z=>z.id===P.id):null;const d=x||{l1:'',l2:'',l3:'',kigo:''};const tg=[5,7,5];
 v.html(['l1','l2','l3'].map((k,i)=>'<div class="fld"><label>第'+'一二三'[i]+'行 · '+tg[i]+'<span class="cnt" data-c="'+k+'" style="float:right">0 / '+tg[i]+'</span></label><input type="text" data-k="'+k+'" value="'+esc(d[k])+'" placeholder="'+['雪无声','茶杯的那一边','热气升'][i]+'"></div>').join('')+'<div class="fld"><label>季语</label><div style="display:flex;gap:8px;align-items:center"><input type="text" data-k="kigo" value="'+esc(d.kigo)+'" placeholder="从季语本里挑一个" style="flex:1"><button class="obtn sm" data-act="pick">挑一个</button></div></div><div class="flab" style="margin-top:18px">竖排预览</div><div class="hk" id="pv" style="background:#fff;border:1px solid #eee;padding:20px 0;min-height:200px"></div><div class="sub" style="margin-top:8px">汉字和假名各算一音；英文按音节计。只是参考，不必死守。</div>');
 const upd=()=>{const vals={};['l1','l2','l3'].forEach((k,i)=>{const val=$('[data-k="'+k+'"]',v.body).value;vals[k]=val;const c=moraCount(val);const e=$('[data-c="'+k+'"]',v.body);e.textContent=c+' / '+tg[i];e.className='cnt'+(c===tg[i]?' ok':'')});$('#pv',v.body).innerHTML='<div>'+esc(vals.l1)+'</div><div>'+esc(vals.l2)+'</div><div>'+esc(vals.l3)+'</div>'};v.body.oninput=upd;upd();
 v.on('pick',()=>kigoPicker(w=>{$('[data-k="kigo"]',v.body).value=w}));
 v.cta('收进俳句本',()=>{const o=readFields(v.body,[{k:'l1'},{k:'l2'},{k:'l3'},{k:'kigo'}]);if(!o.l1&&!o.l2&&!o.l3)return toast('先写一句吧');const it=Object.assign(x||{id:uid(),date:today()},o);upsert('haiku',it);toast('收进俳句本了');history.back()})}};

/* ================= 设置 ================= */
const FONTS=[['hei','黑体'],['song','宋体'],['kai','楷体']];
function applySettings(){const b=document.body;b.classList.toggle('wall-grid',setting('wall','white')==='grid');b.classList.remove('f-song','f-kai');const f=setting('font','hei');if(f!=='hei')b.classList.add('f-'+f)}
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
  row('wall','壁纸',setting('wall','white')==='grid'?'方格':'白')+row('font','字体',FONTS.find(f=>f[0]===setting('font','hei'))[1])+row('jq','显示节气',setting('showJieqi',true)?'开启':'关闭')+row('city','天气城市',city?esc(city.name):'未设置')+row('mwx','手动填写天气',Weather.get()&&Weather.get().src==='manual'?'已填写':'')+row('api','API',api.key?esc(api.model||'已连接'):'未连接')+row('splash','开场动画',setting('splash',true)?'每次打开':'关闭')+row('backup','备份','导出 / 导入')+row('about','关于本应用','v'+VER)+
  '<button class="srow" data-act="wipe" style="color:#a33;margin-top:20px"><span>清除全部数据</span><span></span></button>');
 v.on('name',()=>formSheet({title:'名字',fields:[{k:'name',l:'你的名字',ph:'宝宝'},{k:'mono',l:'字母章（一个字或字母）',ph:'Y'}],data:{name:s.name,mono:s.mono},onSave:x=>{setSetting('name',x.name);setSetting('mono',(x.mono||'').slice(0,2));v.refresh()}}));
 v.on('wall',()=>{setSetting('wall',setting('wall','white')==='grid'?'white':'grid');applySettings();v.refresh()});
 v.on('font',()=>menu('字体',FONTS.map(f=>({l:f[1]+(f[0]===setting('font','hei')?'  ✓':''),fn:()=>{setSetting('font',f[0]);applySettings();v.refresh()}}))));
 v.on('jq',()=>{setSetting('showJieqi',!setting('showJieqi',true));v.refresh()});
 v.on('city',()=>Weather.citySheet(()=>v.refresh()));v.on('mwx',()=>Weather.manualSheet(()=>v.refresh()));
 v.on('splash',()=>{setSetting('splash',!setting('splash',true));v.refresh()});
 v.on('api',()=>formSheet({title:'API 连接',top:'<div class="sub" style="padding:8px 0 4px">填写任意 OpenAI 兼容接口。只在你手动点按钮（笔友回信、星象解读）时才会调用，Key 只保存在这台手机里。</div>',fields:[{k:'base',l:'Base URL',t:'url',ph:'https://api.openai.com/v1'},{k:'key',l:'API Key',t:'password',ph:'sk-...'},{k:'model',l:'模型',ph:'gpt-4o-mini'}],data:api,bottom:'<button class="obtn" id="apit" style="margin-top:16px;width:100%">测试连接</button>'+(api.key?'<button class="del" id="apid">断开连接</button>':''),
  onMount(b,close){const F=[{k:'base'},{k:'key'},{k:'model'}];$('#apit',b).onclick=async e=>{const x=readFields(b,F);if(!x.base||!x.key||!x.model)return toast('三项都要填');setSetting('api',x);e.target.innerHTML='<span class="spin" style="border-color:#1d1d1d;border-right-color:transparent"></span>';const r=await callModel([{role:'user',content:'用五个字以内回复：你好'}],20);e.target.textContent='测试连接';if(r)toast('连接成功：'+r.slice(0,20))};const d=$('#apid',b);d&&(d.onclick=()=>{setSetting('api',{});close();v.refresh()})},
  onSave:x=>{setSetting('api',x);toast(x.key?'已保存':'已清空');v.refresh()}}));
 v.on('backup',()=>menu('备份',[{l:'导出（文字数据）',fn:()=>exportData(false)},{l:'导出（含照片与录音，较大）',fn:()=>exportData(true)},{l:'从备份文件导入',fn:importData}]));
 v.on('about',()=>sheet({title:'关于本应用',ok:null,cancel:'关闭',html:'<div style="text-align:center;padding:16px 0 10px"><div class="mono" style="width:64px;height:64px;font-size:30px;margin:0 auto;font-family:var(--dsp)">月</div><div class="dsp" style="font-size:24px;letter-spacing:8px;margin-top:14px">月見台</div><div class="cap" style="margin-top:6px">TSUKIMIDAI · v'+VER+'</div></div><div class="sub" style="line-height:2.1;margin-top:10px">一本放在手机里的小杂志。二十四节气与月相在手机上实时计算；天气来自 Open-Meteo。所有记录都只保存在这台设备的浏览器里（localStorage 与 IndexedDB），不会上传。换手机或清理 Safari 前，记得在「备份」里导出。<br>字体：Instrument Serif、Quicksand、Noto Sans SC、站酷小薇（均为 SIL OFL 开源字体，已按需裁剪）。</div>'}));
 v.on('wipe',async()=>{if(await confirmBox('清除这台设备上月見台的全部记录、照片和录音？无法恢复。','全部清除',true)){DB.keys().forEach(k=>DB.del(k));await Blob$.clear();toast('已清除');setTimeout(()=>location.reload(),600)}});
 v.cta(null)}});

/* ================= 月龄 ================= */
app('moon',{t:'月龄',e:'MOON',icon:'moon',render(v,P){const now=new Date();if(P.y==null){P.y=now.getFullYear();P.m=now.getMonth()}const mi=moonInfo();
 const ms0=new Date(P.y,P.m,1).getTime(),ms1=new Date(P.y,P.m+1,1).getTime();const ev=moonEvents(ms0,ms1);const notes=list('moonNotes');const nd=new Set(notes.map(n=>n.date));
 const firstOf=t=>ev.find(e=>e.t===t);
 v.html('<div style="display:flex;justify-content:center;padding:6px 0 0">'+moonSVG(mi.age,150,1.2)+'</div><div class="num" style="text-align:center;font-size:40px;margin-top:16px;line-height:1">'+mi.age.toFixed(1)+'</div><div style="text-align:center;font-size:15px;letter-spacing:5px;margin-top:10px">'+mi.name+' · '+mi.alias+'</div><div style="text-align:center;font-size:10.5px;color:#888;letter-spacing:2px;margin-top:6px">'+mi.nextTxt+(mi.nextFull?' · 满月 '+md(mi.nextFull.ms):'')+' · 照亮 '+Math.round(mi.illum*100)+'%</div>'+
  '<div class="hr t" style="margin:20px 0 12px"></div><div class="caprow"><span class="cap" style="display:flex;gap:10px"><span data-act="mprev">‹</span>'+MONTH_EN[P.m]+(P.y!==now.getFullYear()?' '+P.y:'')+'<span data-act="mnext">›</span></span><span class="cap">月相</span></div><div class="moonrow" style="margin-top:14px">'+[0,1,2,3].map(t=>{const e=firstOf(t);const ag=[0.2,7.4,14.8,22.1][t];return '<div><div style="display:flex;justify-content:center">'+moonSVG(ag,24,1)+'</div><b>'+PH_N[t]+'</b><i>'+(e?md(e.ms):'—')+'</i></div>'}).join('')+'</div>'+
  '<div class="sec">'+calGrid(P.y,P.m,'',ds=>nd.has(ds),{act:'day',cell:(ds,d)=>{const t=pd(ds).getTime()+12*3600e3;const ag=(()=>{const e=moonEvents(t-31*864e5,t).filter(x=>x.t===0).pop();return e?(t-e.ms)/864e5:0})();return '<span style="display:block;transform:scale(.55);margin:-6px 0 -8px">'+moonSVG(ag,26,1.3)+'</span><span style="font-size:11px">'+d+'</span>'}})+'</div>'+
  '<div class="sec">'+capRow('赏月笔记',notes.length+' 篇')+'<div class="hr" style="margin-top:8px"></div>'+(notes.length?notes.sort((a,b)=>b.date.localeCompare(a.date)).map(n=>'<div class="li" data-act="note" data-id="'+n.id+'"><div style="flex:none">'+moonSVG(n.age||0,28,1)+'</div><div class="m"><div class="t">'+esc(n.seen||'')+(n.place?' · '+esc(n.place):'')+'</div><div class="s" style="white-space:pre-wrap">'+esc(n.t||'')+'</div></div><span class="d">'+md(n.date)+'</span></div>').join(''):'<div class="sub" style="padding:16px 0;line-height:2">今晚抬头看看月亮，<br>写下你看到的样子。</div>')+'</div>');
 v.on('mprev',()=>{P.m--;if(P.m<0){P.m=11;P.y--}v.refresh()});v.on('mnext',()=>{P.m++;if(P.m>11){P.m=0;P.y++}v.refresh()});
 const ns=(n,date)=>{const isNew=!n;n=n||{id:uid(),date:date||today(),seen:'看到了'};formSheet({title:isNew?'记一笔赏月':'赏月笔记',fields:[{k:'date',l:'日期',t:'date'},{k:'seen',l:'月亮',t:'chips',o:['看到了','被云遮住','没看到']},{k:'place',l:'在哪里看',ph:'阳台'},{k:'t',l:'看到的样子',t:'textarea',rows:4,ph:'像一片薄薄的柚子皮……'}],data:n,onSave:x=>{Object.assign(n,x);const t=pd(n.date).getTime()+21*3600e3;const e=moonEvents(t-31*864e5,t).filter(z=>z.t===0).pop();n.age=e?(t-e.ms)/864e5:0;upsert('moonNotes',n);v.refresh()},onDelete:isNew?null:()=>{remove('moonNotes',n.id);v.refresh()}})};
 v.on('note',(el,d)=>ns(notes.find(x=>x.id===d.id)));v.on('day',(el,d)=>{const n=notes.find(x=>x.date===d.d);ns(n,d.d)});
 v.cta('记一笔赏月',()=>ns(null))}});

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

/* ================= 时刻表 ================= */
function parseTimes(s,base){const out=[];const re=/(\d{1,2})[:：.](\d{2})\s*([^\s\d,，、:：.]*)/g;let m;while((m=re.exec(s||''))){const h=+m[1],mi=+m[2];if(h>27||mi>59)continue;const suf=m[3]||'';const k=/^快/.test(suf)?'快车':/^特/.test(suf)?'特快':/^慢/.test(suf)?'慢车':/^末/.test(suf)?'末班':(suf||base||'普通');out.push({t:p2(h)+':'+p2(mi),k})}return out.sort((a,b)=>a.t.localeCompare(b.t)).filter((x,i,a)=>!i||a[i-1].t!==x.t)}
const timesText=ts=>(ts||[]).map(x=>x.t+(x.k==='快车'?'快':x.k==='特快'?'特':x.k==='末班'?'末':'')).join(' ');
function trainNext(){const T=DB.get('train',{stations:[]});const st=T.stations.find(s=>s.id===T.active)||T.stations[0];if(!st)return {st:null,list:[]};const di=T.dir||0;const d=st.dirs[di]||st.dirs[0];const now=new Date();const cur=p2(now.getHours())+':'+p2(now.getMinutes());return {st,dir:d,di,dirName:d.name,list:(d.times||[]).filter(x=>x.t>cur||(x.t===cur&&now.getSeconds()<30))}}
function trainLeft(x,short){const now=new Date();const [h,m]=x.t.split(':').map(Number);const t=new Date(now.getFullYear(),now.getMonth(),now.getDate(),h,m);const s=Math.max(0,Math.round((t-now)/1000));if(s<60)return '马上到站';const mm=Math.floor(s/60);if(short)return (mm>=60?Math.floor(mm/60)+'时'+(mm%60)+'分':mm+'分钟')+'后';return '还有'+(mm>=60?Math.floor(mm/60)+'小时':'')+(mm%60)+'分钟'}
function stationSheet(st,after){const isNew=!st;st=st||{id:uid(),name:'',dirs:[{name:'上行',plat:'',times:[]},{name:'下行',plat:'',times:[]}]};
 formSheet({title:isNew?'添加我的车站':'编辑车站',top:'<div class="sub" style="padding:6px 0">把站牌上的时刻抄进来，用空格隔开。快车在时间后面加「快」，特快加「特」，例：<span class="num">07:12 07:24快 07:31</span></div>',fields:[{k:'name',l:'车站名',req:1,ph:'最近的车站'},{k:'base',l:'没标记的车次叫',t:'chips',o:['普通','慢车','各停'],d:'慢车'},{k:'d0',l:'方向一 名称',ph:'上行'},{k:'p0',l:'方向一 站台',ph:'3号站台'},{k:'t0',l:'方向一 时刻',t:'textarea',rows:4,ph:'06:12 06:24快 06:31 …'},{k:'d1',l:'方向二 名称',ph:'下行'},{k:'p1',l:'方向二 站台',ph:'4号站台'},{k:'t1',l:'方向二 时刻',t:'textarea',rows:4}],
  data:{name:st.name,base:st.base||'慢车',d0:st.dirs[0].name,p0:st.dirs[0].plat,t0:timesText(st.dirs[0].times),d1:st.dirs[1].name,p1:st.dirs[1].plat,t1:timesText(st.dirs[1].times)},
  onSave:x=>{st.name=x.name;st.base=x.base||'慢车';st.dirs=[{name:x.d0||'上行',plat:x.p0,times:parseTimes(x.t0,st.base)},{name:x.d1||'下行',plat:x.p1,times:parseTimes(x.t1,st.base)}];const T=DB.get('train',{stations:[]});const i=T.stations.findIndex(s=>s.id===st.id);if(i>=0)T.stations[i]=st;else T.stations.push(st);T.active=st.id;DB.set('train',T);toast('已保存 '+(st.dirs[0].times.length+st.dirs[1].times.length)+' 个车次');after()},
  onDelete:isNew?null:()=>{const T=DB.get('train',{stations:[]});T.stations=T.stations.filter(s=>s.id!==st.id);T.active=T.stations[0]&&T.stations[0].id;DB.set('train',T);after()}})}
app('train',{t:'时刻表',e:'TIMETABLE',icon:'train',render(v){const T=DB.get('train',{stations:[]});const tn=trainNext();
 if(!tn.st){v.html(emptyHTML('train','还没有时刻表','把你常坐那一站的时刻抄进来，<br>桌面上就会倒数下一班车。','添加我的车站','add'));v.on('add',()=>stationSheet(null,()=>v.refresh()));v.cta(null);v.right('plus',()=>stationSheet(null,()=>v.refresh()));return}
 const st=tn.st,di=tn.di,d=tn.dir;const nx=tn.list[0];const now=new Date();const cur=p2(now.getHours())+':'+p2(now.getMinutes());
 const byH={};(d.times||[]).forEach(x=>{const h=x.t.slice(0,2);(byH[h]=byH[h]||[]).push(x)});
 v.html('<div class="seg">'+st.dirs.map((x,i)=>'<span class="tag'+(i===di?' on':'')+'" data-act="dir" data-i="'+i+'">'+esc(x.name)+'</span>').join('')+'</div><div class="caprow" style="margin-top:14px"><span class="cap">下一班车</span><span class="cap">'+esc(st.name)+'</span></div>'+
  (nx?'<div class="num" style="font-size:88px;line-height:1;margin-top:8px;letter-spacing:-1px">'+nx.t+'</div><div style="font-size:11px;color:#777;letter-spacing:2px;margin-top:10px">'+esc(nx.k)+(d.plat?' · '+esc(d.plat):'')+' · <b class="tl" style="font-weight:500;color:#1d1d1d">'+trainLeft(nx)+'</b></div>':'<div class="num" style="font-size:88px;line-height:1;margin-top:8px;color:#ccc">--:--</div><div class="sub">今天没有更多车次了，明天见。</div>')+
  '<div class="hr t" style="margin-top:18px"></div>'+(Object.keys(byH).length?'<table class="tt" style="width:100%;border-collapse:collapse">'+Object.keys(byH).sort().map(h=>'<tr><td class="h">'+(+h)+'</td><td>'+byH[h].map(x=>'<span class="'+(x.t<cur?'past':'')+(nx&&x.t===nx.t?' nx':'')+'">'+x.t.slice(3)+(x.k==='快车'?'<sup>快</sup>':x.k==='特快'?'<sup>特</sup>':x.k==='末班'?'<sup>末</sup>':'')+'</span>').join('')+'</td></tr>').join('')+'</table>':'<div class="sub" style="padding:20px 0">这个方向还没有填时刻。</div>'));
 v.on('dir',(el,dd)=>{const t=DB.get('train',{stations:[]});t.dir=+dd.i;DB.set('train',t);v.refresh()});
 v.every(()=>{const e=$('.tl',v.body);const t=trainNext();if(t.list[0]&&nx&&t.list[0].t!==nx.t)return v.refresh();if(e&&t.list[0])e.textContent=trainLeft(t.list[0])},1000);
 const items=[{l:'编辑「'+st.name+'」的时刻',fn:()=>stationSheet(st,()=>v.refresh())},{l:'添加另一个车站',fn:()=>stationSheet(null,()=>v.refresh())}];T.stations.filter(s=>s.id!==st.id).forEach(s=>items.push({l:'切换到 '+s.name,fn:()=>{const t=DB.get('train',{stations:[]});t.active=s.id;t.dir=0;DB.set('train',t);v.refresh()}}));
 v.right('more',()=>menu('时刻表',items));v.cta(null)}});

/* ================= 澡堂 ================= */
const tempLab=t=>t>=43?'很烫':t>=42?'偏烫':t>=40?'正好':'温和';
const SENTO_F=['有柜台','露天','桑拿','冷水池','有牛奶','富士山壁画'];
function sentoSheet(e,after){const isNew=!e;e=e||{id:uid(),date:today(),temp:41.5,milk:true,milkType:'咖啡牛奶',feat:[]};formSheet({title:isNew?'记录今天的澡堂':'编辑',fields:[{k:'name',l:'澡堂名',req:1,ph:'富士见汤'},{k:'date',l:'日期',t:'date'},{k:'temp',l:'水温 °C',t:'range',min:36,max:47,step:.5,unit:'°'},{k:'milk',l:'泡完喝了牛奶',t:'toggle'},{k:'milkType',l:'哪种牛奶',t:'chips',o:['咖啡牛奶','水果牛奶','原味牛奶','没喝']},{k:'feat',l:'这家有',t:'multi',o:SENTO_F},{k:'hours',l:'营业到',t:'time'},{k:'price',l:'门票（¥）',t:'number'},{k:'note',l:'一句话',t:'textarea',rows:2}],data:e,onSave:x=>{if(x.milkType==='没喝')x.milk=false;Object.assign(e,x);upsert('sento',e);after()},onDelete:isNew?null:()=>{remove('sento',e.id);after()}})}
app('sento',{t:'澡堂',e:'SENTO',icon:'sento',render(v){const all=list('sento').sort((a,b)=>b.date.localeCompare(a.date));const y=new Date().getFullYear();const yr=all.filter(e=>e.date.startsWith(String(y)));
 const uniq=new Set(all.map(e=>e.name.trim())).size;const avg=all.length?(all.reduce((s,e)=>s+(+e.temp||0),0)/all.length):0;const milk=all.filter(e=>e.milk).length;
 v.html('<div style="text-align:center;padding:8px 0 18px"><svg class="l" viewBox="0 0 24 24" style="width:30px;height:30px">'+P.sento.split('/>').slice(1).join('/>')+'</svg><div style="border-top:1px solid var(--ink);width:44px;margin:4px auto 10px"></div><div class="dsp" style="font-size:40px;letter-spacing:10px;padding-left:10px">澡堂巡礼</div><div class="cap" style="margin-top:8px">'+y+' · '+yr.length+' BATHS</div></div><div class="stat3"><div><b>'+uniq+'</b><span>去过的澡堂</span></div><div><b>'+(all.length?avg.toFixed(1)+'°':'—')+'</b><span>平均水温</span></div><div><b>'+milk+'</b><span>牛奶</span></div></div>'+
  (all.length?'<div class="sec">'+capRow('RECENT',all.length+' 次')+all.map(e=>'<div class="li" data-act="edit" data-id="'+e.id+'"><div style="width:44px;text-align:center;flex:none;border-right:1px solid var(--line);padding-right:10px"><div class="num" style="font-size:24px;line-height:1">'+(+e.temp).toFixed(e.temp%1?1:0)+'°</div><div style="font-size:9px;color:#999;margin-top:4px">'+tempLab(e.temp)+'</div></div><div class="m"><div class="t">'+esc(e.name)+'</div><div class="s">'+esc([].concat(e.feat||[]).concat(e.milk?[e.milkType||'牛奶']:[]).concat(e.hours?['营业到 '+e.hours]:[]).join(' · ')||'—')+'</div>'+(e.note?'<div class="s">'+esc(e.note)+'</div>':'')+'</div><span class="d">'+md(e.date)+'</span></div>').join('')+'</div>':'<div class="sub" style="text-align:center;padding:40px 0 0;line-height:2">还没有去过澡堂。<br>泡完澡，回来记下水温和那瓶牛奶。</div>'));
 v.on('edit',(el,d)=>sentoSheet(all.find(x=>x.id===d.id),()=>v.refresh()));moreMenu(v,[],'sento','澡堂');v.cta('记录今天的澡堂',()=>sentoSheet(null,()=>v.refresh()))}});

/* ================= 菜单 ================= */
const weekStart=(s)=>{const d=pd(s||today());const k=(d.getDay()+6)%7;d.setDate(d.getDate()-k);return ymd(d)};
const WDN=['周一','周二','周三','周四','周五','周六','周日'];
function shopAdd(items){const sh=list('shop');let n=0;items.forEach(t=>{t=t.trim();if(t&&!sh.some(x=>x.t===t&&!x.done)){sh.push({id:uid(),t,done:false});n++}});DB.set('shop',sh);return n}
const shopPage={t:'购物清单',e:'SHOPPING',render(v){const sh=list('shop');const left=sh.filter(x=>!x.done).length;
 v.html('<div style="display:flex;gap:8px;align-items:center"><input class="inp" id="si" type="text" placeholder="要买什么？" enterkeyhint="done" style="border-bottom:1px solid #ccc;flex:1"><button class="obtn sm fill" data-act="add">加入</button></div><div class="caprow" style="margin-top:20px"><span class="cap">TO BUY</span><span class="cap">'+left+' / '+sh.length+'</span></div><div class="hr" style="margin-top:8px"></div>'+
  (sh.length?sh.map(x=>'<div class="li" data-act="tick" data-id="'+x.id+'" style="align-items:center"><span style="width:20px;height:20px;border:1px solid var(--ink);border-radius:4px;flex:none;display:flex;align-items:center;justify-content:center;'+(x.done?'background:var(--ink)':'')+'">'+(x.done?'<svg viewBox="0 0 24 24" style="width:14px;height:14px;fill:none;stroke:#fff;stroke-width:2">'+P.check+'</svg>':'')+'</span><div class="m"><div class="t" style="font-weight:400;'+(x.done?'text-decoration:line-through;color:#aaa':'')+'">'+esc(x.t)+'</div></div><button data-act="rm" data-id="'+x.id+'" style="width:30px;height:30px;display:flex;align-items:center;justify-content:center">'+ico('x').replace('<svg','<svg style="width:14px;height:14px;stroke:#bbb"')+'</button></div>').join(''):'<div class="sub" style="padding:24px 0;text-align:center">清单是空的。<br>在菜单里点「加入购物清单」，食材会自动出现在这里。</div>'));
 const add=()=>{const i=$('#si',v.body);if(shopAdd([i.value]))v.refresh();i.value=''};v.on('add',add);$('#si',v.body).onkeydown=e=>{if(e.key==='Enter')add()};
 v.on('tick',(el,d,e)=>{if(e.target.closest('[data-act="rm"]'))return;const s=list('shop');const x=s.find(z=>z.id===d.id);x.done=!x.done;DB.set('shop',s);v.refresh()});
 v.on('rm',(el,d,e)=>{e.stopPropagation();DB.set('shop',list('shop').filter(x=>x.id!==d.id));v.refresh()});
 v.cta(sh.some(x=>x.done)?'清除已买的':null,()=>{DB.set('shop',list('shop').filter(x=>!x.done));v.refresh()})}};
app('menu',{t:'菜单',e:'MENU',icon:'menu',render(v,P){P.ws=P.ws||weekStart();const M=DB.get('menu',{});const wk=M[P.ws]||{};const td=today();const tIdx=dayDiff(P.ws,td);const tonight=tIdx>=0&&tIdx<7?wk[tIdx]:null;const now=new Date();
 const cnt=Object.keys(wk).filter(k=>wk[k]&&wk[k].dish).length;
 let h=capRow('今晚',cnNum(now.getMonth()+1)+'月'+cnNum(now.getDate())+'日');
 if(tonight&&tonight.dish)h+='<div class="dsu" style="font-size:'+(tonight.dish.length>6?30:40)+'px;letter-spacing:5px;line-height:1.3;margin-top:10px" data-act="day" data-i="'+tIdx+'">'+esc(tonight.dish)+'</div><div class="sub" style="margin-top:6px">'+esc(tonight.note||'')+'</div><div class="tags" style="margin-top:10px">'+(tonight.ing||[]).map(x=>'<span class="tag">'+esc(x)+'</span>').join('')+'</div>';
 else h+='<div style="padding:18px 0 6px" data-act="day" data-i="'+(tIdx>=0&&tIdx<7?tIdx:0)+'"><div class="dsu" style="font-size:30px;letter-spacing:5px;color:#ccc">今晚吃什么？</div><div class="sub" style="margin-top:6px">点这里，写下今晚想做的菜。</div></div>';
 h+='<div class="hr t" style="margin-top:18px"></div><div class="caprow" style="margin:12px 0 4px"><span class="cap" style="display:flex;gap:10px"><span data-act="wp">‹</span>'+(P.ws===weekStart()?'本周':md(P.ws)+' 这周')+'<span data-act="wn">›</span></span><span class="cap">'+cnt+' 天</span></div>'+
  WDN.map((n,i)=>{const x=wk[i]||{};const ds=addDays(P.ws,i);return '<div class="li" data-act="day" data-i="'+i+'" style="padding:11px 0;'+(ds===td?'font-weight:500':'')+'"><span style="font-size:12px;color:#999;letter-spacing:1px;width:34px;flex:none">'+n+'</span><div class="m"><div class="t ell" style="font-weight:'+(ds===td?600:400)+';'+(x.dish?'':'color:#ccc')+'">'+esc(x.dish||'—')+((x.ing||[]).length?' <span class="mut" style="font-size:11px">· '+esc(x.ing.slice(0,3).join(' · '))+'</span>':'')+'</div></div><span class="d" style="font-family:var(--body);font-size:10.5px">'+(x.mins?x.mins+'分钟':'')+'</span></div>'}).join('');
 const sh=list('shop').filter(x=>!x.done).length;
 h+='<div class="sec" data-act="shop" style="display:flex;justify-content:space-between;align-items:center;border:1px solid #e6e6e4;padding:14px 16px;background:#fff"><span style="font-size:13px;letter-spacing:2px">购物清单</span><span class="sub">'+(sh?'还有 '+sh+' 样要买':'都买齐了')+' ›</span></div>';
 v.html(h);
 v.on('wp',()=>{P.ws=addDays(P.ws,-7);v.refresh()});v.on('wn',()=>{P.ws=addDays(P.ws,7);v.refresh()});v.on('shop',()=>push(shopPage));
 v.on('day',(el,d)=>{const i=+d.i;const x=wk[i]||{};formSheet({title:WDN[i]+' · '+md(addDays(P.ws,i)),fields:[{k:'dish',l:'菜名',ph:'鰤鱼炖萝卜'},{k:'ing',l:'食材（会加入购物清单）',t:'tags',sug:['萝卜','豆腐','白菜','鸡蛋','葱','米','味噌','南瓜']},{k:'mins',l:'大约几分钟',t:'number'},{k:'note',l:'备注',t:'textarea',rows:2,ph:'当季鰤鱼和萝卜慢炖。米饭 · 味噌汤'}],data:x,onSave:o=>{const m=DB.get('menu',{});m[P.ws]=m[P.ws]||{};m[P.ws][i]=o;DB.set('menu',m);v.refresh()},onDelete:x.dish?()=>{const m=DB.get('menu',{});if(m[P.ws])delete m[P.ws][i];DB.set('menu',m);v.refresh()}:null})});
 v.right('more',()=>menu('菜单',[{l:'购物清单',fn:()=>push(shopPage)},{l:'清空这一周',danger:true,fn:async()=>{if(await confirmBox('清空这一周的菜单？','清空',true)){const m=DB.get('menu',{});delete m[P.ws];DB.set('menu',m);v.refresh()}}}]));
 v.cta('加入购物清单',()=>{const ing=Object.keys(wk).flatMap(k=>(wk[k]&&wk[k].ing)||[]);if(!ing.length){toast('先给菜单写上食材吧');return}const n=shopAdd(ing);toast(n?'加入了 '+n+' 样食材':'食材都已经在清单里了');push(shopPage)})}});

/* ================= 唱片 ================= */
const Player={a:null,rid:null,ti:-1,
 el(){if(!this.a){this.a=new Audio();this.a.preload='metadata';this.a.addEventListener('ended',()=>this.next(true));['play','pause','timeupdate','loadedmetadata'].forEach(ev=>this.a.addEventListener(ev,()=>this.onchange&&this.onchange(ev)))}return this.a},
 rec(){return list('records').find(r=>r.id===this.rid)},
 async play(rid,ti){const r=list('records').find(x=>x.id===rid);if(!r)return;const t=r.tracks[ti];if(!t)return;if(!t.blob){toast('这首还没有音频，可以在 … 里导入');return}const a=this.el();if(this.rid===rid&&this.ti===ti&&a.src){a.play().catch(()=>{});return}const b=await Blob$.get(t.blob);if(!b){toast('音频文件丢失了');return}if(this._u)URL.revokeObjectURL(this._u);this._u=URL.createObjectURL(b);a.src=this._u;this.rid=rid;this.ti=ti;DB.set('recNow',{rid,ti});a.play().catch(()=>toast('点一下播放键开始'));this.onchange&&this.onchange('track');
  if('mediaSession' in navigator){try{navigator.mediaSession.metadata=new MediaMetadata({title:t.title,artist:r.artist||'',album:r.title});navigator.mediaSession.setActionHandler('nexttrack',()=>this.next());navigator.mediaSession.setActionHandler('previoustrack',()=>this.prev())}catch(e){}}},
 toggle(){const a=this.el();if(!a.src){const r=this.rec()||list('records')[0];if(!r)return;const i=r.tracks.findIndex(t=>t.blob);if(i<0)return toast('这张唱片还没有音频，先导入');return this.play(r.id,i)}if(a.paused)a.play().catch(()=>{});else a.pause()},
 next(auto){const r=this.rec();if(!r)return;for(let i=this.ti+1;i<r.tracks.length;i++)if(r.tracks[i].blob)return this.play(r.id,i);if(auto){this.a.pause();this.onchange&&this.onchange('end')}},
 prev(){const r=this.rec();if(!r)return;if(this.a&&this.a.currentTime>3){this.a.currentTime=0;return}for(let i=this.ti-1;i>=0;i--)if(r.tracks[i].blob)return this.play(r.id,i)},
 playing(){return this.a&&!this.a.paused}};
function audioDur(blob){return new Promise(res=>{const a=new Audio();const u=URL.createObjectURL(blob);a.preload='metadata';a.onloadedmetadata=()=>{res(isFinite(a.duration)?a.duration:0);URL.revokeObjectURL(u)};a.onerror=()=>{res(0);URL.revokeObjectURL(u)};a.src=u;setTimeout(()=>res(0),5000)})}
function recordSheet(r,after){const isNew=!r;r=r||{id:uid(),title:'',artist:'',year:'',color:'w',tracks:[]};formSheet({title:isNew?'做一张唱片':'编辑唱片',fields:[{k:'title',l:'唱片名',req:1,ph:'冬日窗边'},{k:'artist',l:'艺术家 / 谁的歌单',ph:''},{k:'year',l:'年份',t:'number'},{k:'color',l:'封套',t:'chips',o:[['w','白'],['g','灰'],['k','黑']]},{k:'list',l:'曲目（一行一首，可以之后再导入音频）',t:'textarea',rows:4,ph:'初雪\n旧暖炉'}],data:Object.assign({},r,{list:''}),onSave:x=>{const lines=(x.list||'').split(/\n/).map(s=>s.trim()).filter(Boolean);delete x.list;Object.assign(r,x);lines.forEach(t=>r.tracks.push({id:uid(),title:t,len:0,blob:''}));upsert('records',r);after(r)},onDelete:isNew?null:()=>{r.tracks.forEach(t=>Blob$.del(t.blob));if(Player.rid===r.id&&Player.a){Player.a.pause();Player.a.removeAttribute('src');Player.rid=null}remove('records',r.id);after(null)}})}
async function importAudio(r,after){const fs=await pickFile('audio/*,.mp3,.m4a,.aac,.wav,.flac,.ogg',true);if(!fs.length)return;toast('导入中…');let n=0;for(const f of fs){const id='aud_'+uid();try{await Blob$.put(id,f)}catch(e){toast('存储空间不够了');break}const len=await audioDur(f);const title=f.name.replace(/\.[^.]+$/,'');const empty=r.tracks.find(t=>!t.blob&&t.title===title);if(empty){empty.blob=id;empty.len=len}else r.tracks.push({id:uid(),title,len,blob:id});n++}upsert('records',r);toast('导入了 '+n+' 首');after()}
const sideNo=(i,n)=>{const half=Math.ceil(n/2)||1;return (i<half?'A':'B')+(i<half?i+1:i-half+1)};
app('records',{t:'唱片',e:'RECORDS',icon:'records',render(v,P){const rs=list('records');
 if(!rs.length){v.html(emptyHTML('records','唱片架还空着','做一张属于自己的唱片：<br>写下曲目，再从「文件」里导入音乐。','做一张唱片','add'));v.on('add',()=>recordSheet(null,r=>{P.rid=r.id;v.refresh()}));v.right('plus',()=>recordSheet(null,r=>{P.rid=r.id;v.refresh()}));v.cta(null);return}
 const now=DB.get('recNow',{});const rid=P.rid||Player.rid||now.rid||rs[0].id;const r=rs.find(x=>x.id===rid)||rs[0];P.rid=r.id;const isCur=Player.rid===r.id;const ti=isCur?Player.ti:-1;const tr=r.tracks[ti];
 const sleeve=r.color==='k'?'#1d1d1d':r.color==='g'?'#dcdbd7':'#eceae6';
 v.html('<div style="position:relative;height:208px"><div class="ph" style="position:absolute;left:0;top:0;width:190px;height:190px;background:'+sleeve+'"><div style="position:absolute;left:14px;bottom:12px;z-index:2;color:'+(r.color==='k'?'#fff':'#1d1d1d')+'"><div class="dsu" style="font-size:16px;letter-spacing:3px">'+esc(r.title)+'</div><div class="cap" style="color:inherit;opacity:.6;margin-top:4px">'+esc(r.artist||'')+(r.year?' · '+r.year:'')+'</div></div></div><div class="vinyl'+(Player.playing()&&isCur?' play':'')+'" id="vin"><div class="lbl">'+esc(r.title)+'</div></div></div>'+
  '<div style="text-align:center;margin-top:4px"><div style="font-size:15px;letter-spacing:4px" id="ptitle">'+esc(tr?tr.title:r.title)+'</div><div class="cap" style="margin-top:6px">'+(tr?'SIDE '+sideNo(ti,r.tracks.length)[0]+' · TRACK '+p2(ti+1)+' · 33⅓ RPM':r.tracks.length+' TRACKS · 33⅓ RPM')+'</div></div>'+
  '<div class="prog" id="pbar" style="margin-top:16px;height:3px"><i style="width:0"></i></div><div style="display:flex;justify-content:space-between;font-family:var(--num);font-size:11px;color:#999;margin-top:6px"><span id="pt0">0:00</span><span id="pt1">'+(tr?fmtDur(tr.len):'0:00')+'</span></div>'+
  '<div class="ctrl" style="margin:6px 0 10px"><button data-act="prev">'+ico('prev')+'</button><button data-act="toggle" id="ptg">'+ico(Player.playing()&&isCur?'pause':'play')+'</button><button data-act="next">'+ico('next')+'</button></div><div class="hr t"></div>'+
  (r.tracks.length?r.tracks.map((t,i)=>'<div class="li" data-act="tr" data-i="'+i+'" style="padding:12px 0;align-items:center"><span class="num" style="width:28px;font-size:13px;flex:none">'+sideNo(i,r.tracks.length)+'</span><div class="m"><div class="t" style="font-weight:'+(i===ti?600:400)+';'+(t.blob?'':'color:#aaa')+'">'+esc(t.title)+(i===ti&&Player.playing()?' ♪':'')+'</div>'+(t.blob?'':'<div class="s">没有音频 · 点一下导入</div>')+'</div><span class="d">'+(t.len?fmtDur(t.len):'')+'</span></div>').join(''):'<div class="sub" style="padding:18px 0">这张唱片还没有曲目。点下面导入音乐文件。</div>')+
  (rs.length>1?'<div class="sec">'+capRow('MY SHELF',rs.length+' 张')+'<div style="display:flex;gap:10px;overflow-x:auto;margin-top:10px;padding-bottom:6px">'+rs.map(x=>'<div data-act="rec" data-id="'+x.id+'" style="flex:none;width:74px"><div style="width:74px;height:74px;border:1px solid '+(x.id===r.id?'#1d1d1d':'#ddd')+';background:'+(x.color==='k'?'#1d1d1d':x.color==='g'?'#dcdbd7':'#eceae6')+'"></div><div class="ell" style="font-size:10.5px;letter-spacing:1px;margin-top:5px">'+esc(x.title)+'</div></div>').join('')+'</div></div>':''));
 const upd=(ev)=>{if(!document.body.contains(v.el))return;const a=Player.a;if(ev==='track'||ev==='end'){v.refresh();return}const vin=$('#vin',v.body);if(vin)vin.classList.toggle('play',Player.playing()&&Player.rid===r.id);const tg=$('#ptg',v.body);if(tg&&Player.rid===r.id)tg.innerHTML=ico(Player.playing()?'pause':'play');if(a&&Player.rid===r.id&&a.duration){$('#pbar i',v.body).style.width=(a.currentTime/a.duration*100)+'%';$('#pt0',v.body).textContent=fmtDur(a.currentTime);$('#pt1',v.body).textContent=fmtDur(a.duration)}};
 Player.onchange=upd;upd();
 $('#pbar',v.body).onclick=e=>{const a=Player.a;if(!a||!a.duration||Player.rid!==r.id)return;const rc=e.currentTarget.getBoundingClientRect();a.currentTime=(e.clientX-rc.left)/rc.width*a.duration};
 v.on('toggle',()=>{if(Player.rid!==r.id){const i=r.tracks.findIndex(t=>t.blob);if(i<0)return toast('这张唱片还没有音频，先导入');return Player.play(r.id,i)}Player.toggle()});
 v.on('next',()=>{if(Player.rid===r.id)Player.next();else v.acts.toggle()});v.on('prev',()=>{if(Player.rid===r.id)Player.prev()});
 v.on('tr',(el,d)=>{const t=r.tracks[+d.i];if(!t.blob)return importAudio(r,()=>v.refresh());Player.play(r.id,+d.i)});
 v.on('rec',(el,d)=>{P.rid=d.id;v.refresh()});
 v.right('more',()=>menu(r.title,[{l:'导入音频到这张唱片',fn:()=>importAudio(r,()=>v.refresh())},{l:'编辑唱片 / 添加曲目',fn:()=>recordSheet(r,x=>{if(!x)P.rid=null;v.refresh()})},{l:'整理曲目（删除）',fn:()=>sheet({title:'删除曲目',ok:null,html:'<div class="menu">'+r.tracks.map((t,i)=>'<button class="mi2 danger" data-i="'+i+'"><span>'+esc(t.title)+'</span>'+ico('x')+'</button>').join('')+'</div>',onMount(b,close){b.onclick=e=>{const x=e.target.closest('[data-i]');if(!x)return;const t=r.tracks.splice(+x.dataset.i,1)[0];Blob$.del(t.blob);upsert('records',r);close();v.refresh()}}})},{l:'再做一张唱片',fn:()=>recordSheet(null,x=>{P.rid=x.id;v.refresh()})}]));
 v.cta(r.tracks.some(t=>t.blob)?null:'导入音乐',()=>importAudio(r,()=>v.refresh()));
 v.cleanups.push(()=>{if(Player.onchange===upd)Player.onchange=null})}});

/* ================= 老影院 ================= */
const SHOWTIMES=['10:30','13:00','15:40','18:20','21:00'];
function filmSheet(f,kind,after){const isNew=!f;f=f||{id:uid(),date:today(),bw:false};const flds=[{k:'title',l:'片名',req:1,ph:'雪中车站'},{k:'year',l:'上映年份',t:'number',ph:'1958'},{k:'bw',l:'黑白片',t:'toggle'},{k:'mins',l:'片长（分钟）',t:'number'}];if(kind==='seen')flds.push({k:'date',l:'看的日期',t:'date'},{k:'rating',l:'喜欢程度',t:'stars'},{k:'note',l:'看完想说',t:'textarea',rows:3});
 formSheet({title:isNew?(kind==='seen'?'记一部看过的':'想看的电影'):'编辑',fields:flds,data:f,onSave:x=>{Object.assign(f,x);upsert(kind==='seen'?'films':'watch',f);after()},onDelete:isNew?null:()=>{remove(kind==='seen'?'films':'watch',f.id);after()}})}
const filmMeta=f=>[f.year,f.bw?'黑白':'彩色',f.mins?f.mins+'分钟':''].filter(Boolean).join(' · ');
const seatPage={t:'选座位',e:'SEATS',render(v,P){const f=list('watch').find(x=>x.id===P.fid);if(!f){v.html('');return}const rows='ABCDEFGH',cols=10;const r=rng(f.id+today()+P.time);const taken=new Set();for(let i=0;i<14;i++)taken.add(rows[Math.floor(r()*8)]+(1+Math.floor(r()*cols)));P.sel=P.sel||[];
 v.html('<div style="text-align:center"><div class="dsu" style="font-size:20px;letter-spacing:3px">'+esc(f.title)+'</div><div class="sub">'+md(today())+' · '+P.time+' · 3号厅</div></div><svg viewBox="0 0 300 30" style="width:100%;margin:18px 0 6px"><path d="M20 24 Q150 2 280 24" fill="none" stroke="#1d1d1d" stroke-width="1.5"/></svg><div class="cap" style="text-align:center;margin-bottom:16px">SCREEN · 银幕</div><div class="seatmap" style="grid-template-columns:14px repeat(5,24px) 10px repeat(5,24px)">'+rows.split('').map(R=>'<span class="num" style="font-size:10px;color:#aaa;line-height:22px">'+R+'</span>'+Array.from({length:cols},(_,c)=>{const id=R+(c+1);return (c===5?'<span></span>':'')+'<button class="seat'+(taken.has(id)?' tk':'')+(P.sel.includes(id)?' sel':'')+'" data-act="'+(taken.has(id)?'':'seat')+'" data-s="'+id+'"></button>'}).join('')).join('')+'</div><div style="display:flex;justify-content:center;gap:18px;margin-top:18px;font-size:10.5px;color:#888;letter-spacing:1px"><span><i class="seat" style="display:inline-block;width:14px;height:12px;vertical-align:middle"></i> 可选</span><span><i class="seat sel" style="display:inline-block;width:14px;height:12px;vertical-align:middle"></i> 已选</span><span><i class="seat tk" style="display:inline-block;width:14px;height:12px;vertical-align:middle"></i> 有人</span></div><div style="text-align:center;margin-top:18px;font-size:13px;letter-spacing:2px">'+(P.sel.length?'已选 '+P.sel.join('、'):'点一个座位')+'</div>');
 v.on('seat',(el,d)=>{const i=P.sel.indexOf(d.s);if(i>=0)P.sel.splice(i,1);else{if(P.sel.length>=4)return toast('最多选 4 个座位');P.sel.push(d.s)}v.refresh()});
 v.cta('出票',()=>{if(!P.sel.length)return toast('先选一个座位');const no=(list('tickets').length+1);const tk={id:uid(),no,fid:f.id,title:f.title,meta:filmMeta(f),date:today(),time:P.time,hall:'3号厅',seats:P.sel.slice(),issued:Date.now()};upsert('tickets',tk);
  upsert('films',{id:uid(),title:f.title,year:f.year,bw:f.bw,mins:f.mins,date:today(),ticket:tk.id});remove('watch',f.id);history.back();setTimeout(()=>push(ticketPage,{id:tk.id}),450)})}};
const ticketHTML=t=>'<div class="stub"><div class="sm"><div class="cap">月見台劇場 · ADMIT '+t.seats.length+'</div><div class="dsu" style="font-size:22px;letter-spacing:3px;margin-top:10px;line-height:1.3">'+esc(t.title)+'</div><div class="sub" style="margin-top:4px">'+esc(t.meta||'')+'</div><div style="display:flex;gap:18px;margin-top:14px"><div><div class="cap">DATE</div><div class="num" style="font-size:18px">'+md(t.date)+'</div></div><div><div class="cap">TIME</div><div class="num" style="font-size:18px">'+t.time+'</div></div><div><div class="cap">SEAT</div><div class="num" style="font-size:18px">'+t.seats.join(' ')+'</div></div></div></div><div class="sr"><div class="cap" style="font-size:8px">No.</div><div class="num" style="font-size:26px;margin-top:6px">'+p2(t.no)+'</div><div style="font-size:10px;letter-spacing:2px;margin-top:10px">'+t.hall+'</div></div></div>';
const ticketPage={t:'票根',e:'TICKET',render(v,P){const t=list('tickets').find(x=>x.id===P.id);if(!t){v.html('');return}v.html('<div class="sub" style="text-align:center;margin-bottom:16px">票已出好，祝观影愉快。</div>'+ticketHTML(t)+'<div class="sub" style="margin-top:16px;text-align:center">这部电影已经记进「看过的电影」。</div>');v.cta('写下观后感',()=>{const f=list('films').find(x=>x.ticket===t.id);if(f)filmSheet(f,'seen',()=>toast('记下了'))})}};
app('cinema',{t:'老影院',e:'CINEMA',icon:'cinema',render(v,P){const W=list('watch');const F=list('films').sort((a,b)=>b.date.localeCompare(a.date));const y=new Date().getFullYear();const yc=F.filter(f=>f.date.startsWith(String(y))).length;const T=list('tickets');
 const two=W.slice(0,2);P.fid=P.fid&&W.some(x=>x.id===P.fid)?P.fid:(two[0]&&two[0].id);P.time=P.time||(()=>{const n=hm(new Date());return SHOWTIMES.find(t=>t>n)||SHOWTIMES[0]})();
 let h=capRow('本周双片连映',W.length?'想看 '+W.length+' 部':'');
 if(two.length)h+='<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:12px">'+two.map(f=>'<div data-act="sel" data-id="'+f.id+'"><div class="ph" style="aspect-ratio:.9;outline:'+(f.id===P.fid?'1.5px solid #1d1d1d':'none')+';outline-offset:3px;display:flex;align-items:flex-end;padding:12px"><span class="vt dsu" style="position:absolute;right:12px;top:12px;z-index:2;font-size:15px;letter-spacing:4px;color:#555;max-height:80%;overflow:hidden">'+esc(f.title)+'</span></div><div class="t ell" style="font-size:13.5px;letter-spacing:2px;margin-top:10px;font-weight:500">'+esc(f.title)+'</div><div class="s" style="font-size:10.5px;color:#888;margin-top:2px">'+esc(filmMeta(f))+'</div></div>').join('')+'</div><div class="hr t" style="margin:16px 0 12px"></div><div class="cap">放映时间</div><div class="tags" style="margin-top:10px">'+SHOWTIMES.map(t=>'<span class="pill'+(t===P.time?' on':'')+'" data-act="time" data-t="'+t+'" style="font-family:var(--num);font-size:13px">'+t+'</span>').join('')+'</div>';
 else h+='<div style="border:1px dashed #ccc;padding:26px 10px;text-align:center;margin-top:12px" data-act="addw"><div style="font-size:13px;letter-spacing:2px">把想看的电影排进片单</div><div class="sub" style="margin-top:6px">排进来的前两部，就是本周的双片连映。</div></div>';
 h+='<div class="sec">'+capRow('看过的电影','今年 '+yc+' 部')+'<div class="hr" style="margin-top:8px"></div>'+(F.length?F.map(f=>'<div class="li" data-act="seen" data-id="'+f.id+'"><div class="m"><div class="t">'+esc(f.title)+'</div><div class="s">'+esc(filmMeta(f))+(f.rating?' · '+'★'.repeat(f.rating):'')+(f.note?'<br>'+esc(f.note):'')+'</div></div><span class="d">'+md(f.date)+'</span></div>').join(''):'<div class="sub" style="padding:16px 0">还没有记录。出票后会自动记进来，也可以点右上角 + 补记。</div>')+'</div>';
 if(T.length)h+='<div class="sec">'+capRow('我的票根',T.length+' 张')+'<div class="hr" style="margin-top:8px"></div>'+T.map(t=>'<div class="li" data-act="tk" data-id="'+t.id+'"><span class="num" style="font-size:18px;width:30px">'+p2(t.no)+'</span><div class="m"><div class="t">'+esc(t.title)+'</div><div class="s">'+md(t.date)+' '+t.time+' · '+t.seats.join(' ')+'</div></div></div>').join('')+'</div>';
 if(W.length>2)h+='<div class="sec">'+capRow('片单',W.length-2+' 部排队中')+W.slice(2).map(f=>'<div class="li" data-act="wl" data-id="'+f.id+'"><div class="m"><div class="t">'+esc(f.title)+'</div><div class="s">'+esc(filmMeta(f))+'</div></div></div>').join('')+'</div>';
 v.html(h);
 v.on('sel',(el,d)=>{if(P.fid===d.id)return filmSheet(W.find(x=>x.id===d.id),'watch',()=>v.refresh());P.fid=d.id;v.refresh()});v.on('time',(el,d)=>{P.time=d.t;v.refresh()});
 v.on('addw',()=>filmSheet(null,'watch',()=>v.refresh()));v.on('seen',(el,d)=>filmSheet(F.find(x=>x.id===d.id),'seen',()=>v.refresh()));v.on('tk',(el,d)=>push(ticketPage,{id:d.id}));
 v.on('wl',(el,d)=>{const f=W.find(x=>x.id===d.id);menu(f.title,[{l:'排到最前面',fn:()=>{const w=list('watch').filter(x=>x.id!==f.id);w.unshift(f);DB.set('watch',w);P.fid=f.id;v.refresh()}},{l:'编辑',fn:()=>filmSheet(f,'watch',()=>v.refresh())}])});
 v.right('plus',()=>menu('老影院',[{l:'加一部想看的电影',fn:()=>filmSheet(null,'watch',()=>v.refresh())},{l:'记一部看过的电影',fn:()=>filmSheet(null,'seen',()=>v.refresh())}]));
 v.cta(two.length?'选座位':'加一部想看的电影',()=>{if(!two.length)return filmSheet(null,'watch',()=>v.refresh());push(seatPage,{fid:P.fid,time:P.time})})}});

/* ================= 留言机 ================= */
const Rec={mr:null,chunks:[],stream:null,ctx:null,an:null,peaks:[],t0:0};
function waveHTML(peaks,prog){peaks=peaks&&peaks.length?peaks:Array.from({length:36},(_,i)=>.25+.2*Math.sin(i*1.7));const n=36;const arr=[];for(let i=0;i<n;i++){const v=peaks[Math.floor(i/n*peaks.length)]||.1;arr.push(v)}return '<div class="wave">'+arr.map((v,i)=>'<i class="'+(i/n<prog?'on':'')+'" style="height:'+Math.max(3,Math.round(v*22))+'px"></i>').join('')+'</div>'}
let vmAudio=null,vmId=null;
app('voice',{t:'留言机',e:'VOICEMAIL',icon:'voice',render(v){const all=list('voice');const memo=DB.get('voiceMemo','');const unheard=all.filter(x=>!x.heard).length;
 v.html(capRow('新留言',unheard+' 条 / 共 '+all.length+' 条')+(all.length?all.map(x=>'<div class="li" data-act="play" data-id="'+x.id+'" style="align-items:center"><div style="width:44px;height:44px;border-radius:50%;border:1px solid var(--ink);display:flex;align-items:center;justify-content:center;flex:none">'+ico(vmId===x.id&&vmAudio&&!vmAudio.paused?'pause':(x.blob?'tape':'msg'))+'</div><div class="m"><div class="t">'+esc(x.who||'留言')+(x.heard?'':' <i class="dot" style="vertical-align:middle;margin-left:4px"></i>')+'</div>'+(x.blob?'<div style="display:flex;align-items:center;gap:8px;margin-top:6px" class="wv" data-id="'+x.id+'">'+waveHTML(x.peaks,0)+'<span class="num" style="font-size:11px;color:#999">'+fmtDur(x.dur)+'</span></div>':'<div class="s" style="white-space:pre-wrap">'+esc(x.text||'')+'</div>')+'</div><span class="d" style="font-size:11px;align-self:flex-start;margin-top:4px">'+md(x.ts)+'·'+hm(x.ts)+'</span></div>').join(''):'<div class="sub" style="text-align:center;padding:40px 0;line-height:2">还没有留言。<br>录下一段声音，留给未来的自己，或者某个人。</div>')+
  '<div class="sec">'+capRow('备忘','')+'<textarea id="vmemo" class="paperta" style="min-height:90px;margin-top:10px;font-size:14px" placeholder="Mio · 说信收到了。晚上回电。">'+esc(memo)+'</textarea></div>');
 $('#vmemo',v.body).oninput=e=>DB.set('voiceMemo',e.target.value);
 v.on('play',async(el,d,e)=>{const x=all.find(z=>z.id===d.id);if(!x.heard){x.heard=true;upsert('voice',x)}if(!x.blob){menu(x.who||'留言',[{l:'删除',danger:true,fn:()=>{remove('voice',x.id);v.refresh()}}]);v.refresh();return}
  if(vmId===x.id&&vmAudio){if(vmAudio.paused)vmAudio.play();else vmAudio.pause();v.refresh();return}
  if(vmAudio)vmAudio.pause();const b=await Blob$.get(x.blob);if(!b)return toast('录音文件丢失了');vmAudio=new Audio(URL.createObjectURL(b));vmId=x.id;
  vmAudio.ontimeupdate=()=>{const w=$('.wv[data-id="'+x.id+'"]',v.body);if(w){const dur=vmAudio.duration&&isFinite(vmAudio.duration)?vmAudio.duration:x.dur;w.innerHTML=waveHTML(x.peaks,vmAudio.currentTime/dur)+'<span class="num" style="font-size:11px;color:#999">'+fmtDur(vmAudio.currentTime)+'</span>'}};
  vmAudio.onended=()=>{vmId=null;v.refresh()};vmAudio.play().catch(()=>toast('无法播放'));v.refresh()});
 v.cleanups.push(()=>{if(vmAudio){vmAudio.pause();vmAudio=null;vmId=null}});
 v.right('more',()=>menu('留言机',[{l:'写一条文字留言',fn:()=>textMsg()},{l:'删除一条留言',fn:()=>sheet({title:'删除留言',ok:null,html:'<div class="menu">'+all.map(x=>'<button class="mi2 danger" data-id="'+x.id+'"><span>'+esc(x.who||'留言')+' · '+md(x.ts)+'</span>'+ico('x')+'</button>').join('')+'</div>',onMount(b,close){b.onclick=e=>{const t=e.target.closest('[data-id]');if(!t)return;const x=all.find(z=>z.id===t.dataset.id);Blob$.del(x.blob);remove('voice',x.id);close();v.refresh()}}})}]));
 const textMsg=(who)=>formSheet({title:'文字留言',fields:[{k:'who',l:'来自 / 给谁',ph:'妈妈'},{k:'text',l:'留言内容',t:'textarea',rows:5,req:1}],data:{who:who||''},onSave:x=>{upsert('voice',{id:uid(),who:x.who||'留言',text:x.text,ts:Date.now(),heard:true});v.refresh()}});
 v.cta(ico('mic')+'录一段留言',()=>{
  if(!navigator.mediaDevices||!window.MediaRecorder){toast('这台设备不支持录音，改用文字留言');return textMsg()}
  let timer=null,raf=null,saved=false;
  const s=sheet({title:'录音',ok:null,cancel:'关闭',html:'<div class="fld"><label>来自 / 给谁</label><input type="text" id="rw" placeholder="Mio"></div><div class="num" id="rt" style="text-align:center;font-size:40px;margin-top:16px">0:00</div><div id="rwv" style="display:flex;justify-content:center;height:30px;align-items:center;margin-top:6px">'+waveHTML([],0)+'</div><button class="rec" id="rb"><i></i></button><div class="sub" style="text-align:center" id="rh">点红色按钮开始录音</div><div style="text-align:center;margin-top:14px"><u class="sub" id="rtx">不方便说话？写文字留言</u></div>',
   onMount(b,close){$('#rtx',b).onclick=()=>{close();setTimeout(()=>textMsg($('#rw',b).value),200)};
    $('#rb',b).onclick=async()=>{const btn=$('#rb',b);
     if(Rec.mr&&Rec.mr.state==='recording'){Rec.mr.stop();return}
     try{Rec.stream=await navigator.mediaDevices.getUserMedia({audio:true})}catch(e){toast('没有麦克风权限，改用文字留言');close();return setTimeout(()=>textMsg($('#rw',b).value),200)}
     const mt=['audio/mp4','audio/webm;codecs=opus','audio/webm','audio/ogg'].find(t=>MediaRecorder.isTypeSupported&&MediaRecorder.isTypeSupported(t));
     Rec.mr=new MediaRecorder(Rec.stream,mt?{mimeType:mt}:undefined);Rec.chunks=[];Rec.peaks=[];Rec.t0=Date.now();
     try{Rec.ctx=new (window.AudioContext||window.webkitAudioContext)();const src=Rec.ctx.createMediaStreamSource(Rec.stream);Rec.an=Rec.ctx.createAnalyser();Rec.an.fftSize=512;src.connect(Rec.an)}catch(e){Rec.an=null}
     const buf=new Uint8Array(512);let lastP=0;
     const loop=()=>{if(!Rec.mr||Rec.mr.state!=='recording')return;if(Rec.an){Rec.an.getByteTimeDomainData(buf);let m=0;for(let i=0;i<buf.length;i++)m=Math.max(m,Math.abs(buf[i]-128));const lv=Math.min(1,m/70);if(Date.now()-lastP>120){Rec.peaks.push(+lv.toFixed(2));lastP=Date.now();$('#rwv',b).innerHTML=waveHTML(Rec.peaks.slice(-36),1)}}raf=requestAnimationFrame(loop)};
     Rec.mr.ondataavailable=e=>{if(e.data&&e.data.size)Rec.chunks.push(e.data)};
     Rec.mr.onstop=async()=>{clearInterval(timer);cancelAnimationFrame(raf);Rec.stream.getTracks().forEach(t=>t.stop());if(Rec.ctx)Rec.ctx.close().catch(()=>{});btn.classList.remove('on');
      const blob=new Blob(Rec.chunks,{type:Rec.mr.mimeType||mt||'audio/mp4'});const dur=(Date.now()-Rec.t0)/1000;Rec.mr=null;if(dur<0.6||!blob.size){$('#rh',b).textContent='太短了，再录一次';return}
      const id='vm_'+uid();await Blob$.put(id,blob);let pk=Rec.peaks;if(pk.length>60){const o=[];for(let i=0;i<60;i++)o.push(pk[Math.floor(i/60*pk.length)]);pk=o}
      upsert('voice',{id:uid(),who:$('#rw',b).value.trim()||'留言',blob:id,dur,peaks:pk,ts:Date.now(),heard:true});saved=true;toast('留言已保存');close();v.refresh()};
     Rec.mr.start(250);btn.classList.add('on');$('#rh',b).textContent='录音中…再点一次停止';timer=setInterval(()=>{$('#rt',b).textContent=fmtDur((Date.now()-Rec.t0)/1000);if(Date.now()-Rec.t0>300000)Rec.mr&&Rec.mr.stop()},250);loop()}},
   onClose(){if(Rec.mr&&Rec.mr.state==='recording'&&!saved){Rec.mr.onstop=()=>{};Rec.mr.stop();Rec.stream&&Rec.stream.getTracks().forEach(t=>t.stop());Rec.mr=null;clearInterval(timer)}}})})}});

/* ================= 箱庭 ================= */
const GITEMS={
 lantern:['石灯笼','<path d="M-9 -30h18l-4 -7h-10zM-6 -30v10h12v-10M-10 -20h20M-3 -20v16M3 -20v16M-8 -4h16v4h-16z"/><path d="M-3 -27h6v4h-6z"/>'],
 house:['小屋','<path d="M-18 -18 0 -34 18 -18M-14 -20v20h28v-20M-4 0v-11h8v11"/>'],
 snowman:['雪人','<circle cx="0" cy="-30" r="8"/><circle cx="0" cy="-10" r="11"/><path d="M-3 -32h0M3 -32h0M-6 -38h12M-10 -12l-9 -5M10 -12l9 -5"/>'],
 tree:['树','<circle cx="0" cy="-34" r="15"/><path d="M0 -19v19M0 -10l-6 -6"/>'],
 pine:['松','<path d="M0 -46 -14 -26h8l-11 14h34l-11 -14h8zM0 -12v12"/>'],
 pond:['池','<ellipse cx="0" cy="-5" rx="26" ry="7"/><path d="M-12 -5h8M4 -7h10"/>'],
 rock:['石','<path d="M-14 0c-2 -8 4 -14 12 -14 7 0 14 4 15 14z"/><path d="M-4 -8c3 -1 6 0 8 2"/>'],
 bamboo:['竹','<path d="M-4 0v-44M4 0v-36M-4 -14h0M-4 -30l-9 -6M4 -24l9 -5M-4 -40l8 -4"/>'],
 bridge:['桥','<path d="M-26 -4q26 -22 52 0M-26 -4h52M-18 -10v6M0 -15v11M18 -10v6"/>'],
 cat:['猫','<path d="M-9 0c-2 -9 2 -15 9 -15s11 6 9 15zM-6 -14l-1 -7 5 4M6 -14l1 -7 -5 4M9 -3c6 0 8 -4 6 -8"/>'],
 bench:['长椅','<path d="M-18 -10h36M-18 -16h36M-15 -10v10M15 -10v10M-18 -4h36"/>'],
 moon:['月','<path d="M6 -40a12 12 0 1 1 -12 18a10 10 0 0 0 12 -18z"/>']
};
app('garden',{t:'箱庭',e:'GARDEN',icon:'garden',render(v,P){let g=DB.get('garden',null);const si=Home.seasonIdx();if(!g){g={start:today(),items:[]};DB.set('garden',g)}const day=dayDiff(g.start,today())+1;const sel=P.sel;
 const snow=si===3?Array.from({length:14},(_,i)=>{const r=rng(g.start+i);return '<circle cx="'+(10+r()*318).toFixed(0)+'" cy="'+(10+r()*120).toFixed(0)+'" r="1.6" fill="#1d1d1d"/>'}).join(''):'';
 const svg='<svg class="garden" id="gsv" viewBox="0 0 338 262"><g fill="none" stroke="#1d1d1d" stroke-width="1.2" stroke-linecap="round">'+snow+'<path d="M0 200 Q90 178 170 192 T338 186" /><path d="M0 230 Q120 214 220 226 T338 220" stroke="#c9c9c6"/></g>'+g.items.map(it=>{const d=GITEMS[it.t];if(!d)return '';return '<g class="gi" data-id="'+it.id+'" transform="translate('+it.x+' '+it.y+') scale('+(it.s||1)*(it.f?-1:1)+' '+(it.s||1)+')" style="cursor:grab"><rect x="-28" y="-50" width="56" height="54" fill="transparent"/><g fill="#fafaf8" stroke="#1d1d1d" stroke-width="'+(1.3/(it.s||1))+'" stroke-linecap="round" stroke-linejoin="round">'+d[1]+'</g>'+(it.id===sel?'<rect x="-30" y="-52" width="60" height="58" fill="none" stroke="#1d1d1d" stroke-dasharray="3 3" stroke-width=".8"/>':'')+'</g>'}).join('')+'</svg>';
 const it=g.items.find(x=>x.id===sel);
 v.html('<div class="caprow"><span class="cap">'+SEAS[si]+'日庭院</span><span class="cap">第 '+day+' 天</span></div>'+'<div style="margin-top:12px">'+svg+'</div>'+
  (it?'<div class="btnrow" style="margin-top:12px;justify-content:center"><button class="obtn sm" data-act="sm">缩小</button><button class="obtn sm" data-act="lg">放大</button><button class="obtn sm" data-act="flip">翻转</button><button class="obtn sm" data-act="front">放到前面</button><button class="obtn sm" data-act="del" style="color:#a33;border-color:#e0c9c9">拿走</button></div>':'<div class="sub" style="text-align:center;margin-top:10px;line-height:1.9">'+(g.items.length?'点一下选中，按住拖动 · '+g.items.length+' 件':'一方小小的庭院，还空着。<br>从下面挑一样摆进去，按住可以拖动。')+'</div>')+
  '<div class="caprow" style="margin:18px 0 10px"><span class="cap">可摆放</span><span class="cap">'+Object.keys(GITEMS).length+'</span></div><div class="pal">'+Object.keys(GITEMS).map(k=>'<button data-act="add" data-t="'+k+'"><svg viewBox="-27 -48 54 52" style="width:26px;height:26px;fill:none;stroke:#1d1d1d;stroke-width:2;stroke-linecap:round;stroke-linejoin:round">'+GITEMS[k][1]+'</svg>'+GITEMS[k][0]+'</button>').join('')+'</div>');
 const save=()=>{DB.set('garden',g)};
 v.on('add',(el,d)=>{if(g.items.length>=60)return toast('庭院放不下了');const n={id:uid(),t:d.t,x:40+(g.items.length*67)%260,y:d.t==='moon'?90:200+(g.items.length%3)*12,s:1};g.items.push(n);P.sel=n.id;save();v.refresh()});
 const mod=fn=>()=>{const x=g.items.find(z=>z.id===P.sel);if(!x)return;fn(x);save();v.refresh()};
 v.on('sm',mod(x=>x.s=Math.max(.5,+(x.s-.15).toFixed(2))));v.on('lg',mod(x=>x.s=Math.min(2.2,+(x.s+.15).toFixed(2))));v.on('flip',mod(x=>x.f=!x.f));v.on('front',mod(x=>{g.items=g.items.filter(z=>z!==x);g.items.push(x)}));v.on('del',mod(x=>{g.items=g.items.filter(z=>z!==x);P.sel=null}));
 const svgEl=$('#gsv',v.body);let drag=null;
 const pt=e=>{const r=svgEl.getBoundingClientRect();return [(e.clientX-r.left)/r.width*338,(e.clientY-r.top)/r.height*262]};
 svgEl.addEventListener('pointerdown',e=>{const gi=e.target.closest('.gi');if(!gi){if(P.sel){P.sel=null;v.refresh()}return}const x=g.items.find(z=>z.id===gi.dataset.id);const [px,py]=pt(e);drag={x,ox:px-x.x,oy:py-x.y,el:gi,moved:false};svgEl.setPointerCapture(e.pointerId);e.preventDefault()});
 svgEl.addEventListener('pointermove',e=>{if(!drag)return;const [px,py]=pt(e);const nx=clamp(Math.round(px-drag.ox),10,328),ny=clamp(Math.round(py-drag.oy),40,262);if(Math.abs(nx-drag.x.x)+Math.abs(ny-drag.x.y)>1)drag.moved=true;drag.x.x=nx;drag.x.y=ny;const s=drag.x.s||1;drag.el.setAttribute('transform','translate('+nx+' '+ny+') scale('+s*(drag.x.f?-1:1)+' '+s+')')});
 svgEl.addEventListener('pointerup',()=>{if(!drag)return;const d=drag;drag=null;save();P.sel=d.x.id;v.refresh()});
 v.right('more',()=>menu('箱庭',[{l:'清空庭院',danger:true,fn:async()=>{if(await confirmBox('把所有东西都拿走？（天数会保留）','清空',true)){g.items=[];P.sel=null;save();v.refresh()}}},{l:'从第一天重新开始',danger:true,fn:async()=>{if(await confirmBox('重新开始计天并清空庭院？','重新开始',true)){DB.del('garden');P.sel=null;v.refresh()}}}]));v.cta(null)}});

/* ================= 失物 ================= */
const LOST_ST={lost:[['searching','寻找中'],['found','找到了']],found:[['keeping','招领中'],['returned','已归还']]};
function lostSheet(e,kind,after){const isNew=!e;e=e||{id:uid(),kind,date:today(),status:kind==='lost'?'searching':'keeping'};formSheet({title:isNew?(kind==='lost'?'记录丢失物品':'记录捡到的东西'):'编辑',fields:[{k:'name',l:'是什么',req:1,ph:kind==='lost'?'一只手套':'一把蓝色雨伞'},{k:'desc',l:'特征',ph:'白色 · 毛线'},{k:'place',l:kind==='lost'?'最后见到的地方':'在哪里捡到',ph:'车站长椅？'},{k:'trail',l:'今天去过的地方（用 → 连接）',ph:'车站 → 旧书店 → 河畔咖啡馆'},{k:'date',l:'日期',t:'date'},{k:'photo',l:'照片（可选）',t:'photo'}],data:e,onSave:x=>{if(e.photo&&e.photo!==x.photo)Blob$.del(e.photo);Object.assign(e,x);upsert('lost',e);after()},onDelete:isNew?null:()=>{Blob$.del(e.photo);remove('lost',e.id);after()}})}
app('lost',{t:'失物',e:'LOST & FOUND',icon:'lost',render(v,P){P.tab=P.tab||'lost';const all=list('lost').filter(x=>x.kind===P.tab);const st=LOST_ST[P.tab];
 const open=all.filter(x=>x.status===st[0][0]);const tr=(open[0]||all[0]);
 v.html('<div class="seg"><span class="tag'+(P.tab==='lost'?' on':'')+'" data-act="tab" data-t="lost">丢失的</span><span class="tag'+(P.tab==='found'?' on':'')+'" data-act="tab" data-t="found">捡到的</span></div>'+
  (all.length?all.map(x=>{const on=x.status===st[1][0];return '<div class="li" data-act="edit" data-id="'+x.id+'">'+phImg(x.photo,'','width:70px;height:70px')+'<div class="m"><div class="t">'+esc(x.name)+'</div><div class="s">'+esc([x.desc,x.place].filter(Boolean).join(' · '))+'<br><span class="num">'+md(x.date)+'</span></div></div><button class="pill'+(on?' on':'')+'" data-act="st" data-id="'+x.id+'">'+(on?st[1][1]:st[0][1])+'</button></div>'}).join(''):'<div class="sub" style="text-align:center;padding:46px 0;line-height:2">'+(P.tab==='lost'?'没有丢东西，真好。<br>如果哪天找不到了，记下来，慢慢找。':'还没有捡到过东西。<br>捡到了，就记下来，等它的主人。')+'</div>')+
  (tr&&tr.trail?'<div class="sec"><div class="hr t" style="margin-bottom:12px"></div>'+capRow(P.tab==='lost'?'最后见到的地方':'捡到的经过',esc(tr.name))+'<div style="font-size:12px;letter-spacing:1.5px;color:#555;margin-top:8px;line-height:1.9">'+esc(tr.trail)+'</div></div>':''));
 v.on('tab',(el,d)=>{P.tab=d.t;v.refresh()});
 v.on('edit',(el,d,e)=>{if(e.target.closest('[data-act="st"]'))return;lostSheet(all.find(x=>x.id===d.id),P.tab,()=>v.refresh())});
 v.on('st',(el,d,e)=>{e.stopPropagation();const x=all.find(z=>z.id===d.id);x.status=x.status===st[0][0]?st[1][0]:st[0][0];upsert('lost',x);if(x.status==='found')toast('太好了，找到了！');v.refresh()});
 v.right('plus',()=>lostSheet(null,P.tab,()=>v.refresh()));
 v.cta(P.tab==='lost'?'记录丢失物品':'记录捡到的东西',()=>lostSheet(null,P.tab,()=>v.refresh()))}});

/* ================= 粗点心 ================= */
const SNACKS=[['黄豆粉棒',20,'stick'],['波子汽水',30,'bottle'],['樱饼',40,'round'],['麸果子',50,'box'],['中奖糖',10,'candy'],['牛奶煎饼',30,'round'],['酸梅干',20,'box'],['棉花糖',30,'cloud'],['小鱼干',20,'fish'],['巧克力棒',30,'stick'],['葡萄软糖',20,'candy'],['冰棍',30,'ice']];
const SNK_ICO={stick:'<path d="M7 17 17 7M9 19l-4-4 9-9 4 4z"/>',bottle:'<path d="M10 3h4v4l2 3v10h-8V10l2-3z"/><circle cx="12" cy="13" r="1.6"/>',round:'<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="3"/>',box:'<rect x="5" y="7" width="14" height="11" rx="1"/><path d="M5 11h14"/>',candy:'<circle cx="12" cy="12" r="4"/><path d="m8.5 9.5-4-2v9l4-2M15.5 9.5l4-2v9l-4-2"/>',cloud:'<path d="M12 21v-9M8 12a4 4 0 1 1 8 0z"/>',fish:'<path d="M4 12c4-5 10-5 13 0-3 5-9 5-13 0zM17 12l3-3v6z"/>',ice:'<path d="M8 4h8v11H8zM12 15v5"/>'};
function snackState(){const s=DB.get('snack',{budget:500,months:{},custom:[]});const k=ym();s.months[k]=s.months[k]||{buys:[],draws:[],wins:0};return s}
app('snack',{t:'粗点心',e:'DAGASHI',icon:'snack',render(v){const S=snackState();const M=S.months[ym()];const spent=M.buys.reduce((a,b)=>a+(b.free?0:b.price),0)+M.draws.length*10;const left=S.budget-spent;const items=SNACKS.concat(S.custom||[]);
 const tb=M.buys.filter(b=>b.date===today());
 v.html('<div class="caprow"><span class="cap">零花钱</span><span class="cap">'+cnNum(new Date().getMonth()+1)+'月</span></div><div style="margin-top:6px"><span class="num" style="font-size:64px;line-height:1;'+(left<0?'color:#a33':'')+'">¥'+left+'</span><span class="num" style="font-size:16px;color:#999"> / ¥'+S.budget+'</span></div><div class="prog" style="margin-top:12px"><i style="width:'+clamp(left/S.budget*100,0,100)+'%"></i></div>'+
  '<div class="caprow" style="margin:20px 0 10px"><span class="cap">今天的篮子</span><span class="cap">'+tb.length+' 件</span></div>'+(tb.length?'<div class="tags">'+tb.map(b=>'<span class="tag">'+esc(b.name)+(b.free?' · 中奖':'')+'</span>').join('')+'</div>':'<div class="sub">篮子还空着，挑一样吧。</div>')+
  '<div class="caprow" style="margin:20px 0 10px"><span class="cap">店里有</span><span class="cap">点一下就买</span></div><div class="snk">'+items.map((x,i)=>'<button data-act="buy" data-i="'+i+'"><div class="ph"><svg viewBox="0 0 24 24" style="fill:none;stroke:#555;stroke-width:1.2;stroke-linecap:round;stroke-linejoin:round">'+(SNK_ICO[x[2]]||SNK_ICO.box)+'</svg></div><span>'+esc(x[0])+'</span><em>¥'+x[1]+'</em></button>').join('')+'</div>'+
  '<div class="sec card" style="display:flex;align-items:center;justify-content:space-between"><div><div style="font-size:14px;letter-spacing:3px">抽签 · 当たり</div><div class="sub">¥10 一次，抽中可以免费挑一样</div></div><button class="obtn fill sm" data-act="draw">抽一次</button></div><div class="sub" style="margin-top:10px">中奖 · 本月 '+M.wins+' 次 · 抽了 '+M.draws.length+' 次</div>'+
  (M.buys.length?'<div class="sec">'+capRow('本月账单',M.buys.length+' 笔')+'<div class="hr" style="margin-top:8px"></div>'+M.buys.slice().reverse().map(b=>'<div class="li" data-act="undo" data-id="'+b.id+'" style="padding:10px 0"><div class="m"><div class="t" style="font-weight:400">'+esc(b.name)+'</div></div><span class="d">'+(b.free?'中奖':'¥'+b.price)+' · '+md(b.date)+'</span></div>').join('')+'</div>':''));
 const save=()=>DB.set('snack',S);
 v.on('buy',(el,d)=>{const x=items[+d.i];if(left<x[1])return toast('零花钱不够了，省着点花');M.buys.push({id:uid(),name:x[0],price:x[1],date:today()});save();toast('买了 '+x[0]);v.refresh()});
 v.on('draw',()=>{if(left<10)return toast('零花钱不够抽签了');const win=Math.random()<.2;M.draws.push({ts:Date.now(),win});if(win)M.wins++;save();
  sheet({title:'抽签',ok:null,cancel:'好',html:'<div style="text-align:center;padding:24px 0"><div style="width:120px;height:160px;margin:0 auto;border:1px solid var(--ink);display:flex;align-items:center;justify-content:center;background:#fff"><div class="dsp" style="font-size:'+(win?44:32)+'px;writing-mode:vertical-rl;letter-spacing:8px">'+(win?'中奖':'再来')+'</div></div><div style="font-size:14px;letter-spacing:3px;margin-top:18px">'+(win?'中了！免费挑一样吧':'没中，下次一定')+'</div>'+(win?'<div class="tags" style="justify-content:center;margin-top:14px">'+items.filter(x=>x[1]<=30).map(x=>'<span class="tag" data-w="'+esc(x[0])+'">'+esc(x[0])+'</span>').join('')+'</div>':'')+'</div>',onMount(b,close){b.onclick=e=>{const t=e.target.closest('[data-w]');if(t){M.buys.push({id:uid(),name:t.dataset.w,price:0,free:true,date:today()});save();close();toast('免费拿了 '+t.dataset.w);v.refresh()}}},onClose:()=>v.refresh()})});
 v.on('undo',async(el,d)=>{if(await confirmBox('撤销这笔？钱会退回零花钱。','撤销')){M.buys=M.buys.filter(b=>b.id!==d.id);save();v.refresh()}});
 v.right('more',()=>menu('粗点心',[{l:'设置每月零花钱（¥'+S.budget+'）',fn:()=>formSheet({title:'每月零花钱',fields:[{k:'b',l:'金额 ¥',t:'number'}],data:{b:S.budget},onSave:x=>{if(x.b>0){S.budget=x.b;save()}v.refresh()}})},{l:'在店里加一样零食',fn:()=>formSheet({title:'加一样零食',fields:[{k:'n',l:'名字',req:1},{k:'p',l:'价格 ¥',t:'number',req:1},{k:'i',l:'样子',t:'chips',o:Object.keys(SNK_ICO).map(k=>[k,{stick:'棒',bottle:'瓶',round:'圆',box:'盒',candy:'糖',cloud:'云',fish:'鱼',ice:'冰'}[k]]),d:'box'}],onSave:x=>{S.custom=S.custom||[];S.custom.push([x.n,+x.p,x.i||'box']);save();v.refresh()}})}]));v.cta(null)}});

/* ================= 星象 ================= */
const SIGNS=[['白羊座','3.21–4.19'],['金牛座','4.20–5.20'],['双子座','5.21–6.21'],['巨蟹座','6.22–7.22'],['狮子座','7.23–8.22'],['处女座','8.23–9.22'],['天秤座','9.23–10.23'],['天蝎座','10.24–11.22'],['射手座','11.23–12.21'],['摩羯座','12.22–1.19'],['水瓶座','1.20–2.18'],['双鱼座','2.19–3.20']];
const FT_A=['守住一个小约定，','慢下来的一天，','先把桌子收拾干净，','早一点出门，','给自己泡一杯热的，','把想说的话写下来，','今天适合一个人走走，','别急着回复消息，','和老朋友聊几句，','试一条没走过的路，'];
const FT_B=['运气会慢慢回来。','会发现一件小小的好事。','心里会变得很安静。','会遇见意外的温柔。','事情会比想象中顺利。','答案就在不远处。','有人在默默替你高兴。','晚上会睡个好觉。'];
const FT_C=['下午和旧物有缘。','傍晚的天色值得看一看。','书店里可能有惊喜。','适合吃一点甜的。','记得多喝水。','早点睡，明天更好。','可以把一件拖着的事做完。','窗边是今天的幸运位置。'];
const LK_COL=['本白','墨黑','雾灰','柿橙','松绿','藏青','樱粉','麦黄'];const LK_OBJ=['铅笔','旧书','围巾','钥匙扣','明信片','热茶','硬币','发夹'];const LK_PL=['书店','车站','咖啡馆','河边','窗边','便利店','公园','图书馆'];
function constSVG(i){const r=rng('c'+i);const pts=Array.from({length:5+Math.floor(r()*3)},()=>[30+r()*60,30+r()*60]);return '<svg viewBox="0 0 120 120" style="width:110px;height:110px"><circle cx="60" cy="60" r="56" fill="none" stroke="#1d1d1d" stroke-width="1"/><circle cx="60" cy="60" r="48" fill="none" stroke="#1d1d1d" stroke-width=".4"/><path d="'+pts.map((p,j)=>(j?'L':'M')+p[0].toFixed(1)+' '+p[1].toFixed(1)).join('')+'" fill="none" stroke="#1d1d1d" stroke-width="1"/>'+pts.map(p=>'<circle cx="'+p[0].toFixed(1)+'" cy="'+p[1].toFixed(1)+'" r="2.6" fill="#1d1d1d"/>').join('')+'</svg>'}
app('stars',{t:'星象',e:'STARS',icon:'stars',render(v){const si=setting('sign',null);
 const pick=()=>sheet({title:'我的星座',ok:null,html:'<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">'+SIGNS.map((s,i)=>'<button class="card" data-i="'+i+'" style="padding:12px 4px;text-align:center;'+(i===si?'border-color:#1d1d1d':'')+'"><div style="font-size:13px;letter-spacing:2px">'+s[0]+'</div><div class="num" style="font-size:11px;color:#999;margin-top:4px">'+s[1]+'</div></button>').join('')+'</div>',onMount(b,close){b.onclick=e=>{const x=e.target.closest('[data-i]');if(x){setSetting('sign',+x.dataset.i);close();v.refresh()}}}});
 if(si==null){v.html(emptyHTML('stars','选一个你的星座','每天会有一段小小的星象，<br>陪你开始这一天。','选择星座','pick'));v.on('pick',pick);v.cta(null);return}
 const r=rng(today()+'|'+si);const pk=a=>a[Math.floor(r()*a.length)];const txt=pk(FT_A)+pk(FT_B)+pk(FT_C);const st=[1+Math.floor(r()*5),1+Math.floor(r()*5),1+Math.floor(r()*5)];const lk=[pk(LK_COL),pk(LK_OBJ),pk(LK_PL)];
 const ai=DB.get('starsAI',{});const aik=today()+'|'+si;const d=new Date();
 v.html('<div style="display:flex;justify-content:center;padding-top:4px">'+constSVG(si)+'</div><div class="dsp" style="text-align:center;font-size:40px;letter-spacing:10px;padding-left:10px;margin-top:14px">'+SIGNS[si][0]+'</div><div class="cap" style="text-align:center;margin-top:6px">'+(d.getMonth()+1)+'.'+d.getDate()+' · 今日星象 · 模拟</div>'+
  '<div class="hr t" style="margin:18px 0 14px"></div><div style="font-size:13px;line-height:2;letter-spacing:1.5px">'+txt+'</div>'+
  '<div class="stat3" style="margin-top:16px;border-top-color:var(--line)">'+[['恋爱',st[0]],['工作',st[1]],['财运',st[2]]].map(x=>'<div><b style="font-family:var(--body);font-size:16px;letter-spacing:2px">'+'★'.repeat(x[1])+'<span style="color:#ddd">'+'★'.repeat(5-x[1])+'</span></b><span>'+x[0]+'</span></div>').join('')+'</div>'+
  '<div class="cap" style="margin-top:16px">幸运</div><div style="display:flex;justify-content:space-between;font-size:12px;letter-spacing:1.5px;margin-top:8px"><span>颜色 · '+lk[0]+'</span><span>物品 · '+lk[1]+'</span><span>地点 · '+lk[2]+'</span></div>'+
  (ai[aik]?'<div class="sec card"><div class="cap">AI 解读 · '+md(today())+'</div><div style="font-size:13px;line-height:2;letter-spacing:1px;margin-top:8px;white-space:pre-wrap">'+esc(ai[aik])+'</div></div>':'')+
  '<div class="sub" style="margin-top:16px;font-size:10px">「模拟」：由日期和星座计算出的趣味文字，每天固定不变，仅供一笑。</div>');
 v.right('more',()=>menu('星象',[{l:'更换星座',fn:pick}]));
 v.cta(ai[aik]?'重新请 AI 解读':'请 AI 解读今天',async()=>{const b=$('.cta',v.el);const old=b.innerHTML;b.innerHTML='<span class="spin"></span> 解读中…';const t=await callModel([{role:'system',content:'你是一位温柔、有分寸的星象专栏作者。用中文写今天（'+today()+'）给'+SIGNS[si][0]+'的一段每日星象，150字以内，具体、温暖、不迷信、不制造焦虑，不用 Markdown。'},{role:'user',content:'请写今天的'+SIGNS[si][0]+'运势。'}],400);b.innerHTML=old;if(!t)return;const a=DB.get('starsAI',{});a[aik]=t;DB.set('starsAI',a);v.refresh()})}});

/* ================= 绿植 ================= */
const plantLeft=p=>{const due=addDays(p.last||today(),p.interval||7);return dayDiff(today(),due)};
function plantSheet(p,after){const isNew=!p;p=p||{id:uid(),interval:7,last:today(),log:[]};formSheet({title:isNew?'添一盆绿植':'编辑绿植',fields:[{k:'name',l:'名字',req:1,ph:'绿萝'},{k:'place',l:'放在哪里',ph:'窗边'},{k:'interval',l:'每几天浇一次水',t:'number'},{k:'last',l:'上次浇水',t:'date'},{k:'care',l:'照顾要点',ph:'冬天少浇'},{k:'photo',l:'照片（可选）',t:'photo'}],data:p,onSave:x=>{if(!(x.interval>0))x.interval=7;if(p.photo&&p.photo!==x.photo)Blob$.del(p.photo);Object.assign(p,x);upsert('plants',p);after()},onDelete:isNew?null:()=>{Blob$.del(p.photo);remove('plants',p.id);after()}})}
app('plants',{t:'绿植',e:'PLANTS',icon:'plants',render(v){const ps=list('plants').sort((a,b)=>plantLeft(a)-plantLeft(b));const memo=DB.get('plantMemo','');
 if(!ps.length)v.html(emptyHTML('plants','还没有绿植','窗边那盆小植物，也给它一个名字吧。<br>到了该浇水的日子，这里会提醒你。','添一盆','add')+'<div class="sec">'+capRow('冬日备忘','')+'<textarea id="pm" class="paperta" style="min-height:80px;margin-top:10px;font-size:14px" placeholder="室温别低于 10°。上午浇水。">'+esc(memo)+'</textarea></div>');
 else v.html(ps.map(p=>{const l=plantLeft(p);const iv=p.interval||7;const segs=Math.min(iv,7);const filled=Math.round(clamp((iv-Math.max(l,0))/iv,0,1)*segs);return '<div class="li" data-act="edit" data-id="'+p.id+'">'+phImg(p.photo,'','width:64px;height:64px')+'<div class="m"><div class="t">'+esc(p.name)+'</div><div class="s">'+esc([p.place,'每'+iv+'天浇水',p.care].filter(Boolean).join(' · '))+'</div><div style="display:flex;gap:3px;margin-top:8px">'+Array.from({length:segs},(_,i)=>'<i style="width:18px;height:3px;background:'+(i<filled?'#1d1d1d':'#ddd')+'"></i>').join('')+'</div></div><div style="text-align:right;flex:none"><div style="font-size:11px;letter-spacing:1px;color:'+(l<0?'#a33':l===0?'#1d1d1d':'#888')+'">'+(l<0?'过了'+(-l)+'天':l===0?'今天':'还有'+l+'天')+'</div><button class="obtn sm" data-act="water1" data-id="'+p.id+'" style="margin-top:8px">'+ico('drop')+'浇</button></div></div>'}).join('')+'<div class="sec">'+capRow('冬日备忘','')+'<textarea id="pm" class="paperta" style="min-height:80px;margin-top:10px;font-size:14px" placeholder="室温别低于 10°。上午浇水。">'+esc(memo)+'</textarea></div>');
 $('#pm',v.body).oninput=e=>DB.set('plantMemo',e.target.value);
 const water=ids=>{const all=list('plants');all.forEach(p=>{if(ids.includes(p.id)){p.last=today();p.log=(p.log||[]);p.log.unshift(Date.now());p.log=p.log.slice(0,30)}});DB.set('plants',all);toast('浇好了 '+ids.length+' 盆');v.refresh()};
 v.on('add',()=>plantSheet(null,()=>v.refresh()));
 v.on('edit',(el,d,e)=>{if(e.target.closest('[data-act="water1"]'))return;const p=ps.find(x=>x.id===d.id);plantSheet(p,()=>v.refresh())});
 v.on('water1',(el,d,e)=>{e.stopPropagation();water([d.id])});
 v.right('plus',()=>plantSheet(null,()=>v.refresh()));
 v.cta(ps.length?'记录浇水':null,()=>{const due=ps.filter(p=>plantLeft(p)<=0).map(p=>p.id);sheet({title:'记录浇水',ok:'浇好了',html:'<div class="sub" style="margin-bottom:6px">选中今天浇过的（已默认勾选到期的）</div>'+ps.map(p=>'<div class="fld rowf"><label style="font-size:14px;letter-spacing:2px;font-family:var(--body);color:#1d1d1d;text-transform:none">'+esc(p.name)+' <span class="mut" style="font-size:11px">'+(plantLeft(p)<=0?'该浇了':'还有'+plantLeft(p)+'天')+'</span></label><span class="tgl'+(due.includes(p.id)?' on':'')+'" data-pid="'+p.id+'"></span></div>').join(''),onMount(b){b.onclick=e=>{const t=e.target.closest('.tgl');if(t)t.classList.toggle('on')}},onOk(b){const ids=$$('.tgl.on',b).map(t=>t.dataset.pid);if(!ids.length){toast('一盆都没选');return false}water(ids)}})})}});

/* ================= 朗读 ================= */
const TTS={u:null,playing:false,idx:0,
 sents(t){return (t.body||'').replace(/\r/g,'').split(/(?<=[。！？!?；;…\n])/).map(s=>s.trim()).filter(Boolean)},
 voices(){return (window.speechSynthesis?speechSynthesis.getVoices():[]).filter(v=>/^(zh|ja|cmn|yue)/i.test(v.lang))},
 stop(){this.playing=false;if(window.speechSynthesis)speechSynthesis.cancel()},
 speak(t,i,onstep){if(!window.speechSynthesis){toast('这台设备不支持朗读');return}const ss=this.sents(t);if(i>=ss.length){this.playing=false;t.pos=0;upsert('texts',t);onstep&&onstep('end');return}this.idx=i;t.pos=i;upsert('texts',t);this.playing=true;speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(ss[i]);const rate=setting('ttsRate',1);u.rate=rate;const vn=setting('ttsVoice','');const vs=this.voices();const vo=vs.find(x=>x.name===vn)||vs.find(x=>/zh/i.test(x.lang));if(vo){u.voice=vo;u.lang=vo.lang}else u.lang=/[\u3040-\u30ff]/.test(ss[i])?'ja-JP':'zh-CN';
  u.onend=()=>{if(this.playing&&this.u===u)this.speak(t,i+1,onstep)};u.onerror=()=>{};this.u=u;speechSynthesis.speak(u);onstep&&onstep('step')}};
function textSheet(t,after){const isNew=!t;t=t||{id:uid(),title:'',author:'',body:'',pos:0,added:Date.now()};formSheet({title:isNew?'放一篇文字进来':'编辑',fields:[{k:'title',l:'标题',req:1,ph:'银河铁道之夜'},{k:'author',l:'作者',ph:'宫泽贤治'},{k:'body',l:'正文（粘贴进来，或从文件导入）',t:'textarea',rows:8}],data:t,bottom:'<button class="obtn" id="txi" style="margin-top:14px;width:100%">从文件导入 .txt</button>',onMount(b){$('#txi',b).onclick=async()=>{const f=(await pickFile('.txt,text/plain'))[0];if(!f)return;const buf=await f.arrayBuffer();let s=new TextDecoder('utf-8').decode(buf);if(s.includes('\uFFFD')){try{s=new TextDecoder('gbk').decode(buf)}catch(e){}}$('[data-k="body"]',b).value=s;const ti=$('[data-k="title"]',b);if(!ti.value)ti.value=f.name.replace(/\.txt$/i,'');toast('已读入 '+s.length+' 字')}},onSave:x=>{if(!x.body)return toast('正文是空的'),false;Object.assign(t,x);if(isNew)t.pos=0;upsert('texts',t);after(t)},onDelete:isNew?null:()=>{remove('texts',t.id);after(null)}})}
app('reading',{t:'朗读',e:'READING',icon:'reading',render(v,P){const ts=list('texts');if(!ts.length){v.html(emptyHTML('reading','还没有要读的文字','粘贴一段喜欢的文章，或者导入 .txt，<br>让手机慢慢读给你听。','放一篇进来','add'));v.on('add',()=>textSheet(null,t=>{P.id=t.id;v.refresh()}));v.cta(null);v.right('plus',()=>textSheet(null,t=>{P.id=t.id;v.refresh()}));return}
 const t=ts.find(x=>x.id===(P.id||setting('ttsCur','')))||ts[0];P.id=t.id;setSetting('ttsCur',t.id);const ss=TTS.sents(t);const pos=clamp(t.pos||0,0,Math.max(0,ss.length-1));const rate=setting('ttsRate',1);
 const total=(t.body||'').length;const done=ss.slice(0,pos).join('').length;const secs=c=>c/(4.2*rate);const vs=TTS.voices();
 v.html('<div class="caprow"><span class="cap">正在读</span><span class="cap">'+(pos+1)+' / '+ss.length+' 句</span></div><div class="dsu" style="font-size:26px;letter-spacing:3px;margin-top:10px;line-height:1.3">'+esc(t.title)+'</div><div style="font-size:10.5px;color:#888;letter-spacing:2px;margin-top:6px">'+esc(t.author||'')+(t.author?' · ':'')+'朗读 · <span class="num">'+fmtDur(secs(done))+' / '+fmtDur(secs(total))+'</span></div>'+
  '<div class="readbox" id="rbx" style="margin-top:14px">'+ss.map((s,i)=>i===pos?'<u id="cs">'+esc(s)+'</u>':'<span data-act="jump" data-i="'+i+'">'+esc(s)+'</span>').join('')+'</div><div class="prog" style="margin-top:12px"><i style="width:'+(ss.length?(pos/ss.length*100):0)+'%"></i></div>'+
  '<div class="ctrl"><button data-act="rw">'+ico('rew')+'</button><button data-act="pp">'+ico(TTS.playing?'pause':'play')+'</button><button data-act="ff">'+ico('fwd')+'</button></div>'+
  '<div class="fld"><label>语速 <span class="num" style="float:right;font-size:13px;color:#1d1d1d" id="rv">'+rate.toFixed(1)+'×</span></label><input type="range" id="rr" min="0.5" max="2" step="0.1" value="'+rate+'"></div>'+
  '<div class="fld"><label>声音</label><select id="vsel"><option value="">自动（中文）</option>'+vs.map(x=>'<option value="'+esc(x.name)+'"'+(x.name===setting('ttsVoice','')?' selected':'')+'>'+esc(x.name+' · '+x.lang)+'</option>').join('')+'</select>'+(vs.length?'':'<div class="sub" style="margin-top:4px">还没读到系统里的中文/日文声音，会用默认声音。</div>')+'</div>'+
  (ts.length>1?'<div class="sec">'+capRow('书架',ts.length+' 篇')+ts.map(x=>'<div class="li" data-act="sel" data-id="'+x.id+'" style="padding:11px 0"><div class="m"><div class="t" style="font-weight:'+(x.id===t.id?600:400)+'">'+esc(x.title)+'</div><div class="s">'+esc(x.author||'')+' · '+(x.body||'').length+' 字</div></div></div>').join('')+'</div>':''));
 requestAnimationFrame(()=>{const c=$('#cs',v.body),bx=$('#rbx',v.body);if(c&&bx)bx.scrollTop=c.offsetTop-bx.offsetTop-60});
 const step=()=>{if(document.body.contains(v.el))v.refresh()};
 v.on('pp',()=>{if(TTS.playing){TTS.stop();v.refresh()}else TTS.speak(t,pos,step)});
 v.on('rw',()=>{const n=Math.max(0,pos-1);if(TTS.playing)TTS.speak(t,n,step);else{t.pos=n;upsert('texts',t);v.refresh()}});
 v.on('ff',()=>{const n=Math.min(ss.length-1,pos+1);if(TTS.playing)TTS.speak(t,n,step);else{t.pos=n;upsert('texts',t);v.refresh()}});
 v.on('jump',(el,d)=>{const n=+d.i;if(TTS.playing)TTS.speak(t,n,step);else{t.pos=n;upsert('texts',t);v.refresh()}});
 v.on('sel',(el,d)=>{TTS.stop();P.id=d.id;v.refresh()});
 $('#rr',v.body).oninput=e=>{$('#rv',v.body).textContent=(+e.target.value).toFixed(1)+'×'};$('#rr',v.body).onchange=e=>{setSetting('ttsRate',+e.target.value);if(TTS.playing)TTS.speak(t,pos,step)};
 $('#vsel',v.body).onchange=e=>{setSetting('ttsVoice',e.target.value);if(TTS.playing)TTS.speak(t,pos,step)};
 if(window.speechSynthesis&&!vs.length&&!P.vw){P.vw=1;speechSynthesis.onvoiceschanged=()=>{speechSynthesis.onvoiceschanged=null;if(document.body.contains(v.el)&&!TTS.playing)v.refresh()}}
 v.cleanups.push(()=>TTS.stop());
 v.right('more',()=>menu(t.title,[{l:'放一篇新的进来',fn:()=>textSheet(null,x=>{P.id=x.id;v.refresh()})},{l:'编辑这一篇',fn:()=>textSheet(t,x=>{if(!x)P.id=null;v.refresh()})},{l:'从头开始',fn:()=>{t.pos=0;upsert('texts',t);v.refresh()}}]));v.cta(null)}});

/* ================= 天色 ================= */
const SKY_COL=['湛蓝','灰白','铅灰','橘粉','紫灰','透明','金黄','墨蓝'];
app('sky',{t:'天色',e:'SKY',icon:'sky',render(v){const city=Weather.city();const w=Weather.view();const diary=list('skyDiary').sort((a,b)=>b.date.localeCompare(a.date));const d=new Date();
 let h='<div class="caprow"><span class="cap">'+esc(city?city.name:(w&&w.manual?'手动填写':'未设置城市'))+'</span><span class="cap">'+(d.getMonth()+1)+'.'+d.getDate()+' '+['SUN','MON','TUE','WED','THU','FRI','SAT'][d.getDay()]+'</span></div>';
 if(w){const glow=w.cloud==null?'—':w.cloud<20?'少许':w.cloud<70?'有希望':'看不到';const ss=w.sunset?w.sunset.slice(11,16):'';
  h+='<div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px"><div class="num" style="font-size:96px;line-height:1">'+w.temp+'°</div><svg class="l" viewBox="0 0 24 24" style="width:64px;height:64px;stroke-width:1">'+P[w.icon]+'</svg></div><div style="font-size:13px;letter-spacing:3px;margin-top:8px">'+w.desc+(w.days&&w.days[1]?' · 明天'+wxOf(w.days[1].code)[0]:'')+'</div><div style="font-size:10.5px;color:#888;letter-spacing:1.5px;margin-top:8px">最高 '+w.hi+'° / 最低 '+w.lo+'°'+(ss?' · 日落 '+ss+' · 晚霞预报 '+glow:'')+(w.manual?' · 手动填写':' · 更新于 '+hm(w.ts))+'</div>';
  if(w.days&&w.days.length)h+='<div class="hr t" style="margin:16px 0 12px"></div><div class="fc7">'+w.days.slice(0,7).map(x=>'<div><div class="num" style="font-size:11px;color:#999">'+(+x.date.slice(8))+'</div><svg class="l" viewBox="0 0 24 24" style="margin:6px auto">'+P[wxOf(x.code)[2]]+'</svg><div class="num" style="font-size:14px">'+x.hi+'°</div><div class="num" style="font-size:11px;color:#aaa">'+x.lo+'°</div></div>').join('')+'</div>'}
 else h+='<div style="padding:26px 0 8px"><div class="num" style="font-size:96px;line-height:1;color:#ddd">—°</div><div class="sub" style="margin-top:8px">'+(city?'暂时连不上天气服务。':'先设置一个城市，就能看到真实的天气预报。')+'</div><div class="btnrow" style="margin-top:14px"><button class="obtn sm fill" data-act="city">'+(city?'重新获取':'设置城市')+'</button><button class="obtn sm" data-act="manual">手动填写天气</button></div></div>';
 h+='<div class="sec"><div class="hr t" style="margin-bottom:12px"></div>'+capRow('天空日记',diary.length+' 篇')+(diary.length?diary.map(x=>'<div class="li" data-act="e" data-id="'+x.id+'" style="padding:11px 0"><span style="width:14px;height:14px;border-radius:50%;flex:none;margin-top:3px;border:1px solid #ccc;background:'+({湛蓝:'#8fb3d9',灰白:'#e4e4e1',铅灰:'#8d8f93',橘粉:'#f0b9a0',紫灰:'#b4a8c0',透明:'#fff',金黄:'#e8cf8a',墨蓝:'#3c4a63'}[x.color]||'#eee')+'"></span><div class="m"><div class="t" style="font-weight:400;font-size:12.5px;line-height:1.8">'+esc(x.color?x.color+' · ':'')+esc(x.t||'')+'</div></div><span class="d">'+md(x.date)+'</span></div>').join(''):'<div class="sub" style="padding:14px 0;line-height:2">抬头看看今天的天。<br>两道飞机云、傍晚的粉色……都可以记下来。</div>')+'</div>';
 v.html(h);
 v.on('city',()=>city?Weather.fetch(true).then(x=>{if(!x)toast('还是连不上，可以先手动填写');v.refresh()}):Weather.citySheet(()=>v.refresh()));v.on('manual',()=>Weather.manualSheet(()=>v.refresh()));
 const ds=(x)=>{const isNew=!x;x=x||{id:uid(),date:today()};formSheet({title:isNew?'记下今天的天色':'天空日记',fields:[{k:'date',l:'日期',t:'date'},{k:'color',l:'天的颜色',t:'chips',o:SKY_COL},{k:'t',l:'看到了什么',t:'textarea',rows:3,ph:'两道飞机云交叉在一起。',req:1}],data:x,onSave:o=>{Object.assign(x,o);upsert('skyDiary',x);v.refresh()},onDelete:isNew?null:()=>{remove('skyDiary',x.id);v.refresh()}})};
 v.on('e',(el,d)=>ds(diary.find(x=>x.id===d.id)));
 v.right('more',()=>menu('天色',[{l:'刷新天气',fn:()=>Weather.fetch(true).then(x=>{toast(x?'已更新':'连不上天气服务');v.refresh()})},{l:'更换城市',fn:()=>Weather.citySheet(()=>v.refresh())},{l:'手动填写天气',fn:()=>Weather.manualSheet(()=>v.refresh())}]));
 v.cta('记下今天的天色',()=>ds(null));
 if(city&&(!w||w.manual===undefined&&Date.now()-w.ts>30*6e4))Weather.fetch().then(x=>{if(x&&document.body.contains(v.el))v.refresh()})}});

/* ================= 算盘 ================= */
app('calc',{t:'算盘',e:'CALC',icon:'calc',render(v,P){if(!P.s)P.s={cur:'0',acc:null,op:null,expr:'',fresh:true};const S=P.s;
 const val=+S.cur||0;const fmt=n=>{if(!isFinite(n))return '错误';const s=String(+n.toPrecision(12));const [i,f]=s.split('.');return (+i).toLocaleString('en-US')+(f?'.'+f:'')};
 const disp=S.cur.endsWith('.')?fmt(+S.cur.slice(0,-1))+'.':(S.cur.includes('.')&&/0+$/.test(S.cur)?(+S.cur.split('.')[0]).toLocaleString('en-US')+'.'+S.cur.split('.')[1]:fmt(val));
 const intPart=Math.floor(Math.abs(val));const digits=String(intPart).padStart(9,'0').slice(-9).split('').map(Number);
 const rods=digits.map((dg,ri)=>{const h=dg>=5,lo=dg%5;return '<div class="rod" data-ri="'+ri+'"><div class="bd'+(h?' on':'')+'" data-act="bead" data-ri="'+ri+'" data-b="h" style="transform:translateY('+(h?6:0)+'px)"></div><div class="beam"></div>'+[1,2,3,4].map(k=>'<div class="bd'+(k<=lo?' on':'')+'" data-act="bead" data-ri="'+ri+'" data-b="'+k+'" style="margin-top:2px;transform:translateY('+(k<=lo?-3:5)+'px)"></div>').join('')+'</div>'}).join('');
 const fs=disp.length>11?34:disp.length>8?44:56;
 v.html('<div style="text-align:right;font-family:var(--num);font-size:14px;color:#aaa;min-height:20px;letter-spacing:1px" class="ell">'+esc(S.expr)+'</div><div class="num" style="text-align:right;font-size:'+fs+'px;line-height:1.1;margin-top:4px;letter-spacing:-.5px">'+disp+'</div><div class="abacus" style="margin-top:14px">'+rods+'</div><div class="sub" style="font-size:10px;margin:6px 0 16px;text-align:center">算珠跟着数字走；也可以直接拨珠子。</div>'+
  '<div class="kb">'+[['C','fn'],['±','fn'],['%','fn'],['÷','op'],['7'],['8'],['9'],['×','op'],['4'],['5'],['6'],['−','op'],['1'],['2'],['3'],['+','op'],['0'],['.'],['⌫','fn'],['=','op']].map(k=>'<button class="'+(k[1]==='op'?'op':'')+'" data-act="k" data-k="'+k[0]+'" style="'+(k[1]==='fn'?'background:#e4e4e1;font-size:20px':'')+'">'+k[0]+'</button>').join('')+'</div>');
 const calc=(a,b,o)=>o==='+'?a+b:o==='−'?a-b:o==='×'?a*b:o==='÷'?(b===0?NaN:a/b):b;
 v.on('k',(el,d)=>{const k=d.k;
  if(/[0-9]/.test(k)){if(S.fresh||S.cur==='0'){S.cur=k;S.fresh=false}else if(S.cur.replace(/[-.]/g,'').length<12)S.cur+=k}
  else if(k==='.'){if(S.fresh){S.cur='0.';S.fresh=false}else if(!S.cur.includes('.'))S.cur+='.'}
  else if(k==='C'){Object.assign(S,{cur:'0',acc:null,op:null,expr:'',fresh:true})}
  else if(k==='⌫'){if(!S.fresh){S.cur=S.cur.length>1?S.cur.slice(0,-1):'0';if(S.cur==='-')S.cur='0'}}
  else if(k==='±'){S.cur=S.cur.startsWith('-')?S.cur.slice(1):(S.cur==='0'?'0':'-'+S.cur)}
  else if(k==='%'){S.cur=String(+(+S.cur/100).toPrecision(12));S.fresh=true}
  else if(k==='='){if(S.op!=null){const r=calc(S.acc,+S.cur,S.op);S.expr=fmt(S.acc)+' '+S.op+' '+fmt(+S.cur)+' =';S.cur=String(+r.toPrecision(12));S.acc=null;S.op=null;S.fresh=true}}
  else{if(S.op!=null&&!S.fresh){S.acc=calc(S.acc,+S.cur,S.op);S.cur=String(+S.acc.toPrecision(12))}else if(S.op==null)S.acc=+S.cur;S.op=k;S.expr=fmt(S.acc)+' '+k;S.fresh=true}
  if(S.cur==='NaN'||S.cur==='Infinity'||S.cur==='-Infinity'){S.cur='0';S.expr='不能除以零';S.acc=null;S.op=null;S.fresh=true}
  v.refresh()});
 v.on('bead',(el,d)=>{const ri=+d.ri;const ds=digits.slice();const dg=ds[ri];if(d.b==='h')ds[ri]=dg>=5?dg-5:dg+5;else{const k=+d.b;const lo=dg%5;const nl=lo>=k?k-1:k;ds[ri]=(dg>=5?5:0)+nl}const n=+ds.join('');const frac=S.cur.includes('.')?'.'+S.cur.split('.')[1]:'';S.cur=String(n)+(frac&&frac!=='.'?frac:'');if(val<0&&n>0)S.cur='-'+S.cur;S.fresh=false;v.refresh()});
 v.right('more',()=>menu('算盘',[{l:'清零',fn:()=>{Object.assign(S,{cur:'0',acc:null,op:null,expr:'',fresh:true});v.refresh()}},{l:'复制结果',fn:()=>{navigator.clipboard&&navigator.clipboard.writeText(String(val)).then(()=>toast('已复制 '+val),()=>toast(String(val)))}}]));v.cta(null)}});

/* ================= boot ================= */
function boot(){
 if(/[?&]sim\b/.test(location.search))document.body.classList.add('sim');
 applySettings();
 document.addEventListener('gesturestart',e=>e.preventDefault());
 document.addEventListener('dblclick',e=>e.preventDefault(),{passive:false});
 history.replaceState({tk:0},'');
 Home.init();
 // persistent storage request (helps iOS keep data)
 if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});
 // resume an unfinished walk's GPS
 if(DB.get('walkNow',null))walkStartGeo();
 window.TK={VER,push,APPS,DB,Home,jqAround,moonInfo,stack};
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();
