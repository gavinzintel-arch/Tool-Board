/* ---------- capture state ---------- */
let shadowSet=false;
const C={raw:null,lens:null,img:null,iw:0,ih:0,src:null,quad:null,view:'photo',flat:null,shapes:[],drag:-1};
const cv=$('#cv'),ctx=cv.getContext('2d');
const params=()=>({thr:+$('#thr').value,smooth:+$('#smooth').value,curve:+$('#curve').value,margin:+$('#margin').value,minarea:+$('#minarea').value,clr:+$('#clr').value,dep:Math.max(0.5,+$('#dep').value||15)});
function labels(){const p=params();$('#thrv').textContent=p.thr.toFixed(2);$('#smoothv').textContent=p.smooth.toFixed(1)+' mm';$('#curvev').textContent=p.curve.toFixed(2)+' mm';$('#marginv').textContent=p.margin+' mm';$('#minareav').textContent=p.minarea+' mm²';$('#clrv').textContent=p.clr.toFixed(1)+' mm'}
labels();
let procT;const reprocess=()=>{labels();clearTimeout(procT);procT=setTimeout(()=>{if(C.flat){processFlat();drawStage()}},120)};
for(const id of['thr','smooth','curve','margin','minarea'])$('#'+id).oninput=reprocess;
$('#thr').addEventListener('change',()=>{S.prefs.manualThr=true});
$('#autothr').addEventListener('click',()=>{S.prefs.manualThr=false});
$('#clr').oninput=()=>{labels();if(C.shapes.some(s=>s.clr==null))renderFound();drawStage();S.prefs.clr=+$('#clr').value;savePrefs()};
$('#dep').onchange=()=>{$('#dep').value=params().dep;S.prefs.dep=+$('#dep').value;savePrefs()};
$('#autothr').onclick=()=>{if(C.flat){$('#thr').value=($('#shadow').checked?C.flat.auto3:C.flat.auto2).toFixed(2);reprocess()}};
$('#shadow').onchange=()=>{shadowSet=true;if(C.flat){$('#thr').value=($('#shadow').checked?C.flat.auto3:C.flat.auto2).toFixed(2);reprocess()}};

/* a photo file drawn onto a canvas, upright, at most `max` px on its long side */
async function loadImageFile(f,max=4000){
 let bmp;try{bmp=await createImageBitmap(f,{imageOrientation:'from-image'})}catch(_){bmp=await createImageBitmap(f)}
 const s=Math.min(1,max/Math.max(bmp.width,bmp.height)),w=Math.round(bmp.width*s),h=Math.round(bmp.height*s);
 const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(bmp,0,0,w,h);if(bmp.close)bmp.close();return{canvas:c,ctx:x,w,h};
}
let openN=0;// photos asked for so far: a slow one must not replace one chosen after it
$('#file').onchange=async e=>{const f=e.target.files[0];if(!f)return;const n=++openN;$('#stagehint').textContent='Opening the photo…';
 try{const R=await loadImageFile(f);if(n!==openN)return;C.raw=R;openPhoto();
  if($('#stage').getBoundingClientRect().top>innerHeight*0.6)$('#stage').scrollIntoView({block:'center'})}
 catch(err){console.error(err);if(n!==openN)return;e.target.value='';setView(C.view);toast(/hei[cf]/i.test(f.type+f.name)?'This device can\'t open HEIC photos. Save it as a JPEG and choose that':'Could not open that image')}};
/* sets up the photo in C.raw for tracing: takes out the lens distortion of the chosen camera first, so the
   plate's homography and the outlines are measured on a photo where straight lines are straight */
function openPhoto(){
 const R=C.raw,prof=currentCam(),L=lensFor(prof,R.w,R.h);let data=R.ctx.getImageData(0,0,R.w,R.h).data,img=R.canvas;C.lens=null;
 if(L){data=undistortRGBA(data,R.w,R.h,L);const c=document.createElement('canvas');c.width=R.w;c.height=R.h;const id=new ImageData(R.w,R.h);id.data.set(data);c.getContext('2d').putImageData(id,0,0);img=c;C.lens={prof,L}}
 C.img=img;C.iw=R.w;C.ih=R.h;C.src=data;C.flat=null;C.shapes=[];C.showEdge=false;C.strokes=[];C.lost=[];C.stale=false;S.prefs.manualThr=false;editState();renderFound();
 $('#stageempty').hidden=true;$('#autocorners').disabled=false;
 C.quad=findCorners();detectPlate();setView('photo');renderLensStat();
 if((C.quad.auto||C.plate)&&warp())setView('flat');
 if(C.plate)toast(`Calibration plate found (${C.plate.n} holes): scale set from the plate`);
 else if(prof&&!L)toast(`Not lens corrected: this photo doesn't match ${prof.name}'s photo size`);
 else if(!C.quad.auto)toast('Could not find the white area; place the corners by hand');
}

