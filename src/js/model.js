/* ---------- solid model ---------- */
function regionRings(items,res,w,h){ // returns rings in mm (y-down) with isOuter flags
 const oc=document.createElement('canvas');oc.width=w;oc.height=h;const x=oc.getContext('2d',{willReadFrequently:true});
 x.setTransform(res,0,0,res,1,1);x.save();x.beginPath();x.rect(0.6,0.6,B.w-1.2,B.h-1.2);x.clip();for(const it of items)drawPocket(x,it);x.restore();
 const d=x.getImageData(0,0,w,h).data,m=new Uint8Array(w*h),cov=new Uint8Array(w*h);for(let i=0;i<w*h;i++){cov[i]=d[i*4+3];m[i]=cov[i]>127?1:0}
 const off=coverageOff(cov,w,h);
 return traceRings(m,w,h).map(r=>{const outer=area(r)>0;const s=smoothRing(r,off,0.5,0.3).map(([px,py])=>[(px-1)/res,(py-1)/res]);return{pts:s,outer}}).filter(r=>r.pts.length>=3&&Math.abs(area(r.pts))>0.05);
}
function groupPolys(rings){ // rings: {pts,outer}; returns [{outer, holes:[]}]
 const outers=rings.filter(r=>r.outer).map(r=>({outer:r.pts,a:Math.abs(area(r.pts)),holes:[]}));
 for(const h of rings.filter(r=>!r.outer)){const tests=[0,1,2,3,4].map(k=>h.pts[Math.floor(k*h.pts.length/5)]);let best=null;
  for(const o of outers){const votes=tests.filter(p=>inPoly(p[0],p[1],o.outer)).length;if(votes>=3&&(!best||o.a<best.a))best=o}
  if(best)best.holes.push(h.pts)}
 return outers;
}
const OUT=255;
const capD=d=>Math.max(0,Math.min(d,B.t-1)); // 1 mm of floor; a board too thin for that gets no pockets
const clampD=it=>it.kind==='label'?(it.mode==='raise'?-Math.max(0.2,it.amt):capD(Math.max(0.2,it.amt))):capD(Math.max(0.5,it.depth));
const itemD=clampD;
