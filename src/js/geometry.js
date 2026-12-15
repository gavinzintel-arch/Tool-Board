/* ---------- geometry & image helpers ---------- */
function otsu(hist,total){let sum=0;for(let i=0;i<256;i++)sum+=i*hist[i];let sB=0,wB=0,best=0,t=128;for(let i=0;i<256;i++){wB+=hist[i];if(!wB)continue;const wF=total-wB;if(!wF)break;sB+=i*hist[i];const mB=sB/wB,mF=(sum-sB)/wF,v=wB*wF*(mB-mF)**2;if(v>best){best=v;t=i}}return t}
function otsu3(h){let tot=0,sum=0;const P=new Float64Array(257),S=new Float64Array(257);for(let i=0;i<256;i++){P[i+1]=P[i]+h[i];S[i+1]=S[i]+i*h[i]}tot=P[256];sum=S[256];let best=-1,a=85,b=170;const cls=(i,j)=>{const w=P[j]-P[i];return w>0?(S[j]-S[i])**2/w:0};for(let i=1;i<255;i++)for(let j=i+1;j<256;j++){const v=cls(0,i)+cls(i,j)+cls(j,256);if(v>best){best=v;a=i;b=j}}return[a,b]}
function feret(pts){const h=pts.length>3?hullOf(pts.map(p=>[p[0],p[1]])):pts;let m=0;for(let i=0;i<h.length;i++)for(let j=i+1;j<h.length;j++){const d=Math.hypot(h[i][0]-h[j][0],h[i][1]-h[j][1]);if(d>m)m=d}return m}
function solve(A,b){const n=b.length;for(let i=0;i<n;i++){let p=i;for(let r=i+1;r<n;r++)if(Math.abs(A[r][i])>Math.abs(A[p][i]))p=r;[A[i],A[p]]=[A[p],A[i]];[b[i],b[p]]=[b[p],b[i]];for(let r=i+1;r<n;r++){const f=A[r][i]/A[i][i];for(let c=i;c<n;c++)A[r][c]-=f*A[i][c];b[r]-=f*b[i]}}const x=new Array(n);for(let i=n-1;i>=0;i--){let s=b[i];for(let c=i+1;c<n;c++)s-=A[i][c]*x[c];x[i]=s/A[i][i]}return x}
function homography(src,dst){const A=[],b=[];for(let i=0;i<4;i++){const[x,y]=src[i],[u,v]=dst[i];A.push([x,y,1,0,0,0,-u*x,-u*y]);b.push(u);A.push([0,0,0,x,y,1,-v*x,-v*y]);b.push(v)}return[...solve(A,b),1]}
function hullOf(pts){pts.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);const cr=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);const lo=[],up=[];for(const p of pts){while(lo.length>1&&cr(lo[lo.length-2],lo[lo.length-1],p)<=0)lo.pop();lo.push(p)}for(let i=pts.length-1;i>=0;i--){const p=pts[i];while(up.length>1&&cr(up[up.length-2],up[up.length-1],p)<=0)up.pop();up.push(p)}up.pop();lo.pop();return lo.concat(up)}
const area=r=>{let a=0;for(let i=0,j=r.length-1;i<r.length;j=i++)a+=r[j][0]*r[i][1]-r[i][0]*r[j][1];return a/2};
function inPoly(x,y,r){let c=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const[xi,yi]=r[i],[xj,yj]=r[j];if((yi>y)!=(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)c=!c}return c}
function boxMean(src,w,h,r){const W=w+1,I=new Float64Array(W*(h+1));for(let y=0;y<h;y++){let s=0;for(let x=0;x<w;x++){s+=src[y*w+x];I[(y+1)*W+x+1]=I[y*W+x+1]+s}}const out=new Float32Array(w*h);for(let y=0;y<h;y++){const y0=Math.max(0,y-r),y1=Math.min(h,y+r+1);for(let x=0;x<w;x++){const x0=Math.max(0,x-r),x1=Math.min(w,x+r+1);out[y*w+x]=(I[y1*W+x1]-I[y0*W+x1]-I[y1*W+x0]+I[y0*W+x0])/((y1-y0)*(x1-x0))}}return out}
/* crack-following boundary trace; rings in pixel-corner coords, outer rings have positive area (y-down) */
function traceRings(m,w,h){
 const W=w+1,N=W*(h+1),o1=new Int32Array(N).fill(-1),o2=new Int32Array(N).fill(-1);
 const add=(a,b)=>{if(o1[a]<0)o1[a]=b;else o2[a]=b};
 const ins=(x,y)=>x>=0&&y>=0&&x<w&&y<h&&m[y*w+x];
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(m[y*w+x]){const v=y*W+x;
  if(!ins(x,y-1))add(v,v+1);if(!ins(x+1,y))add(v+1,v+1+W);if(!ins(x,y+1))add(v+1+W,v+W);if(!ins(x-1,y))add(v+W,v)}
 const used1=new Uint8Array(N),used2=new Uint8Array(N),rings=[];
 const dir=(a,b)=>[(b%W)-(a%W),((b/W)|0)-((a/W)|0)];
 for(let s=0;s<N;s++){if(o1[s]<0||used1[s])continue;
  const ring=[];let a=s,slot=1;
  for(let guard=0;guard<4*N;guard++){
   const b=slot===1?o1[a]:o2[a];if(slot===1)used1[a]=1;else used2[a]=1;
   ring.push([a%W,(a/W)|0]);
   const d=dir(a,b);let ns=1;
   if(o2[b]>=0){const d1=dir(b,o1[b]);ns=(d[0]*d1[1]-d[1]*d1[0])>0?1:2}
   a=b;slot=ns;
   if(a===s&&slot===1)break;
  }
  rings.push(ring);
 }
 // also any remaining second slots (rare)
 for(let s=0;s<N;s++){if(o2[s]<0||used2[s])continue;const ring=[];let a=s,slot=2;for(let g=0;g<4*N;g++){const b=slot===1?o1[a]:o2[a];if(slot===1){if(used1[a])break;used1[a]=1}else{if(used2[a])break;used2[a]=1}ring.push([a%W,(a/W)|0]);const d=dir(a,b);let ns=1;if(o2[b]>=0){const d1=dir(b,o1[b]);ns=(d[0]*d1[1]-d[1]*d1[0])>0?1:2}a=b;slot=ns}if(ring.length>2)rings.push(ring)}
 return rings;
}
function rdp(pts,tol){const n=pts.length;if(n<3)return pts.slice();const keep=new Uint8Array(n);keep[0]=keep[n-1]=1;const st=[[0,n-1]];while(st.length){const[a,b]=st.pop();const[ax,ay]=pts[a],[bx,by]=pts[b];const dx=bx-ax,dy=by-ay,L=Math.hypot(dx,dy)||1e-9;let md=-1,mi=-1;for(let i=a+1;i<b;i++){const d=Math.abs((pts[i][0]-ax)*dy-(pts[i][1]-ay)*dx)/L;if(d>md){md=d;mi=i}}if(md>tol){keep[mi]=1;st.push([a,mi],[mi,b])}}return pts.filter((_,i)=>keep[i])}
function rdpRing(pts,tol){ // RDP on a closed ring: split at the point farthest from the first, simplify both halves
 const n=pts.length;if(n<8)return pts.slice();let far=0,fd=-1;for(let i=0;i<n;i++){const d=(pts[i][0]-pts[0][0])**2+(pts[i][1]-pts[0][1])**2;if(d>fd){fd=d;far=i}}
 const A=rdp(pts.slice(0,far+1),tol),B=rdp(pts.slice(far).concat([pts[0]]),tol);
 return A.slice(0,-1).concat(B.slice(0,-1));
}
/* ---------- subpixel, smooth outlines ----------
 A traced ring follows pixel edges, so on its own it is a staircase. crackPoints puts one point on each pixel
 edge where the real boundary crosses it (between the centres of the pixel inside and the one outside), which
 removes the staircase without moving the outline. smoothPath then evens out what noise is left. */
