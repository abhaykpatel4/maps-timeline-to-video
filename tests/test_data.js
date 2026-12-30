// node tests/test_data.js   Reads invented files only.
const fs=require('fs'),path=require('path'),assert=require('assert'),src=f=>fs.readFileSync(path.join(__dirname,'../src',f),'utf8');
const T=new Function('PLACES',src('data.js')+src('sample.js')+';return{parseText,analyse,plan,sampleTrip,hav,mergeRanges,cutRange,legTitle}')(JSON.parse(src('lib/places.json')));
const read=(n,t)=>{const o={pts:[],acts:[]};T.parseText(n,t,o);return o};
// file formats
const p={lat:28.6,lon:77.2},same=o=>{assert(o.pts.length);assert(Math.abs(o.pts[0].lat-p.lat)<1e-6&&Math.abs(o.pts[0].lon-p.lon)<1e-6)};
same(read('ios.json',JSON.stringify([{startTime:'2025-03-01T10:00:00.000+05:30',endTime:'2025-03-01T12:00:00.000+05:30',timelinePath:[{point:'geo:28.6,77.2',durationMinutesOffsetFromStartTime:'30'}]}])));
same(read('Records.json',JSON.stringify({locations:[{latitudeE7:286000000,longitudeE7:772000000,timestampMs:'1500000000000'}]})));
same(read('2021_MAY.json',JSON.stringify({timelineObjects:[{activitySegment:{startLocation:{latitudeE7:286000000,longitudeE7:772000000},endLocation:{latitudeE7:287000000,longitudeE7:773000000},duration:{startTimestamp:'2021-05-01T00:00:00Z',endTimestamp:'2021-05-01T01:00:00Z'},activityType:'IN_TRAIN',distance:9000}}]})));
same(read('a.csv','Time,Latitude,Longitude\n2024-01-01T10:00:00+05:30,28.6,77.2\n'));
assert.throws(()=>read('x.json','{"a":1}'));
// the sample trip, at many lengths and stop times
const o=read('sample.json',T.sampleTrip()),M=T.analyse(o.pts,o.acts);assert.equal(M.trips.length,1);
for(const len of[10,14,30,60,180,600])for(const hold of[0,.5,3,10])for(const cam of['follow','north','overview'])for(const hide of[true,false]){
  const v=T.plan(M,{ranges:[{a:M.t0,b:M.t1+1}],len,hold,LW:720,LH:1280,cam,zoom:0,tilt:55,intro:true,outro:true,hide,zfx:true}),id=JSON.stringify({len,hold,cam,hide});
  assert(Math.abs(v.dur-len)<.6,id+' lasts '+v.dur);assert(v.F.every(f=>f.c.every(isFinite)),id);
  let last=null,jump=0;for(const f of v.F){if(!f.p)continue;if(last)jump=Math.max(jump,last.si===f.si?0:T.hav({lon:last.p[0],lat:last.p[1]},{lon:f.p[0],lat:f.p[1]}));last=f}
  assert(jump<=5.1,id+' jumps '+jump.toFixed(1)+' km between journeys');
  if(hide){const h=M.homeAt(M.t0);for(const l of v.legs)if(l.P.length)for(const q of[l.p[0],l.p.at(-1)])assert(T.hav(h,q)>1.99,id+' shows home')}}
// choosing: ranges join and split, journeys can be taken out or kept in
assert.deepEqual(T.mergeRanges([{a:5,b:8},{a:1,b:3},{a:2,b:5}]),[{a:1,b:8}]);assert.deepEqual(T.cutRange([{a:0,b:10}],{a:3,b:5}),[{a:0,b:3},{a:5,b:10}]);assert.deepEqual(T.cutRange([{a:3,b:5}],{a:3,b:5}),[]);
const P=(x={})=>T.plan(M,{ranges:[{a:M.t0,b:M.t1+1}],len:60,hold:.5,LW:720,LH:1280,cam:'north',zoom:0,tilt:55,intro:true,outro:true,hide:true,zfx:true,...x}),leg=n=>M.legs.find(l=>T.legTitle(l)===n);
const base=P(),ju=leg('Jaipur to Udaipur'),out=P({off:new Set([ju.t0])}),link=out.SC.find(s=>s.cut);
assert.equal(out.legs.length,base.legs.length-1);assert(link&&link.dash&&!link.mode&&link.kmc===0,'a removed journey must not be drawn or counted');assert(Math.abs(base.km-out.km-ju.km)<ju.km*.05);
const short=M.legs.slice().sort((a,b)=>a.km-b.km).find(l=>base.legs.some(q=>q.t0===l.t0));
assert(!P({len:14}).legs.some(l=>l.t0===short.t0));assert(P({len:14,pin:new Set([short.t0])}).legs.some(l=>l.t0===short.t0),'a kept journey must stay');
assert.equal(P({off:new Set(M.legs.map(l=>l.t0))}),null);assert.equal(P({ranges:[]}),null);
const two=P({ranges:[{a:leg('Home to Jaipur').t0,b:leg('Home to Jaipur').t1},{a:leg('Mumbai to Panaji').t0,b:leg('Mumbai to Panaji').t1}]});assert.equal(two.legs.length,2);assert.equal(two.SC.filter(s=>s.cut).length,1);
console.log('all passed');
