// ---------- maths ----------
const R=Math.PI/180,DAY=864e5,HR=36e5;
const cl=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),lerp=(a,b,u)=>a+(b-a)*u,ss=u=>{u=cl(u);return u*u*(3-2*u)};
const glide=(u,a=.32)=>{const v=1/(1-a);return u<a?v*u*u/(2*a):u>1-a?1-v*(1-u)*(1-u)/(2*a):v*(u-a/2)}; // slow start and stop, for the zoomed-in ends
const trap=u=>{const a=.12,v=1/(1-a);return u<a?v*u*u/(2*a):u>1-a?1-v*(1-u)*(1-u)/(2*a):v*(u-a/2)};
function hav(a,b){const h=Math.sin((b.lat-a.lat)*R/2)**2+Math.cos(a.lat*R)*Math.cos(b.lat*R)*Math.sin((b.lon-a.lon)*R/2)**2;return 12742*Math.asin(Math.min(1,Math.sqrt(h)))}
const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const D=t=>new Date(t),dstr=t=>`${D(t).getUTCDate()} ${MON[D(t).getUTCMonth()]}`,iso=t=>D(t).toISOString().slice(0,10);
const dayOf=t=>Math.floor(t/DAY)*DAY;
function span(a,b){const A=D(a),B=D(b),y=B.getUTCFullYear();if(dayOf(a)===dayOf(b))return `${dstr(a)} ${y}`;
  if(A.getUTCFullYear()!==y)return `${dstr(a)} ${A.getUTCFullYear()} – ${dstr(b)} ${y}`;
  return A.getUTCMonth()===B.getUTCMonth()?`${A.getUTCDate()} – ${dstr(b)} ${y}`:`${dstr(a)} – ${dstr(b)} ${y}`}
const nf=n=>Math.round(n).toLocaleString();

// ---------- reading files ----------
// Every time is held twice: u = real instant, t = local wall clock at that place (read with getUTC*).
function when(s){if(s==null)return null;if(typeof s==='number'||/^\d{12,}$/.test(s)){const u=+s;return{u,t:u-D(u).getTimezoneOffset()*6e4}}
  const u=Date.parse(s);if(isNaN(u))return null;const m=/([+-])(\d\d):?(\d\d)$/.exec(s);
  return{u,t:u+(m&&/T/.test(s)?(m[1]==='-'?-1:1)*(+m[2]*60+ +m[3])*6e4:-D(u).getTimezoneOffset()*6e4)}}
