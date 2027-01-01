const $=i=>document.getElementById(i),F1='"Segoe UI",system-ui,-apple-system,Roboto,sans-serif';
// what is in the video: chosen periods, journeys taken out, and journeys that must stay
let ranges=[],off=new Set(),pin=new Set(),adding=false;
const sel=()=>ranges.length?{a:ranges[0].a,b:ranges.at(-1).b}:{a:M.t0,b:M.t1+1};
function choose(r,add){if(add)ranges=mergeRanges([...ranges,r]);else{ranges=[r];off.clear();pin.clear()}}
let PL=null,picking=false,dirty=false; // the planned trip, choosing on the map, and unsaved changes to the plan
let DISK_FROM=4e8; // bytes; larger videos are written straight to disk
let M=null,V=null,map=null,busy=false,playing=false,frame=0,view={y:null,m:null},lastSi=-1,elev=null,cancel=false,autoTitle='';
const O={asp:'9:16',len:30,hold:.5,vol:80,res:'1080',cam:'north',motion:1,zoom:0,tilt:35,base:'cit',col:'#ffb52e',title:'',intro:true,outro:true,ter:true,zfx:true,icon:false,marks:true,hide:true,notes:true};
const SIZE={'16:9':[1280,720],'9:16':[720,1280],'1:1':[900,900],'4:5':[800,1000]};
const LW=()=>SIZE[O.asp][0],LH=()=>SIZE[O.asp][1];
const outSize=()=>{const k=+O.res/Math.min(LW(),LH());return[LW(),LH()].map(v=>Math.round(v*k/2)*2)};

// ---------- loading ----------
const say=(m,ok)=>{$('msg').textContent=m;$('msg').className=ok?'ok':''};
async function load(files){
  files=[...files].filter(f=>/\.(json|gpx|kml|csv)$/i.test(f.name)&&!/^(settings|tombstones|package|tsconfig)/i.test(f.name));
  if(!files.length){say('No Timeline, GPX, KML or CSV file was found there.');return}
  if(files.length===1&&files[0].size<2e6&&/\.(json|csv)$/i.test(files[0].name)){const p=await planFromFile(files[0]);if(p?.stops.length){usePlan(p);return}}
  const out={pts:[],acts:[]},bad=[];
  for(const f of files){say(`Reading ${f.name}…`,1);await new Promise(r=>setTimeout(r,20));
    try{if(f.size>5e8)throw Error('it is larger than 500 MB, which browsers cannot open');parseText(f.name,await f.text(),out)}catch(e){bad.push(`${f.name}: ${e instanceof SyntaxError?'it is not valid JSON':e.message}`)}}
  if(out.pts.length<2){say(`Could not use ${bad[0]||'that file: it has no locations with times'}.`);return}
  say(`Finding trips in ${nf(out.pts.length)} points…`,1);await new Promise(r=>setTimeout(r,20));
  M=analyse(out.pts,out.acts);if(!M.legs.length){say('The file loaded, but it has no journeys longer than 1.5 km.');return}
  $('start').hidden=true;$('app').hidden=false;
  if(M.t1-M.t0>120*DAY&&M.trips.length)choose({a:M.trips[0].t0,b:M.trips[0].t1+1});else choose({a:M.t0,b:M.t1+1});
  const y=D(M.t1).getUTCFullYear();view={y:D(M.t0).getUTCFullYear()===y?y:null,m:null};
  syncUI();drawTrips();drawPer();makeMap()}

// ---------- map ----------
const ESRI=p=>[`rt://server.arcgisonline.com/ArcGIS/rest/services/${p}/MapServer/tile/{z}/{y}/{x}`];
const TC=new Map();let pend=0;
function tile(url){let p=TC.get(url);if(p)return p;pend++;
  p=(async()=>{for(let k=0;;k++){try{const r=await fetch(url);if(!r.ok)throw Error('HTTP '+r.status);return await r.arrayBuffer()}catch(e){if(k>=4)throw e;await new Promise(r=>setTimeout(r,300*2**k))}}})().finally(()=>pend--);
  p.catch(()=>TC.delete(url));TC.set(url,p);if(TC.size>6000)TC.delete(TC.keys().next().value);return p}
