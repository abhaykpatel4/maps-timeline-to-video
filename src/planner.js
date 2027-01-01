// ---------- planner screen ----------
const ROUTES=new Map();let routeJob=Promise.resolve();
const ROUTER='https://routing.openstreetmap.de/routed-';
function openPlanner(p){PL=p||{start:iso(Date.now()+14*DAY),title:'',stops:[]};$('start').hidden=true;$('app').hidden=false;document.body.classList.add('planning');O.hide=false;O.title=PL.title||'';
  if(PL.stops.length<2)M=planModel(PL,ROUTES);applyPlan(true);view={y:null,m:null};syncUI();drawStops();makeMap();map?.once('load',()=>{wireMap();if(PL.stops.length<2)setPick(true)})}
function applyPlan(first){M=planModel(PL,ROUTES);ranges=[{a:M.t0,b:M.t1+1}];off.clear();pin.clear();for(const l of M.legs)pin.add(l.t0);if(!first){setPlay(false);replan(true)}fetchRoutes();planSummary()}
function changedPlan(redraw=true){dirty=true;applyPlan();if(redraw)drawStops();if(picking)drawPick()}
// road routes are asked for one at a time, no more than one a second, and kept for this visit
function fetchRoutes(){for(let i=1;i<PL.stops.length;i++){const a=PL.stops[i-1],b=PL.stops[i],by=b.by,road=BY[by].road;if(!road)continue;const k=routeKey(a,b,by);if(ROUTES.has(k))continue;ROUTES.set(k,{wait:true});
    const want=()=>PL.stops.some((s,j)=>j&&BY[s.by].road&&routeKey(PL.stops[j-1],s,s.by)===k);
    routeJob=routeJob.then(async()=>{if(!want()){ROUTES.delete(k);return}let res={fail:true};
      try{const r=await fetch(`${ROUTER}${road}/route/v1/driving/${k.split(':')[1]}?overview=full&geometries=geojson`,{signal:AbortSignal.timeout(20000)}),j=await r.json(),q=j.routes?.[0];
        if(q&&q.geometry.coordinates.length>1){const km=q.distance/1000,gap=km/1200,pts=[];for(const c of q.geometry.coordinates){const p={lon:c[0],lat:c[1]};if(!pts.length||hav(pts.at(-1),p)>=gap)pts.push(p)}
          // a stop far from any road (an island, say) would give a route that misses it
          if(hav(pts[0],a)<15&&hav(pts.at(-1),b)<15)res={pts,km,h:q.duration/3600}}}catch{}
      while(busy)await new Promise(r=>setTimeout(r,500));
      ROUTES.set(k,res);applyPlan();drawStops();if(picking)drawPick();await new Promise(r=>setTimeout(r,1100))})}}
function planSummary(){const km=M.legs.reduce((s,l)=>s+l.km,0),h=M.legs.reduce((s,l)=>s+(l.t1-l.t0)/HR,0),n=M.legs.length?planDay(M,M.stays.at(-1).t0):0,wait=PL.stops.some((q,i)=>i&&BY[q.by].road&&ROUTES.get(routeKey(PL.stops[i-1],q,q.by))?.wait);
  $('plansum').textContent=M.legs.length?`${n} ${n===1?'day':'days'}, ${nf(km)} km, about ${hm(h)} travelling${wait?'. Finding roads…':''}`:'Add two or more places to see the route.';$('plansave').disabled=!PL.stops.length}
function addStop(p){const s={name:p.name??(nearTown(p)||`Stop ${PL.stops.length+1}`),lat:+(+p.lat).toFixed(5),lon:+(+p.lon).toFixed(5),nights:PL.stops.length?1:0,by:PL.stops.at(-1)?.by||'Car',note:''};
  const l=PL.stops.at(-1);if(l&&hav(l,s)<1){toast('That is the same place as the last stop.',true);return}if(PL.stops.length>=60){toast('A plan can have up to 60 places.',true);return}PL.stops.push(s);changedPlan()}
