/* ---------- calibration plate ----------
   A flat, opaque plate with holes at exact spacing, printed once and laid on the light panel in every photo.
   On the panel the holes show as bright dots in a dark shape. Their centres are found in the photo and fitted
   with a homography, which sets the scale and straightens the photo. Glow spreads every hole evenly, so it
   moves each hole's edge but not its centre. The hole at grid position 0,0 is bigger, to find the grid's corner. */
const PLATE={w:140,h:100,t:2,r:4,cols:7,rows:5,pitch:20,edge:10,hole:5,mark:9,ver:1};
const PLATE_NAME=`calibration-plate-${PLATE.w}x${PLATE.h}mm-v${PLATE.ver}`;
function plateHoles(){const P=PLATE,o=[];for(let j=0;j<P.rows;j++)for(let i=0;i<P.cols;i++)o.push({i,j,x:P.edge+i*P.pitch,y:P.edge+j*P.pitch,d:i||j?P.hole:P.mark});return o}
/* the plate as a watertight triangle mesh in mm, z up; looking down on it the big hole is top left */
function plateTris(){
 const P=PLATE,seg=10,n=72,outer=[],tris=[];
 for(const[cx,cy,a0]of[[P.w-P.r,P.r,-90],[P.w-P.r,P.h-P.r,0],[P.r,P.h-P.r,90],[P.r,P.r,180]])for(let k=0;k<=seg;k++){const a=(a0+90*k/seg)*Math.PI/180;outer.push([cx+P.r*Math.cos(a),cy+P.r*Math.sin(a)])}
 const holes=plateHoles().map(h=>{const r=[];for(let k=0;k<n;k++){const a=-2*Math.PI*k/n;r.push([h.x+h.d/2*Math.cos(a),P.h-h.y+h.d/2*Math.sin(a)])}return r});
 const tri=(a,b,c,nv)=>{const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];const d=(uy*vz-uz*vy)*nv[0]+(uz*vx-ux*vz)*nv[1]+(ux*vy-uy*vx)*nv[2];if(d<0)tris.push(a,c,b);else tris.push(a,b,c)};
 const flat=[],hi=[];for(const p of outer)flat.push(p[0],p[1]);for(const r of holes){hi.push(flat.length/2);for(const p of r)flat.push(p[0],p[1])}
 const idx=earcut(flat,hi);
 for(let i=0;i<idx.length;i+=3){const P3=(k,z)=>[flat[idx[k]*2],flat[idx[k]*2+1],z];tri(P3(i,P.t),P3(i+1,P.t),P3(i+2,P.t),[0,0,1]);tri(P3(i,0),P3(i+1,0),P3(i+2,0),[0,0,-1])}
 const walls=(r,out)=>{const cx=r.reduce((s,p)=>s+p[0],0)/r.length,cy=r.reduce((s,p)=>s+p[1],0)/r.length;
  for(let k=0;k<r.length;k++){const a=r[k],b=r[(k+1)%r.length],mx=(a[0]+b[0])/2-cx,my=(a[1]+b[1])/2-cy;let nx=b[1]-a[1],ny=a[0]-b[0];if((nx*mx+ny*my>0)!==out){nx=-nx;ny=-ny}
   const nv=[nx,ny,0];tri([a[0],a[1],0],[b[0],b[1],0],[b[0],b[1],P.t],nv);tri([a[0],a[1],0],[b[0],b[1],P.t],[a[0],a[1],P.t],nv)}};
 walls(outer,true);for(const r of holes)walls(r,false);
 return tris;
}

/* ---------- finding the plate in a photo ---------- */
function m3mul(A,B){const o=new Array(9);for(let r=0;r<3;r++)for(let c=0;c<3;c++)o[r*3+c]=A[r*3]*B[c]+A[r*3+1]*B[3+c]+A[r*3+2]*B[6+c];return o}
function m3inv(m){const[a,b,c,d,e,f,g,h,i]=m,A=e*i-f*h,B=-(d*i-f*g),Cc=d*h-e*g,det=a*A+b*B+c*Cc;
 return[A/det,-(b*i-c*h)/det,(b*f-c*e)/det,B/det,(a*i-c*g)/det,-(a*f-c*d)/det,Cc/det,-(a*h-b*g)/det,(a*e-b*d)/det]}
