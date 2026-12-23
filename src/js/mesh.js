function zoneMap(levels,res,w,h,ox,oy,tile,cov){ // cov, if given, gets the antialiased alpha of the board (cov[0]) and of each level (cov[k]) for subpixel edges
 const z=new Uint8Array(w*h).fill(OUT),oc=document.createElement('canvas');oc.width=w;oc.height=h;const x=oc.getContext('2d',{willReadFrequently:true});
 x.setTransform(res,0,0,res,-ox*res,-oy*res);tile.draw(x);let px=x.getImageData(0,0,w,h).data;const m=new Uint8Array(w*h);const keep=a=>{if(!cov)return;const c=new Uint8Array(w*h);for(let k=0;k<w*h;k++)c[k]=a[k*4+3];cov.push(c)};keep(px);for(let k=0;k<w*h;k++)if(px[k*4+3]>127){m[k]=1;z[k]=0}
 levels.forEach((d,i)=>{x.setTransform(1,0,0,1,0,0);x.clearRect(0,0,w,h);x.setTransform(res,0,0,res,-ox*res,-oy*res);
  for(const it of B.items)if(clampD(it)>=d)drawPocket(x,it);px=x.getImageData(0,0,w,h).data;keep(px);for(let k=0;k<w*h;k++)if(m[k]&&px[k*4+3]>127)z[k]=i+1});
 return z;
}
/* where two high pixels meet only at a corner, between two lower ones, their walls would share one vertical edge (not a solid):
   lower one of them to join the low side. Only ever lowers, so it ends */
function joinCorners(z,w,h,depth){const D=k=>k===OUT?Infinity:depth(k),st=[];
 const fix=v=>{const a=z[v],b=z[v+1],c=z[v+w],d=z[v+w+1];if(a===b||b===d||d===c||c===a)return;const A=D(a),E=D(b),C=D(c),F=D(d);let q=-1;
  if(Math.max(A,F)<Math.min(E,C)){q=A>=F?v:v+w+1;z[q]=E<=C?b:c}else if(Math.max(E,C)<Math.min(A,F)){q=E>=C?v+1:v+w;z[q]=A<=F?a:d}
  if(q>=0)for(const n of[q-w-1,q-w,q-1,q])if(n>=0&&n%w<w-1&&n<w*(h-1))st.push(n)};
 for(let y=0;y<h-1;y++)for(let x=0;x<w-1;x++){const v=y*w+x;if(z[v]!==z[v+1]&&z[v]!==z[v+w]){fix(v);while(st.length)fix(st.pop())}}
 return z}