function moveStop(i,j){if(j<0||j>=PL.stops.length||i===j)return;const[s]=PL.stops.splice(i,1);PL.stops.splice(j,0,s);changedPlan()}
// drag a number, with a mouse or a finger, to change the order
let drag=null;
function dragStart(e,i){if(busy||e.button>0||PL.stops.length<2)return;e.preventDefault();const h=e.currentTarget;h.focus();h.setPointerCapture(e.pointerId);drag={i,to:i,y:e.clientY,y0:e.clientY,on:false};
  const rows=[...$('stops').children],box=phone.matches?null:$('side'),mark=()=>rows.forEach((r,k)=>{r.classList.toggle('moving',drag?.on&&k===drag.i);r.classList.toggle('above',drag?.on&&k===drag.to&&k<drag.i);r.classList.toggle('below',drag?.on&&k===drag.to&&k>drag.i)});
  const where=()=>{let b=0,d=1e9;rows.forEach((r,k)=>{const q=r.querySelector('.st').getBoundingClientRect(),c=Math.abs((q.top+q.bottom)/2-drag.y);if(c<d){d=c;b=k}});drag.to=b;mark()};
  const roll=()=>{if(!drag)return;if(drag.on){const v=drag.y<90?-9:drag.y>innerHeight-150?9:0;if(v){(box||window).scrollBy(0,v);where()}}requestAnimationFrame(roll)};
  const end=ok=>{const d=drag;drag=null;mark();h.onpointermove=h.onpointerup=h.onpointercancel=null;removeEventListener('keydown',esc,true);if(ok&&d?.on&&d.to!==d.i){moveStop(d.i,d.to);$('stops').querySelector(`[data-k=h${d.to}]`)?.focus()}},esc=q=>{if(q.key==='Escape'){q.preventDefault();end(false)}};
  h.onpointermove=q=>{if(!drag)return;drag.y=q.clientY;if(!drag.on&&Math.abs(drag.y-drag.y0)>5)drag.on=true;if(drag.on)where()};h.onpointerup=()=>end(true);h.onpointercancel=()=>end(false);addEventListener('keydown',esc,true);requestAnimationFrame(roll)}
let typing;const typed=()=>{dirty=true;clearTimeout(typing);typing=setTimeout(()=>changedPlan(false),600)}; // the video follows what is typed
function drawStops(){if(drag?.on){setTimeout(drawStops,300);return}const el=$('stops'),was=document.activeElement,keep=was?.dataset?.k,caret=was?.selectionStart;el.textContent='';
  PL.stops.forEach((s,i)=>{const li=document.createElement('li'),mk=(t,a={})=>{const e=document.createElement(t);for(const k in a)k in e?e[k]=a[k]:e.setAttribute(k,a[k]);return e};
    if(i){const l=M.legs[i-1],r=BY[s.by].road&&ROUTES.get(routeKey(PL.stops[i-1],s,s.by)),d=mk('div',{className:'go2'}),se=mk('select');se.dataset.k='by'+i;se.setAttribute('aria-label',`Travel to ${s.name} by`);for(const k in BY)se.append(mk('option',{value:k,textContent:k}));se.value=s.by;se.onchange=()=>{s.by=se.value;changedPlan()};
      d.append(se,mk('span',{textContent:r?.wait?'Finding the road…':l?`${l.est?'About ':''}${nf(l.km)} km, ${hm((l.t1-l.t0)/HR)}${r?.fail?'. No road found, so this is a curved line':''}`:''}));li.append(d)}
    const row=mk('div',{className:'st'}),n=mk('input',{type:'text',value:s.name,maxLength:40}),nt=mk('input',{type:'number',min:0,max:365,step:1,value:s.nights}),b=mk('div',{className:'mv'});
    n.dataset.k='n'+i;nt.dataset.k='t'+i;n.setAttribute('aria-label',`Name of stop ${i+1}`);nt.setAttribute('aria-label',`Nights in ${s.name}`);
    n.oninput=()=>{if(n.value.trim()){s.name=n.value.trim();typed()}};n.onchange=()=>{clearTimeout(typing);s.name=n.value.trim()||nearTown(s)||`Stop ${i+1}`;changedPlan()};nt.onchange=()=>{s.nights=Math.round(cl(nt.valueAsNumber||0,0,365));changedPlan()};
    const act=(t,label,fn,dis)=>{const x=mk('button',{textContent:t,title:label,disabled:!!dis});x.setAttribute('aria-label',`${label}: ${s.name}`);x.onclick=fn;b.append(x)},swap=j=>moveStop(i,j);
    act('↑','Move up',()=>swap(i-1),!i);act('↓','Move down',()=>swap(i+1),i===PL.stops.length-1);act('✕','Remove',()=>{PL.stops.splice(i,1);changedPlan()});
    const w=mk('label',{className:'nt'});w.append(nt,i===0||s.nights!==1?'nights':'night');const no=mk('button',{className:'no',textContent:i+1,title:'Drag to change the order, or press the up and down arrow keys'});no.dataset.k='h'+i;no.setAttribute('aria-label',`Stop ${i+1}, ${s.name}. Drag, or use the up and down arrow keys, to move it`);no.onpointerdown=e=>dragStart(e,i);
    no.onkeydown=e=>{const d={ArrowUp:-1,ArrowDown:1}[e.key];if(!d)return;e.preventDefault();const j=i+d;if(j<0||j>=PL.stops.length)return;moveStop(i,j);el.querySelector(`[data-k=h${j}]`).focus()};row.append(no,n,w,b);li.append(row);
    const ta=mk('textarea',{value:s.note||'',maxLength:300,rows:2,placeholder:'Hotel, things to see, bookings…',hidden:!s.note&&!s.open});ta.dataset.k='o'+i;ta.setAttribute('aria-label',`Notes for ${s.name}`);ta.oninput=()=>{s.note=ta.value;s.open=true;typed()};ta.onchange=()=>{clearTimeout(typing);s.note=ta.value.trim();s.open=false;changedPlan(!s.note)};
    if(ta.hidden)act('Add note','Add a note',()=>{s.open=true;drawStops();el.querySelector(`[data-k=o${i}]`).focus()});li.append(ta);el.append(li)});
  if(keep){const f=el.querySelector(`[data-k="${keep}"]`);f?.focus();if(caret!=null&&f&&f.type!=='number')try{f.setSelectionRange(caret,caret)}catch{}}$('planhint').hidden=PL.stops.length<2;$('planback').hidden=PL.stops.length<2||hav(PL.stops[0],PL.stops.at(-1))<1;$('plandate').value=PL.start}