// crack edge a→b (pixel corners, y-down, inside on the right as traceRings makes them): the pixel inside, and the unit step to the pixel outside
const crackSides=(a,b)=>{const ux=b[1]-a[1],uy=a[0]-b[0];return{ix:Math.floor((a[0]+b[0]-ux)/2),iy:Math.floor((a[1]+b[1]-uy)/2),ux,uy}};
// off(a,b): how far (pixels, at most ½) the boundary lies outside the crack edge's midpoint
function crackPoints(ring,off){const n=ring.length,out=new Array(n);for(let i=0;i<n;i++){const a=ring[i],b=ring[(i+1)%n],ux=b[1]-a[1],uy=a[0]-b[0],s=off?off(a,b):0;out[i]=[(a[0]+b[0])/2+ux*s,(a[1]+b[1])/2+uy*s]}return out}
// boundary offset from a grey image: where the brightness, interpolated between the two pixel centres, crosses thr (dark = inside)
function greyOff(f,thr){return(a,b)=>{const{ix,iy,ux,uy}=crackSides(a,b),fi=f(ix,iy),fo=f(ix+ux,iy+uy);if(!(fi<thr&&fo>=thr))return 0;return Math.max(-0.5,Math.min(0.5,(thr-fi)/(fo-fi)-0.5))}}
// boundary offset from an antialiased fill (alpha 0–255, inside where alpha > 127): the coverage of the four pixels across the edge adds up to where the edge is
function coverageOff(cov,w,h){const c=(x,y)=>x<0||y<0||x>=w||y>=h?0:cov[y*w+x]/255;
 return(a,b)=>{const{ix,iy,ux,uy}=crackSides(a,b);return Math.max(-0.5,Math.min(0.5,c(ix-ux,iy-uy)+c(ix,iy)+c(ix+ux,iy+uy)+c(ix+2*ux,iy+2*uy)-2))}}