/* planar map of zone boundaries: chains between junctions, shared by faces and walls so the mesh is watertight */
function zoneChains(z,w,h,cov,map=p=>p,px=1){ // cov: from zoneMap; without it the chains follow pixel edges. map: pixels to final coordinates, px: size of a pixel there
 const W=w+1,N=W*(h+1),deg=new Uint8Array(N),E=[];// edge: a,b vertices, own zone (pixel on the clockwise side), other zone
 const zz=(x,y)=>x<0||y<0||x>=w||y>=h?OUT:z[y*w+x];
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const o=z[y*w+x],v=y*W+x;
  let n=zz(x,y-1);if(n!==o)E.push([v,v+1,o,n]);n=zz(x+1,y);if(n!==o)E.push([v+1,v+1+W,o,n]);n=zz(x,y+1);if(n!==o)E.push([v+1+W,v+W,o,n]);n=zz(x-1,y);if(n!==o)E.push([v+W,v,o,n])}
 // each physical crack appears twice (once per side); keep one per side pair: the one whose own zone is higher
 const F=E.filter(e=>e[2]>e[3]);
 const out=new Map();for(let i=0;i<F.length;i++){const e=F[i];deg[e[0]]++;deg[e[1]]++;(out.get(e[0])||out.set(e[0],[]).get(e[0])).push(i)}
 const used=new Uint8Array(F.length),chains=[];
 const vx=v=>[v%W,(v/W)|0],dirOf=e=>{const a=vx(e[0]),b=vx(e[1]);return[b[0]-a[0],b[1]-a[1]]};
 const nextEdge=(v,e)=>{const c=(out.get(v)||[]).filter(j=>F[j][2]===e[2]&&F[j][3]===e[3]);if(c.length<=1)return c[0];const d=dirOf(e);return c.find(j=>{const d1=dirOf(F[j]);return d[0]*d1[1]-d[1]*d1[0]>0})??c[0]};
 const walk=(start)=>{const es=[start];used[start]=1;let e=F[start];for(let g=0;g<F.length;g++){const v=e[1];if(deg[v]!==2)break;const j=nextEdge(v,e);if(j==null||used[j])break;used[j]=1;es.push(j);e=F[j]}return es};
 for(let i=0;i<F.length;i++){if(used[i]||deg[F[i][0]]===2)continue;chains.push({es:walk(i),closed:false})}
 for(let i=0;i<F.length;i++){if(used[i])continue;chains.push({es:walk(i),closed:true})}
 const paths=chains.map(c=>{const es=c.es.map(j=>F[j]),own=es[0][2],oth=es[0][3];
  // where the boundary really crosses each pixel edge: the board's own edge (own is outside) comes from the board's
  // coverage, seen from the board side; any other edge from the coverage of the deeper level
  const off=!cov?null:own===OUT?(()=>{const o=coverageOff(cov[0],w,h);return(a,b)=>-o(b,a)})():coverageOff(cov[own],w,h);
  const vs=es.map(e=>vx(e[0])).concat([vx(es[es.length-1][1])]),mid=o=>crackPoints(vs,o).slice(0,es.length),near=off&&((a,b)=>0.9*off(a,b));
  if(c.closed&&es[es.length-1][1]===es[0][0])return{raw:mid(near),sm:smoothPath(mid(off),1,true),closed:true,own,oth,v0:-1,v1:-1};
  const ends=m=>[vs[0]].concat(m,[vs[es.length]]);// smoothing a chain of a few points can shift its ends, which other chains share
  return{raw:ends(mid(near)),sm:ends(smoothPath(ends(mid(off)),1,false).slice(1,-1)),closed:false,own,oth,v0:es[0][0],v1:es[es.length-1][1],d0:dirOf(es[0]),d1:dirOf(es[es.length-1])}});
 untangle(paths,map,px);return paths.map(({raw,sm,lock,...c})=>c);
}
/* simplifies each chain's smoothed line. Boundaries a pixel or so apart can end up crossing, which breaks the solid, so
   around a crossing the line goes back to the unsmoothed points, which can't cross: each stays between its own two pixels */
