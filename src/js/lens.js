/* ---------- lens calibration ----------
   A camera's lens bends straight lines, most near the edges of the frame. The plate's homography can't
   model that, so it is measured once per camera from a set of plate photos and then undone on every photo.
   Model (Brown-Conrady, as in OpenCV): pixel = f·d(x,y) + (cx,cy), where x,y is the ideal (pinhole) image
   point in units of the focal length and d adds radial (k1, k2) and tangential (p1, p2) distortion.
   Fitting follows Zhang: a homography per photo gives a first guess of f and of each plate pose, then
   Levenberg-Marquardt refines f, cx, cy, k1, k2, p1, p2 and all poses together, minimising the distance
   in pixels between where the model puts each hole and where it was found (the reprojection error). */

/* distorts an ideal point (focal-length units) */
function lensDistort(L,x,y){const r2=x*x+y*y,k=1+L.k1*r2+L.k2*r2*r2;return[x*k+2*L.p1*x*y+L.p2*(r2+2*x*x),y*k+L.p1*(r2+2*y*y)+2*L.p2*x*y]}
/* the ideal point for a distorted one (inverts lensDistort by fixed-point iteration) */
function lensUndistort(L,xd,yd){let x=xd,y=yd;for(let i=0;i<30;i++){const r2=x*x+y*y,k=1+L.k1*r2+L.k2*r2*r2,dx=2*L.p1*x*y+L.p2*(r2+2*x*x),dy=L.p1*(r2+2*y*y)+2*L.p2*x*y,nx=(xd-dx)/k,ny=(yd-dy)/k;if(Math.abs(nx-x)+Math.abs(ny-y)<1e-12){x=nx;y=ny;break}x=nx;y=ny}return[x,y]}
/* pixel in the photo for a pixel of the corrected (undistorted) photo; both use the same f, cx, cy */
function lensSrcPx(L,u,v){const[x,y]=lensDistort(L,(u-L.cx)/L.f,(v-L.cy)/L.f);return[x*L.f+L.cx,y*L.f+L.cy]}
/* corrected pixel for a pixel of the photo */
function lensDstPx(L,u,v){const[x,y]=lensUndistort(L,(u-L.cx)/L.f,(v-L.cy)/L.f);return[x*L.f+L.cx,y*L.f+L.cy]}

/* a camera profile adapted to a photo of size w × h: scaled if the photo is smaller, turned a quarter if the
   photo is portrait and the profile landscape (or the other way round). null if the shapes don't match. */
function lensFor(prof,w,h){
 if(!prof)return null;const a=w/h,A=prof.w/prof.h,tol=0.01;
 if(Math.abs(a/A-1)<tol){const s=w/prof.w;return{f:prof.f*s,cx:prof.cx*s,cy:prof.cy*s,k1:prof.k1,k2:prof.k2,p1:prof.p1,p2:prof.p2,turned:false}}
 if(Math.abs(a*A-1)<tol){const s=w/prof.h;// a quarter turn clockwise: x' = H - y, y' = x, which turns the tangential terms with it
  return{f:prof.f*s,cx:(prof.h-prof.cy)*s,cy:prof.cx*s,k1:prof.k1,k2:prof.k2,p1:prof.p2,p2:-prof.p1,turned:true}}
 return null;
}
/* the photo with the lens distortion taken out: an RGBA array of the same size. Edges the lens pulled out
   of frame are left black. */
function undistortRGBA(src,w,h,L){
 const out=new Uint8ClampedArray(w*h*4),f=L.f;
 for(let v=0;v<h;v++){const y0=(v+.5-L.cy)/f;for(let u=0;u<w;u++){const x0=(u+.5-L.cx)/f,o=(v*w+u)*4;
  const r2=x0*x0+y0*y0,k=1+L.k1*r2+L.k2*r2*r2,xd=x0*k+2*L.p1*x0*y0+L.p2*(r2+2*x0*x0),yd=y0*k+L.p1*(r2+2*y0*y0)+2*L.p2*x0*y0;
  const x=xd*f+L.cx-.5,y=yd*f+L.cy-.5;out[o+3]=255;
  if(x<0||y<0||x>w-1||y>h-1)continue;const xa=x|0,ya=y|0,fx=x-xa,fy=y-ya,a=(ya*w+xa)*4,b=ya<h-1?a+w*4:a,a1=xa<w-1?4:0;
  for(let c=0;c<3;c++)out[o+c]=(src[a+c]*(1-fx)+src[a+a1+c]*fx)*(1-fy)+(src[b+c]*(1-fx)+src[b+a1+c]*fx)*fy}}
 return out;
}
/* how far (px) the lens moves the image at the frame's corners and edge midpoints: the biggest correction */
function lensMaxShift(L,w,h){let m=0;for(const[u,v]of[[0,0],[w,0],[0,h],[w,h],[w/2,0],[0,h/2],[w,h/2],[w/2,h]]){const[x,y]=lensDstPx(L,u,v);m=Math.max(m,Math.hypot(x-u,y-v))}return m}