function findCorners(){
 const s=Math.min(1,1600/Math.max(C.iw,C.ih)),w=Math.round(C.iw*s),h=Math.round(C.ih*s);
 const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(C.img,0,0,w,h);
 const d=x.getImageData(0,0,w,h).data,g=new Uint8Array(w*h),hist=new Uint32Array(256);
 for(let i=0;i<w*h;i++){const v=(d[i*4]*0.3+d[i*4+1]*0.59+d[i*4+2]*0.11)|0;g[i]=v;hist[v]++}
 const t0=otsu(hist,w*h);
 // the lit area's edge is where brightness is halfway between the surroundings and the panel itself, so glow and a lit frame don't count
 let hiS=0,hiN=0,loS=0,loN=0;for(let i=0;i<256;i++){if(i>t0){hiS+=i*hist[i];hiN+=hist[i]}else{loS+=i*hist[i];loN+=hist[i]}}
 const hiArr=[];for(let i=255,c=0;i>t0;i--){c+=hist[i];if(c>=hiN/2){hiArr.push(i);break}}
 const panelLvl=hiArr[0]||255,bgLvl=loN?loS/loN:0,t=Math.max(t0,(panelLvl+bgLvl)/2);
 const lab=new Int32Array(w*h),q=new Int32Array(w*h);let best=0,bestId=0,id=0;
 for(let i=0;i<w*h;i++){if(g[i]<=t||lab[i])continue;id++;let qh=0,qt=0;q[qt++]=i;lab[i]=id;while(qh<qt){const p=q[qh++],px=p%w,py=(p/w)|0;
  if(px>0&&!lab[p-1]&&g[p-1]>t){lab[p-1]=id;q[qt++]=p-1}if(px<w-1&&!lab[p+1]&&g[p+1]>t){lab[p+1]=id;q[qt++]=p+1}if(py>0&&!lab[p-w]&&g[p-w]>t){lab[p-w]=id;q[qt++]=p-w}if(py<h-1&&!lab[p+w]&&g[p+w]>t){lab[p+w]=id;q[qt++]=p+w}}
  if(qt>best){best=qt;bestId=id}}
 const fallback=()=>{const m=0.1;return{pts:[[C.iw*m,C.ih*m],[C.iw*(1-m),C.ih*m],[C.iw*(1-m),C.ih*(1-m)],[C.iw*m,C.ih*(1-m)]],auto:false}};
 if(best<w*h*0.03)return fallback();
 const pts=[];for(let y=0;y<h;y++){let a=-1,b=-1;for(let xx=0;xx<w;xx++)if(lab[y*w+xx]===bestId){if(a<0)a=xx;b=xx}if(a>=0)pts.push([a,y],[a,y+1],[b+1,y],[b+1,y+1])}
 const H=hullOf(pts);if(H.length<4)return fallback();
 const ext=[(p)=>-p[0]-p[1],(p)=>p[0]-p[1],(p)=>p[0]+p[1],(p)=>-p[0]+p[1]];
 let idx=ext.map(f=>{let bi=0;H.forEach((p,i)=>{if(f(p)>f(H[bi]))bi=i});return bi});
 const qa=ix=>Math.abs(area([...ix].sort((a,b)=>a-b).map(i=>H[i])));
 for(let pass=0;pass<4;pass++)for(let k=0;k<4;k++){let bi=idx[k],ba=qa(idx);for(let i=0;i<H.length;i++){if(idx.includes(i))continue;const t2=idx.slice();t2[k]=i;const a=qa(t2);if(a>ba){ba=a;bi=i}}idx[k]=bi}
 let quad=idx.map(i=>[H[i][0]/s,H[i][1]/s]);
 quad=orderQuad(quad);
 const qarea=Math.abs(area(quad));return{pts:quad,auto:qarea>C.iw*C.ih*0.05};
}
function orderQuad(q){const cx=q.reduce((a,p)=>a+p[0],0)/4,cy=q.reduce((a,p)=>a+p[1],0)/4;q=q.slice().sort((a,b)=>Math.atan2(a[1]-cy,a[0]-cx)-Math.atan2(b[1]-cy,b[0]-cx));let s=0;q.forEach((p,i)=>{if(p[0]+p[1]<q[s][0]+q[s][1])s=i});return q.slice(s).concat(q.slice(0,s))}
$('#autocorners').onclick=()=>{if(!C.img)return;C.quad=findCorners();if(!C.quad.auto)toast('Could not find the white area; place the corners by hand');setView('photo');if(C.quad.auto)warp()};

function detectPlate(){C.plate=null;if(C.src&&$('#useplate').checked)C.plate=findPlate(greyOf(C.src,C.iw,C.ih),C.iw,C.ih);renderPlate()}
function renderPlate(){const el=$('#platestat');if(!C.img||!$('#useplate').checked){el.textContent='';return}
 // the background's own size is a second opinion on the plate: say so when they disagree by over 2%
 let odd='';if(C.plate&&C.flat&&C.flat.plate){const Hi=m3inv(C.plate.H),q=C.quad.pts.map(p=>hApply(Hi,p[0],p[1])),len=(i,j)=>Math.hypot(q[i][0]-q[j][0],q[i][1]-q[j][1]),up=(a,b)=>a-b;
  const got=[(len(0,1)+len(2,3))/2,(len(1,2)+len(3,0))/2],set=[+$('#bgw').value,+$('#bgh').value],a=got.slice().sort(up),b=set.slice().sort(up);
  if(b[0]>0&&a.some((v,i)=>Math.abs(v/b[i]-1)>0.02))odd=` By the plate, the area between the handles is about ${got.map(v=>v.toFixed(0)).join(' × ')} mm, but the background size is set to ${set.join(' × ')} mm. If the handles are on its corners, one of the two is wrong: check the plate with calipers (its corner holes should be 120 and 80 mm apart) and measure the lit area.`}
 el.textContent=C.plate?`Plate found: ${C.plate.n} holes, fitted to within ${C.plate.err.toFixed(2)} mm. The scale and straightening come from the plate; the corner handles only mark the area to trace.`+odd:'No plate found in this photo, so the corner handles and background size set the scale.'}