function untangle(cs,map,px){
 const simplify=c=>{const n=c.sm.length;if(!c.lock){c.pts=(c.closed?(n<8?c.sm:rdpRing(c.sm,0.25)):c.v0===c.v1?rdpRing(c.sm.slice(0,-1),0.25).concat([c.sm[n-1]]):rdp(c.sm,0.25)).map(map);return}
  const P=c.sm.map((p,i)=>c.lock[i]?c.raw[i]:p),s=c.closed?c.lock.indexOf(1):0,Q=c.closed?P.slice(s).concat(P.slice(0,s+1)):P;let out=[Q[0]],a=0;
  for(let i=1;i<Q.length;i++)if(i===Q.length-1||c.lock[(i+s)%n]){out=out.concat(rdp(Q.slice(a,i+1),0.25).slice(1));a=i}
  if(c.closed)out.pop();c.pts=out.map(map)};
 cs.forEach(simplify);
 for(let round=0;round<12;round++){const hits=crossings(cs);if(!hits.length)return;const rad=round<11?3*2**round*px:1e9,dirty=new Set();
  for(const[P,...ks]of hits)for(const k of ks){const c=cs[k];c.lock=c.lock||new Uint8Array(c.sm.length);c.sm.forEach((p,i)=>{const q=map(p);if(Math.hypot(q[0]-P[0],q[1]-P[1])<rad)c.lock[i]=1});if(c.lock.includes(1))dirty.add(c)}
  dirty.forEach(simplify)}
}
function crossings(cs){ // [point, chain, chain] wherever two boundary segments cross or touch, other than end to end
 const S=[],G=new Map(),hits=[],seen=new Set(),cell=8;
 cs.forEach((c,k)=>{const p=c.pts,n=c.closed?p.length:p.length-1;for(let i=0;i<n;i++)S.push([p[i],p[(i+1)%p.length],k])});
 const o=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]),eq=(a,b)=>a[0]===b[0]&&a[1]===b[1];
 const on=(a,b,c)=>!eq(a,c)&&!eq(b,c)&&o(a,b,c)===0&&(c[0]-a[0])*(c[0]-b[0])+(c[1]-a[1])*(c[1]-b[1])<0;
 const bad=(a,b,c,d)=>{const s=o(a,b,c),t=o(a,b,d),u=o(c,d,a),v=o(c,d,b);
  return s*t<0&&u*v<0||on(a,b,c)||on(a,b,d)||on(c,d,a)||on(c,d,b)||eq(a,d)&&eq(b,c)||eq(a,c)&&eq(b,d)};
 S.forEach(([a,b],i)=>{ // the grid cells the segment passes through, row by row
  const y0=Math.floor(Math.min(a[1],b[1])/cell),y1=Math.floor(Math.max(a[1],b[1])/cell),dy=b[1]-a[1];
  for(let y=y0;y<=y1;y++){const t=v=>dy?Math.max(0,Math.min(1,(v-a[1])/dy)):0,xa=a[0]+(b[0]-a[0])*t(y*cell),xb=dy?a[0]+(b[0]-a[0])*t((y+1)*cell):b[0];
   for(let x=Math.floor((Math.min(xa,xb)-1e-6)/cell);x<=Math.floor((Math.max(xa,xb)+1e-6)/cell);x++){const g=y*65536+x,L=G.get(g);if(!L){G.set(g,[i]);continue}
    for(const j of L){const[c,d,k]=S[j];if(!bad(a,b,c,d))continue;const id=j*S.length+i;if(seen.has(id))continue;seen.add(id);
     const l=Math.hypot(b[0]-a[0],b[1]-a[1])<Math.hypot(d[0]-c[0],d[1]-c[1])?[a,b]:[c,d];hits.push([[(l[0][0]+l[1][0])/2,(l[0][1]+l[1][1])/2],S[i][2],k])}
    L.push(i)}}});
 return hits;
}
function zoneRings(chains,Z){ // rings with zone set Z on the clockwise (y-down positive-area) side
 const inZ=typeof Z==='function'?Z:(k=>k===Z);const rings=[],open=[];
 for(const c of chains){const ia=inZ(c.own),ib=inZ(c.oth);if(ia===ib)continue;const fwd=ia;
  if(c.closed){if(c.pts.length>=3)rings.push(fwd?c.pts:c.pts.slice().reverse());continue}
  open.push(fwd?{pts:c.pts,v0:c.v0,v1:c.v1,d0:c.d0,d1:c.d1}:{pts:c.pts.slice().reverse(),v0:c.v1,v1:c.v0,d0:[-c.d1[0],-c.d1[1]],d1:[-c.d0[0],-c.d0[1]]})}
 const by=new Map();open.forEach((c,i)=>(by.get(c.v0)||by.set(c.v0,[]).get(c.v0)).push(i));
 const used=new Uint8Array(open.length);
 const next=c=>{const cand=by.get(c.v1)||[];if(cand.length<=1)return cand[0];const d=c.d1;return cand.find(j=>{const e=open[j].d0;return d[0]*e[1]-d[1]*e[0]>0})??cand[0]};
 for(let i=0;i<open.length;i++){if(used[i])continue;let pts=[],c=open[i],j=i;for(let g=0;g<=open.length;g++){used[j]=1;pts=pts.concat(c.pts.slice(0,-1));j=next(c);if(j==null||j===i||used[j])break;c=open[j]}if(pts.length>=3)rings.push(pts)}
 return rings;
}
// mm to a 1/8192 mm grid, which an STL's 32-bit numbers hold exactly up to 2 m: points stay apart and straight lines stay exactly straight
const snapMm=v=>Math.round(v*8192)/8192;
function keepAll(f,idx){ // earcut leaves out points on a straight edge, but the walls meet the face there: split that edge at each one
 const key=i=>f[2*i]+','+f[2*i+1],have=new Set(idx.map(key));
 for(let p=0;p<f.length/2;p++){if(have.has(key(p)))continue;const x=f[2*p],y=f[2*p+1];
  for(let e=0;e<idx.length;e++){const t=e-e%3,n=t+(e+1)%3,a=idx[e],b=idx[n],ax=f[2*a]-x,ay=f[2*a+1]-y,bx=f[2*b]-x,by=f[2*b+1]-y;
   if(ax*bx+ay*by<0&&ax*by===ay*bx){const c=idx[t+(e+2)%3];idx[n]=p;idx.push(p,b,c);have.add(key(p));break}}}
 return idx}