maplibregl.setMaxParallelImageRequests(128); // the library's 16 would drop pictures when the camera moves fast
maplibregl.addProtocol('rt',async p=>({data:(await tile('https'+p.url.slice(2))).slice(0)}));
const EMPTY={type:'FeatureCollection',features:[]};
function makeMap(){
  sizeStage();
  const ras=(id,vis)=>({id,type:'raster',source:id,layout:{visibility:vis?'visible':'none'},paint:{'raster-fade-duration':0,...(id==='sat'?{'raster-saturation':.1,'raster-contrast':.05,'raster-brightness-min':.09}:{})}});
  const src=(p,mz)=>({type:'raster',tiles:ESRI(p),tileSize:256,maxzoom:mz});
  try{map=new maplibregl.Map({container:'map',attributionControl:false,interactive:false,fadeDuration:0,maxPitch:75,maxTileCacheSize:400,centerClampedToGround:false,pixelRatio:1,maxCanvasSize:[4096,4096],
    canvasContextAttributes:{preserveDrawingBuffer:true,antialias:true},center:[78,20],zoom:2,
    style:{version:8,projection:{type:'globe'},sources:{sat:src('World_Imagery',17),lab:src('Reference/World_Boundaries_and_Places',16),str:src('World_Street_Map',17),dark:src('Canvas/World_Dark_Gray_Base',15),
      dem:{type:'raster-dem',tiles:['rt://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],encoding:'terrarium',tileSize:256,maxzoom:12},done:{type:'geojson',data:EMPTY},cur:{type:'geojson',data:EMPTY}},
     sky:{'sky-color':'#5f9bd8','horizon-color':'#d6e6f5','fog-color':'#cfe0ef','fog-ground-blend':.75,'horizon-fog-blend':.6,'sky-horizon-blend':.7,'atmosphere-blend':['interpolate',['linear'],['zoom'],0,1,6,1,8,0]},
     layers:[{id:'bg',type:'background',paint:{'background-color':'#0b1a2c'}},ras('sat',1),ras('str'),ras('dark'),ras('lab'),
      ...[['done','done',4,0,.65,0],['doned','done',4,0,.65,1],['glow','cur',18,14,.55,0],['cur','cur',7,0,1,0],['curd','cur',6,0,1,1]].map(([id,source,w,b,o,ds])=>({id,type:'line',source,filter:['==',['get','ds'],ds],layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#fff','line-width':w,'line-blur':b,'line-opacity':o,...(ds?{'line-dasharray':[.2,2]}:{})}}))]}})}
  catch(e){note('This browser could not start the 3D map. Turn on hardware acceleration in its settings, or try Chrome or Edge.');return}
  let errs=0;map.on('error',()=>{if(++errs===6)$('err').textContent='Some map pictures are not loading. Check your internet connection.'});
  map.once('load',()=>{look();replan();window.READY=true})}
function look(){const v=(l,on)=>map.setLayoutProperty(l,'visibility',on?'visible':'none');
  v('sat',['sat','cit','hyb'].includes(O.base));v('lab',O.base==='hyb');v('str',O.base==='str');v('dark',O.base==='dark');
  for(const l of['done','doned','glow','cur','curd'])map.setPaintProperty(l,'line-color',O.col);
  map.setTerrain(O.ter?{source:'dem',exaggeration:1.5}:null);elev=null}
function sizeStage(ratio){const b=$('stagebox').getBoundingClientRect(),k=Math.min(b.width/LW(),b.height/LH())*.96,s=$('stage').style;
  s.width=LW()+'px';s.height=LH()+'px';s.transform=`scale(${k}) translate(-50%,-50%)`;const pr=ratio||cl(k*devicePixelRatio,.6,1.5);
  if(map){map.setPixelRatio(pr);map.resize()}
  if(!ratio){const c=$('ov');c.width=Math.round(LW()*pr);c.height=Math.round(LH()*pr)}}
const note=m=>{$('note').hidden=!m;$('note').textContent=m||''};
let rt;function replan(keep){clearTimeout(rt);rt=setTimeout(()=>{if(!map||busy)return;
  const f=keep&&V?frame/V.F.length:0;V=plan(M,{...O,len:+O.len,hold:+O.hold,motion:+O.motion,zoom:+O.zoom,tilt:+O.tilt,ranges,off,pin,notes:!!M.plan&&O.notes,LW:LW(),LH:LH()});
  {const q=V?{a:Math.max(sel().a,V.legs[0].t0),b:Math.min(sel().b,V.legs.at(-1).t1+1)}:sel(),w=ranges.length>1||off.size?q:sel();autoTitle=span(w.a,w.b-1)}$('title').placeholder=autoTitle;
  const ok=!!V;for(const i of['mp4','kml','gpx','gj','play'])$(i).disabled=!ok;lastSi=-1;elev=null;drawPlaces();drawLegs();tip();
  if(!ok){note(picking?'':M.plan?'Add two or more places to see the route.':ranges.length&&!off.size?'No journeys in this period. Choose a longer one below.':'No journeys chosen. Add a trip or tick a journey.');setPlay(false);$('ov').getContext('2d').clearRect(0,0,9999,9999);$('clock').textContent='';map.getSource('done').setData(EMPTY);map.getSource('cur').setData(EMPTY);return}
  $('notehint').hidden=!V.SC.some(s=>s.note&&s.d<1.2);$('seek').max=V.F.length-1;if(picking){drawPick();return}note('');show(Math.round(f*V.F.length))},60)}

// ---------- major cities (100,000 people or more) ----------
let CITY=null;function majorCities(){if(CITY)return CITY;const a=PLACES.filter(p=>p[3]>=100).sort((p,q)=>q[3]-p[3]).map(p=>({name:p[0],lon:p[1],lat:p[2]}));
  a.forEach((t,i)=>{let b=9e3;for(let j=0;j<i;j++){if(Math.abs(a[j].lat-t.lat)*111>b)continue;const d=hav(a[j],t);if(d<b)b=d}t.room=b});return CITY=a} // room: km to the nearest bigger city

function wrap(x,t,sz,mw,max){x.font=`400 ${sz}px ${F1}`;const o=[];for(const par of t.split(/\n+/)){let l='';for(const w of par.trim().split(/\s+/)){const n=l?l+' '+w:w;if(l&&x.measureText(n).width>mw){o.push(l);l=w}else l=n}if(l)o.push(l)}
  if(o.length>max){o.length=max;let l=o[max-1];while(l&&x.measureText(l+'…').width>mw)l=l.slice(0,-1);o[max-1]=l+'…'}return o}

// ---------- drawing one frame ----------
function groundAt(c){if(!O.ter||!map.terrain)return 0;try{const L=new maplibregl.LngLat(c[0],c[1]),t=map.terrain,e=t.getElevationForLngLatZoom?t.getElevationForLngLatZoom(L,Math.min(12,Math.max(0,Math.floor(c[2])))):t.getElevationForLngLat(L,map.transform);return isFinite(e)?Math.max(0,e):null}catch{return null}}
function pose(i){const f=V.F[i],c=f.c;
  if(lastSi!==f.si){const d=[[],[]];for(let k=0;k<f.si;k++)if(V.SC[k].P)d[+V.SC[k].dash].push(V.SC[k].P.map(p=>[p[0],p[1]]));map.getSource('done').setData({type:'FeatureCollection',features:d.map((c,ds)=>({type:'Feature',properties:{ds},geometry:{type:'MultiLineString',coordinates:c}}))});lastSi=f.si}
  let cur=[];if(f.p){const n=Math.floor(f.g*(f.s.P.length-1));cur=f.s.P.slice(0,n+1).map(p=>[p[0],p[1]]);cur.push([f.p[0],f.p[1]])}
  map.getSource('cur').setData({type:'Feature',properties:{ds:f.s.dash?1:0},geometry:{type:'MultiLineString',coordinates:cur.length>1?[cur]:[]}});
  const g=c[2]>5?groundAt(c):0;if(elev==null)elev=g;else if(g!=null)elev+=(g-elev)*.07;
  map.jumpTo({center:[c[0],c[1]],zoom:c[2],pitch:c[3],bearing:c[4],elevation:elev||0});map.triggerRepaint()}
function paint(cv,i,full){
  const f=V.F[i],s=f.s,c=f.c,x=cv.getContext('2d'),W=LW(),H=LH(),port=H>W,k=cv.width/W,U=port?1.02:Math.min(W,H)/720;x.setTransform(k,0,0,k,0,0);x.globalAlpha=1;x.shadowBlur=0;
  if(full)x.drawImage(map.getCanvas(),0,0,W,H);else x.clearRect(0,0,W,H);
  const tx=(t,X,Y,sz,wt,col,al,mw)=>{x.font=`${wt} ${sz}px ${F1}`;const w=x.measureText(t).width;if(mw&&w>mw){sz*=mw/w;x.font=`${wt} ${sz}px ${F1}`}x.textAlign=al||'left';x.fillStyle=col||'#fff';x.fillText(t,X,Y)};
  const T=f.u*s.d,nx=V.SC[f.si+1],brief=q=>q&&q.k==='hold'&&q.d<1.2&&!q.first;let cs=s,cp=f.p,cg=f.g;if(brief(s)){cs=s.leg;cp=cs.P.at(-1);cg=1}
  const mode=cp?modeAt(cs.l,cp[2]):s.k==='hold'?modeAt(s.leg.l,s.leg.P.at(-1)[2]):'',fade=Math.min(ss(T/.4),ss((s.d-T)/.3)),pad=(port?46:54)*U,bot=H-(port?H*.13:44*U);
  x.shadowColor='rgba(0,0,0,.85)';
  if(O.base==='cit'&&c[2]>3.2){ // larger towns first: each needs room from any bigger one, so names fade in as the camera comes closer
    const kmW=W*78.2715*Math.cos(c[1]*R)/2**c[2],need=kmW*(port?.24:.13),reach=kmW*(.75+c[3]/50),vis=s.k==='intro'?1:ss(1);
    for(const t of majorCities()){if(t.room<need*.8)continue;const d=hav(t,{lon:c[0],lat:c[1]});if(d>reach||(O.marks&&V.marks.some(m=>m.name&&hav(m,t)<Math.max(15,need*.6))))continue;
      const o=map.project([t.lon,t.lat]);if(o.x<20||o.x>W-20||o.y<H*.1||o.y>bot-110*U)continue;
      x.globalAlpha=.92*vis*cl((t.room-need*.8)/(need*.4))*cl((o.y-H*.1)/60)*cl((reach-d)/(reach*.15));x.shadowBlur=5*k;x.fillStyle='#fff';x.beginPath();x.arc(o.x,o.y,3*U,0,7);x.fill();const left=o.x>W*.8;tx(t.name,o.x+(left?-8:8)*U,o.y+6*U,17*U,500,'#fff',left?'right':'left')}}
  if(O.marks){const vis=s.k==='intro'?ss((f.u-.8)/.2):1,rad=230*2**(9-c[2])*(W/1280+.4);
    if(vis)for(const m of V.marks){if(!m.name||hav(m,{lon:c[0],lat:c[1]})>rad)continue;const o=map.project([m.lon,m.lat]);if(o.x<0||o.x>W||o.y<H*.13||o.y>bot-120*U)continue;
      x.globalAlpha=vis*cl((o.y-H*.13)/50);x.shadowBlur=6*k;x.beginPath();x.arc(o.x,o.y,5*U,0,7);x.fillStyle='#fff';x.fill();const mv=f.p||(s.k==='hold'?s.leg.P.at(-1):null),mo=mv&&map.project([mv[0],mv[1]]),off=mo&&Math.hypot(mo.x-o.x,mo.y-o.y)<34*U?32:12,left=o.x>W*.72;tx(m.name,o.x+(left?-off:off)*U,o.y-8*U,21*U,600,'#fff',left?'right':'left')}}
  if(f.p&&O.ter&&c[2]>7.5){ // steep hills can hide the draped line, so trace the recent route on top as well
    const L=[[f.p[0],f.p[1]],...f.s.P.slice(0,Math.floor(f.g*(f.s.P.length-1))+1).reverse()];x.shadowBlur=0;x.globalAlpha=1;x.strokeStyle=O.col;x.lineCap=x.lineJoin='round';x.lineWidth=6;if(f.s.dash)x.setLineDash([1,12]);x.beginPath();let n=0;
    for(const q of L){const o=map.project([q[0],q[1]]);if(o.x<-60||o.x>W+60||o.y<H*.1||o.y>H+60)break;n++?x.lineTo(o.x,o.y):x.moveTo(o.x,o.y)}
    x.stroke();x.setLineDash([])}
  const hold=s.k==='hold',mp=f.p||(hold?s.leg.P.at(-1):null),ms=hold?s.leg:s,mg=hold?1:f.g;
  if(mp){const o=map.project([mp[0],mp[1]]),pu=(T%1.2)/1.2;x.shadowBlur=0;x.globalAlpha=(1-pu)*.7;x.strokeStyle=O.col;x.lineWidth=3*U;const big=O.icon&&ICON[mode],r=big?21:10;x.beginPath();x.arc(o.x,o.y,(r+pu*24)*U,0,7);x.stroke();
    x.globalAlpha=1;x.beginPath();x.arc(o.x,o.y,r*U,0,7);x.fillStyle='#fff';x.fill();
    if(big){x.lineWidth=3*U;x.stroke();const n=at(ms.P,Math.min(1,mg+.02)),m=at(ms.P,Math.max(0,mg-.02)),a=map.project([m[0],m[1]]),b=map.project([n[0],n[1]]);x.save();x.translate(o.x,o.y);drawIcon(x,mode,27*U,Math.atan2(b.y-a.y,b.x-a.x),'#17202a');x.restore()}
    else{x.beginPath();x.arc(o.x,o.y,6.5*U,0,7);x.fillStyle=O.col;x.fill()}}
  x.globalAlpha=1;x.shadowBlur=0;const nl=s.k==='hold'&&s.note&&s.d>=1.2?wrap(x,s.note,25*U,(W-pad*2)*(port?1:.62),port?5:3):[],nh=nl.length?nl.length*33*U+8*U:0;const gh=H-bot+190*U+nh*1.5,g=x.createLinearGradient(0,H-gh,0,H);g.addColorStop(0,'rgba(3,7,14,0)');g.addColorStop(1,'rgba(3,7,14,.8)');x.fillStyle=g;x.fillRect(0,H-gh,W,gh);
  x.shadowBlur=8*k;const title=O.title.trim()||autoTitle;
  if(s.k==='intro'){x.globalAlpha=Math.min(ss((T-.15)/.6),ss((s.d*.74-T)/.5));tx(title,W/2,H/2+14*U,(port?64:76)*U,700,'#fff','center',W-pad*2);if(O.title.trim())tx(autoTitle,W/2,H/2+62*U,28*U,400,'#ffe0b0','center',W-pad*2)}
  else if(s.k==='outro'){const a=ss((T-.7)/.7),it=[[`${nf(V.km)} km`,'on this map'],...V.modes.map(m=>[`${nf(m[1])} km`,(m[0]==='Walking'||m[0]==='Running'||m[0]==='Cycling'?'':'by ')+m[0].toLowerCase()])],cols=port?Math.min(2,it.length):it.length,rows=Math.ceil(it.length/cols),h=(100+rows*98)*U,y0=port?H*.08:0;
    x.shadowBlur=0;x.globalAlpha=a*.6;x.fillStyle='#03070e';x.fillRect(0,0,W,y0+h);x.globalAlpha=a;tx(title,W/2,y0+52*U,28*U,600,'#ffe0b0','center',W-pad*2);
    it.forEach((r,j)=>{const row=j/cols|0,inRow=Math.min(cols,it.length-row*cols),cw=(W-pad)/cols,X=W/2+(j%cols-(inRow-1)/2)*cw,Y=y0+(122+row*98)*U;x.globalAlpha=ss((T-1-j*.18)/.5);tx(r[0],X,Y,46*U,700,'#fff','center',cw*.9);tx(r[1],X,Y+30*U,21*U,400,'#dfe7f2','center')})}
  else{x.globalAlpha=brief(s)?ss((s.d-T)/Math.min(.3,s.d*.5)):s.k==='leg'&&brief(nx)?ss(T/.4):fade;const mw=W-pad*2,kmT=cp?`${nf(cs.base+cg*cs.kmc)} km`:s.first?'':`${nf(s.base)} km`;let sub=cs.sub||'';
    if(cp){const d=D(cp[2]),h=String(d.getUTCHours()).padStart(2,'0'),m=String(Math.floor(d.getUTCMinutes()/10)*10).padStart(2,'0');sub=`${M.plan?`Day ${planDay(M,cp[2])}  ·  ${dstr(cp[2])}`:`${dstr(cp[2])}, ${h}:${m}`}${mode?`  ·  ${mode}`:''}${cs.cut?'  ·  Route left out':cs.dash&&mode!=='Flight'?'  ·  Route not recorded':''}`}
    const low=bot;if(nl.length)nl.forEach((t,i)=>tx(t,pad,low-nh+(i+1)*33*U+8*U,25*U,400,'#fff'));
    if(cs.name){tx(cs.name,pad,bot-nh-42*U,43*U,700,'#fff','left',port?mw:mw*.68);tx(sub,pad,bot-nh,25*U,400,'#e3eaf3','left',port?mw*.7:mw*.68)}
    else tx(sub,pad,bot-8*U,34*U,650,'#fff','left',port?mw*.72:mw*.68);
    tx(kmT,W-pad,bot-(port?0:8*U),(port?30:40)*U,700,'#fff','right')}
  x.globalAlpha=.75;x.shadowBlur=3*k;tx(`Map: Esri${['sat','cit','hyb'].includes(O.base)?', Maxar, Earthstar Geographics':''}${O.ter?' · Terrain: Mapzen, AWS':''}${M.plan&&M.legs.some(l=>!l.est)?' · Roads: OpenStreetMap':''}`,W-14,H-12,12*U,400,'#fff','right');
  x.globalAlpha=1;x.shadowBlur=0;const n=V.F.length,b=Math.max(1-i/12,1-(n-1-i)/18);if(b>0&&full){x.fillStyle=`rgba(0,0,0,${cl(b)})`;x.fillRect(0,0,W,H)}}
const mmss=s=>`${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,'0')}`;
function show(i){frame=cl(i,0,V.F.length-1);pose(frame);$('seek').value=frame;$('clock').textContent=`${mmss(frame/FPS)} / ${mmss(V.dur)}`}
function live(){if(picking)paintPick();else if(V&&map&&!busy)paint($('ov'),frame,false)}
let p0=0,f0=0,music=null;const AU=new Audio();AU.loop=true;function setPlay(v){playing=v;$('play').textContent=v?'Pause':'Play';if(!v)AU.pause();if(v){if(frame>=V.F.length-1)frame=0;if(music){AU.currentTime=(frame/FPS)%music.duration;AU.volume=O.vol/100;AU.play().catch(()=>{})}p0=performance.now();f0=frame;requestAnimationFrame(tick)}}
function tick(){if(!playing||busy)return;const i=f0+Math.floor((performance.now()-p0)/1000*FPS);if(i>=V.F.length){show(V.F.length-1);live();setPlay(false);return}if(i!==frame)show(i);if(music)AU.volume=O.vol/100*ss((V.dur-i/FPS)/2);live();requestAnimationFrame(tick)}
(function still(){if(!playing)live();setTimeout(still,120)})();

// ---------- period picker ----------
function drawPer(){const el=$('per');el.textContent='';const btn=(t,on,fn,dis)=>{const b=document.createElement('button');b.textContent=t;b.setAttribute('aria-pressed',on);b.disabled=!!dis;b.onclick=fn;el.append(b);return b};
  const Y=new Set(),Ms=new Set();for(const d of M.days.keys()){const y=D(d).getUTCFullYear();Y.add(y);if(y===view.y)Ms.add(D(d).getUTCMonth())}
  const pick=(y,m)=>{view={y,m};choose(y==null?{a:M.t0,b:M.t1+1}:m==null?{a:Date.UTC(y,0),b:Date.UTC(y+1,0)}:{a:Date.UTC(y,m),b:Date.UTC(y,m+1)},adding);adding=false;changed()};
  btn('All',view.y==null,()=>pick(null,null));[...Y].sort().forEach(y=>btn(y,view.y===y&&view.m==null,()=>pick(y,null)));
  if(view.y!=null){el.append(document.createElement('i'));MON.forEach((n,m)=>btn(n,view.m===m,()=>pick(view.y,m),!Ms.has(m)))}
  const sp=document.createElement('span');sp.className='sp';el.append(sp);
  const end=document.createElement('span');end.className='end';
  end.append(btn(adding?'Adding…':'Add a period',adding,()=>{adding=!adding;drawPer();tip()}));end.firstChild.title='Keep what is chosen and add another period from the timeline';el.append(end);
  for(const[k,l]of[['a','From'],['b','To']]){const i=document.createElement('input');i.type='date';i.setAttribute('aria-label',l);i.min=iso(M.t0);i.max=iso(M.t1);i.value=iso(Math.min(M.t1,Math.max(M.t0,k==='a'?sel().a:sel().b-1)));
    i.onchange=()=>{const v=Date.parse(i.value);if(isNaN(v))return;const q=sel();if(k==='a')q.a=v;else q.b=v+DAY;if(q.b<=q.a)k==='a'?q.b=q.a+DAY:q.a=q.b-DAY;choose(q);changed()};end.append(i)}
  bars()}
let BK=[];const NS='http://www.w3.org/2000/svg';
function bars(){const sv=$('bars'),W=sv.clientWidth||800,H=92,ax=18;sv.setAttribute('viewBox',`0 0 ${W} ${H}`);sv.textContent='';
  const a=view.y==null?Math.max(dayOf(M.t0),0):Math.max(view.m==null?Date.UTC(view.y,0):Date.UTC(view.y,view.m),view.m==null?dayOf(M.t0):0),b=view.y==null?dayOf(M.t1)+DAY:view.m==null?Math.min(Date.UTC(view.y+1,0),dayOf(M.t1)+DAY):Date.UTC(view.y,view.m+1);
  const nd=(b-a)/DAY,unit=nd>1100?'m':nd>400?'w':'d';BK=[];
  for(let t=a;t<b;){const d=D(t),e=Math.min(b,unit==='m'?Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1):t+(unit==='w'?7:1)*DAY);let km=0;for(let q=t;q<e;q+=DAY)km+=M.days.get(q)||0;BK.push({a:t,b:e,km});t=e}
  const mx=Math.max(...BK.map(q=>q.km),1),add=(n,at,tx)=>{const e=document.createElementNS(NS,n);for(const k in at)e.setAttribute(k,at[k]);if(tx!=null)e.textContent=tx;sv.append(e)};
  sv._t=X=>a+cl(X/W)*(b-a);const X=t=>(t-a)/(b-a)*W;
  for(const z of ranges){const s0=cl(X(z.a),0,W),s1=cl(X(z.b),0,W);if(s1>s0)add('rect',{x:s0,y:0,width:s1-s0,height:H-ax,fill:'#ffb347','fill-opacity':.13})}
  for(const q of BK){const h=q.km?Math.max(2,Math.sqrt(q.km/mx)*(H-ax-8)):0,x=X(q.a),w=Math.max(1,X(q.b)-x-1);if(h)add('rect',{x,y:H-ax-h,width:w,height:h,rx:Math.min(2,w/3),fill:ranges.some(z=>q.b>z.a&&q.a<z.b)?'#ffb347':'#526272'})}
  add('line',{x1:0,x2:W,y1:H-ax+.5,y2:H-ax+.5,stroke:'#3a4653'});
  let last=-99;for(let t=a;t<b;t+=DAY){const d=D(t),day=d.getUTCDate(),mo=d.getUTCMonth();let l='';if(nd>800){if(!mo&&day===1)l=d.getUTCFullYear()}else if(nd>45){if(day===1)l=MON[mo]}else if(day===1||day%5===0)l=day;
    if(l!==''&&X(t)-last>34&&X(t)<W-24){add('text',{x:X(t)+1,y:H-4,fill:'#9dabb8','font-size':12},l);last=X(t)}}}
function tip(q){$('tip').textContent=q?`${q.b-q.a>DAY?span(q.a,q.b-1):span(q.a,q.a)}: ${nf(q.km)} km`:adding?'Drag across the chart, or press a year or month, to add it to the video.':V?`${ranges.length>1?`${ranges.length} periods`:span(sel().a,sel().b-1)}: showing ${V.legs.length>=V.total?`all ${V.total}`:`the longest ${V.legs.length} of ${V.total}`} ${V.total===1?'journey':'journeys'}${V.legs.length<V.total?'. A longer video shows more.':'.'}`:'Drag across the chart to choose a period.'}
{const sv=$('bars');let s=null,s0=[];const T=e=>sv._t(e.clientX-sv.getBoundingClientRect().left);
 sv.onpointerdown=e=>{if(busy)return;s=T(e);s0=ranges;if(!adding){off.clear();pin.clear()}sv.setPointerCapture(e.pointerId)};
 sv.onpointermove=e=>{const t=T(e);if(s!=null){const lo=BK.findLast(q=>q.a<=Math.min(s,t))||BK[0],hi=BK.findLast(q=>q.a<=Math.max(s,t))||BK[0];ranges=mergeRanges([...(adding?s0:[]),{a:lo.a,b:hi.b}]);bars()}else tip(BK.findLast(q=>q.a<=t))};
 sv.onpointerup=e=>{if(s==null)return;sv.onpointermove(e);s=null;adding=false;changed()};sv.onpointerleave=()=>s==null&&tip()}
function changed(){setPlay(false);drawPer();drawTrips();replan()}
function drawTrips(){const el=$('trips');el.textContent='';if(!M.trips.length){el.textContent='No trips more than 50 km from home.';el.className='hint';return}
  for(const t of M.trips){const row=document.createElement('div'),b=document.createElement('button'),x=document.createElement('button'),n=document.createElement('b'),s=document.createElement('span'),q={a:t.t0,b:t.t1+1},on=ranges.some(z=>z.a<=q.a&&z.b>=q.b);
    row.className='row';b.className='trip';n.textContent=tripName(t);s.textContent=`${span(t.t0,t.t1)}, ${nf(t.km)} km`;b.append(n,s);b.setAttribute('aria-pressed',on);b.title='Show only this trip';
    b.onclick=()=>{const y=D(t.t0).getUTCFullYear();choose(q);adding=false;view={y:D(t.t1).getUTCFullYear()===y?y:null,m:null};changed()};
    x.textContent=on?'Remove':'Add';x.setAttribute('aria-label',`${x.textContent} ${n.textContent}, ${span(t.t0,t.t1)}`);
    x.onclick=()=>{if(on)ranges=cutRange(ranges,q);else{choose(q,true);for(const l of M.legs)if(l.t1>=q.a&&l.t0<q.b)off.delete(l.t0)}
      const ys=ranges.length?[D(sel().a).getUTCFullYear(),D(sel().b-1).getUTCFullYear()]:[];if(view.y!=null&&ys.some(v=>v!==view.y))view={y:ys[0]===ys[1]?ys[0]:null,m:null};else view.m=null;changed()};
    row.append(b,x);el.append(row)}}
// every journey in the chosen periods, with a tick for those in the video
function drawLegs(){const el=$('legs'),top=el.scrollTop;el.textContent='';const inn=new Set((V?.legs||[]).map(l=>l.t0)),can=new Set((V?.every||[]).map(l=>l.t0)),all=M.legs.filter(l=>inRanges(ranges,l)),MAX=200;
  const list=all.length>MAX?all.slice().sort((a,b)=>(inn.has(b.t0)||off.has(b.t0))-(inn.has(a.t0)||off.has(a.t0))||b.km-a.km).slice(0,MAX).sort((a,b)=>a.t0-b.t0):all;
  for(const l of list){const lb=document.createElement('label'),i=document.createElement('input'),t=document.createElement('span'),n=document.createElement('b'),s=document.createElement('span'),near=!off.has(l.t0)&&!can.has(l.t0);
    lb.className='leg';i.type='checkbox';i.checked=inn.has(l.t0);i.disabled=near&&!!V;n.textContent=legTitle(l)||dstr(l.t0);s.textContent=`${dstr(l.t0)}, ${l.mode?l.mode+', ':''}${nf(l.km)} km${i.disabled?', hidden near home':!i.checked&&!off.has(l.t0)?', left out to fit':''}`;t.append(n,s);lb.append(i,t);
    i.onchange=()=>{if(i.checked){off.delete(l.t0);pin.add(l.t0)}else{off.add(l.t0);pin.delete(l.t0)}setPlay(false);$('legsreset').hidden=false;replan()};el.append(lb)}
  el.scrollTop=top;$('legsn').textContent=`${inn.size} of ${all.length} in the video`;$('legsh').hidden=all.length<=MAX;$('legsh').textContent=`Showing the ${MAX} longest.`;$('legsreset').hidden=!off.size&&!pin.size}
function drawPlaces(){const el=$('places');if(el.contains(document.activeElement))return;el.textContent='';const w=new Map();for(const l of V?.legs||[])for(const s of[l.from,l.to])if(s)w.set(s.place,Math.max(w.get(s.place)||0,s.t1-s.t0));
  const list=[...w].filter(e=>e[1]>6*HR).slice(0,14);$('plsec').hidden=!list.length;
  for(const[p]of list){const i=document.createElement('input');i.type='text';i.value=p.name;i.maxLength=40;i.style.margin='3px 0';const c=`${p.lat.toFixed(1)}, ${p.lon.toFixed(1)}`;i.placeholder=`Unnamed place near ${c}`;i.setAttribute('aria-label',`Name of place near ${c}`);i.onchange=()=>{p.name=i.value.trim();drawTrips();replan(true)};el.append(i)}}

// ---------- settings ----------
function syncUI(){$('pre').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.a===O.asp&&+b.dataset.l===+O.len));for(const k in O){const e=$(k);if(k==='asp')e.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===O.asp));else if(e.type==='checkbox')e.checked=O[k];else e.value=O[k]}
  for(const k of NUM){const n=$(k+'n');if(document.activeElement!==n)n.value=O[k]}}
// the number beside each slider can be typed; it is used as soon as it is within the limits
const NUM=['len','hold','vol','zoom','tilt'];for(const k of NUM){const n=$(k+'n'),e=$(k),use=v=>{if(v===+O[k])return;O[k]=v;syncUI();if(k==='vol')AU.volume=v/100;else{setPlay(false);replan(true)}};
  n.oninput=()=>{const v=n.valueAsNumber;if(isFinite(v)&&v>=+n.min&&v<=+n.max)use(v)};
  n.onblur=()=>{const v=n.valueAsNumber;if(isFinite(v))use(Math.round(cl(v,+n.min,+n.max)*100)/100);n.value=O[k]};n.onkeydown=e=>{if(e.key==='Enter')n.blur()}}
for(const k of['len','hold','vol','res','title','intro','outro','cam','motion','zoom','tilt','base','col','ter','zfx','icon','marks','hide','notes'])$(k).addEventListener(['len','hold','vol','zoom','tilt','title','col'].includes(k)?'input':'change',()=>{const e=$(k);O[k]=e.type==='checkbox'?e.checked:e.type==='range'?+e.value:e.value;syncUI();
  if(k==='base'||k==='col'||k==='ter'){if(picking)setPick(false);look();if(V)show(frame)}else if(!['res','title','marks','icon','vol'].includes(k))replan(true);if(k==='vol')AU.volume=O.vol/100;else if(playing)setPlay(false)});
$('asp').onclick=e=>{const v=e.target.dataset.v;if(!v)return;O.asp=v;setPlay(false);syncUI();sizeStage();replan(true)};
$('pre').onclick=e=>{const b=e.target.dataset;if(!b.a)return;O.asp=b.a;O.len=+b.l;setPlay(false);syncUI();sizeStage();replan(true)};
// on phones the play bar stays at the bottom, so bring the preview back into view when it starts
const phone=matchMedia('(max-width:860px)'),toPreview=()=>{if(phone.matches&&$('stagebox').getBoundingClientRect().top<-40)scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'})};
$('play').onclick=()=>{if(!V)return;if(picking)setPick(false);setPlay(!playing);if(playing)toPreview()};$('seek').oninput=()=>{if(picking)setPick(false);setPlay(false);elev=null;V&&show(+$('seek').value)};
addEventListener('keydown',e=>{if(e.code==='Space'&&V&&!busy&&!$('app').hidden&&!/INPUT|SELECT|BUTTON|SUMMARY/.test(document.activeElement.tagName)){e.preventDefault();setPlay(!playing)}});
let rz;addEventListener('resize',()=>{clearTimeout(rz);rz=setTimeout(()=>{if(M&&!busy){sizeStage();bars();V&&!picking&&show(frame)}},120)});

// ---------- exports ----------
const fname=e=>`${M.plan?'trip plan':'timeline'} ${iso(sel().a)} to ${iso(Math.min(M.t1,sel().b-1))}.${e}`;
function save(data,name,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),6e4);window.LAST={name,data}}
const esc=s=>s.replace(/[<>&"]/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'}[c])),utc=u=>D(u).toISOString().slice(0,19)+'Z';
const legName=l=>`${dstr(l.t0)}${l.mode?', '+l.mode:''}, ${nf(l.km)} km`;
$('gpx').onclick=()=>save(`<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Timeline video maker" xmlns="http://www.topografix.com/GPX/1/1">\n${V.every.map(l=>`<trk><name>${esc(legName(l))}</name><trkseg>${l.p.map(p=>`<trkpt lat="${p.lat.toFixed(6)}" lon="${p.lon.toFixed(6)}"><time>${utc(p.u)}</time></trkpt>`).join('')}</trkseg></trk>`).join('\n')}\n</gpx>`,fname('gpx'),'application/gpx+xml');
$('gj').onclick=()=>save(JSON.stringify({type:'FeatureCollection',features:V.every.map(l=>({type:'Feature',properties:{name:legName(l),mode:l.mode,km:+l.km.toFixed(1),start:utc(l.p[0].u),end:utc(l.p.at(-1).u)},geometry:{type:'LineString',coordinates:l.p.map(p=>[+p.lon.toFixed(6),+p.lat.toFixed(6)])}}))}),fname('geojson'),'application/geo+json');
$('kml').onclick=()=>{const c=O.col.slice(1),kc='ff'+c.slice(4,6)+c.slice(2,4)+c.slice(0,2),st=15,fl=[];
  for(let i=0;i<V.F.length;i+=st){const q=V.F[i].c,rg=1.5*LH()*78271.5*Math.cos(q[1]*R)/2**q[2];fl.push(`<gx:FlyTo><gx:duration>${i?st/FPS:.1}</gx:duration><gx:flyToMode>smooth</gx:flyToMode><LookAt><longitude>${q[0].toFixed(5)}</longitude><latitude>${q[1].toFixed(5)}</latitude><altitude>0</altitude><heading>${(((q[4]%360)+360)%360).toFixed(1)}</heading><tilt>${q[3].toFixed(1)}</tilt><range>${rg.toFixed(0)}</range><altitudeMode>relativeToGround</altitudeMode></LookAt></gx:FlyTo>`)}
  save(`<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2" xmlns:gx="http://www.google.com/kml/ext/2.2"><Document><name>${esc(O.title.trim()||autoTitle)}</name><Style id="r"><LineStyle><color>${kc}</color><width>5</width></LineStyle></Style>\n<gx:Tour><name>Play this tour</name><gx:Playlist>${fl.join('')}</gx:Playlist></gx:Tour>\n${V.marks.map(m=>`<Placemark><name>${esc(m.name)}</name><Point><coordinates>${m.lon.toFixed(4)},${m.lat.toFixed(4)}</coordinates></Point></Placemark>`).join('')}\n${V.items.map(l=>`<Placemark><name>${esc(l.link?`Connection, ${nf(l.km)} km${l.cut?', route left out':l.dash?', route not recorded':''}`:legName(l))}</name><styleUrl>#r</styleUrl><LineString><tessellate>1</tessellate><coordinates>${l.P.map(p=>p[0].toFixed(5)+','+p[1].toFixed(5)).join(' ')}</coordinates></LineString></Placemark>`).join('\n')}\n</Document></kml>`,fname('kml'),'application/vnd.google-earth.kml+xml')};

$('stop').onclick=()=>{cancel=true;$('pe').textContent='Cancelling…'};
const TITLE=document.title,left=s=>s>=5400?`About ${(s/3600).toFixed(1)} hours left`:s>90?`About ${Math.round(s/60)} min left`:`About ${Math.max(5,Math.round(s/5)*5)} sec left`;
function progress(f,eta,detail){const p=Math.floor(f*100)+'%';$('pb').value=f;$('pp').textContent=p;if(!cancel)$('pe').textContent=eta;$('pt').textContent=detail;document.title=`${p} Making video`}
let tt;function toast(m,bad){const t=$('toast');clearTimeout(tt);t.hidden=!m;t.className=bad?'bad':'';t.textContent=m||'';if(m)tt=setTimeout(()=>t.hidden=true,8000)}
addEventListener('beforeunload',e=>{if(busy||dirty)e.preventDefault()});
const drawn=()=>new Promise(r=>{const tm=map.style.tileManagers||map.style.sourceCaches;let t;const h=()=>{if(!tm){map.off('render',h);map.once('idle',end);return}if(map._sourcesDirty||map._styleDirty||!map.style._loaded)return;for(const k in tm)if(!tm[k].loaded())return;end()},end=()=>{clearTimeout(t);map.off('render',h);r()};t=setTimeout(end,15000);map.on('render',h)});
const settled=()=>new Promise(r=>{const t=setTimeout(r,15000);map.once('idle',()=>{clearTimeout(t);r()})});
$('mp4').onclick=async()=>{
  if(picking)setPick(false);
  $('err').textContent='';if(typeof VideoEncoder==='undefined'){$('err').textContent='This browser cannot make MP4 files. Open this page in Chrome or Edge.';return}
  const[W,H]=outSize(),px=W*H,base={width:W,height:H,framerate:FPS,bitrate:Math.round(px*lerp(12.5,8,cl((V.dur-120)/480))),bitrateMode:'variable'};let cfg=null,mc='avc';
  for(const hw of['prefer-software','no-preference'])for(const[c,m]of[[px>2.2e6?'avc1.640033':'avc1.640028','avc'],[px>2.2e6?'avc1.4d0033':'avc1.4d0028','avc'],...(hw==='no-preference'?[['vp09.00.51.08','vp9']]:[])])try{if(cfg)break;if((await VideoEncoder.isConfigSupported({...base,codec:c,hardwareAcceleration:hw})).supported){cfg={...base,codec:c,hardwareAcceleration:hw};mc=m;break}}catch{}
  if(!cfg){$('err').textContent='This computer cannot encode that size. Choose a lower quality.';return}
  let acfg=null,ac='';if(music){for(const[c,m]of[['mp4a.40.2','aac'],['opus','opus']])try{const q={codec:c,sampleRate:48000,numberOfChannels:2,bitrate:192000};if((await AudioEncoder.isConfigSupported(q)).supported){acfg=q;ac=m;break}}catch{}
    if(!acfg){$('err').textContent='This browser cannot add music to MP4 files. Remove the music, or use Chrome or Edge.';return}}
  // long videos are written straight to disk, because they do not fit in the browser's memory
  const est=V.dur*cfg.bitrate/8;let disk=null;if(est>DISK_FROM){if(window.showSaveFilePicker){try{disk=await(await showSaveFilePicker({suggestedName:fname('mp4'),types:[{description:'MP4 video',accept:{'video/mp4':['.mp4']}}]})).createWritable()}catch(e){if(e.name!=='AbortError')$('err').textContent='Could not save there. Choose another folder.';return}}
    else if(est>1.5e9){$('err').textContent='This video is too large for this browser. Choose 720p or a shorter length, or use Chrome or Edge.';return}}
  setPlay(false);busy=true;cancel=false;const keep=frame,ctl=[...document.querySelectorAll('#side button,#side input,#side select,#dock button,#dock input')].filter(e=>e.id!=='stop'&&!e.disabled);ctl.forEach(e=>e.disabled=true);
  $('prog').hidden=false;$('mp4').hidden=true;document.body.classList.add('busy');toast('');progress(0,'Getting ready…','Keep this page open and visible.');toPreview();let lock=null;try{lock=await navigator.wakeLock?.request('screen')}catch{}
  const cv=document.createElement('canvas');cv.width=W;cv.height=H;let fail=null,enc=null,aenc=null,ok=false;
  try{
    const mux=new Mp4Muxer.Muxer({target:disk?new Mp4Muxer.FileSystemWritableFileStreamTarget(disk):new Mp4Muxer.ArrayBufferTarget(),video:{codec:mc,width:W,height:H,frameRate:FPS},...(acfg?{audio:{codec:ac,numberOfChannels:2,sampleRate:48000}}:{}),fastStart:disk?false:'in-memory'});
    enc=new VideoEncoder({output:(c,m)=>mux.addVideoChunk(c,m),error:e=>fail=e});enc.configure(cfg);
    if(acfg){aenc=new AudioEncoder({output:(c,m)=>mux.addAudioChunk(c,m),error:e=>fail=e});aenc.configure(acfg)}
    sizeStage(W/LW());lastSi=-1;elev=null;let w=settled();pose(0);await w;elev=null;
    const n=V.F.length,raf=()=>new Promise(requestAnimationFrame),zz=t=>new Promise(r=>setTimeout(r,t));
    // download the pictures for the next 30 seconds together, before drawing them one by one
    const warm=async(a,b)=>{const e=elev;if(!a)progress(0,'Loading the map…','Keep this page open and visible.');for(let i=a;i<b&&!cancel;i+=4){pose(i);await raf();await raf();while(pend>60&&!cancel)await zz(20);if(!a&&i%20===0)progress(0,'Loading the map…',`${nf(TC.size-pend)} map pictures loaded. Keep this page open and visible.`)}
      for(let k=0;pend&&k<400&&!cancel;k++)await zz(50);lastSi=-1;elev=e};
    lastSi=-1;elev=null;w=settled();pose(0);await w;elev=null;const t0=performance.now();
    for(let i=0;i<n&&!cancel&&!fail;i++){if(i%900===0)await warm(i,Math.min(n,i+900));if(aenc&&i%FPS===0)sound(aenc,i/FPS,n/FPS);pose(i);await drawn();paint(cv,i,true);
      const v=new VideoFrame(cv,{timestamp:Math.round(i*1e6/FPS),duration:Math.round(1e6/FPS)});enc.encode(v,{keyFrame:i%60===0});v.close();
      while(enc.encodeQueueSize>4&&!fail)await new Promise(r=>setTimeout(r,5));
      if(i%10===9){const s=(performance.now()-t0)/(i+1)*(n-i-1)/1000;progress((i+1)/n,i>60?left(s):'Working out the time…',`${mmss((i+1)/FPS)} of ${mmss(n/FPS)} made. Keep this page open and visible.`);$('ov').getContext('2d').drawImage(cv,0,0,LW(),LH())}}
    if(fail)throw fail;if(!cancel){await enc.flush();if(aenc)await aenc.flush();if(fail)throw fail;mux.finalize();if(disk){await disk.close();disk=null}else save(mux.target.buffer,fname('mp4'),'video/mp4');ok=true}
  }catch(e){$('err').textContent=`The video stopped: ${e.message}. Try 720p or a shorter length.`}
  try{enc?.close()}catch{}try{aenc?.close()}catch{}try{await disk?.abort()}catch{}lock?.release?.();busy=false;document.body.classList.remove('busy');document.title=TITLE;ctl.forEach(e=>e.disabled=false);$('prog').hidden=true;$('pb').value=0;$('mp4').hidden=false;sizeStage();lastSi=-1;elev=null;show(keep);if(ok)$('err').textContent=est>DISK_FROM&&window.showSaveFilePicker?'Video saved.':'Saved to your downloads folder.';toast(cancel?'Cancelled. No video was saved.':$('err').textContent,!ok&&!cancel)};

// ---------- music ----------
function sound(enc,t,dur){ // one second of the song from time t, looped, with a fade at both ends
  const N=Math.min(48000,Math.round((dur-t)*48000)),o=new Float32Array(N*2),L=music.length,a=Math.round(t*48000);if(N<=0)return;
  for(let c=0;c<2;c++){const s=music.getChannelData(Math.min(c,music.numberOfChannels-1));for(let i=0;i<N;i++){const q=t+i/48000;o[c*N+i]=s[(a+i)%L]*O.vol/100*Math.min(1,q/.4)*ss((dur-q)/2)}}
  const d=new AudioData({format:'f32-planar',sampleRate:48000,numberOfFrames:N,numberOfChannels:2,timestamp:Math.round(t*1e6),data:o});enc.encode(d);d.close()}
$('addmus').onclick=()=>$('mus').click();
$('mus').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;setPlay(false);$('musn').textContent='Opening…';
  try{const b=await new OfflineAudioContext(2,1,48000).decodeAudioData(await f.arrayBuffer());if(b.duration<1)throw 0;music=b;URL.revokeObjectURL(AU.src);AU.src=URL.createObjectURL(f);$('musn').textContent=`${f.name}, ${mmss(b.duration)}`}
  catch{$('musn').textContent=music?'That file could not be opened. The earlier song is still used.':'That file could not be opened. Try an MP3, M4A or WAV file.'}
  $('delmus').hidden=$('volrow').hidden=!music;$('addmus').textContent=music?'Change':'Add music'};
$('delmus').onclick=()=>{setPlay(false);music=null;AU.removeAttribute('src');$('musn').textContent='';$('delmus').hidden=$('volrow').hidden=true;$('addmus').textContent='Add music'};

// ---------- about, sample ----------
document.querySelectorAll('[data-about]').forEach(b=>b.onclick=()=>$('about').showModal());
$('about').onclick=e=>{if(e.target===$('about'))$('about').close()};
$('sample').onclick=()=>load([new File([sampleTrip()],'sample.json')]);
$('legsreset').onclick=()=>{off.clear();pin.clear();setPlay(false);replan()};
$('again').onclick=()=>location.reload();

// ---------- file inputs ----------
$('pick').onclick=()=>$('file').click();$('pickdir').onclick=()=>$('dir').click();$('file').onchange=e=>load(e.target.files);$('dir').onchange=e=>load(e.target.files);
addEventListener('dragover',e=>{e.preventDefault();document.body.classList.add('over')});addEventListener('dragleave',e=>{if(!e.relatedTarget)document.body.classList.remove('over')});
addEventListener('drop',e=>{e.preventDefault();document.body.classList.remove('over');if(!busy&&!M&&e.dataTransfer.files.length)load(e.dataTransfer.files)});
if(/^(localhost|127\.0\.0\.1)$/.test(location.hostname))fetch('Timeline.json').then(r=>r.ok?r.blob():null).then(b=>b&&!M&&load([new File([b],'Timeline.json')])).catch(()=>{});