// evenly spaced points along a path, about `step` apart (closed: back to the start)
function resamplePath(pts,step,closed){const n=pts.length;if(n<3)return pts.map(p=>p.slice());const P=closed?pts.concat([pts[0]]):pts,L=[0];
 for(let i=1;i<P.length;i++)L.push(L[i-1]+Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]));const tot=L[L.length-1];if(!(tot>0))return pts.map(p=>p.slice());
 const m=Math.max(closed?8:2,Math.round(tot/step)),ds=tot/m,out=[];let j=0;
 for(let k=0;k<(closed?m:m+1);k++){const s=Math.min(tot,k*ds);while(j<P.length-2&&L[j+1]<s)j++;const t=L[j+1]>L[j]?(s-L[j])/(L[j+1]-L[j]):0;out.push([P[j][0]+(P[j+1][0]-P[j][0])*t,P[j][1]+(P[j+1][1]-P[j][1])*t])}
 return out}
// Gaussian smoothing (sig in samples) applied as 2G − G·G ("twicing"): irons out small wiggles but leaves curves and
// straight runs where they are, so the outline neither shrinks nor grows. An open path keeps its two end points.
function smoothPath(pts,sig,closed){const n=pts.length;if(!(sig>0)||n<(closed?5:3))return pts.map(p=>p.slice());
 const r=Math.max(1,Math.ceil(3*sig)),k=[];let ks=0;for(let i=-r;i<=r;i++){const v=Math.exp(-i*i/(2*sig*sig));k.push(v);ks+=v}
 const at=(P,i)=>{if(closed)return P[((i%n)+n)%n];if(i<0){const q=P[Math.min(n-1,-i)];return[2*P[0][0]-q[0],2*P[0][1]-q[1]]}
  if(i>=n){const q=P[Math.max(0,2*(n-1)-i)];return[2*P[n-1][0]-q[0],2*P[n-1][1]-q[1]]}return P[i]};
 const G=P=>P.map((_,i)=>{let x=0,y=0;for(let j=-r;j<=r;j++){const q=at(P,i+j),v=k[j+r];x+=v*q[0];y+=v*q[1]}return[x/ks,y/ks]});
 const g1=G(pts),g2=G(g1);return pts.map((_,i)=>[2*g1[i][0]-g2[i][0],2*g1[i][1]-g2[i][1]])}
// a traced ring (pixel corners) to a smooth, simplified outline in pixels: subpixel points, resampled every ½ px,
// smoothed with sig (pixels), then simplified to within tol pixels
function smoothRing(ring,off,sig,tol){const p=resamplePath(crackPoints(ring,off),0.5,true);return rdpRing(smoothPath(p,sig/0.5,true),tol)}
