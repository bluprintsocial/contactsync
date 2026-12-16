/* BLUPRINT form controls: dropdowns, date and time fields open BLUPRINT menus instead of the
   phone's or computer's own pickers. The real <select>/<input> stays in the page, so values,
   forms and page scripts work as before; only the pop-up is replaced. */
(()=>{if(window.__bpUI)return;window.__bpUI=1;
const d=document,canPop=typeof HTMLElement.prototype.showPopover==='function';
let open=null,touch=null,ta='',taT=0,viaTouch=false;
const isSel=t=>t&&t.tagName==='SELECT'&&!t.multiple&&!(t.size>1);
const kindOf=t=>t.dataset.bpType||t.type;
const isDT=t=>t&&t.tagName==='INPUT'&&(kindOf(t)==='date'||kindOf(t)==='time');
const ok=t=>(isSel(t)||isDT(t))&&!t.disabled&&!t.readOnly&&!t.closest('[data-native]');
const target=e=>{const t=e.target&&e.target.closest?e.target.closest('select,input'):null;return ok(t)?t:null};
const fire=el=>{el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}))};
const pad=n=>String(n).padStart(2,'0');
const iso=dt=>dt.getFullYear()+'-'+pad(dt.getMonth()+1)+'-'+pad(dt.getDate());
const parseD=s=>{const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(s||'');return m?new Date(+m[1],+m[2]-1,+m[3]):null};
const svg=p=>`<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="${p}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

function mkPop(cls,el){const p=d.createElement('div');p.className='bp-pop '+cls;p.tabIndex=-1;if(canPop)p.setAttribute('popover','manual');
 const cs=getComputedStyle(el);p.style.fontFamily=cs.fontFamily;p.style.fontSize=Math.max(14,Math.min(18,parseFloat(cs.fontSize)||16))+'px';
 p.addEventListener('mousedown',e=>e.preventDefault());return p}
function place(){if(!open)return;const {el,pop}=open,r=el.getBoundingClientRect(),vw=innerWidth,vh=innerHeight;
 if(r.bottom<0||r.top>vh){close();return}
 if(!pop.classList.contains('bp-cal')){pop.style.minWidth=Math.min(vw-16,Math.max(r.width,160))+'px';pop.style.maxWidth=Math.min(vw-16,Math.max(r.width,420))+'px';
  const room=Math.max(vh-r.bottom,r.top)-20;pop.style.maxHeight=Math.max(160,Math.min(320,room))+'px'}
 const ph=pop.offsetHeight,pw=pop.offsetWidth,below=vh-r.bottom-8,above=r.top-8;
 let top=(ph<=below||below>=above)?r.bottom+6:r.top-6-ph;top=Math.max(8,Math.min(top,vh-ph-8));
 let left=Math.max(8,Math.min(r.left,vw-pw-8));pop.style.top=top+'px';pop.style.left=left+'px'}
function show(el,pop,o){close();const host=el.closest('dialog[open]')||d.body;host.appendChild(pop);
 if(canPop)try{pop.showPopover()}catch(e){}
 open=Object.assign({el,pop},o);el.setAttribute('aria-expanded','true');place()}
function close(refocus){if(!open)return;const o=open;open=null;try{if(canPop&&o.pop.matches(':popover-open'))o.pop.hidePopover()}catch(e){}
 o.pop.remove();o.el.setAttribute('aria-expanded','false');if(refocus&&!viaTouch)o.el.focus({preventScroll:true})}

/* a list menu, used by dropdowns and time fields */
function list(el,entries,pick){const pop=mkPop('bp-list',el);pop.setAttribute('role','listbox');const items=[];
 if(el.labels&&el.labels[0])pop.setAttribute('aria-label',el.labels[0].textContent.trim());
 for(const en of entries){if(en.group){const g=d.createElement('div');g.className='bp-grp';g.textContent=en.group;pop.appendChild(g);continue}
  const b=d.createElement('div');b.className='bp-opt'+(en.ind?' ind':'');b.setAttribute('role','option');b.textContent=en.label;
  if(en.disabled)b.setAttribute('aria-disabled','true');if(en.selected)b.setAttribute('aria-selected','true');b._e=en;items.push(b);pop.appendChild(b)}
 let act=-1;const setAct=(i,scroll=true)=>{if(items[act])items[act].classList.remove('act');act=i;const b=items[act];if(b){b.classList.add('act');if(scroll)b.scrollIntoView({block:'nearest'})}};
 const choose=b=>{if(!b||b._e.disabled)return;close(true);pick(b._e)};
 const step=dir=>{let i=act;for(let n=0;n<items.length;n++){i=Math.max(0,Math.min(items.length-1,i+dir));if(!items[i]._e.disabled)break;if(i===0||i===items.length-1)break}if(!items[i]._e.disabled)setAct(i)};
 pop.addEventListener('click',e=>choose(e.target.closest('.bp-opt')));
 pop.addEventListener('mousemove',e=>{const b=e.target.closest('.bp-opt');const i=items.indexOf(b);if(b&&i!==act&&!b._e.disabled)setAct(i,false)});
 show(el,pop,{key(e){const k=e.key;
  if(k==='ArrowDown'){step(1)}else if(k==='ArrowUp'){if(e.altKey){close(true)}else step(-1)}
  else if(k==='Home'){act=-1;step(1)}else if(k==='End'){act=items.length;step(-1)}
  else if(k==='PageDown'){for(let n=0;n<8;n++)step(1)}else if(k==='PageUp'){for(let n=0;n<8;n++)step(-1)}
  else if(k==='Enter'||k===' '){if(k===' '&&ta)return typeAhead(' ');choose(items[act])}
  else if(k==='Escape'){close(true)}else if(k==='Tab'){close();return false}
  else if(k.length===1&&!e.metaKey&&!e.ctrlKey&&!e.altKey){typeAhead(k)}else return false;return true}});
 function typeAhead(ch){clearTimeout(taT);ta+=ch.toLowerCase();taT=setTimeout(()=>ta='',700);
  const start=ta.length===1?act+1:act,n=items.length;for(let j=0;j<n;j++){const i=(start+j)%n;if(!items[i]._e.disabled&&items[i].textContent.trim().toLowerCase().startsWith(ta)){setAct(i);break}}}
 const s=items.findIndex(b=>b._e.selected);setAct(s>=0?s:-1);if(s<0){act=-1;step(1)}
 if(!viaTouch)pop.focus({preventScroll:true})}

function openSelect(sel){const en=[];
 const add=(o,ind)=>{if(o.hidden)return;en.push({label:(o.label||o.textContent).trim()||' ',o,disabled:o.disabled||(o.parentElement&&o.parentElement.disabled),selected:o.selected,ind})};
 for(const n of sel.children){if(n.tagName==='OPTGROUP'){en.push({group:n.label});for(const o of n.children)if(o.tagName==='OPTION')add(o,1)}else if(n.tagName==='OPTION')add(n)}
 list(sel,en,e=>{if(!e.o.selected){e.o.selected=true;fire(sel)}})}

function openTime(inp){const st=parseFloat(inp.step),step=st>=60?st/60:15,cur=inp.value.slice(0,5);
 const toM=s=>{const m=/^(\d{2}):(\d{2})/.exec(s||'');return m?+m[1]*60+ +m[2]:null};
 const lo=toM(inp.min)??0,hi=toM(inp.max)??(24*60-1),en=[];const times=new Set();
 for(let m=lo;m<=hi;m+=step)times.add(m);const c=toM(cur);if(c!=null)times.add(c);
 for(const m of [...times].sort((a,b)=>a-b)){const h=Math.floor(m/60),mm=m%60,v=pad(h)+':'+pad(mm);
  en.push({label:((h%12)||12)+':'+pad(mm)+(h<12?' am':' pm'),v,selected:v===cur})}
 list(inp,en,e=>{if(inp.value.slice(0,5)!==e.v){inp.value=e.v;fire(inp)}})}

function openDate(inp){const pop=mkPop('bp-cal',inp);pop.setAttribute('role','dialog');pop.setAttribute('aria-label','Choose a date');
 const sel=parseD(inp.value),min=parseD(inp.min),max=parseD(inp.max),today=new Date();today.setHours(0,0,0,0);
 let focus=sel||(min&&today<min?min:max&&today>max?max:today),view=new Date(focus.getFullYear(),focus.getMonth(),1);
 const allowed=dt=>!(min&&dt<min)&&!(max&&dt>max);
 const pick=dt=>{const v=iso(dt);close(true);if(inp.value!==v){inp.value=v;fire(inp)}};
 function render(){const y=view.getFullYear(),m=view.getMonth(),first=(new Date(y,m,1).getDay()+6)%7,start=new Date(y,m,1-first);
  let h=`<div class="bp-h"><button type="button" class="bp-nav" data-m="-1" aria-label="Previous month">${svg('M10 3L5 8l5 5')}</button><b aria-live="polite">${view.toLocaleDateString('en-IN',{month:'long',year:'numeric'})}</b><button type="button" class="bp-nav" data-m="1" aria-label="Next month">${svg('M6 3l5 5-5 5')}</button></div><div class="bp-g" role="grid">`;
  for(const w of ['Mo','Tu','We','Th','Fr','Sa','Su'])h+=`<div class="bp-wd">${w}</div>`;
  for(let i=0;i<42;i++){const dt=new Date(start.getFullYear(),start.getMonth(),start.getDate()+i),v=iso(dt),cl=['bp-d'];
   if(dt.getMonth()!==m)cl.push('out');if(+dt===+today)cl.push('today');if(sel&&+dt===+sel)cl.push('sel');if(+dt===+focus)cl.push('focus');
   h+=`<button type="button" class="${cl.join(' ')}" data-d="${v}" aria-label="${dt.toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long',year:'numeric'})}"${sel&&+dt===+sel?' aria-pressed="true"':''}${allowed(dt)?'':' disabled'} tabindex="-1">${dt.getDate()}</button>`}
  h+=`</div><div class="bp-f"><button type="button" data-a="clear"${inp.required?' hidden':''}>Clear</button><button type="button" data-a="today"${allowed(today)?'':' disabled'}>Today</button></div>`;
  pop.innerHTML=h}
 pop.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||b.disabled)return;
  if(b.dataset.m){view=new Date(view.getFullYear(),view.getMonth()+ +b.dataset.m,1);focus=new Date(view);render();return}
  if(b.dataset.d){pick(parseD(b.dataset.d));return}
  if(b.dataset.a==='today'){pick(today);return}
  if(b.dataset.a==='clear'){close(true);if(inp.value){inp.value='';fire(inp)}}});
 const move=n=>{const f=new Date(focus.getFullYear(),focus.getMonth(),focus.getDate()+n);focus=f;view=new Date(f.getFullYear(),f.getMonth(),1);render()};
 render();show(inp,pop,{key(e){const k=e.key;
  if(k==='ArrowLeft')move(-1);else if(k==='ArrowRight')move(1);else if(k==='ArrowUp')move(-7);else if(k==='ArrowDown')move(7);
  else if(k==='PageUp'){view=new Date(view.getFullYear(),view.getMonth()-1,1);focus=new Date(view);render()}
  else if(k==='PageDown'){view=new Date(view.getFullYear(),view.getMonth()+1,1);focus=new Date(view);render()}
  else if(k==='Enter'||k===' '){if(allowed(focus))pick(focus)}else if(k==='Escape')close(true);else if(k==='Tab'){close();return false}else return false;return true}});
 if(!viaTouch)pop.focus({preventScroll:true})}

function openFor(t){if(open&&open.el===t){close(true);return}if(!viaTouch)t.focus({preventScroll:true});
 if(isSel(t))openSelect(t);else if(kindOf(t)==='date')openDate(t);else openTime(t)}

/* stop the OS picker, open ours */
d.addEventListener('mousedown',e=>{if(open&&!open.pop.contains(e.target)&&e.target!==open.el)close();
 const t=target(e);if(!t||e.button!==0)return;e.preventDefault();viaTouch=false;openFor(t)},true);
d.addEventListener('touchstart',e=>{const t=target(e);touch=t?{t,x:e.touches[0].clientX,y:e.touches[0].clientY,moved:false}:null;
 if(open&&!open.pop.contains(e.target)&&e.target!==open.el&&!t)close()},{capture:true,passive:true});
d.addEventListener('touchmove',e=>{if(touch&&(Math.abs(e.touches[0].clientX-touch.x)>8||Math.abs(e.touches[0].clientY-touch.y)>8))touch.moved=true},{capture:true,passive:true});
d.addEventListener('touchend',e=>{if(!touch)return;const t=touch.t,m=touch.moved;touch=null;if(m)return;e.preventDefault();viaTouch=true;openFor(t)},{capture:true,passive:false});
d.addEventListener('click',e=>{if(target(e))e.preventDefault()},true);
d.addEventListener('keydown',e=>{
 if(open){if(open.key(e)){e.preventDefault();e.stopPropagation()}return}
 const t=e.target;if(!ok(t))return;const k=e.key;
 const go=k==='F4'||(e.altKey&&(k==='ArrowDown'||k==='ArrowUp'))||k===' '||k==='Enter'||(isSel(t)&&(k==='ArrowDown'||k==='ArrowUp'));
 if(go){e.preventDefault();e.stopPropagation();viaTouch=false;openFor(t)}},true);
addEventListener('scroll',e=>{if(open&&!(e.target&&e.target.nodeType===1&&open.pop.contains(e.target)))place()},true);
addEventListener('resize',()=>close());
addEventListener('blur',()=>close());
d.addEventListener('focusin',e=>{if(open&&!open.pop.contains(e.target)&&e.target!==open.el)close()});
/* the field shows the menu is a list */
const mark=t=>{if(ok(t)&&!t.hasAttribute('aria-haspopup'))t.setAttribute('aria-haspopup',isSel(t)?'listbox':kindOf(t)==='date'?'dialog':'listbox')};
d.addEventListener('focusin',e=>mark(e.target));

/* date and time fields show the same text on every device: "17 Dec 2026", "3:00 pm".
   Scripts still read and write .value as 2026-12-17 and 15:00, and forms still send those. */
const VD=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value');
const normV=(k,x)=>{x=String(x??'').trim();if(k==='date')return /^\d{4}-\d{2}-\d{2}$/.test(x)?x:'';const m=/^(\d{1,2}):(\d{2})/.exec(x);return m?pad(+m[1])+':'+m[2]:''};
const fmtV=(k,v)=>{if(!v)return '';if(k==='date'){const dt=parseD(v);return dt?dt.toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'}):''}const [h,m]=v.split(':').map(Number);return ((h%12)||12)+':'+pad(m)+(h<12?' am':' pm')};
function enhance(inp){if(inp.__bp||inp.tagName!=='INPUT')return;const k=inp.type;if(k!=='date'&&k!=='time')return;inp.__bp=1;
 if(inp.closest('[data-native]'))return;
 let v=normV(k,VD.get.call(inp));inp.type='text';inp.dataset.bpType=k;inp.setAttribute('inputmode','none');inp.setAttribute('autocomplete','off');
 if(!inp.placeholder)inp.placeholder=k==='date'?'Choose a date':'Choose a time';
 const paint=()=>VD.set.call(inp,fmtV(k,v));
 Object.defineProperty(inp,'value',{configurable:true,get(){return v},set(x){v=normV(k,x);paint()}});
 Object.defineProperty(inp,'valueAsDate',{configurable:true,get(){return k==='date'&&v?new Date(v+'T00:00:00Z'):null},set(x){inp.value=x?x.toISOString().slice(0,10):''}});
 paint();
 inp.addEventListener('keydown',e=>{if(e.key==='Backspace'||e.key==='Delete'){e.preventDefault();if(v&&!inp.required){inp.value='';fire(inp)}}else if(e.key.length===1&&!e.metaKey&&!e.ctrlKey)e.preventDefault()});
 inp.addEventListener('paste',e=>e.preventDefault());inp.addEventListener('drop',e=>e.preventDefault());
 const f=inp.form;if(f&&!f.__bpFD){f.__bpFD=1;
  f.addEventListener('formdata',e=>{for(const el of f.querySelectorAll('input[data-bp-type]'))if(el.name&&!el.disabled)e.formData.set(el.name,el.value)});
  f.addEventListener('reset',()=>setTimeout(()=>{for(const el of f.querySelectorAll('input[data-bp-type]'))el.value=el.getAttribute('value')||''}))}}
const scan=r=>{if(r.nodeType!==1)return;if(r.tagName==='INPUT')enhance(r);else r.querySelectorAll&&r.querySelectorAll('input[type=date],input[type=time]').forEach(enhance)};
scan(d.documentElement);new MutationObserver(ms=>{for(const m of ms){for(const n of m.addedNodes)scan(n);if(m.type==='attributes')enhance(m.target)}}).observe(d.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['type']});
})();