const hApply=(H,x,y)=>{const w=H[6]*x+H[7]*y+H[8];return[(H[0]*x+H[1]*y+H[2])/w,(H[3]*x+H[4]*y+H[5])/w]};
/* least-squares homography mapping src points onto dst points (4 or more), with both sets normalised first */
function fitHomography(src,dst){
 const norm=pts=>{const n=pts.length,cx=pts.reduce((s,p)=>s+p[0],0)/n,cy=pts.reduce((s,p)=>s+p[1],0)/n;const d=pts.reduce((s,p)=>s+Math.hypot(p[0]-cx,p[1]-cy),0)/n||1,k=Math.SQRT2/d;return[k,0,-k*cx,0,k,-k*cy,0,0,1]};
 const Ts=norm(src),Td=norm(dst),M=Array.from({length:8},()=>new Array(8).fill(0)),v=new Array(8).fill(0);
 for(let n=0;n<src.length;n++){const[x,y]=hApply(Ts,src[n][0],src[n][1]),[u,w]=hApply(Td,dst[n][0],dst[n][1]);
  for(const[row,b]of[[[x,y,1,0,0,0,-u*x,-u*y],u],[[0,0,0,x,y,1,-w*x,-w*y],w]])for(let i=0;i<8;i++){v[i]+=row[i]*b;for(let j=0;j<8;j++)M[i][j]+=row[i]*row[j]}}
 const h=solve(M,v);if(h.some(q=>!isFinite(q)))return null;
 const Hn=[...h,1],H=m3mul(m3inv(Td),m3mul(Hn,Ts));return H.map(q=>q/H[8]);
}
/* bright blobs closed in by dark: candidate holes, with their pixel centroids */
function brightBlobs(g,w,h,t,maxA){
 const lab=new Int32Array(w*h),q=new Int32Array(w*h),out=[];let id=0;
 for(let s=0;s<w*h;s++){if(g[s]<=t||lab[s])continue;id++;let qh=0,qt=0,sx=0,sy=0,x0=w,x1=0,y0=h,y1=0,edge=false;q[qt++]=s;lab[s]=id;
  while(qh<qt){const p=q[qh++],x=p%w,y=(p/w)|0;sx+=x;sy+=y;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;if(x===0||y===0||x===w-1||y===h-1)edge=true;
   if(x>0&&!lab[p-1]&&g[p-1]>t){lab[p-1]=id;q[qt++]=p-1}if(x<w-1&&!lab[p+1]&&g[p+1]>t){lab[p+1]=id;q[qt++]=p+1}if(y>0&&!lab[p-w]&&g[p-w]>t){lab[p-w]=id;q[qt++]=p-w}if(y<h-1&&!lab[p+w]&&g[p+w]>t){lab[p+w]=id;q[qt++]=p+w}}
  if(edge||qt>maxA||qt<6)continue;const bw=x1-x0+1,bh=y1-y0+1,fill=qt/(bw*bh),asp=Math.max(bw,bh)/Math.min(bw,bh);
  if(fill<0.5||fill>0.98||asp>3)continue;
  out.push({x:sx/qt+0.5,y:sy/qt+0.5,area:qt,x0,x1,y0,y1})}
 return out;
}
/* finds the plate's grid among the blobs: returns the matched holes, each with its grid position */
function matchPlate(bl){
 const P=PLATE,ratio=(P.mark/P.hole)**2,N=P.cols*P.rows;if(bl.length<N*0.8)return null;
 const near=(p,tol,set)=>{let bi=-1,bd=tol;for(let k=0;k<set.length;k++){const d=Math.hypot(set[k].x-p[0],set[k].y-p[1]);if(d<bd){bd=d;bi=k}}return bi};
 let best=null;
 for(const M of bl){
  const sm=bl.filter(b=>b!==M&&M.area/b.area>ratio*0.45&&M.area/b.area<ratio*2.5);if(sm.length<N*0.8-1)continue;
  const nb=sm.map(b=>({b,d:Math.hypot(b.x-M.x,b.y-M.y)})).sort((a,b)=>a.d-b.d).slice(0,6);
  for(const A of nb)for(const Bn of nb){if(A===Bn)continue;const ux=A.b.x-M.x,uy=A.b.y-M.y,vx=Bn.b.x-M.x,vy=Bn.b.y-M.y,cr=ux*vy-uy*vx;
   if(Math.abs(cr)<0.5*A.d*Bn.d||A.d/Bn.d>1.8||Bn.d/A.d>1.8)continue;
   // grid model: i along u (the long side), j along v; refined into a homography as holes are matched
   let H=[ux,vx,M.x,uy,vy,M.y,0,0,1],got=null;const tol=0.3*Math.min(A.d,Bn.d),pool=[M,...sm];
   for(let pass=0;pass<5;pass++){
    const taken=new Map();// each hole matches one grid point: the closest
    for(let j=0;j<P.rows;j++)for(let i=0;i<P.cols;i++){const p=hApply(H,i,j),k=near(p,tol,pool);if(k<0)continue;const b=pool[k];if((b===M)!==(i===0&&j===0))continue;const d=Math.hypot(b.x-p[0],b.y-p[1]),o=taken.get(b);if(!o||d<o.d)taken.set(b,{i,j,b,d})}
    const m=[...taken.values()];
    if(got&&m.length<=got.length)break;got=m;if(m.length<6)break;
    const Hn=fitHomography(m.map(o=>[o.i,o.j]),m.map(o=>[o.b.x,o.b.y]));if(!Hn)break;H=Hn}
   if(got&&got.length>=Math.ceil(N*0.8)&&got.some(o=>o.b===M)&&(!best||got.length>best.m.length))best={m:got,flip:cr<0}}
 }
 return best;
}
/* sub-pixel centre of a hole: brightness-weighted centroid over an oval window a little bigger than the hole,
   kept small so it doesn't reach the plate's own edge */
