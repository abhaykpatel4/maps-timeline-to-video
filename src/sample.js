// ---------- an invented trip for people without a file ----------
function sampleTrip(){
  const C={del:[28.613,77.209],jai:[26.912,75.787],uda:[24.585,73.712],bom:[19.076,72.877],goa:[15.496,73.828],gur:[28.459,77.03]},seg=[],T0=Date.UTC(2026,0,5,3);
  const Z=h=>new Date(T0+h*HR).toISOString().replace('Z','+00:00'),pt=p=>`${p[0].toFixed(6)}°, ${p[1].toFixed(6)}°`;let h=0,s=5;const rnd=()=>(s=s*16807%2147483647)/2147483647-.5;
  const stay=(c,n)=>{const o=[];for(let k=0;k<=n;k+=.5)o.push({point:pt([C[c][0]+rnd()*.004,C[c][1]+rnd()*.004]),time:Z(h+k)});seg.push({startTime:Z(h),endTime:Z(h+n),timelinePath:o});h+=n};
  const go=(a,b,n,type,bend)=>{const A=C[a],B=C[b],o=[],N=type==='FLYING'?24:70,w=rnd()*6;for(let i=0;i<=N;i++){const u=i/N,e=Math.sin(u*Math.PI),q=bend*e+(type==='FLYING'?0:e*(Math.sin(u*13+w)*.05+Math.sin(u*31)*.02));o.push({point:pt([A[0]+(B[0]-A[0])*u-(B[1]-A[1])*q,A[1]+(B[1]-A[1])*u+(B[0]-A[0])*q]),time:Z(h+n*u)})}
    seg.push({startTime:Z(h),endTime:Z(h+n),timelinePath:o});seg.push({startTime:Z(h),endTime:Z(h+n),activity:{start:{latLng:pt(A)},end:{latLng:pt(B)},distanceMeters:hav({lat:A[0],lon:A[1]},{lat:B[0],lon:B[1]})*1050,topCandidate:{type}}});h+=n};
  stay('del',60);go('del','gur',1,'IN_PASSENGER_VEHICLE',.1);stay('gur',8);go('gur','del',1,'IN_PASSENGER_VEHICLE',.1);stay('del',38);
  go('del','jai',5,'IN_PASSENGER_VEHICLE',.08);stay('jai',40);go('jai','uda',7,'IN_TRAIN',-.1);stay('uda',44);go('uda','bom',14,'IN_BUS',.1);stay('bom',36);go('bom','goa',10,'MOTORCYCLING',.05);stay('goa',60);go('goa','del',3,'FLYING',.06);stay('del',70);
  return JSON.stringify({semanticSegments:seg})}