// four corners that make a proper four-sided area: none on top of another, in a line, or pushed inside the rest
const quadOK=q=>q.every((p,i)=>{const a=q[(i+3)%4],b=q[(i+1)%4],ux=p[0]-a[0],uy=p[1]-a[1],vx=b[0]-p[0],vy=b[1]-p[1];return(ux*vy-uy*vx)/(Math.hypot(ux,uy)*Math.hypot(vx,vy))>0.1});
/* how the straightened view maps to the photo: from the calibration plate when there is one, otherwise from the corners */
function warpFrame(q){
 const P=C.plate&&$('#useplate').checked?C.plate:null;
 if(P){const Hi=m3inv(P.H),Q=q.map(p=>hApply(Hi,p[0],p[1])),th=Math.atan2(Q[1][1]-Q[0][1],Q[1][0]-Q[0][0]),c=Math.cos(th),s=Math.sin(th);
  // turn the plate's frame so the traced area's top edge is level, then put its corner at 0,0
  const rot=p=>[p[0]*c+p[1]*s,-p[0]*s+p[1]*c],R=Q.map(rot),xs=R.map(p=>p[0]),ys=R.map(p=>p[1]);
  const x0=Math.min(...xs),y0=Math.min(...ys),W=Math.max(...xs)-x0,Hm=Math.max(...ys)-y0;
  if(W>20&&Hm>20&&W<5000&&Hm<5000){const res=Math.min(4,Math.sqrt(5e6/(W*Hm))),ow=Math.round(W*res),oh=Math.round(Hm*res);
   const H=m3mul(m3mul(P.H,[c,-s,0,s,c,0,0,0,1]),[1/res,0,x0,0,1/res,y0,0,0,1]),g=3;
   const plate=[[-g,-g],[PLATE.w+g,-g],[PLATE.w+g,PLATE.h+g],[-g,PLATE.h+g]].map(p=>{const r=rot(p);return[r[0]-x0,r[1]-y0]});
   return{W,Hm,res,ow,oh,H,plate}}return null}
 let W=+$('#bgw').value,Hm=+$('#bgh').value;if(!(W>=5&&Hm>=5))return null;const cf=calFactor();W*=cf;Hm*=cf;
 const top=(Math.hypot(q[1][0]-q[0][0],q[1][1]-q[0][1])+Math.hypot(q[2][0]-q[3][0],q[2][1]-q[3][1]))/2,side=(Math.hypot(q[3][0]-q[0][0],q[3][1]-q[0][1])+Math.hypot(q[2][0]-q[1][0],q[2][1]-q[1][1]))/2;
 if((top>side)!==(W>Hm)&&W!==Hm)[W,Hm]=[Hm,W];
 const res=Math.min(4,Math.sqrt(5e6/(W*Hm))),ow=Math.round(W*res),oh=Math.round(Hm*res);
 return{W,Hm,res,ow,oh,H:homography([[0,0],[W*res,0],[W*res,Hm*res],[0,Hm*res]],q),plate:null};
}
// mm of the straightened view per pixel of the photo, at the middle of the view
function photoPx(H,w,h,res){const a=hApply(H,w/2,h/2),b=hApply(H,w/2+res,h/2),c=hApply(H,w/2,h/2+res);return 2/(Math.hypot(b[0]-a[0],b[1]-a[1])+Math.hypot(c[0]-a[0],c[1]-a[1]))}
function warp(){
 if(!C.img)return false;
 const q=orderQuad(C.quad.pts);C.quad.pts=q;
 if(!quadOK(q)){toast('The corner handles don\'t make a four-sided area. Put one on each corner of the white area');return false}
 const fr=warpFrame(q);if(!fr){toast(C.plate&&$('#useplate').checked?'The corner handles are too far from the calibration plate':'Type the width and height of the white background first');return false}const{W,Hm,res,ow,oh,H}=fr;
 const g=new Uint8Array(ow*oh),src=C.src,iw=C.iw,ih=C.ih;
 for(let v=0;v<oh;v++)for(let u=0;u<ow;u++){const X=u+.5,Y=v+.5,wq=H[6]*X+H[7]*Y+H[8];let x=(H[0]*X+H[1]*Y+H[2])/wq-.5,y=(H[3]*X+H[4]*Y+H[5])/wq-.5;
  if(x<0)x=0;if(y<0)y=0;if(x>iw-1.001)x=iw-1.001;if(y>ih-1.001)y=ih-1.001;const x0=x|0,y0=y|0,fx=x-x0,fy=y-y0,i=(y0*iw+x0)*4,j=i+iw*4;
  const l=k=>(src[i+k]*(1-fx)+src[i+4+k]*fx)*(1-fy)+(src[j+k]*(1-fx)+src[j+4+k]*fx)*fy;
  g[v*ow+u]=l(0)*0.3+l(1)*0.59+l(2)*0.11}
 // background normalisation (handles vignetting and soft shadows)
 const hist=new Uint32Array(256);for(let i=0;i<g.length;i++)hist[g[i]]++;const t0=otsu(hist,g.length);
 const ds=4,dw=Math.ceil(ow/ds),dh=Math.ceil(oh/ds),sv=new Float32Array(dw*dh),sm=new Float32Array(dw*dh);
 for(let v=0;v<oh;v++)for(let u=0;u<ow;u++){const k=((v/ds)|0)*dw+((u/ds)|0),val=g[v*ow+u];if(val>t0){sv[k]+=val;sm[k]+=1}}
 const R=Math.max(2,Math.round(25*res/ds)),bv=boxMean(sv,dw,dh,R),bm=boxMean(sm,dw,dh,R);
 let gm=0,gc=0;for(let i=0;i<g.length;i++)if(g[i]>t0){gm+=g[i];gc++}gm=gc?gm/gc:255;
 const bg=new Float32Array(dw*dh);for(let i=0;i<bg.length;i++)bg[i]=bm[i]>0.02?bv[i]/bm[i]:gm;
 const n=new Float32Array(ow*oh),h2=new Uint32Array(256);
 for(let v=0;v<oh;v++)for(let u=0;u<ow;u++){const b=bg[Math.min(dh-1,(v/ds)|0)*dw+Math.min(dw-1,(u/ds)|0)];const val=Math.min(1.5,g[v*ow+u]/Math.max(8,b));n[v*ow+u]=val;h2[Math.min(255,(val*170)|0)]++}
 const cl=v=>Math.min(0.9,Math.max(0.1,v/170));const o2=otsu(h2,ow*oh);
 // backlit: put the edge halfway between the tool's darkness and the panel's brightness, which resists glow eating into edges
 let ts=0,tn=0,ps=0,pn=0;for(let i=0;i<256;i++){if(i<o2){ts+=i*h2[i];tn+=h2[i]}else{ps+=i*h2[i];pn+=h2[i]}}
 const toolL=tn?ts/tn/170:0.1,panL=pn?ps/pn/170:1;const auto2=Math.min(0.85,Math.max(0.3,(toolL+panL)/2)),[a3,b3]=otsu3(h2);const auto3=cl(a3),shadowTop=cl(b3);const auto=$('#shadow').checked?auto3:auto2;
 const img=new ImageData(ow,oh);for(let i=0;i<g.length;i++){img.data[i*4]=img.data[i*4+1]=img.data[i*4+2]=g[i];img.data[i*4+3]=255}
 const fc=document.createElement('canvas');fc.width=ow;fc.height=oh;fc.getContext('2d').putImageData(img,0,0);
 const firstTime=!C.flat;if(C.flat)moveEdits(C.flat,H,res);
 C.flat={w:ow,h:oh,res,W,H:Hm,n,auto,auto2,auto3,shadowTop,canvas:fc,hom:H,plate:fr.plate,soft:photoPx(H,ow,oh,res),lit:litArea(n,ow,oh)};
 if(firstTime||!S.prefs.manualThr){$('#thr').value=auto.toFixed(2)}
 C.stale=false;labels();processFlat();drawStage();renderPlate();return true;
}
/* the straightened view is about to change scale or place (calibrated, a corner moved, another size): moves hand edits
   and outlines to where they lie in the new view, by way of the photo, so edits stay on their tool and each
   outline is recognised and keeps its name and settings */