function holeCentre(g,w,h,b){
 const rx=(b.x1-b.x0+1)/2*1.4+1,ry=(b.y1-b.y0+1)/2*1.4+1,cx=b.x,cy=b.y,x0=Math.max(0,Math.floor(cx-rx)),x1=Math.min(w-1,Math.ceil(cx+rx)),y0=Math.max(0,Math.floor(cy-ry)),y1=Math.min(h-1,Math.ceil(cy+ry));
 const e=(x,y)=>((x+.5-cx)/rx)**2+((y+.5-cy)/ry)**2,ring=[];
 for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const d=e(x,y);if(d<=1&&d>0.8)ring.push(g[y*w+x])}
 ring.sort((a,b)=>a-b);const lo=ring.length?ring[ring.length>>1]:0;
 let s=0,sx=0,sy=0;for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){if(e(x,y)>1)continue;const v=g[y*w+x]-lo;if(v>0){s+=v;sx+=v*(x+.5);sy+=v*(y+.5)}}
 return s>0?[sx/s,sy/s]:[b.x,b.y];
}
/* finds the plate in a grey image: {H (plate mm -> image px), n holes, err (rms mm), holes (px), obj (their plate mm)} or null.
   maxErr: the largest fit error (mm) to accept; lens calibration loosens it, since an uncorrected lens bends the grid. */
function findPlate(g,w,h,maxErr=1){
 const{lo,hi}=plateLevels(g);let best=null;
 for(const f of[0.5,0.35,0.65]){const t=lo+(hi-lo)*f;const bl=brightBlobs(g,w,h,t,w*h*0.002);const r=matchPlate(bl);if(r&&(!best||r.m.length>best.m.length))best=r;if(best&&best.m.length===PLATE.cols*PLATE.rows)break}
 return best?plateFit(g,w,h,best,maxErr):null;
}
/* every plate in a grey image (several identical plates in one photo), biggest first */
function findPlates(g,w,h,maxErr=5,most=9){
 const{lo,hi}=plateLevels(g);let best=[];
 for(const f of[0.5,0.35,0.65]){const t=lo+(hi-lo)*f;let bl=brightBlobs(g,w,h,t,w*h*0.002);const out=[];
  for(let k=0;k<most;k++){const r=matchPlate(bl);if(!r)break;const used=new Set(r.m.map(o=>o.b)),fit=plateFit(g,w,h,r,maxErr);
   // drop the matched holes, and any blob inside this plate's outline, before looking for the next plate
   let quad=null;if(fit){const m=4;quad=[[-m,-m],[PLATE.w+m,-m],[PLATE.w+m,PLATE.h+m],[-m,PLATE.h+m]].map(p=>hApply(fit.H,p[0],p[1]));out.push(fit)}
   bl=bl.filter(b=>!used.has(b)&&!(quad&&inPoly(b.x,b.y,quad)))}
  if(out.reduce((s,o)=>s+o.n,0)>best.reduce((s,o)=>s+o.n,0))best=out}
 return best;
}
function plateLevels(g){
 const hist=new Uint32Array(256);for(let i=0;i<g.length;i++)hist[g[i]]++;const t0=otsu(hist,g.length);
 let ls=0,ln=0,hs=0,hn=0;for(let i=0;i<256;i++){if(i<=t0){ls+=i*hist[i];ln+=hist[i]}else{hs+=i*hist[i];hn+=hist[i]}}
 return{lo:ln?ls/ln:0,hi:hn?hs/hn:255};
}
/* the homography of a matched plate, from its holes' sub-pixel centres; null if they don't fit to within maxErr mm */
function plateFit(g,w,h,best,maxErr){
 const P=PLATE,mm=o=>[P.edge+o.i*P.pitch,P.edge+(best.flip?P.rows-1-o.j:o.j)*P.pitch];
 // a plate lying upside down has its grid mirrored; numbering its rows the other way keeps the photo unmirrored
 const src=best.m.map(mm),dst=best.m.map(o=>holeCentre(g,w,h,o.b));
 const H=fitHomography(src,dst);if(!H)return null;const Hi=m3inv(H);
 let e=0;for(let k=0;k<src.length;k++){const p=hApply(Hi,dst[k][0],dst[k][1]);e+=(p[0]-src[k][0])**2+(p[1]-src[k][1])**2}
 const err=Math.sqrt(e/src.length);if(err>maxErr)return null;
 return{H,n:src.length,err,holes:dst,obj:src};
}
/* grey copy of an RGBA image */
function greyOf(d,w,h){const g=new Uint8Array(w*h);for(let i=0;i<w*h;i++)g[i]=(d[i*4]*0.3+d[i*4+1]*0.59+d[i*4+2]*0.11)|0;return g}
$('#plstl').onclick=()=>saveFile(PLATE_NAME+'.stl',stlBinary(plateTris()),'model/stl');