function ll(s){if(!s)return null;const m=String(s).match(/-?\d+(?:\.\d+)?/g);if(!m||m.length<2)return null;const lat=+m[0],lon=+m[1];return Math.abs(lat)<=90&&Math.abs(lon)<=180&&(lat||lon)?{lat,lon}:null}
const e7=o=>{if(!o)return null;const a=o.latitudeE7??o.latE7,b=o.longitudeE7??o.lngE7;return a==null||b==null?null:{lat:a/1e7,lon:(b>18e8?b-4294967296:b)/1e7}};
const MODE={IN_TRAIN:'Train',IN_SUBWAY:'Metro',IN_TRAM:'Tram',IN_BUS:'Bus',IN_PASSENGER_VEHICLE:'Car',DRIVING:'Car',IN_TAXI:'Taxi',MOTORCYCLING:'Motorcycle',CYCLING:'Cycling',WALKING:'Walking',RUNNING:'Running',FLYING:'Flight',IN_FERRY:'Ferry',BOATING:'Boat',SAILING:'Boat',IN_VEHICLE:'Vehicle'};
const modeName=k=>{k=String(k||'').toUpperCase().replace(/ /g,'_');return MODE[k]||''};
function parseText(name,text,out){
  const P=(w,p)=>{if(w&&p)out.pts.push({t:w.t,u:w.u,lat:p.lat,lon:p.lon})};
  const A=(a,b,mode,km)=>{if(a&&b)out.acts.push({t0:a.t,t1:b.t,mode:modeName(mode),km:km||0})};
  if(/\.gpx$|\.kml$/i.test(name)||/^\s*<(\?xml|gpx|kml)/.test(text)){
    const x=new DOMParser().parseFromString(text,'text/xml'),n0=out.pts.length;
    for(const e of x.getElementsByTagNameNS('*','trkpt'))P(when(e.getElementsByTagNameNS('*','time')[0]?.textContent.trim()),ll(e.getAttribute('lat')+','+e.getAttribute('lon')));
    for(const tr of x.getElementsByTagNameNS('*','Track')){const w=[...tr.getElementsByTagNameNS('*','when')],c=[...tr.getElementsByTagNameNS('*','coord')];
      w.forEach((q,i)=>{const v=c[i]?.textContent.trim().split(/\s+/);v&&P(when(q.textContent.trim()),{lat:+v[1],lon:+v[0]})})}
    if(out.pts.length===n0)throw Error('it has no points with times');return}
  if(/\.csv$/i.test(name)){
    const rows=text.split(/\r?\n/).filter(Boolean).map(r=>r.split(/[,;\t]/).map(c=>c.trim().replace(/^"|"$/g,''))),h=rows[0].map(c=>c.toLowerCase());
    const f=re=>h.findIndex(c=>re.test(c)),a=f(/^lat/),b=f(/^(lon|lng)/),c=f(/time|date/);
    if(a<0||b<0||c<0)throw Error('the CSV needs latitude, longitude and time columns');
    rows.slice(1).forEach(r=>P(when(r[c]),ll(r[a]+','+r[b])));return}
  const d=JSON.parse(text),segs=d.semanticSegments||(Array.isArray(d)?d:null);
  if(segs){for(const s of segs){const a=when(s.startTime),b=when(s.endTime);if(!a)continue;
      for(const q of s.timelinePath||[]){let w=q.time?when(q.time):null;
        if(!w&&q.durationMinutesOffsetFromStartTime!=null){const o=+q.durationMinutesOffsetFromStartTime*6e4;w={u:a.u+o,t:a.t+o}}P(w,ll(q.point))}
      if(s.activity){const v=s.activity;P(a,ll(v.start?.latLng||v.start));P(b,ll(v.end?.latLng||v.end));A(a,b,v.topCandidate?.type,+(v.distanceMeters||0)/1000)}
      if(s.visit){const p=s.visit.topCandidate?.placeLocation,q=ll(p?.latLng||p);P(a,q);P(b,q)}}return}
  if(d.timelineObjects){for(const o of d.timelineObjects){const s=o.activitySegment,v=o.placeVisit,z=s||v;if(!z)continue;
      const a=when(z.duration?.startTimestamp||z.duration?.startTimestampMs),b=when(z.duration?.endTimestamp||z.duration?.endTimestampMs);
      if(s){P(a,e7(s.startLocation));for(const q of s.simplifiedRawPath?.points||[])P(when(q.timestamp||q.timestampMs),e7(q));P(b,e7(s.endLocation));A(a,b,s.activityType,(s.distance||0)/1000)}
      else{const p=e7(v.location);P(a,p);P(b,p)}}return}
  if(d.locations){for(const q of d.locations)if(!(q.accuracy>500))P(when(q.timestamp||q.timestampMs),e7(q));return}
  throw Error('it is not a Google Timeline export')}

// ---------- making sense of the points ----------
function thin(raw){raw.sort((a,b)=>a.u-b.u);const o=[];
  for(const p of raw){if(!isFinite(p.lat)||!isFinite(p.lon))continue;const q=o.at(-1);if(q&&p.u-q.u<45e3&&hav(p,q)<.06)continue;o.push(p)}
  return o}
function clean(p){ // drop GPS spikes, then tiny steps
  const o=[];for(const c of p){o.push(c);
    while(o.length>2){const[a,b,d]=o.slice(-3),u=hav(a,b),v=hav(b,d),w=hav(a,d);if(u+v>1.2&&u+v>2.4*w+.8&&(d.u-a.u)<HR)o.splice(-2,1);else break}}
  const k=[];for(const c of o)if(!k.length||hav(k.at(-1),c)>.15)k.push(c);const e=p.at(-1);if(k.at(-1)!==e)k.push(e);return k}