function moveEdits(F,H,res){
 const M=m3mul(m3inv(H),F.hom),mv=([x,y])=>{const p=hApply(M,x*F.res,y*F.res);return[p[0]/res,p[1]/res]};
 if(M.some(v=>!isFinite(v)))return;
 for(const s of C.strokes){const[x,y]=s.pts[0],a=mv([x,y]),b=mv([x+1,y]),c=mv([x,y+1]);s.r*=(Math.hypot(b[0]-a[0],b[1]-a[1])+Math.hypot(c[0]-a[0],c[1]-a[1]))/2;s.pts=s.pts.map(mv)}
 for(const s of C.shapes.concat(C.lost))s.abs=s.abs.map(mv);
}
/* the outline from before (prev) that a dark region was: the one it overlaps most, as a share of the two together.
   px: the region's pixels (n of them) in a w-wide image. Returns {o, v: the share} */
function sameOutline(prev,px,n,w,res){
 const step=Math.max(1,(n/400)|0);let o=null,v=0.15;
 for(const p of prev){let k=0,hit=0;for(let i=0;i<n;i+=step){k++;const x=px[i]%w,y=(px[i]/w)|0;if(inPoly((x+.5)/res,(y+.5)/res,p.abs))hit++}
  const inter=hit/k*n/res/res,iou=inter/(n/res/res+Math.abs(area(p.abs))-inter);if(iou>v){v=iou;o=p}}
 return{o,v};
}
/* hand edits as a pixel layer: 1 added, -1 erased, 0 untouched. strokes: [{mode:'add'|'erase', r (mm), pts:[[x,y] mm]}],
   painted in order, so a later stroke wins */
function paintStrokes(strokes,w,h,res){const P=new Int8Array(w*h);
 for(const s of strokes||[]){const v=s.mode==='add'?1:-1,R=s.r*res,R2=R*R,step=Math.max(0.5,R/3);
  const dot=(cx,cy)=>{for(let y=Math.max(0,Math.floor(cy-R));y<=Math.min(h-1,Math.ceil(cy+R));y++)for(let x=Math.max(0,Math.floor(cx-R));x<=Math.min(w-1,Math.ceil(cx+R));x++){const dx=x+.5-cx,dy=y+.5-cy;if(dx*dx+dy*dy<=R2)P[y*w+x]=v}};
  const pts=s.pts.map(([x,y])=>[x*res,y*res]);dot(pts[0][0],pts[0][1]);
  for(let i=1;i<pts.length;i++){const[a,b]=[pts[i-1],pts[i]],L=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.ceil(L/step);for(let k=1;k<=n;k++)dot(a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n)}}
 return P}
/* The lit panel (or the paper) in the straightened view, so the panel's frame and the table around it are never
   traced as tools, even where the corner handles take in some of the frame or its edges don't come out straight.
   The panel is the biggest bright area; its convex hull also takes in the tools lying on it. Returns
   {in: 1 inside, per pixel; poly: the hull in pixels}, or null when no clear bright area is found. */
