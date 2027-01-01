// node tests/test_data.js   Reads invented files only.
const fs=require('fs'),path=require('path'),assert=require('assert'),src=f=>fs.readFileSync(path.join(__dirname,'../src',f),'utf8');
const T=new Function('PLACES',src('data.js')+src('sample.js')+';return{parseText,analyse,plan,sampleTrip,hav,mergeRanges,cutRange,legTitle,FPS}')(JSON.parse(src('lib/places.json')));
const read=(n,t)=>{const o={pts:[],acts:[]};T.parseText(n,t,o);return o};
// file formats
const p={lat:28.6,lon:77.2},same=o=>{assert(o.pts.length);assert(Math.abs(o.pts[0].lat-p.lat)<1e-6&&Math.abs(o.pts[0].lon-p.lon)<1e-6)};
same(read('ios.json',JSON.stringify([{startTime:'2025-03-01T10:00:00.000+05:30',endTime:'2025-03-01T12:00:00.000+05:30',timelinePath:[{point:'geo:28.6,77.2',durationMinutesOffsetFromStartTime:'30'}]}])));
same(read('Records.json',JSON.stringify({locations:[{latitudeE7:286000000,longitudeE7:772000000,timestampMs:'1500000000000'}]})));
same(read('2021_MAY.json',JSON.stringify({timelineObjects:[{activitySegment:{startLocation:{latitudeE7:286000000,longitudeE7:772000000},endLocation:{latitudeE7:287000000,longitudeE7:773000000},duration:{startTimestamp:'2021-05-01T00:00:00Z',endTimestamp:'2021-05-01T01:00:00Z'},activityType:'IN_TRAIN',distance:9000}}]})));
same(read('a.csv','Time,Latitude,Longitude\n2024-01-01T10:00:00+05:30,28.6,77.2\n'));
assert.throws(()=>read('x.json','{"a":1}'));
const W=[0,0,0],Q=[0,0,0];
// the sample trip, at many lengths and stop times
const o=read('sample.json',T.sampleTrip()),M=T.analyse(o.pts,o.acts);assert.equal(M.trips.length,1);
for(const len of[10,14,30,60,180,600])for(const hold of[0,.5,3,10])for(const cam of['follow','north','overview'])for(const hide of[true,false])for(const motion of[0,1,2]){
  const v=T.plan(M,{ranges:[{a:M.t0,b:M.t1+1}],len,hold,LW:720,LH:1280,cam,motion,zoom:0,tilt:35,intro:true,outro:true,hide,zfx:true}),id=JSON.stringify({len,hold,cam,hide,motion});
  assert(Math.abs(v.dur-len)<.6,id+' lasts '+v.dur);assert(v.F.every(f=>f.c.every(isFinite)),id);
  assert(v.F.every(f=>f.c[3]>=0&&f.c[3]<=70),id+' tilt');
  // north stays up except in dramatic moves, and no frame moves or turns too far
  if(cam==='north'&&motion<2)assert(v.F.every(f=>f.s.k==='intro'||f.s.k==='outro'||Math.abs(f.c[4])<6),id+' north');
  let slide=0,spin=0;for(let i=1;i<v.F.length;i++){const a=v.F[i-1],b=v.F[i];spin=Math.max(spin,Math.abs(b.c[4]-a.c[4]));if(a.s.k!=='intro')slide=Math.max(slide,T.hav({lon:a.c[0],lat:a.c[1]},{lon:b.c[0],lat:b.c[1]})/(Math.sqrt(720*1280)*78.27*Math.cos(b.c[1]*Math.PI/180)/2**b.c[2]))}
  W[motion]=Math.max(W[motion],len>=30?slide:0);Q[motion]=Math.max(Q[motion],len>=30?spin:0);
  // after the zoom from space, the camera must be on the first place before the route starts
  if(cam!=='overview'&&len>=30){const i=v.F.findIndex(f=>f.p),s=v.SC[1],a=v.F[i].c,b=v.F[i-Math.round(s.d*T.FPS/2)].c;assert(s.first&&s.d>=1.5,id+' first stop');
    const view=960*78.27*Math.cos(a[1]*Math.PI/180)/2**b[2];assert(T.hav({lon:b[0],lat:b[1]},{lon:s.at[0],lat:s.at[1]})<view*.03&&Math.abs(b[2]-s.z)<.12,id+' leaves before it has landed: '+(b[2]-s.z).toFixed(2))}
  let last=null,jump=0;for(const f of v.F){if(!f.p)continue;if(last)jump=Math.max(jump,last.si===f.si?0:T.hav({lon:last.p[0],lat:last.p[1]},{lon:f.p[0],lat:f.p[1]}));last=f}
  assert(jump<=5.1,id+' jumps '+jump.toFixed(1)+' km between journeys');
  if(hide){const h=M.homeAt(M.t0);for(const l of v.legs)if(l.P.length)for(const q of[l.p[0],l.p.at(-1)])assert(T.hav(h,q)>1.99,id+' shows home')}}