/* ---------- poses ---------- */
function rvRotate(r,p){const t=Math.hypot(r[0],r[1],r[2]);if(t<1e-12)return[p[0]+r[1]*p[2]-r[2]*p[1],p[1]+r[2]*p[0]-r[0]*p[2],p[2]+r[0]*p[1]-r[1]*p[0]];
 const k=[r[0]/t,r[1]/t,r[2]/t],c=Math.cos(t),s=Math.sin(t),d=(k[0]*p[0]+k[1]*p[1]+k[2]*p[2])*(1-c);
 return[p[0]*c+(k[1]*p[2]-k[2]*p[1])*s+k[0]*d,p[1]*c+(k[2]*p[0]-k[0]*p[2])*s+k[1]*d,p[2]*c+(k[0]*p[1]-k[1]*p[0])*s+k[2]*d]}
/* rotation vector of a rotation matrix (row-major 3×3), through a quaternion so half turns work too */
function rvOf(R){const[a,b,c,d,e,f,g,h,i]=R,tr=a+e+i;let w,x,y,z;
 if(tr>0){const s=Math.sqrt(tr+1)*2;w=s/4;x=(h-f)/s;y=(c-g)/s;z=(d-b)/s}
 else if(a>e&&a>i){const s=Math.sqrt(1+a-e-i)*2;w=(h-f)/s;x=s/4;y=(b+d)/s;z=(c+g)/s}
 else if(e>i){const s=Math.sqrt(1+e-a-i)*2;w=(c-g)/s;x=(b+d)/s;y=s/4;z=(f+h)/s}
 else{const s=Math.sqrt(1+i-a-e)*2;w=(d-b)/s;x=(c+g)/s;y=(f+h)/s;z=s/4}
 if(w<0){w=-w;x=-x;y=-y;z=-z}const n=Math.hypot(x,y,z);if(n<1e-15)return[0,0,0];const t=2*Math.atan2(n,w);return[x/n*t,y/n*t,z/n*t]}
/* plate pose from its homography (plate mm -> px) for a pinhole camera f, cx, cy: rotation matrix and shift */
function poseOf(H,f,cx,cy){
 const col=k=>[(H[k]-cx*H[6+k])/f,(H[3+k]-cy*H[6+k])/f,H[6+k]],h1=col(0),h2=col(1),h3=col(2);
 let l=1/Math.hypot(...h1);if(h3[2]*l<0)l=-l;// the plate is in front of the camera
 const r1=h1.map(v=>v*l);let r2=h2.map(v=>v*l);const t=h3.map(v=>v*l);
 const n1=Math.hypot(...r1);for(let k=0;k<3;k++)r1[k]/=n1;const d=r1[0]*r2[0]+r1[1]*r2[1]+r1[2]*r2[2];r2=r2.map((v,k)=>v-d*r1[k]);const n2=Math.hypot(...r2);r2=r2.map(v=>v/n2);
 const r3=[r1[1]*r2[2]-r1[2]*r2[1],r1[2]*r2[0]-r1[0]*r2[2],r1[0]*r2[1]-r1[1]*r2[0]];
 return{R:[r1[0],r2[0],r3[0],r1[1],r2[1],r3[1],r1[2],r2[2],r3[2]],t};
}
/* how far (degrees) the plate is tilted away from facing the camera, from its homography */
function plateTilt(H,f,cx,cy){const{R}=poseOf(H,f,cx,cy);return Math.acos(Math.min(1,Math.abs(R[8])))*180/Math.PI}
/* a first guess of the focal length (px) from several homographies, with the principal point at the centre
   and square pixels: Zhang's two constraints per photo become linear in 1/f². null if the photos can't tell
   (all of them taken straight on). */