const LIT_CUT=0.85;
function litArea(n,w,h){
 const lab=new Uint8Array(w*h),q=new Int32Array(w*h),parts=[];let best=null;
 for(let i=0;i<w*h;i++){if(lab[i]||n[i]<LIT_CUT)continue;let qh=0,qt=0;q[qt++]=i;lab[i]=1;
  while(qh<qt){const k=q[qh++],x=k%w;for(const nb of[x>0?k-1:-1,x<w-1?k+1:-1,k>=w?k-w:-1,k+w<w*h?k+w:-1])if(nb>=0&&!lab[nb]&&n[nb]>=LIT_CUT){lab[nb]=1;q[qt++]=nb}}
  if(qt>w*h*0.03){const a={n:qt,px:q.slice(0,qt)};parts.push(a);if(!best||qt>best.n)best=a}}
 // something lying right across the panel (a long ruler) cuts it in parts: the other big ones belong to it too
 const lit=parts.filter(a=>a.n>best.n*0.1);if(lit.reduce((s,a)=>s+a.n,0)<w*h*0.3)return null;
 // hull from each row's leftmost and rightmost pixel of the area
 const lo=new Int32Array(h).fill(w),hi=new Int32Array(h).fill(-1);
 for(const a of lit)for(const k of a.px){const x=k%w,y=(k/w)|0;if(x<lo[y])lo[y]=x;if(x>hi[y])hi[y]=x}
 const pts=[];for(let y=0;y<h;y++)if(hi[y]>=0)pts.push([lo[y],y],[lo[y],y+1],[hi[y]+1,y],[hi[y]+1,y+1]);
 const poly=hullOf(pts);if(poly.length<3)return null;
 const inside=new Uint8Array(w*h);
 for(let y=0;y<h;y++){const Y=y+.5,xs=[];for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length];if((a[1]<=Y)!==(b[1]<=Y))xs.push(a[0]+(Y-a[1])*(b[0]-a[0])/(b[1]-a[1]))}
  xs.sort((a,b)=>a-b);for(let j=0;j+1<xs.length;j+=2)for(let x=Math.max(0,Math.ceil(xs[j]-.5));x<Math.min(w,Math.ceil(xs[j+1]-.5));x++)inside[y*w+x]=1}
 return{in:inside,poly};
}
function processFlat(){
 const F=C.flat,p=params(),{w,h,res,n}=F;
 const dark=new Uint8Array(w*h),mg=Math.round(p.margin*res),blk=new Uint8Array(w*h).fill(1),shadow=$('#shadow').checked;
 // what is traced: inside the lit area and at least "Ignore border" in from its edge and the view's edge
 const edge=new Uint8Array(w*h).fill(1);for(let y=mg;y<h-mg;y++)for(let x=mg;x<w-mg;x++)edge[y*w+x]=F.lit&&!F.lit.in[y*w+x]?1:0;
 if(F.lit&&mg>0){const b=boxMean(edge,w,h,mg);for(let i=0;i<edge.length;i++)edge[i]=b[i]>0?1:0}
 for(let i=0;i<w*h;i++)if(!edge[i]){dark[i]=n[i]<p.thr?1:0;blk[i]=0}
 if(F.plate){const pl=F.plate,xs=pl.map(q=>q[0]*res),ys=pl.map(q=>q[1]*res);// the plate itself is not a tool
  for(let y=Math.max(0,Math.floor(Math.min(...ys)));y<Math.min(h,Math.ceil(Math.max(...ys)));y++)for(let x=Math.max(0,Math.floor(Math.min(...xs)));x<Math.min(w,Math.ceil(Math.max(...xs)));x++)if(inPoly((x+.5)/res,(y+.5)/res,pl))dark[y*w+x]=0,blk[y*w+x]=1}
 const sr=Math.round(p.smooth*res);
 if(sr>0){const b=boxMean(dark,w,h,sr);for(let i=0;i<dark.length;i++)dark[i]=b[i]>0.5&&!blk[i]?1:0}
 // hand edits (Add / Erase brush): added pixels count as tool, erased ones never do, not even by growing through a halo
 const paint=paintStrokes(C.strokes,w,h,res);
 for(let i=0;i<w*h;i++)if(paint[i]>0){dark[i]=1;blk[i]=0;edge[i]=0}else if(paint[i]<0){dark[i]=0;blk[i]=1}
 {const ov=new ImageData(w,h),d=ov.data,top=shadow?Math.max(F.shadowTop,p.thr+0.05):p.thr;for(let i=0;i<w*h;i++){if(dark[i]){d[i*4]=29;d[i*4+1]=200;d[i*4+2]=110;d[i*4+3]=110}else if(n[i]<top){d[i*4]=255;d[i*4+1]=140;d[i*4+2]=0;d[i*4+3]=120}}
  F.ov=ov}
 const prev=C.shapes.concat(C.lost||[]),lab=new Int32Array(w*h),q=new Int32Array(w*h),minPx=p.minarea*res*res,found=[];let id=0,skipped=0;
 for(let i=0;i<w*h;i++){if(!dark[i]||lab[i])continue;id++;let qh=0,qt=0,x0=w,x1=0,y0=h,y1=0,touch=false;q[qt++]=i;lab[i]=id;
  while(qh<qt){const k=q[qh++],x=k%w,y=(k/w)|0;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;
   if(!touch&&!(paint[k]>0)&&(x===0||y===0||x===w-1||y===h-1||edge[k-1]||edge[k+1]||edge[k-w]||edge[k+w]))touch=true;
   if(x>0&&dark[k-1]&&!lab[k-1]){lab[k-1]=id;q[qt++]=k-1}if(x<w-1&&dark[k+1]&&!lab[k+1]){lab[k+1]=id;q[qt++]=k+1}if(y>0&&dark[k-w]&&!lab[k-w]){lab[k-w]=id;q[qt++]=k-w}if(y<h-1&&dark[k+w]&&!lab[k+w]){lab[k+w]=id;q[qt++]=k+w}}
  if(qt<minPx)continue;
  // touching the border: the panel's frame or something hanging off the panel, not a tool lying on it
  if(touch&&!C.showEdge){skipped++;continue}
  const bw=x1-x0+3,bh=y1-y0+3,m=new Uint8Array(bw*bh);
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)if(lab[y*w+x]===id)m[(y-y0+1)*bw+(x-x0+1)]=1;
  const same=sameOutline(prev,q,qt,w,res);
  // fill holes: flood outside from the border
  const out=new Uint8Array(bw*bh);let qh2=0,qt2=0;out[0]=1;q[qt2++]=0;
  while(qh2<qt2){const k=q[qh2++],x=k%bw,y=(k/bw)|0;for(const nb of[x>0?k-1:-1,x<bw-1?k+1:-1,y>0?k-bw:-1,y<bh-1?k+bw:-1])if(nb>=0&&!out[nb]&&!m[nb]){out[nb]=1;q[qt2++]=nb}}
  for(let k=0;k<m.length;k++)m[k]=out[k]?0:1;
  // shiny tools: trace the outer edge of the grey halo instead of the dark core (see reflective.js).
  // Each outline keeps its own setting: guessed from the photo, unless it was ticked or unticked by hand.
  const old=same.o;
  let M=m,MW=bw,MH=bh,ox=x0-1,oy=y0-1,cut=p.thr,px=qt,looks=false,refl=false;
  if(!shadow){const r=haloTrace(n,w,h,m,bw,bh,ox,oy,p.thr,res,k=>blk[k]||(dark[k]&&lab[k]!==id),F.soft);looks=r.looks;
   refl=old&&old.reflSet!=null?old.reflSet:looks;
   if(!refl&&r.notchPx>qt){M=r.notch;MW=r.bw;MH=r.bh;ox=r.ox;oy=r.oy;px=r.notchPx}
   if(refl){M=r.mask;MW=r.bw;MH=r.bh;ox=r.ox;oy=r.oy;cut=r.cut;px=r.px}
   if(M!==m){const d=F.ov.data;
    for(let y=0;y<MH;y++)for(let x=0;x<MW;x++){const X=x+ox,Y=y+oy;if(M[y*MW+x]&&X>=0&&Y>=0&&X<w&&Y<h){const k=(Y*w+X)*4;d[k]=29;d[k+1]=200;d[k+2]=110;d[k+3]=110}}}}
  const rings=traceRings(M,MW,MH);let best=null,ba=0;for(const r of rings){const a=area(r);if(a>ba){ba=a;best=r}}
  if(!best)continue;
  // subpixel outline from the grey image, then smoothed by "Outline smoothness" without shrinking or growing it
  const grey=(ix,iy)=>{const X=ix+ox,Y=iy+oy;return X<0||Y<0||X>=w||Y>=h?9:n[Y*w+X]};
  const simp=smoothRing(best,greyOff(grey,cut),p.curve*res,0.15);
  const abs=simp.map(([x,y])=>[(x+ox)/res,(y+oy)/res]);
  found.push({abs,area:px/res/res,old,iou:same.v,looks,refl,edge:touch});
 }
 {const oc=F.ovc||(F.ovc=document.createElement('canvas'));oc.width=w;oc.height=h;oc.getContext('2d').putImageData(F.ov,0,0)}
 found.sort((a,b)=>{const ca=a.abs.reduce((s,p)=>s+p[0],0)/a.abs.length,cb=b.abs.reduce((s,p)=>s+p[0],0)/b.abs.length;return ca-cb});
 // outlines that are gone for now are remembered, in case the next change brings them back
 C.lost=prev.filter(o=>!found.some(f=>f.old===o));
 C.shapes=found.map((f,i)=>{let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;for(const[x,y]of f.abs){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}
  const cx=(x0+x1)/2,cy=(y0+y1)/2,old=f.old,own=old&&!found.some(g=>g.old===old&&g.iou>f.iou);// a tool split in two: only the bigger part keeps the name
  return{abs:f.abs,cx,cy,w:x1-x0,h:y1-y0,area:f.area,name:own&&old.named?old.name:'Tool '+(i+1),named:!!(own&&old.named),saved:own?old.saved:null,
   looks:f.looks,refl:f.refl,reflSet:old?old.reflSet:null,clr:old?old.clr:null,edge:f.edge,on:old?old.on:!f.edge}});
 C.skipped=skipped;
 renderFound();
}
// an outline's clearance: its own, once its slider has been moved, otherwise the default
const clrOf=s=>s.clr!=null?s.clr:+$('#clr').value;
function renderFound(){
 $('#foundwrap').hidden=!C.flat;
 const n=C.skipped||0,edgeN=C.shapes.filter(s=>s.edge).length;
 const note=n?`<p class="hint edgenote">${n} outline${n===1?'':'s'} touching the edge of the panel ${n===1?'was':'were'} skipped: that's the panel's frame, not a tool. <button class="sm" id="showedge">Show ${n===1?'it':'them'}</button></p>`
  :C.showEdge?`<p class="hint edgenote">Outlines touching the edge of the panel are shown, unticked. <button class="sm" id="showedge">Hide them</button></p>`:'';
 $('#found').innerHTML=note+(C.shapes.length?C.shapes.map((s,i)=>`<div class="fitem ${s.on?'on':''}" data-i="${i}"><input type="checkbox" ${s.on?'checked':''} aria-label="Include outline ${i+1}"><div><input type="text" value="${esc(s.name)}" aria-label="Name"><div class="meta">#${i+1} · length ${feret(s.abs).toFixed(1)} mm · ${s.w.toFixed(1)} × ${s.h.toFixed(1)} mm${s.edge?' · touches the edge':''}</div><div class="fopts"><label class="chk"><input type="checkbox" data-refl${s.refl?' checked':''}${$('#shadow').checked?' disabled':''}> Shiny tool</label>${s.looks?`<span class="tag" title="The photo shows a grey halo around this tool${s.reflSet===false?'':', so the outline follows its outer edge'}">Looks reflective</span>`:''}<label class="clrl">Clearance <span data-clrv>${clrOf(s).toFixed(1)} mm</span><input type="range" min="0" max="5" step="0.1" value="${clrOf(s)}" data-clr aria-label="Clearance for outline ${i+1}"></label></div><div class="row" style="margin-top:6px"><div><input type="number" step="0.1" min="1" placeholder="Real length mm" aria-label="Real length of this tool in mm" data-cal></div><button class="sm" data-calbtn>Calibrate scale</button></div></div></div>`).join(''):'<p class="hint">No outlines found. Try moving the darkness cut-off, or check the corners.</p>');
 if(n||C.showEdge)$('#showedge').onclick=()=>{C.showEdge=!C.showEdge;processFlat();drawStage()};
 $('#found').querySelectorAll('.fitem').forEach(el=>{const s=C.shapes[+el.dataset.i];el.querySelector('input[type=checkbox]').onchange=e=>{s.on=e.target.checked;el.classList.toggle('on',s.on);drawStage()};el.querySelector('input[type=text]').oninput=e=>{s.name=e.target.value;s.named=true};
  el.querySelector('[data-refl]').onchange=e=>{s.reflSet=e.target.checked;processFlat();drawStage()};
  el.querySelector('[data-clr]').oninput=e=>{s.clr=+e.target.value;el.querySelector('[data-clrv]').textContent=s.clr.toFixed(1)+' mm';drawStage()};
  el.querySelector('[data-calbtn]').onclick=()=>{const real=+el.querySelector('[data-cal]').value,meas=feret(s.abs);if(C.flat.plate){toast('The calibration plate sets the scale in this photo. Untick "Use the plate" to calibrate the corners instead');return}if(!(real>0)||!(meas>0)){toast('Type the tool\'s real length first');return}const f=real/meas;if(f<0.5||f>2){toast('That is more than 2× off; check the corners and background size first');return}
   const k=$('#preset').value;setCal(k,calFactor()*f,[+$('#bgw').value,+$('#bgh').value]);savePrefs();warp();renderCal();toast(`Scale corrected by ${((f-1)*100).toFixed(2)}% and saved for this background`)}});
}
function toolPhoto(s){ // colour crop of the straightened photo around one outline, as a JPEG data URL
 const F=C.flat;if(!F||!F.hom||!C.src)return null;const H=F.hom,src=C.src,iw=C.iw,ih=C.ih;
 const pad=Math.max(5,0.08*Math.max(s.w,s.h));
 const x0=Math.max(0,s.cx-s.w/2-pad),y0=Math.max(0,s.cy-s.h/2-pad),x1=Math.min(F.W,s.cx+s.w/2+pad),y1=Math.min(F.H,s.cy+s.h/2+pad);
 const k=Math.min(F.res*2,1600/Math.max(x1-x0,y1-y0)),ow=Math.max(1,Math.round((x1-x0)*k)),oh=Math.max(1,Math.round((y1-y0)*k));
 const img=new ImageData(ow,oh),d=img.data;
 for(let j=0;j<oh;j++)for(let i=0;i<ow;i++){const X=(x0+(i+.5)/k)*F.res,Y=(y0+(j+.5)/k)*F.res,wq=H[6]*X+H[7]*Y+H[8];let x=(H[0]*X+H[1]*Y+H[2])/wq-.5,y=(H[3]*X+H[4]*Y+H[5])/wq-.5;
  if(x<0)x=0;if(y<0)y=0;if(x>iw-1.001)x=iw-1.001;if(y>ih-1.001)y=ih-1.001;const xa=x|0,ya=y|0,fx=x-xa,fy=y-ya,a=(ya*iw+xa)*4,b=a+iw*4,o=(j*ow+i)*4;
  for(let c=0;c<3;c++)d[o+c]=(src[a+c]*(1-fx)+src[a+4+c]*fx)*(1-fy)+(src[b+c]*(1-fx)+src[b+4+c]*fx)*fy;d[o+3]=255}
 const c=document.createElement('canvas');c.width=ow;c.height=oh;c.getContext('2d').putImageData(img,0,0);return c.toDataURL('image/jpeg',0.9);
}
$('#saveshapes').onclick=async()=>{
 const sel=C.shapes.filter(s=>s.on);if(!sel.length){toast('Tick at least one outline');return}
 if(C.saving)return;
 if(C.stale){if(warp()){setView('flat');toast('The corners moved, so the outlines were traced again. Check them, then save')}return}
 const p=params(),list=[];let ok=0;
 // everything is put together first: another photo may be opened while the files are written
 for(const s of sel){const pts=s.abs.map(([x,y])=>[r2(x-s.cx),r2(y-s.cy)]);
  const shp={id:'s'+uid(),name:s.name.trim()||'Tool',folder:canonFolder($('#capfolder').value),pts,w:r2(s.w),h:r2(s.h),area:r2(s.area),clr:clrOf(s),refl:!!s.refl,depth:p.dep,created:Date.now(),bg:{w:r2(C.flat.W),h:r2(C.flat.H),preset:$('#preset').value}};
  if(C.lens)shp.camera=C.lens.prof.name;
  const sig=JSON.stringify([shp.name,shp.folder,pts,shp.clr,shp.refl,shp.depth]);if(s.saved&&s.saved.sig===sig&&S.shapes.some(x=>x.id===s.saved.id))continue;
  let ph=null;if(S.mode==='disk')try{ph=toolPhoto(s)}catch(e){console.warn(e)}
  list.push({s,shp,sig,ph})}
 if(!list.length){toast('Already in the library. Change a name or an outline to save it again');return}
 C.saving=true;$('#saveshapes').disabled=true;
 try{for(const{s,shp,sig,ph}of list){
  if(ph)try{shp.photo=await DESK.savePhoto(shp.id,shp.name,ph)}catch(e){console.warn(e)}
  S.shapes.push(shp);if(await saveShape(shp)){ok++;s.saved={id:shp.id,sig}}else S.shapes=S.shapes.filter(x=>x!==shp)}
 }finally{C.saving=false;$('#saveshapes').disabled=false}
 if(ok<list.length){if(ok)toast(`Only ${ok} of ${list.length} shapes were saved. Press Save again for the rest`)}
 else toast(ok+' shape'+(ok===1?'':'s')+' saved to the library'+($('#capfolder').value.trim()?' in '+canonFolder($('#capfolder').value):''));updateCount();renderFolders();
};