console.log('fastest slide, % of view per frame:',W.map(v=>(v*100).toFixed(1)).join(' / '),' fastest turn, degrees per frame:',Q.map(v=>v.toFixed(2)).join(' / '));assert(W[2]<.08&&Q[2]<6);
// choosing: ranges join and split, journeys can be taken out or kept in
assert.deepEqual(T.mergeRanges([{a:5,b:8},{a:1,b:3},{a:2,b:5}]),[{a:1,b:8}]);assert.deepEqual(T.cutRange([{a:0,b:10}],{a:3,b:5}),[{a:0,b:3},{a:5,b:10}]);assert.deepEqual(T.cutRange([{a:3,b:5}],{a:3,b:5}),[]);
const P=(x={})=>T.plan(M,{ranges:[{a:M.t0,b:M.t1+1}],len:60,hold:.5,LW:720,LH:1280,cam:'north',zoom:0,tilt:55,intro:true,outro:true,hide:true,zfx:true,...x}),leg=n=>M.legs.find(l=>T.legTitle(l)===n);
const base=P(),ju=leg('Jaipur to Udaipur'),out=P({off:new Set([ju.t0])}),link=out.SC.find(s=>s.cut);
assert.equal(out.legs.length,base.legs.length-1);assert(link&&link.dash&&!link.mode&&link.kmc===0,'a removed journey must not be drawn or counted');assert(Math.abs(base.km-out.km-ju.km)<ju.km*.05);
const short=M.legs.slice().sort((a,b)=>a.km-b.km).find(l=>base.legs.some(q=>q.t0===l.t0));
assert(!P({len:14}).legs.some(l=>l.t0===short.t0));assert(P({len:14,pin:new Set([short.t0])}).legs.some(l=>l.t0===short.t0),'a kept journey must stay');
assert.equal(P({off:new Set(M.legs.map(l=>l.t0))}),null);assert.equal(P({ranges:[]}),null);
const two=P({ranges:[{a:leg('Home to Jaipur').t0,b:leg('Home to Jaipur').t1},{a:leg('Mumbai to Panaji').t0,b:leg('Mumbai to Panaji').t1}]});assert.equal(two.legs.length,2);assert.equal(two.SC.filter(s=>s.cut).length,1);
// planned trips
const Z=new Function('PLACES',src('data.js')+src('plan.js')+';return{hm,planModel,planDay,readPlan,findTowns,readCoords,plan,routeKey,hav,DAY,BY}')(JSON.parse(src('lib/places.json')));
const S=(name,lat,lon,nights,by)=>({name,lat,lon,nights,by}),pl={start:'2027-03-05',stops:[S('Delhi',28.61,77.21,0,'Car'),S('Jaipur',26.91,75.79,2,'Car'),S('Udaipur',24.58,73.71,1,'Train'),S('Agonda',15.04,73.99,3,'Flight'),S('Delhi',28.61,77.21,0,'Flight')]};
const road=new Map([[Z.routeKey(pl.stops[0],pl.stops[1],'Car'),{pts:[{lat:28.4,lon:77},{lat:27.5,lon:76.2}],km:285,h:3.6}]]),pm=Z.planModel(pl,road);
assert.equal(pm.legs.length,4);assert.equal(pm.legs[0].km,285);assert(!pm.legs[0].est&&pm.legs[1].est);assert.deepEqual(pm.legs.map(l=>Z.planDay(pm,l.t0)),[1,3,4,7]);
for(const l of pm.legs){assert(l.p.every((p,i)=>!i||p.t>=l.p[i-1].t)&&l.t0>=l.from.t1&&l.to.t0>=l.t1);assert(Z.hav(l.p[0],l.from)<.1&&Z.hav(l.p.at(-1),l.to)<.1)}
for(const len of[10,30,600]){const v=Z.plan(pm,{ranges:[{a:pm.t0,b:pm.t1+1}],pin:new Set(pm.legs.map(l=>l.t0)),len,hold:.5,LW:720,LH:1280,cam:'north',motion:1,zoom:0,tilt:35,intro:true,outro:true,hide:false,zfx:true});assert.equal(v.legs.length,4,'every planned stop is shown');assert(Math.abs(v.dur-len)<.8,len+' plan lasts '+v.dur);assert(v.F.every(f=>f.c.every(isFinite)));assert(v.marks.some(m=>m.name==='Agonda'))}
assert.deepEqual([3.98,4.02,.01,1,2.5].map(Z.hm),['4 h','4 h','5 min','1 h','2 h 30 min']);
for(const n of[0,1])assert.equal(Z.planModel({start:'2027-03-05',stops:pl.stops.slice(0,n)},road).legs.length,0);
assert.equal(Z.findTowns('mumb')[0].name,'Mumbai');assert.equal(Z.findTowns('goa').length>0,true);assert.deepEqual(Z.readCoords('15.04, 73.99'),{lat:15.04,lon:73.99});assert.equal(Z.readCoords('95, 10'),null);
assert.equal(Z.readPlan({semanticSegments:[]}),null);assert.deepEqual(Z.readPlan(JSON.parse(JSON.stringify({type:'trip-plan',...pl}))).stops,pl.stops.map(s=>({...s,note:''})));assert.equal(Z.readPlan({type:'trip-plan',stops:[{lat:'x',lon:1},{lat:1,lon:2,by:'Rocket',nights:-4}]}).stops[0].by,'Car');
// notes and CSV
const C=new Function('PLACES',src('data.js')+src('plan.js')+';return{planModel,plan,planCSV,readPlanCSV,anyDate,iso}')(JSON.parse(src('lib/places.json')));
const np={start:'2027-03-05',title:'',stops:[S('Delhi',28.61,77.21,0,'Car'),S('Jaipur, old city',26.91,75.79,2,'Car'),S('Agonda',15.04,73.99,3,'Flight')].map((s,i)=>({...s,note:['','Hotel "Pink", check in 2 pm\nAmber Fort','=1+1'][i]}))},nm=C.planModel(np,new Map()),csv=C.planCSV(np,nm);
assert(csv.includes("'=1+1"),'text must not run as a formula');const back=C.readPlanCSV(csv);assert.deepEqual(back.stops,np.stops);assert.equal(back.start,np.start);assert.deepEqual(back.missing,[]);
const ex=C.readPlanCSV('Place;Arrive;Leave;Travel by;Notes\r\nMumbai;13/04/2027;13/04/2027;;\r\nPune;13/04/2027;15/04/2027;bus;Fort\r\nNowhereville;;;;\r\n');
assert.equal(ex.start,'2027-04-13');assert.deepEqual(ex.stops.map(s=>[s.name,s.nights,s.by,s.note]),[['Mumbai',0,'Car',''],['Pune',2,'Bus','Fort']]);assert.deepEqual(ex.missing,['Nowhereville']);
assert.equal(C.readPlanCSV('Time,Latitude,Longitude\n2024-01-01T10:00:00,28.6,77.2\n'),null,'recorded points are not a plan');assert.equal(C.iso(C.anyDate('4/25/2027')),'2027-04-25');assert.equal(C.anyDate('31/02/2027'),null);
const nv=(len,notes)=>C.plan(nm,{ranges:[{a:nm.t0,b:nm.t1+1}],pin:new Set(nm.legs.map(l=>l.t0)),len,hold:.5,notes,LW:720,LH:1280,cam:'north',motion:1,zoom:0,tilt:35,intro:true,outro:true,hide:false,zfx:true}),jh=v=>v.SC.find(s=>s.k==='hold'&&!s.first);
for(const len of[10,30,120])assert(Math.abs(nv(len,true).dur-len)<.8,'notes keep the length '+len);assert(jh(nv(60,true)).d>=2.2&&jh(nv(60,true)).note.includes('Amber'));assert(jh(nv(60,false)).d<.6&&!jh(nv(60,false)).note);
console.log('all passed');