function estFocal(Hs,w,h){
 const cx=w/2,cy=h/2;let sAA=0,sAC=0;
 for(const H0 of Hs){const H=H0.map(v=>v/Math.hypot(H0[0],H0[3],H0[6]));
  const c=k=>[H[k]-cx*H[6+k],H[3+k]-cy*H[6+k],H[6+k]],a=c(0),b=c(1);
  for(const[A,Cc]of[[a[0]*b[0]+a[1]*b[1],a[2]*b[2]],[a[0]*a[0]+a[1]*a[1]-b[0]*b[0]-b[1]*b[1],a[2]*a[2]-b[2]*b[2]]]){sAA+=A*A;sAC+=A*Cc}}
 const q=-sAC/sAA;if(!(q>0))return null;const f=1/Math.sqrt(q);return f>0.2*Math.max(w,h)&&f<6*Math.max(w,h)?f:null;
}
const LENS_F_GUESS=0.75;// focal length as a share of the photo's long side when it can't be measured: a typical phone or webcam

/* ---------- fitting ---------- */
/* Levenberg-Marquardt over parameters p: the first G are shared, then one block of B per photo (or plate).
   res(q,i,out,o) writes block i's residuals at out[o…]; len[i] is how many it writes. Returns the residuals. */
function lmFit(p,G,B,len,res,scale){
 const nb=len.length,np=p.length,rows=[];let M=0;for(const n of len){rows.push(M);M+=n}
 const resAll=(q,out)=>{for(let i=0;i<nb;i++)res(q,i,out,rows[i]);return out};
 const cost=r=>{let s=0;for(let k=0;k<r.length;k++)s+=r[k]*r[k];return s};
 let r=resAll(p,new Float64Array(M)),E=cost(r),lam=1e-3;const tmp=new Float64Array(M);
 for(let it=0;it<200;it++){
  // Jacobian by forward differences, column by column; a block's parameters only move its own rows
  const cols=new Array(np);
  for(let k=0;k<np;k++){const hs=1e-6*Math.max(Math.abs(p[k]),scale(k)),q=Float64Array.from(p);q[k]+=hs;
   let r0=0,r1=M;if(k<G)resAll(q,tmp);else{const i=Math.floor((k-G)/B);r0=rows[i];r1=r0+len[i];res(q,i,tmp,r0)}
   const c=new Float64Array(M);for(let m=r0;m<r1;m++)c[m]=(tmp[m]-r[m])/hs;cols[k]={c,r0,r1}}
  const A=Array.from({length:np},()=>new Float64Array(np)),g=new Float64Array(np);
  for(let a=0;a<np;a++){const ca=cols[a];let s=0;for(let m=ca.r0;m<ca.r1;m++)s+=ca.c[m]*r[m];g[a]=s;
   for(let b=a;b<np;b++){const cb=cols[b],r0=Math.max(ca.r0,cb.r0),r1=Math.min(ca.r1,cb.r1);if(r0>=r1)continue;let t=0;for(let m=r0;m<r1;m++)t+=ca.c[m]*cb.c[m];A[a][b]=A[b][a]=t}}
  let improved=false;
  for(let tries=0;tries<12;tries++){
   const Ad=Array.from({length:np},(_,a)=>{const row=Array.from(A[a]);row[a]+=lam*(A[a][a]||1e-12);return row}),d=solve(Ad,Array.from(g,v=>-v));
   if(d.some(v=>!isFinite(v))){lam*=10;continue}
   const q=Float64Array.from(p,(v,k)=>v+d[k]),rq=resAll(q,new Float64Array(M)),Eq=cost(rq);
   if(isFinite(Eq)&&Eq<E){const drop=(E-Eq)/E;p.set(q);r=rq;E=Eq;lam=Math.max(1e-12,lam/3);improved=drop>1e-12;break}
   lam*=4;
  }
  if(!improved)break;
 }
 return{r,rows,E,M};
}
const rmsOf=(r,r0,n)=>{let s=0;for(let m=r0;m<r0+n;m++)s+=r[m]*r[m];return Math.sqrt(s/(n/2))};
/* which corners of the frame no hole came near (within 60% of the way out from the middle). The fit says nothing about
   the lens there, however small its error: a few shots of the middle alone fit perfectly and bend the edges at random. */