function setView(v){C.view=v;$('#edittools').hidden=v!=='flat'||!C.flat;$('#vPhoto').setAttribute('aria-pressed',v==='photo');$('#vFlat').setAttribute('aria-pressed',v==='flat');$('#stagehint').textContent=v==='photo'?'Drag the four handles onto the corners of the glowing or white area itself, not the panel frame, then open the straightened view.':'Tap an outline to tick or untick it, or pick Add or Erase and paint over the picture to fix an outline. The grid is 10 mm.';drawStage()}
/* outline tools on the straightened view: Tick (tap an outline), Add and Erase (paint with the brush) */
C.tool='pick';C.strokes=[];C.stroke=null;
function editState(){$('#editundo').disabled=$('#editclear').disabled=!C.strokes.length;cv.style.touchAction=C.view==='flat'&&C.tool!=='pick'?'none':''}
document.querySelectorAll('#edittools [data-tool]').forEach(b=>b.onclick=()=>{C.tool=b.dataset.tool;document.querySelectorAll('#edittools [data-tool]').forEach(o=>o.setAttribute('aria-pressed',o===b));editState()});
$('#brush').oninput=()=>{$('#brushv').textContent=(+$('#brush').value)+' mm'};
$('#editundo').onclick=()=>{C.strokes.pop();editState();if(C.flat){processFlat();drawStage()}};
$('#editclear').onclick=()=>{C.strokes=[];editState();if(C.flat){processFlat();drawStage()}};
$('#vPhoto').onclick=()=>setView('photo');
$('#vFlat').onclick=()=>{if(C.img&&warp())setView('flat')};