// search by name, or paste coordinates
function drawFound(){const q=$('planq').value,c=readCoords(q),list=c?[{...c,name:undefined,label:`${c.lat}, ${c.lon}`}]:findTowns(q),el=$('found');el.textContent='';
  for(const p of list){const b=document.createElement('button'),s=document.createElement('span');b.textContent=p.label||p.name;s.textContent=p.label?'Use these coordinates':`${p.lat.toFixed(1)}, ${p.lon.toFixed(1)}`;b.append(s);b.onclick=()=>{$('planq').value='';el.textContent='';addStop(p);$('planq').focus()};el.append(b)}
  if(!list.length&&q.trim().length>1){const s=document.createElement('p');s.className='hint';s.textContent='Not in the list of towns. Choose it on the map, or paste its latitude and longitude.';el.append(s)}}
$('planq').oninput=drawFound;$('planq').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('found').querySelector('button')?.click()}if(e.key==='ArrowDown'){e.preventDefault();$('found').querySelector('button')?.focus()}};
$('found').onkeydown=e=>{const d={ArrowDown:'nextElementSibling',ArrowUp:'previousElementSibling'}[e.key];if(d){e.preventDefault();(document.activeElement[d]||$('planq')).focus()}};
$('plandate').onchange=()=>{if($('plandate').value){PL.start=$('plandate').value;changedPlan()}};
$('planback').onclick=()=>{const a=PL.stops[0];PL.stops.push({...a,nights:0,note:'',open:false,by:PL.stops.at(-1).by});changedPlan()};
$('plansave').onclick=()=>{save(JSON.stringify({type:'trip-plan',version:1,title:O.title.trim(),start:PL.start,stops:PL.stops.map(({open,...s})=>s)},null,1),`trip plan ${PL.start}.json`,'application/json');dirty=false};
$('plancsv').onclick=()=>{save(planCSV(PL,M),`trip plan ${PL.start}.csv`,'text/csv');dirty=false};
// opening a saved plan, from the start page or while planning
async function readText(f){const b=await f.arrayBuffer(),t=new TextDecoder().decode(b);return t.includes('\ufffd')?new TextDecoder('windows-1252').decode(b):t} // Excel may save in the older encoding
async function planFromFile(f){const t=await readText(f);if(/\.csv$/i.test(f.name))return readPlanCSV(t);try{return readPlan(JSON.parse(t))}catch{return null}}
function usePlan(p){const miss=p.missing?.length?`Not found, so left out: ${p.missing.slice(0,5).join(', ')}${p.missing.length>5?` and ${p.missing.length-5} more`:''}. Add coordinates for them, or choose them on the map.`:'';
  if(!PL)openPlanner(p);else{PL=p;O.title=p.title||'';ranges=[];syncUI();applyPlan();drawStops();setPick(p.stops.length<2)}dirty=false;if(miss)toast(miss,true)}