function segment(p){ // stays (2 h+ inside 1 km) and the journeys between them
  const stays=[],legs=[];let mv=[],i=0,prev=null;
  const close=(st)=>{const c=[...(prev?[{...prev,t:prev.t1,u:prev.u1}]:[]),...mv,...(st?[{...st,t:st.t0,u:st.u0}]:[])];mv=[];if(c.length<2)return;
    const k=clean(c);let km=0,far=0;for(let j=1;j<k.length;j++){km+=hav(k[j-1],k[j]);far=Math.max(far,hav(k[0],k[j]))}
    if(far>1.5&&km>2)legs.push({p:k,km,far,t0:k[0].t,t1:k.at(-1).t,from:prev,to:st})};
  while(i<p.length){let j=i+1;while(j<p.length&&hav(p[i],p[j])<1)j++;
    const end=j-1;if(p[end].u-p[i].u>=2*HR){let a=0,b=0;for(let k=i;k<=end;k++){a+=p[k].lat;b+=p[k].lon}
      const n=end-i+1,s={lat:a/n,lon:b/n,t0:p[i].t,u0:p[i].u,t1:p[end].t,u1:p[end].u};
      if(prev&&!mv.length&&hav(prev,s)<1.6){prev.t1=s.t1;prev.u1=s.u1}else{close(s);stays.push(s);prev=s}i=j}
    else{mv.push(p[i]);i++}}
  close(null);return{stays,legs}}
function nearTown(p){let best=null,bs=0;for(const c of PLACES){if(Math.abs(c[2]-p.lat)>.25||Math.abs(c[1]-p.lon)>.4)continue;const d=hav(p,{lat:c[2],lon:c[1]});if(d>20)continue;const s=Math.sqrt(c[3]+4)/(d+6);if(s>bs){bs=s;best=c[0]}}return best||''}
function analyse(raw,acts){
  const pts=thin(raw),{stays,legs}=segment(pts),homes={};
  for(const s of stays){const y=D(s.t0).getUTCFullYear(),h=homes[y]??=[];const c=h.find(c=>hav(c,s)<2.5);if(c)c.w+=s.t1-s.t0;else h.push({lat:s.lat,lon:s.lon,w:s.t1-s.t0})}
  for(const y in homes)homes[y]=homes[y].sort((a,b)=>b.w-a.w)[0];
  const homeAt=t=>homes[D(t).getUTCFullYear()];
  const names=[];for(const s of stays){const h=homeAt(s.t0);s.home=!!h&&hav(h,s)<5;
    let n=names.find(n=>n.home===s.home&&hav(n,s)<(s.home?5:12));if(!n){n={lat:s.lat,lon:s.lon,home:s.home,name:s.home?'Home':nearTown(s),h:0};names.push(n)}n.h+=(s.t1-s.t0)/HR;s.place=n}
  acts.sort((a,b)=>a.t0-b.t0);let ai=0;
  for(const l of legs){const m={};while(ai<acts.length&&acts[ai].t1<l.t0-DAY)ai++;for(let k=ai;k<acts.length&&acts[k].t0<l.t1;k++){const a=acts[k];if(a.t1>l.t0&&a.mode)m[a.mode]=(m[a.mode]||0)+a.km}
    const e=Object.entries(m).sort((a,b)=>b[1]-a[1]),tot=e.reduce((s,q)=>s+q[1],0);l.modes=m;l.mode=e.filter(q=>q[1]>tot*.2).slice(0,2).map(q=>q[0]).join(' and ')}
  const days=new Map(),add=(t,k)=>days.set(dayOf(t),(days.get(dayOf(t))||0)+k);
  for(const l of legs)for(let j=1;j<l.p.length;j++)add(l.p[j].t,hav(l.p[j-1],l.p[j]));
  const trips=[];let cur=null;
  for(const l of legs){const h=homeAt(l.t0);if(!h)continue;let far=0;for(const q of l.p)far=Math.max(far,hav(h,q));const st=!l.from||l.from.home,en=!l.to||l.to.home;
    if(st&&cur){trips.push(cur);cur=null}cur??={t0:l.t0,far:0,km:0,stops:new Map()};cur.t1=l.t1;cur.far=Math.max(cur.far,far);cur.km+=l.km;
    if(l.to&&!l.to.home)cur.stops.set(l.to.place,(cur.stops.get(l.to.place)||0)+l.to.t1-l.to.t0);
    if(en){trips.push(cur);cur=null}}
  if(cur)trips.push(cur);
  return{pts,stays,legs,acts,names,days,homeAt,trips:trips.filter(t=>t.far>50).reverse(),t0:pts[0].t,t1:pts.at(-1).t}}