let stageScale=1;
function drawStage(){
 if($('#tab-capture').hidden)return;
 const box=$('#stage').clientWidth||600;
 if(!C.img){cv.width=box;cv.height=340;ctx.fillStyle='#0b0b0b';ctx.fillRect(0,0,cv.width,cv.height);return}
 const dpr=window.devicePixelRatio||1;
 if(C.view==='photo'){
  const sc=box/C.iw;stageScale=sc;cv.width=Math.round(box*dpr);cv.height=Math.round(C.ih*sc*dpr);cv.style.height=(C.ih*sc)+'px';
  ctx.setTransform(dpr*sc,0,0,dpr*sc,0,0);ctx.drawImage(C.img,0,0);
  const q=C.quad.pts;ctx.lineWidth=2/sc;ctx.strokeStyle='#b8f5d0';ctx.beginPath();q.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));ctx.closePath();ctx.stroke();
  if(C.plate&&$('#useplate').checked){ctx.strokeStyle='#e0483e';ctx.lineWidth=2/sc;for(const h of C.plate.holes){ctx.beginPath();ctx.arc(h[0],h[1],6/sc,0,7);ctx.stroke()}}
  q.forEach((p,i)=>{ctx.beginPath();ctx.arc(p[0],p[1],11/sc,0,7);ctx.fillStyle=C.drag===i?'#fff':'rgba(184,245,208,.35)';ctx.fill();ctx.lineWidth=2.5/sc;ctx.strokeStyle='#b8f5d0';ctx.stroke();ctx.beginPath();ctx.arc(p[0],p[1],1.5/sc,0,7);ctx.fillStyle='#000';ctx.fill()});
  if(C.drag>=0){ // loupe
   const p=q[C.drag],L=150/sc,Z=4;ctx.setTransform(dpr,0,0,dpr,0,0);const lx=p[0]*sc<box/2?box-170:20,ly=16;
   ctx.save();ctx.beginPath();ctx.rect(lx,ly,150,150);ctx.clip();ctx.imageSmoothingEnabled=false;
   const sw=150/(sc*Z);ctx.drawImage(C.img,p[0]-sw/2,p[1]-sw/2,sw,sw,lx,ly,150,150);
   ctx.restore();ctx.strokeStyle='#b8f5d0';ctx.lineWidth=2;ctx.strokeRect(lx,ly,150,150);ctx.beginPath();ctx.moveTo(lx+75,ly+60);ctx.lineTo(lx+75,ly+90);ctx.moveTo(lx+60,ly+75);ctx.lineTo(lx+90,ly+75);ctx.strokeStyle='#e0483e';ctx.stroke();
  }
  return;
 }
 const F=C.flat;if(!F)return;const sc=box/F.W;stageScale=sc;cv.width=Math.round(box*dpr);cv.height=Math.round(F.H*sc*dpr);cv.style.height=(F.H*sc)+'px';
 ctx.setTransform(dpr*sc/F.res,0,0,dpr*sc/F.res,0,0);ctx.imageSmoothingEnabled=true;ctx.drawImage(F.canvas,0,0);if(F.ovc)ctx.drawImage(F.ovc,0,0);
 ctx.setTransform(dpr*sc,0,0,dpr*sc,0,0);
 ctx.strokeStyle='rgba(120,120,120,.35)';ctx.lineWidth=0.3;ctx.beginPath();for(let x=10;x<F.W;x+=10){ctx.moveTo(x,0);ctx.lineTo(x,F.H)}for(let y=10;y<F.H;y+=10){ctx.moveTo(0,y);ctx.lineTo(F.W,y)}ctx.stroke();
 const mg=+$('#margin').value;
 ctx.setLineDash([2,2]);ctx.strokeStyle='rgba(224,72,62,.7)';ctx.lineWidth=0.5;ctx.strokeRect(mg,mg,F.W-2*mg,F.H-2*mg);
 if(F.lit){ctx.beginPath();F.lit.poly.forEach((p,k)=>k?ctx.lineTo(p[0]/F.res,p[1]/F.res):ctx.moveTo(p[0]/F.res,p[1]/F.res));ctx.closePath();ctx.stroke()}
 if(F.plate){ctx.strokeStyle='rgba(60,120,220,.9)';ctx.lineWidth=Math.max(0.5,1.6/sc);ctx.beginPath();F.plate.forEach((p,k)=>k?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));ctx.closePath();ctx.stroke()}
 ctx.setLineDash([]);
 C.shapes.forEach((s,i)=>{ctx.beginPath();s.abs.forEach((p,k)=>k?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));ctx.closePath();
  const clr=clrOf(s);if(s.on){ctx.lineJoin='round';ctx.lineWidth=clr*2;ctx.strokeStyle='rgba(184,245,208,.55)';if(clr>0)ctx.stroke();ctx.fillStyle='rgba(184,245,208,.25)';ctx.fill()}
  ctx.lineWidth=Math.max(0.5,1.6/sc);ctx.strokeStyle=s.on?'#1d8f55':'#e0483e';ctx.stroke();
  ctx.font=`700 ${14/sc}px Inter,sans-serif`;ctx.fillStyle=s.on?'#0b6b3a':'#e0483e';ctx.textAlign='center';ctx.fillText('#'+(i+1),s.cx,s.cy-s.h/2-4/sc)});
}
function stagePt(e){const r=cv.getBoundingClientRect();return[(e.clientX-r.left)/stageScale,(e.clientY-r.top)/stageScale]}
const strokeDot=(x,y)=>{const s=C.stroke;ctx.beginPath();ctx.arc(x,y,s.r,0,7);ctx.fillStyle=s.mode==='add'?'rgba(29,200,110,.55)':'rgba(224,72,62,.45)';ctx.fill()};
cv.addEventListener('pointerdown',e=>{if(!C.img)return;const[x,y]=stagePt(e);
 if(C.view==='flat'&&C.flat&&C.tool!=='pick'){C.stroke={mode:C.tool,r:+$('#brush').value/2,pts:[[x,y]]};cv.setPointerCapture(e.pointerId);strokeDot(x,y);e.preventDefault();return}
 if(C.view==='photo'){let bi=-1,bd=40/stageScale;C.quad.pts.forEach((p,i)=>{const d=Math.hypot(p[0]-x,p[1]-y);if(d<bd){bd=d;bi=i}});if(bi>=0){C.drag=bi;cv.setPointerCapture(e.pointerId);drawStage()}}
 else{for(let i=C.shapes.length-1;i>=0;i--)if(inPoly(x,y,C.shapes[i].abs)){C.shapes[i].on=!C.shapes[i].on;renderFound();drawStage();break}}});
cv.addEventListener('pointermove',e=>{if(C.stroke){const[x,y]=stagePt(e),p=C.stroke.pts[C.stroke.pts.length-1];if(Math.hypot(x-p[0],y-p[1])>=C.stroke.r/4){C.stroke.pts.push([x,y]);strokeDot(x,y)}return}
 if(C.drag<0)return;const[x,y]=stagePt(e);C.quad.pts[C.drag]=[Math.max(0,Math.min(C.iw,x)),Math.max(0,Math.min(C.ih,y))];drawStage()});
const endDrag=()=>{if(C.stroke){C.strokes.push(C.stroke);C.stroke=null;editState();processFlat();drawStage();return}
 if(C.drag>=0){C.drag=-1;C.quad.auto=true;C.stale=!!C.flat;drawStage()}};
cv.addEventListener('pointerup',endDrag);cv.addEventListener('pointercancel',endDrag);
new ResizeObserver(()=>{drawStage();drawBoard()}).observe(document.body);

$('#useplate').onchange=()=>{S.prefs.usePlate=$('#useplate').checked;savePrefs();if(!C.img)return;if($('#useplate').checked&&!C.plate)detectPlate();else renderPlate();warp();setView(C.view)};