function lensGaps(views,w,h){const seen=[0,0,0,0],R=0.6*Math.hypot(w,h)/2;
 for(const v of views)for(const[x,y]of v.img)if(Math.hypot(x-w/2,y-h/2)>R)seen[(y>h/2?2:0)+(x>w/2?1:0)]=1;
 return['top-left corner','top-right corner','bottom-left corner','bottom-right corner'].filter((_,k)=>!seen[k])}
/* views: [{obj:[[X,Y] mm…], img:[[u,v] px…]}] from photos w × h, each a different pose of the plate.
   Returns the camera {f, cx, cy, k1, k2, p1, p2}, rms (px, over all holes), per-photo rms, each photo's tilt
   in degrees, and f0, the first guess of the focal length. */
function calibrateLens(views,w,h){
 if(views.length<3)throw new Error('needs at least 3 photos');
 const Hs=views.map(v=>fitHomography(v.obj,v.img));if(Hs.some(H=>!H))throw new Error('a photo has too few holes');
 const f0=estFocal(Hs,w,h)||LENS_F_GUESS*Math.max(w,h),G=7;
 const p=new Float64Array(G+6*views.length);p.set([f0,w/2,h/2,0,0,0,0]);
 Hs.forEach((H,i)=>{const{R,t}=poseOf(H,f0,w/2,h/2);p.set([...rvOf(R),...t],G+6*i)});
 const res=(q,i,out,o)=>{const L={k1:q[3],k2:q[4],p1:q[5],p2:q[6]},b=G+6*i,r=[q[b],q[b+1],q[b+2]],v=views[i];
  for(let k=0;k<v.obj.length;k++){const P=rvRotate(r,[v.obj[k][0],v.obj[k][1],0]),X=P[0]+q[b+3],Y=P[1]+q[b+4],Z=P[2]+q[b+5];
   const[xd,yd]=lensDistort(L,X/Z,Y/Z);out[o+2*k]=xd*q[0]+q[1]-v.img[k][0];out[o+2*k+1]=yd*q[0]+q[2]-v.img[k][1]}};
 const fit=lmFit(p,G,6,views.map(v=>v.obj.length*2),res,k=>k<3?Math.max(w,h):k<5?0.1:k<G?0.01:(k-G)%6<3?1:100);
 const tilts=views.map((v,i)=>{const b=G+6*i,nz=rvRotate([p[b],p[b+1],p[b+2]],[0,0,1])[2];return Math.acos(Math.min(1,Math.abs(nz)))*180/Math.PI});
 return{cam:{f:p[0],cx:p[1],cy:p[2],k1:p[3],k2:p[4],p1:p[5],p2:p[6]},rms:Math.sqrt(fit.E/(fit.M/2)),per:views.map((v,i)=>rmsOf(fit.r,fit.rows[i],v.obj.length*2)),tilts,f0,gaps:lensGaps(views,w,h),mode:'photos'};
}
/* One photo of several plates lying flat on the panel. Each plate gets its own homography, and the lens is
   what bends all of them off a straight grid. One flat plane can't tell the focal length apart from the
   distortion's strength, so f is fixed at a typical value and only the distortion and its centre are fitted;
   the photo comes out straight either way, which is all tracing needs. plates: like calibrateLens's views. */
