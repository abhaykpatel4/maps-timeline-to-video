// ---------- planned trips ----------
// Turns a list of stops into the same model that a recorded timeline gives, so the map, video and downloads work alike.
const BY={Car:{kmh:55,road:'car'},Bus:{kmh:45,road:'car'},Motorcycle:{kmh:45,road:'car'},Train:{kmh:60},Flight:{kmh:650,extra:1},Ferry:{kmh:30},Cycling:{kmh:16,road:'bike'},Walking:{kmh:4.5,road:'foot'}};
const routeKey=(a,b,by)=>`${BY[by].road}:${a.lon.toFixed(5)},${a.lat.toFixed(5)};${b.lon.toFixed(5)},${b.lat.toFixed(5)}`;
function curve(a,b,by){ // a gentle bend, larger for flights
  const n=60,d=hav(a,b),k=by==='Flight'?.12:by==='Train'||by==='Ferry'?.05:.03,w=Math.cos((a.lat+b.lat)/2*R),dx=(b.lon-a.lon)*w,dy=b.lat-a.lat,o=[];
  for(let i=0;i<=n;i++){const u=i/n,q=Math.sin(Math.PI*u)*k;o.push({lat:a.lat+dy*u+dx*q,lon:a.lon+(dx*u-dy*q)/w})}
  return{pts:o,km:d*(by==='Flight'?1:1.15),h:d*(by==='Flight'?1:1.15)/BY[by].kmh+(BY[by].extra||0)}}
function planModel(pl,routes){ // pl: {start:'2027-03-05', stops:[{name,lat,lon,nights,by}]}
  const stays=[],legs=[],acts=[],days=new Map(),names=[],start=Date.parse(pl.start+'T00:00:00Z');let t=(isNaN(start)?dayOf(Date.now()):start)+7*HR;
  pl.stops.forEach((s,i)=>{const place={lat:s.lat,lon:s.lon,name:s.name,home:false,h:99};names.push(place);let leg=null;
    if(i){const a=pl.stops[i-1],by=BY[s.by]?s.by:'Car',road=BY[by].road&&routes.get(routeKey(a,s,by)),r=road&&road.pts?road:curve(a,s,by);
      const dur=Math.max(.2,by==='Bus'&&road?r.h*1.25:r.h)*HR,t0=stays[i-1].t1,P=[a,...r.pts,s],d=[0];for(let k=1;k<P.length;k++)d.push(d[k-1]+hav(P[k-1],P[k]));
      const L=d.at(-1)||1,p=P.map((q,k)=>({lat:q.lat,lon:q.lon,t:t0+dur*d[k]/L,u:t0+dur*d[k]/L}));t=t0+dur;
      leg={p,km:r.km,far:hav(a,s),t0,t1:t,from:stays[i-1],mode:by,modes:{[by]:r.km},est:!road||!road.pts};legs.push(leg);acts.push({t0,t1:t,mode:by,km:r.km});
      for(let k=1;k<p.length;k++)days.set(dayOf(p[k].t),(days.get(dayOf(p[k].t))||0)+(d[k]-d[k-1]))}
    const n=Math.max(0,Math.min(365,Math.round(+s.nights||0))),last=i===pl.stops.length-1,t1=i===0&&!n?t+HR:n?dayOf(t)+n*DAY+9*HR:t+(last?8:3)*HR;
    const st={lat:s.lat,lon:s.lon,t0:t,u0:t,t1,u1:t1,home:false,place,mark:true};stays.push(st);if(leg)leg.to=st;t=t1});
  const a=stays[0]?.t0??t,b=stays.at(-1)?.t1??t+DAY;
  return{plan:true,pts:[],stays,legs,acts,names,days,homeAt:()=>null,trips:[],t0:a,t1:b}}
const hm=h=>{const m=Math.max(5,Math.round(h*12)*5),a=Math.floor(m/60),b=m%60;return a?`${a} h${b?` ${b} min`:''}`:`${b} min`}; // to the nearest 5 minutes
const planDay=(M,t)=>Math.floor((dayOf(t)-dayOf(M.t0))/DAY)+1;
function readPlan(d){ // checks a saved plan; returns null if the file is something else
  if(!d||d.type!=='trip-plan'||!Array.isArray(d.stops))return null;
  const stops=d.stops.filter(s=>s&&isFinite(s.lat)&&isFinite(s.lon)&&Math.abs(s.lat)<=85&&Math.abs(s.lon)<=180).slice(0,60).map(s=>({name:String(s.name||'').slice(0,40),lat:+s.lat,lon:+s.lon,nights:Math.max(0,Math.min(365,Math.round(+s.nights||0))),by:BY[s.by]?s.by:'Car'}));
  return{start:/^\d{4}-\d\d-\d\d$/.test(d.start)?d.start:iso(Date.now()),title:String(d.title||'').slice(0,60),stops}}
function findTowns(q,n=8){q=q.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');if(q.length<2)return[];
  const o=[];for(const p of PLACES){const a=p[0].toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,''),i=a.indexOf(q);if(i<0)continue;o.push([(a===q?0:i===0?1:a[i-1]===' '?2:3),-p[3],p])}
  return o.sort((a,b)=>a[0]-b[0]||a[1]-b[1]).slice(0,n).map(e=>({name:e[2][0],lon:e[2][1],lat:e[2][2],pop:e[2][3]}))}
function readCoords(q){const m=/^\s*(-?\d{1,2}(?:\.\d+)?)\s*[,; ]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/.exec(q);if(!m||Math.abs(m[1])>85||Math.abs(m[2])>180)return null;return{lat:+m[1],lon:+m[2]}}