document.querySelectorAll('[data-openplan]').forEach(b=>b.onclick=()=>$('planfile').click());
$('planfile').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;const p=f.size<2e6&&await planFromFile(f),bad='That file is not a trip plan. Use a plan saved here, or a CSV with a Place column.';
  if(!p||!p.stops.length){const m=p?.missing?.length?`None of these places were found: ${p.missing.slice(0,5).join(', ')}. Add Latitude and Longitude columns.`:bad;PL?toast(m,true):say(m);return}
  if(dirty&&PL?.stops.length&&!confirm('Replace the current plan? Changes you have not saved will be lost.'))return;usePlan(p)};
// choosing on the map: drag and zoom freely, tap to add
function setPick(v){if(!map||!PL)return;picking=v;setPlay(false);document.body.classList.toggle('picking',v);$('planpick').textContent=v?'Done':'Choose on map';$('planpick').setAttribute('aria-pressed',v);
  for(const h of['dragPan','scrollZoom','touchZoomRotate','doubleClickZoom'])map[h][v?'enable':'disable']();map.touchZoomRotate.disableRotation();
  if(v){note('');map.setTerrain(null);let c={center:[79,22.5],zoom:3.4};if(PL.stops.length){const b=[180,90,-180,-90];for(const s of PL.stops){b[0]=Math.min(b[0],s.lon);b[1]=Math.min(b[1],s.lat);b[2]=Math.max(b[2],s.lon);b[3]=Math.max(b[3],s.lat)}const f=fit(b,LW(),LH(),.7);c={center:[f[0],f[1]],zoom:Math.min(f[2],PL.stops.length>1?12:6)}}
    map.jumpTo({...c,pitch:0,bearing:0,elevation:0});map.setLayoutProperty('lab','visibility','visible');drawPick()}
  else{look();lastSi=-1;if(V)show(frame);else replan()}}
function drawPick(){const ln=M.legs.map(l=>l.p.filter((_,i)=>i%Math.ceil(l.p.length/400)===0||i===l.p.length-1).map(q=>[q.lon,q.lat]));map.getSource('cur').setData(EMPTY);map.getSource('done').setData({type:'Feature',properties:{ds:0},geometry:{type:'MultiLineString',coordinates:ln}});lastSi=-1}
function paintPick(){const cv=$('ov'),x=cv.getContext('2d'),W=LW(),H=LH(),k=cv.width/W;x.setTransform(k,0,0,k,0,0);x.globalAlpha=1;x.clearRect(0,0,W,H);x.shadowColor='rgba(0,0,0,.85)';
  PL.stops.forEach((s,i)=>{const o=map.project([s.lon,s.lat]);x.shadowBlur=6*k;x.fillStyle=O.col;x.beginPath();x.arc(o.x,o.y,15,0,7);x.fill();x.shadowBlur=0;x.fillStyle='#17202a';x.textAlign='center';x.font=`700 16px ${F1}`;x.fillText(i+1,o.x,o.y+6)});
  x.shadowBlur=6*k;x.fillStyle='#fff';x.textAlign='center';x.font=`600 24px ${F1}`;x.fillText('Tap the map to add a place',W/2,46);x.shadowBlur=0}
function wireMap(){map.on('click',e=>{if(picking)addStop({lat:e.lngLat.lat,lon:((e.lngLat.lng+540)%360)-180})})}
$('planpick').onclick=()=>setPick(!picking);
$('plan').onclick=()=>openPlanner();