function calibrateLensPlates(plates,w,h){
 if(plates.length<3)throw new Error('needs at least 3 plates');
 const f=LENS_F_GUESS*Math.max(w,h),G=4,p=new Float64Array(G+8*plates.length);p.set([w/2,h/2,0,0]);
 plates.forEach((v,i)=>{const H=fitHomography(v.obj,v.img.map(([u,q])=>[(u-w/2)/f,(q-h/2)/f]));if(!H)throw new Error('a plate has too few holes');p.set(H.slice(0,8),G+8*i)});
 const res=(q,i,out,o)=>{const L={k1:q[2],k2:q[3],p1:0,p2:0},b=G+8*i,v=plates[i];
  for(let k=0;k<v.obj.length;k++){const[X,Y]=v.obj[k],z=q[b+6]*X+q[b+7]*Y+1,x=(q[b]*X+q[b+1]*Y+q[b+2])/z,y=(q[b+3]*X+q[b+4]*Y+q[b+5])/z;
   const[xd,yd]=lensDistort(L,x,y);out[o+2*k]=xd*f+q[0]-v.img[k][0];out[o+2*k+1]=yd*f+q[1]-v.img[k][1]}};
 const fit=lmFit(p,G,8,plates.map(v=>v.obj.length*2),res,k=>k<2?Math.max(w,h):k<G?0.1:[0.01,0.01,1,0.01,0.01,1,1e-4,1e-4][(k-G)%8]);
 return{cam:{f,cx:p[0],cy:p[1],k1:p[2],k2:p[3],p1:0,p2:0},rms:Math.sqrt(fit.E/(fit.M/2)),per:plates.map((v,i)=>rmsOf(fit.r,fit.rows[i],v.obj.length*2)),tilts:[],f0:f,gaps:lensGaps(plates,w,h),mode:'plates'};
}
/* a word on how good a fit is, from its rms reprojection error in pixels of a photo with long side `long` */
function lensVerdict(rms,long){const e=rms*4000/long;// judged as if the photo were 4000 px wide
 return e<0.6?{ok:true,word:'Excellent'}:e<1.2?{ok:true,word:'Good'}:e<2.5?{ok:true,word:'Usable'}:{ok:false,word:'Poor'}}

/* ---------- the guided shot list ----------
   x, y: where the plate's centre should be, as a share of the frame (0,0 top left). tilt: which edge of the
   plate is lifted toward the camera, or '' to lie flat. close: the plate fills more of the frame. */