function buildModel(tile){
 const T=B.t,levels=[...new Set(B.items.map(clampD))].sort((a,b)=>a-b);
 if(!tile)tile={x0:0,y0:0,x1:B.w,y1:B.h,draw:x=>{x.fillStyle='#000';x.fillRect(0,0,B.w,B.h)}};
 const ox=tile.x0-2,oy=tile.y0-2,ew=tile.x1-tile.x0+4,eh=tile.y1-tile.y0+4;
 const res=Math.min(6,2600/Math.max(ew,eh)),w=Math.ceil(ew*res),h=Math.ceil(eh*res);
 const cov=[],depth=k=>k?levels[k-1]:0,z=joinCorners(zoneMap(levels,res,w,h,ox,oy,tile,cov).map(k=>k!==OUT&&!depth(k)?0:k),w,h,depth),chains=zoneChains(z,w,h,cov,p=>[snapMm(p[0]/res+ox),snapMm(p[1]/res+oy)],1/res);
 const allZ=[T,0,...levels.map(d=>T-d)].filter((v,i,a)=>a.indexOf(v)===i).sort((x,y)=>y-x);const tris=[],H=snapMm(B.h),Y=y=>H-y;
 const tri=(a,b,c,n)=>{const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;if(nx*n[0]+ny*n[1]+nz*n[2]<0)tris.push(a,c,b);else tris.push(a,b,c)};
 const face=(polys,zv,up)=>{for(const p of polys){const flat=[],holes=[];for(const q of p.outer)flat.push(q[0],Y(q[1]));for(const hl of p.holes){holes.push(flat.length/2);for(const q of hl)flat.push(q[0],Y(q[1]))}
  const idx=keepAll(flat,earcut(flat,holes));for(let i=0;i<idx.length;i+=3){const P=k=>[flat[idx[k]*2],flat[idx[k]*2+1],zv];tri(P(i),P(i+1),P(i+2),[0,0,up])}}};
 const rings=Z=>groupPolys(zoneRings(chains,Z).map(p=>({pts:p,outer:area(p)>0})));
 for(let k=0;k<=levels.length;k++)face(rings(k),T-depth(k),1);
 face(rings(k=>k!==OUT),0,-1);
 for(const c of chains){const outA=c.own===OUT,outB=c.oth===OUT;let zt,zb,towardA;
  if(outA||outB){zt=T-depth(outA?c.oth:c.own);zb=0;towardA=outA}else{const da=depth(c.own),db=depth(c.oth);zt=T-Math.min(da,db);zb=T-Math.max(da,db);towardA=da>db}
  const p=c.pts,n=c.closed?p.length:p.length-1;const zs=allZ.filter(v=>v<=zt+1e-9&&v>=zb-1e-9);
  for(let k=0;k<n;k++){const a=p[k],b=p[(k+1)%p.length],dx=b[0]-a[0],dy=b[1]-a[1];let nx=-dy,ny=dx;if(!towardA){nx=-nx;ny=-ny}
   const nn=[nx,-ny,0];for(let q=0;q<zs.length-1;q++){const z1=zs[q],z0=zs[q+1];tri([a[0],Y(a[1]),z1],[b[0],Y(b[1]),z1],[b[0],Y(b[1]),z0],nn);tri([a[0],Y(a[1]),z1],[b[0],Y(b[1]),z0],[a[0],Y(a[1]),z0],nn)}}}
 return{tris,levels};
}
function buildTiles(){const plan=tilePlan(),out=[];for(let j=0;j<plan.ys.length-1;j++)for(let i=0;i<plan.xs.length-1;i++){const t=plan.n>1?tileShape(plan,i,j):null;out.push({name:t?t.name:'',i,j,m:buildModel(t)})}return{plan,tiles:out}}
