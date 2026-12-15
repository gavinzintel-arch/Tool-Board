function zoneMap(levels,res,w,h,ox,oy,tile,cov){ // cov, if given, gets the antialiased alpha of the board (cov[0]) and of each level (cov[k]) for subpixel edges
 const z=new Uint8Array(w*h).fill(OUT),oc=document.createElement('canvas');oc.width=w;oc.height=h;const x=oc.getContext('2d',{willReadFrequently:true});
 x.setTransform(res,0,0,res,-ox*res,-oy*res);tile.draw(x);let px=x.getImageData(0,0,w,h).data;const m=new Uint8Array(w*h);const keep=a=>{if(!cov)return;const c=new Uint8Array(w*h);for(let k=0;k<w*h;k++)c[k]=a[k*4+3];cov.push(c)};keep(px);for(let k=0;k<w*h;k++)if(px[k*4+3]>127){m[k]=1;z[k]=0}
 levels.forEach((d,i)=>{x.setTransform(1,0,0,1,0,0);x.clearRect(0,0,w,h);x.setTransform(res,0,0,res,-ox*res,-oy*res);
  for(const it of B.items)if(clampD(it)>=d)drawPocket(x,it);px=x.getImageData(0,0,w,h).data;keep(px);for(let k=0;k<w*h;k++)if(m[k]&&px[k*4+3]>127)z[k]=i+1});
 return z;
}
/* planar map of zone boundaries: chains between junctions, shared by faces and walls so the mesh is watertight */
function zoneChains(z,w,h,cov){ // cov: from zoneMap; without it the chains follow pixel edges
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
 return chains.map(c=>{const es=c.es.map(j=>F[j]),own=es[0][2],oth=es[0][3];
  // where the boundary really crosses each pixel edge: the board's own edge (own is outside) comes from the board's
  // coverage, seen from the board side; any other edge from the coverage of the deeper level
  const off=!cov?null:own===OUT?(()=>{const o=coverageOff(cov[0],w,h);return(a,b)=>-o(b,a)})():coverageOff(cov[own],w,h);
  const mids=crackPoints(es.map(e=>vx(e[0])).concat([vx(es[es.length-1][1])]),off).slice(0,es.length);
  if(c.closed&&es[es.length-1][1]===es[0][0]){const n=mids.length;const sm=smoothPath(mids,1,true);
   return{pts:n<8?sm:rdpRing(sm,0.25),closed:true,own,oth,v0:-1,v1:-1}}
  const raw=[vx(es[0][0])].concat(mids,[vx(es[es.length-1][1])]),sm=smoothPath(raw,1,false);
  return{pts:rdp(sm,0.25),closed:false,own,oth,v0:es[0][0],v1:es[es.length-1][1],d0:dirOf(es[0]),d1:dirOf(es[es.length-1])}});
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
function buildModel(tile){
 const T=B.t,levels=[...new Set(B.items.map(clampD))].sort((a,b)=>a-b);
 if(!tile)tile={x0:0,y0:0,x1:B.w,y1:B.h,draw:x=>{x.fillStyle='#000';x.fillRect(0,0,B.w,B.h)}};
 const ox=tile.x0-2,oy=tile.y0-2,ew=tile.x1-tile.x0+4,eh=tile.y1-tile.y0+4;
 const res=Math.min(6,2600/Math.max(ew,eh)),w=Math.ceil(ew*res),h=Math.ceil(eh*res);
 const cov=[],z=zoneMap(levels,res,w,h,ox,oy,tile,cov),chains=zoneChains(z,w,h,cov);
 const mm=p=>[p[0]/res+ox,p[1]/res+oy];
 chains.forEach(c=>c.pts=c.pts.map(mm));
 const depth=k=>k?levels[k-1]:0;
 const allZ=[T,0,...levels.map(d=>T-d)].filter((v,i,a)=>a.indexOf(v)===i).sort((x,y)=>y-x);const tris=[];const Y=y=>B.h-y;
 const tri=(a,b,c,n)=>{const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;if(nx*n[0]+ny*n[1]+nz*n[2]<0)tris.push(a,c,b);else tris.push(a,b,c)};
 const face=(polys,zv,up)=>{for(const p of polys){const flat=[],holes=[];for(const q of p.outer)flat.push(q[0],Y(q[1]));for(const hl of p.holes){holes.push(flat.length/2);for(const q of hl)flat.push(q[0],Y(q[1]))}
  const idx=earcut(flat,holes);for(let i=0;i<idx.length;i+=3){const P=k=>[flat[idx[k]*2],flat[idx[k]*2+1],zv];tri(P(i),P(i+1),P(i+2),[0,0,up])}}};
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