const LENS_SHOTS=[
 {id:'c',name:'Centre, flat',x:.5,y:.5,tilt:'',tip:'Plate flat in the middle of the frame.'},
 {id:'tl',name:'Top-left corner, flat',x:.2,y:.22,tilt:'',tip:'Plate flat, tucked into the top-left corner of the frame, fully in view.'},
 {id:'tr',name:'Top-right corner, flat',x:.8,y:.22,tilt:'',tip:'Plate flat, tucked into the top-right corner of the frame.'},
 {id:'br',name:'Bottom-right corner, flat',x:.8,y:.78,tilt:'',tip:'Plate flat, tucked into the bottom-right corner of the frame.'},
 {id:'bl',name:'Bottom-left corner, flat',x:.2,y:.78,tilt:'',tip:'Plate flat, tucked into the bottom-left corner of the frame.'},
 {id:'t',name:'Top edge, tilted',x:.5,y:.2,tilt:'top',tip:'Plate along the top edge of the frame, its top edge lifted about 30° (prop it on something).'},
 {id:'r',name:'Right edge, tilted',x:.8,y:.5,tilt:'right',tip:'Plate along the right edge of the frame, its right edge lifted about 30°.'},
 {id:'b',name:'Bottom edge, tilted',x:.5,y:.8,tilt:'bottom',tip:'Plate along the bottom edge of the frame, its bottom edge lifted about 30°.'},
 {id:'l',name:'Left edge, tilted',x:.2,y:.5,tilt:'left',tip:'Plate along the left edge of the frame, its left edge lifted about 30°.'},
 {id:'ct',name:'Centre, top lifted',x:.5,y:.5,tilt:'top',tip:'Plate in the middle, its top edge lifted about 30°.'},
 {id:'cl',name:'Centre, left lifted',x:.5,y:.5,tilt:'left',tip:'Plate in the middle, its left edge lifted about 30°.'},
 {id:'cc',name:'Centre, close up',x:.5,y:.5,tilt:'',close:true,tip:'Plate flat in the middle, with the camera closer so the plate fills about half the frame width.'},
];
const LENS_CHECK={size:[0.15,0.65],close:0.38,flat:15,tilt:[14,60],off:0.15,edge:0.3};// tilts are judged with a guessed focal length and a lens not yet corrected, so they are rough
/* checks one photo against its shot: {state:'pass'|'warn'|'fail', notes:[…]}. found is findPlate's result. */
function checkShot(shot,found,w,h,f){
 if(!found)return{state:'fail',notes:['No plate found. Make sure the whole plate is in the photo, sharp, and lit from behind by the panel.']};
 const L=Math.max(w,h),fl=f||LENS_F_GUESS*L,H=found.H,[cx,cy]=hApply(H,PLATE.w/2,PLATE.h/2),nx=cx/w,ny=cy/h,notes=[],K=LENS_CHECK;
 const side=(q,t,dim,lo,hi,loE,hiE)=>{if(t<0.5&&q>K.edge)notes.push(`Move the plate further ${lo} (or aim the camera the other way), so it sits near the ${loE} edge of the frame.`);else if(t>0.5&&q<1-K.edge)notes.push(`Move the plate further ${hi} (or aim the camera the other way), so it sits near the ${hiE} edge of the frame.`);else if(t===0.5&&Math.abs(q-0.5)>K.off)notes.push(`Centre the plate ${dim}: it is too far ${q<0.5?lo:hi}.`)};
 side(nx,shot.x,'left to right','left','right','left','right');side(ny,shot.y,'top to bottom','up','down','top','bottom');
 const a=hApply(H,0,0),b=hApply(H,PLATE.w,0),c=hApply(H,PLATE.w,PLATE.h),d=hApply(H,0,PLATE.h),size=(Math.hypot(b[0]-a[0],b[1]-a[1])+Math.hypot(c[0]-d[0],c[1]-d[1]))/2/L;
 if(size<K.size[0])notes.push('Move the camera closer: the plate should span at least a sixth of the photo\'s width.');
 else if(size>K.size[1])notes.push('Move the camera back: the plate fills too much of the photo.');
 else if(shot.close&&size<K.close)notes.push('Move the camera closer: for this shot the plate should span about half the photo\'s width.');
 const tilt=plateTilt(H,fl,w/2,h/2);
 if(!shot.tilt&&tilt>K.flat)notes.push(`Lay the plate flat and hold the camera square to it (it is tilted about ${Math.round(tilt)}°).`);
 if(shot.tilt&&tilt<K.tilt[0])notes.push(`Tilt the plate more: lift its ${shot.tilt} edge to about 30° (now about ${Math.round(tilt)}°).`);
 if(shot.tilt&&tilt>K.tilt[1])notes.push(`Tilt the plate less: about 30° is enough (now about ${Math.round(tilt)}°).`);
 const N=PLATE.cols*PLATE.rows;if(found.n<N)notes.push(`Only ${found.n} of ${N} holes were found: check the whole plate is in frame and in focus.`);
 return{state:notes.length?'warn':'pass',notes,tilt,size,at:[nx,ny]};
}
/* the plate as SVG, placed like a shot: centre at shot.x, shot.y of a w × h frame, size a share of its width */
function plateMarkup(shot,w,h,size){
 const pw=(size||(shot.close?0.5:0.3))*w,ph=pw*PLATE.h/PLATE.w,cx=shot.x*w,cy=shot.y*h,x0=cx-pw/2,x1=cx+pw/2,y0=cy-ph/2,y1=cy+ph/2,big=1.22,sm=0.86;
 // corners tl, tr, br, bl; the lifted edge is nearer the camera so it looks longer, the far one shorter
 let q=[[x0,y0],[x1,y0],[x1,y1],[x0,y1]];const mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
 const stretch=(i,j,k)=>{const m=mid(q[i],q[j]);q[i]=[m[0]+(q[i][0]-m[0])*k,m[1]+(q[i][1]-m[1])*k];q[j]=[m[0]+(q[j][0]-m[0])*k,m[1]+(q[j][1]-m[1])*k]};
 const edges={top:[0,1,2,3],right:[1,2,3,0],bottom:[2,3,0,1],left:[3,0,1,2]};
 if(shot.tilt){const[i,j,k,l]=edges[shot.tilt];stretch(i,j,big);stretch(k,l,sm);const m1=mid(q[i],q[j]),m2=mid(q[k],q[l]);for(const n of[k,l])q[n]=[q[n][0]+(m1[0]-m2[0])*0.1,q[n][1]+(m1[1]-m2[1])*0.1]}
 const at=(u,v)=>{const a=[q[0][0]+(q[1][0]-q[0][0])*u,q[0][1]+(q[1][1]-q[0][1])*u],b=[q[3][0]+(q[2][0]-q[3][0])*u,q[3][1]+(q[2][1]-q[3][1])*u];return[a[0]+(b[0]-a[0])*v,a[1]+(b[1]-a[1])*v]};
 const P=PLATE,n=v=>v.toFixed(1);let holes='';
 for(const o of plateHoles()){const[x,y]=at(o.x/P.w,o.y/P.h),r=o.d/P.w*pw/2*(o.d>P.hole?1:1.15);holes+=`<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="#f8f8f8"/>`}
 let lift='';if(shot.tilt){const[i,j]=edges[shot.tilt];lift=`<line x1="${n(q[i][0])}" y1="${n(q[i][1])}" x2="${n(q[j][0])}" y2="${n(q[j][1])}" stroke="#1d8f55" stroke-width="2.4" stroke-linecap="round"/>`}
 return`<path d="M${q.map(p=>n(p[0])+' '+n(p[1])).join('L')}Z" fill="#1b1b1b"/>${holes}${lift}`;
}
const frameSVG=(w,h,label,inner)=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 ${w+4} ${h+4}" width="${(w+4)*2}" height="${(h+4)*2}" role="img" aria-label="${esc(label)}"><rect x="0" y="0" width="${w}" height="${h}" rx="3" fill="#ececec" stroke="#0b0b0b" stroke-width="1.5"/><path d="M${w/2-4} ${h/2}h8M${w/2} ${h/2-4}v8" stroke="#9a9a9a" stroke-width=".8"/>${inner}</svg>`;
/* a small picture of what a shot should look like, as SVG: the photo frame, the panel, and the plate */
function shotSVG(shot,{w=120,h=90}={}){return frameSVG(w,h,shot.name,plateMarkup(shot,w,h))}