function tripName(t){const s=[...t.stops].filter(e=>e[0].name).sort((a,b)=>b[1]-a[1]).slice(0,2).map(e=>e[0].name);return s.join(' and ')||`${nf(t.far)} km from home`}

// ---------- turning a period into scenes and camera moves ----------
const FPS=30;
function resample(k){const N=Math.round(cl(k.length*4,120,600)),s=[0];for(let i=1;i<k.length;i++)s.push(s[i-1]+hav(k[i-1],k[i])+1e-6);
  const o=[];let j=0;for(let i=0;i<=N;i++){const g=s.at(-1)*i/N;while(j<k.length-2&&s[j+1]<g)j++;const f=cl((g-s[j])/(s[j+1]-s[j]));o.push([lerp(k[j].lon,k[j+1].lon,f),lerp(k[j].lat,k[j+1].lat,f),lerp(k[j].t,k[j+1].t,f),lerp(k[j].u,k[j+1].u,f)])}
  const r=5,w=[.09,.28,.61,.88,.98,1,.98,.88,.61,.28,.09];
  return o.map((p,i)=>{const m=Math.min(r,i,o.length-1-i);let a=0,b=0,q=0;for(let d=-m;d<=m;d++){const v=w[d+r];a+=v*o[i+d][0];b+=v*o[i+d][1];q+=v}return[a/q,b/q,p[2],p[3]]})}
const at=(P,g)=>{const x=cl(g)*(P.length-1),i=Math.min(P.length-2,x|0),f=x-i;return P[i].map((v,j)=>lerp(v,P[i+1][j],f))};
const brg=(a,b)=>Math.atan2((b[0]-a[0])*Math.cos(a[1]*R),b[1]-a[1])/R;
function trimHome(l,M,km){let p=l.p;const h=M.homeAt(l.t0);if(!h)return p;let a=0,b=p.length;while(a<b&&hav(h,p[a])<km)a++;while(b>a&&hav(h,p[b-1])<km)b--;return p.slice(a,b)}
function fit(b,LW,LH,pad){ // centre and zoom that show a [w,s,e,n] box
  const my=l=>Math.log(Math.tan(Math.PI/4+cl(l,-84,84)*R/2)),w=Math.max((b[2]-b[0])/360,1e-5),h=Math.max((my(b[3])-my(b[1]))/(2*Math.PI),1e-5);
  const z=Math.min(Math.log2(LW*pad/512/w),Math.log2(LH*pad/512/h)),c=(my(b[1])+my(b[3]))/2;return[(b[0]+b[2])/2,(2*Math.atan(Math.exp(c))-Math.PI/2)/R,cl(z,1,15)]}
function connect(legs,all,rest){ // joins the end of each journey to the start of the next one
  const out=[];let pre=null;legs.forEach((l,i)=>{out.push(pre?{...l,p:[pre,...l.p],km:l.km+hav(pre,l.p[0])}:{...l});pre=null;const n=legs[i+1];if(!n)return;const a=l.p.at(-1),b=n.p[0],gap=hav(a,b);if(gap<=5)return;if(gap<=Math.max(5,.04*Math.max(l.km,n.km))){pre=a;return} // small gap: the next journey simply starts where this one ended
    // use the recorded route of journeys that were left out, when there is one; otherwise a straight dashed line
    const via=all.filter(q=>q.t0>=l.t1&&q.t1<=n.t0&&q!==l&&q!==n&&hav(q.p[0],q.p.at(-1))>gap*.25).slice(0,8),p=[a,...via.flatMap(q=>q.p),b];
    let km=0,known=0;for(let k=1;k<p.length;k++)km+=hav(p[k-1],p[k]);for(const q of via)known+=q.km;
    const ok=via.length&&known>km*.6&&km<gap*2.5;
    // a journey the person took out of the video is not drawn again, and its distance is not counted
    const cut=!ok&&rest.some(q=>q.t0>=l.t1&&q.t1<=n.t0&&hav(q.p[0],q.p.at(-1))>gap*.25);
    out.push({link:true,cut,dash:!ok,p:ok?p:[a,b],km:ok?km:gap,t0:a.t,t1:b.t,from:l.to,to:n.from})});return out}