/* ---------- quick mode: one photo of several plates ----------
   For a camera on a fixed mount: plates in the corners and the middle of the frame, all flat on the panel. */
const LENS_PLATE_SPOTS=[{id:'tl',name:'top-left corner',x:.2,y:.22},{id:'tr',name:'top-right corner',x:.8,y:.22},{id:'br',name:'bottom-right corner',x:.8,y:.78},{id:'bl',name:'bottom-left corner',x:.2,y:.78},{id:'c',name:'middle',x:.5,y:.5}];
const LENS_PLATES_MIN=4;
function platesSVG({w=120,h=90}={}){return frameSVG(w,h,'Five plates: one in each corner of the frame and one in the middle',LENS_PLATE_SPOTS.map(s=>plateMarkup(s,w,h,0.26)).join(''))}
/* checks a photo of several plates: {state, notes, spots: which LENS_PLATE_SPOTS have a plate} */
function checkPlates(found,w,h){
 const notes=[],N=PLATE.cols*PLATE.rows;
 if(found.length<3)return{state:'fail',notes:[found.length?`Only ${found.length} plate${found.length>1?'s were':' was'} found; the quick calibration needs at least ${LENS_PLATES_MIN}. Lay one in each corner of the frame and one in the middle, each fully in the photo.`:'No plates found. Make sure each plate is fully in the photo, sharp, and lit from behind by the panel.'],spots:[]};
 const at=found.map(f=>{const[cx,cy]=hApply(f.H,PLATE.w/2,PLATE.h/2);return[cx/w,cy/h]});
 const spots=LENS_PLATE_SPOTS.map(s=>at.some(([x,y])=>s.x===0.5?Math.abs(x-.5)<.2&&Math.abs(y-.5)<.2:(s.x<.5?x<.35:x>.65)&&(s.y<.5?y<.35:y>.65)));
 LENS_PLATE_SPOTS.forEach((s,k)=>{if(!spots[k])notes.push(`No plate near the ${s.name} of the frame: move one there (fully in the photo).`)});
 if(found.length<LENS_PLATES_MIN)notes.unshift(`Only ${found.length} plates were found; use at least ${LENS_PLATES_MIN}.`);
 found.forEach((f,k)=>{const a=hApply(f.H,0,0),b=hApply(f.H,PLATE.w,0),size=Math.hypot(b[0]-a[0],b[1]-a[1])/Math.max(w,h);
  if(size<0.1)notes.push(`Plate ${k+1} is very small in the photo: move the camera closer, or zoom in a little.`);
  if(f.n<N)notes.push(`Only ${f.n} of ${N} holes were found on plate ${k+1}: check it is fully in frame and in focus.`)});
 return{state:found.length<3?'fail':notes.length?'warn':'pass',notes,spots};
}