function modeAt(l,t){let best=null;for(const a of l.acts)if(a.t0<=t&&a.t1>=t&&(!best||a.km>best.km))best=a;if(best)return best.mode;
  let d=30*6e4;for(const a of l.acts){const e=Math.min(Math.abs(a.t0-t),Math.abs(a.t1-t));if(e<d){d=e;best=a}}return best?best.mode:(l.mode||'').split(' and ')[0]}
// ---------- choosing periods and journeys ----------
function mergeRanges(r){const o=[];for(const q of r.slice().sort((a,b)=>a.a-b.a)){const l=o.at(-1);if(l&&q.a<=l.b)l.b=Math.max(l.b,q.b);else o.push({...q})}return o}
const cutRange=(r,c)=>r.flatMap(q=>q.b<=c.a||q.a>=c.b?[q]:[{a:q.a,b:c.a},{a:c.b,b:q.b}].filter(z=>z.b>z.a));
const inRanges=(r,l)=>r.some(q=>l.t1>=q.a&&l.t0<q.b);
function legTitle(l){const a=l.from&&l.from.place.name||'',b=l.to&&l.to.place.name||'';return a&&b?(a===b?(a==='Home'?'Out from home':`Around ${a}`):`${a} to ${b}`):b?`To ${b}`:a?`From ${a}`:''}
function plan(M,o){ // o: ranges, off (journeys taken out), pin (journeys that must stay), len,LW,LH,cam,zoom,tilt,intro,outro,hide
  const off=o.off||new Set(),pin=o.pin||new Set(),picked=l=>inRanges(o.ranges,l)&&!off.has(l.t0);let legs=M.legs.filter(picked);const rest=M.legs.filter(l=>!picked(l));
  legs=legs.map(l=>{const p=o.hide?trimHome(l,M,2):l.p;let km=0;for(let i=1;i<p.length;i++)km+=hav(p[i-1],p[i]);return{...l,p,km}}).filter(l=>l.p.length>1&&l.km>1);
  if(!legs.length)return null;const every=legs.slice();
  const noteTime=s=>o.notes&&s?.note?cl(1.5+s.note.length/28,2.2,5):0; // long enough to read
  const dI=cl(o.len*.11,3,5),dO=cl(o.len*.13,3.8,5.5),dS=o.intro&&o.cam!=='overview'?Math.min(Math.max(1.5,o.hold,noteTime(legs.reduce((a,b)=>b.t0<a.t0?b:a).from)),(o.len-dI-dO)*.25):0,io=(o.intro?dI:0)+dS+(o.outro?dO:0),budget=Math.max(o.len-io,2.5);
  const pinned=legs.filter(l=>pin.has(l.t0)).length,byKm=legs.slice().sort((a,b)=>pin.has(b.t0)-pin.has(a.t0)||b.km-a.km),byT=(a,b)=>a.t0-b.t0,sorted=legs.slice().sort(byT);let items;
  for(let n=Math.min(byKm.length,Math.max(1,pinned,Math.floor(budget/2.6)));n>0;n-=Math.max(1,Math.floor(n*.04))){ // fewer journeys until they and their connections fit
    legs=byKm.slice(0,n).sort(byT);items=connect(legs,sorted,rest);if(n<=Math.max(1,pinned)||items.length*2.1+legs.length*o.hold<=budget)break}
  legs=items.filter(l=>!l.link);
  const actsOf=l=>l.cut?[]:M.acts.filter(a=>a.mode&&a.t1>l.p[0].t&&a.t0<l.p.at(-1).t&&a.km>Math.max(1,l.km*.04));
  const bb=[180,90,-180,-90];for(const l of items){l.P=resample(l.p);if(!l.link){let h=0;for(let i=1;i<l.p.length;i++)h=Math.max(h,hav(l.p[i-1],l.p[i]));l.dash=h>30&&h>l.km*.6}l.acts=actsOf(l);if(l.link){const m={};for(const a of l.acts)m[a.mode]=(m[a.mode]||0)+a.km;l.modes=m;l.mode=Object.keys(m).sort((a,b)=>m[b]-m[a])[0]||''}
    for(const q of l.P){bb[0]=Math.min(bb[0],q[0]);bb[1]=Math.min(bb[1],q[1]);bb[2]=Math.max(bb[2],q[0]);bb[3]=Math.max(bb[3],q[1])}}
  const stops=items.filter(l=>!l.link&&l.to).length,hd=stops?Math.min(o.hold,budget*.6/stops):0,holds=items.map(l=>!l.link&&l.to?Math.max(hd>.05?hd:0,noteTime(l.to)):0);
  {const t=holds.reduce((a,b)=>a+b,0),mx=Math.max(budget*.6,hd*stops);if(t>mx)holds.forEach((h,i)=>holds[i]=h*mx/t)}
  const free=budget-holds.reduce((a,b)=>a+b,0),w=items.map(l=>l.km**.45*(l.link?.6:1)),W=w.reduce((a,b)=>a+b,0),mn=Math.min(1.8,free/items.length*.7);
  const g=Math.sqrt(o.LW*o.LH)*1.15,zf=km=>cl(Math.log2(g*78.2715*Math.cos(cl((bb[1]+bb[3])/2,-70,70)*R)/(8*km**.55)),3,14)+o.zoom;
  const mo=o.motion||0,near2=km=>o.zfx?cl(Math.log2(km/12)*.42,.35,2)*[1,1.15,1.3][mo]:0; // how much closer the camera is at each end of a journey
  const nm=s=>s&&s.place.name||'',SC=[],all=fit(bb,o.LW,o.LH*(o.LW>o.LH?.72:.6),.8);all[1]+=(o.LW>o.LH?.1:.04)*360/2**all[2]*o.LH/512*Math.cos(all[1]*R);
  if(o.intro)SC.push({k:'intro',d:dI,to:legs[0].P[0]});
  if(dS){const l=legs[0],q=l.P[0],nx=at(l.P,.1); // land on the first place and wait before setting off
    SC.push({k:'hold',first:true,d:dS,at:q,face:brg(q,nx),z:zf(l.km)+near2(l.km)*.7,note:o.notes&&l.from?.note||'',name:nm(l.from)||'Starting point',sub:span(l.p[0].t,l.p[0].t),leg:{P:[q,q],l,km:0,kmc:0,base:0,name:''}})}
  items.forEach((l,i)=>{const a=nm(l.from),b=nm(l.to);
    SC.push({k:'leg',cut:!!l.cut,kmc:l.cut?0:l.km,d:mn+(free-mn*items.length)*w[i]/W,P:l.P,km:l.km,z:zf(l.km),dz:near2(l.km),dash:!!l.dash,name:legTitle(l),l});
    if(holds[i])SC.push({k:'hold',leg:SC.at(-1),d:holds[i],at:l.P.at(-1),z:zf(l.km)+(o.zfx?near2(l.km)*.7:.3),note:o.notes&&l.to.note||'',name:b||'Staying here',sub:span(l.to.t0,l.to.t1).replace(/ \d{4}/g,'')})});
  if(o.outro)SC.push({k:'outro',d:dO});
  const cam=[],F=[],near=(b,r)=>{while(b-r>180)b-=360;while(b-r<-180)b+=360;return b};let B=0,base=0,turn=1;const flat=o.cam!=='follow',still=o.cam==='overview';
  // livelier moves: the camera dips low at stops and rises on the way, leans through journeys, and circles while stopped
  const dip=[0,14,24][mo],lean=[0,9,18][mo],spin=[4,14,26][mo],tip=v=>cl(v,0,68);
  SC.forEach((s,si)=>{const n=Math.max(2,Math.round(s.d*FPS));s.base=base;s.f0=F.length;const b0=B;
    for(let i=0;i<n;i++){const u=i/(n-1);let c,p=null,g=0;
      if(s.k==='intro'){const e=ss((u-.1)/.84),m=ss(u*1.2),z=still?all:[s.to[0],s.to[1],zf(legs[0].km)+near2(legs[0].km)*.7];c=[lerp(z[0]-[14,45,80][mo],z[0],m),lerp(z[1]*.6,z[1],m),lerp(1.7,z[2],e),lerp(0,still?0:tip(o.tilt+dip),ss((u-.5)/.5)),still?0:[0,-20,-50][mo]*(1-ss(u))]}
      else if(s.k==='outro'){B=near(0,b0);// pull back from the last place: the map slides in step with the zoom, so it never rushes
        const e=ss(u*1.7),a=s.start??=cam.at(-1)||[...all,0,0],z=lerp(a[2],all[2],e),k=Math.abs(all[2]-a[2])<.05?e:(2**-z-2**-a[2])/(2**-all[2]-2**-a[2]);
        c=[lerp(a[0],all[0],k),lerp(a[1],all[1],k),z+.06*(1-u),lerp(a[3],Math.min(o.tilt,10),e),B+(still?0:[0,-8,-20][mo]*Math.sin(Math.PI*cl(u*1.7)))]}
      else if(s.first){if(!flat)B=near(s.face,0)*ss(u);c=[s.at[0],s.at[1],s.z,tip(o.tilt+dip),B]}
      else if(s.k==='hold'){if(!flat)B=b0+turn*u*s.d*spin;const sway=flat&&mo===2?Math.sin(Math.PI*u)*Math.min(20,s.d*9)*turn:0;c=[s.at[0],s.at[1],s.z+[0,.12,.22][mo]*Math.sin(Math.PI*u),tip(o.tilt+dip),B+sway]}
      else{if(!i)turn=-turn;g=o.zfx?glide(u,[.32,.38,.42][mo]):trap(u);const q=[.32,.27,.25][mo],far=ss(u/q)*ss((1-u)/q);p=at(s.P,g);const z=s.z+s.dz*(.7-far*[1,1.12,1.25][mo]);const v=8*s.km**.55*2**-o.zoom,w=cl(v*.33/s.km,.02,.3),h=at(s.P,g+w*.18);
        if(!flat)B=near(brg(at(s.P,g-w*.4),at(s.P,g+w)),B);c=[h[0],h[1],z,tip(o.tilt+dip*(1-1.5*far)),B+(flat?(mo===2?Math.sin(Math.PI*u)*16*turn:0):Math.sin(2*Math.PI*u)*lean*turn)]}
      if(still&&s.k!=='intro'&&s.k!=='outro')c=[all[0],all[1],all[2]+o.zoom,Math.min(o.tilt,35),0];
      cam.push(c);F.push({s,si,u,p,g})}
    if(s.k==='leg')base+=s.kmc});
  const sm=(j,sig)=>{const r=Math.ceil(sig*3),k=[];let t=0;for(let i=-r;i<=r;i++){k.push(Math.exp(-.5*(i/sig)**2));t+=k.at(-1)}
    return cam.map((_,i)=>{let v=0;for(let m=-r;m<=r;m++)v+=k[m+r]*cam[cl(i+m,0,cam.length-1)][j];return v/t})};
  const S=[sm(0,11),sm(1,11),sm(2,[18,15,13][mo]),sm(3,[18,15,13][mo]),sm(4,[24,21,18][mo])];F.forEach((f,i)=>f.c=S.map(a=>a[i]));
  const seen=new Map();for(const l of legs)for(const s of[l.from,l.to])if(s&&s.place.name&&!(o.hide&&s.home)&&(s.mark||s.t1-s.t0>6*HR))seen.set(s.place,1);
  const modes={};for(const l of items)for(const m in l.modes)modes[m]=(modes[m]||0)+l.modes[m];
  return{SC,F,legs,items,every,total:every.length,km:base,dur:F.length/FPS,marks:[...seen.keys()],modes:Object.entries(modes).filter(e=>e[1]>=1).sort((a,b)=>b[1]-a[1]).slice(0,3)}}
