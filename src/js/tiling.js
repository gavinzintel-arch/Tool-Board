/* ---------- tiling ---------- */
function bedPrefs(){const b=S.prefs.bed||{};return{w:b.w||325,h:b.h||325,dove:b.dove!==false,gap:b.gap!=null?Math.min(b.gap,1.5):0.3,size:Math.min(40,Math.max(6,b.size||12))}} // the limits the form gives; past them a joint can't hold
function coverage(){ // 1 px per mm mask of everything cut or raised
 const w=Math.ceil(B.w)+1,h=Math.ceil(B.h)+1,oc=document.createElement('canvas');oc.width=w;oc.height=h;const x=oc.getContext('2d',{willReadFrequently:true});
 for(const it of B.items)drawPocket(x,it);const d=x.getImageData(0,0,w,h).data,m=new Uint8Array(w*h);for(let k=0;k<w*h;k++)m[k]=d[k*4+3]>60?1:0;
 const I=new Int32Array((w+1)*(h+1));for(let y=0;y<h;y++){let r=0;for(let xx=0;xx<w;xx++){r+=m[y*w+xx];I[(y+1)*(w+1)+xx+1]=I[y*(w+1)+xx+1]+r}}
 return(x0,y0,x1,y1)=>{x0=Math.max(0,Math.min(w,Math.floor(x0)));x1=Math.max(0,Math.min(w,Math.ceil(x1)));y0=Math.max(0,Math.min(h,Math.floor(y0)));y1=Math.max(0,Math.min(h,Math.ceil(y1)));if(x1<=x0||y1<=y0)return 0;const W=w+1;return I[y1*W+x1]-I[y0*W+x1]-I[y1*W+x0]+I[y0*W+x0]}}
function tilePlan(){
 const P=bedPrefs(),L=P.dove?P.size:0,head=P.size*1.8,neck=P.size*1.1;
 const maxW=P.w-L-2,maxH=P.h-L-2;
 if(B.w<=P.w&&B.h<=P.h)return{P,L,head,neck,xs:[0,B.w],ys:[0,B.h],tabs:[],n:1,fits:true};
 if(maxW<20||maxH<20)return{P,L,head,neck,xs:[0,B.w],ys:[0,B.h],tabs:[],n:1,fits:false};
 const cov=coverage();
 const seams1=(n,len,max,band,line)=>{const out=[0];const even=len/n,slack=Math.max(0,(max-even)/2),min=Math.min(even,L+15);let cut=0;// min: no strips too thin to hold a joint
  for(let i=1;i<n;i++){const e=i*even;let best=e,bc=1e18;for(let p=Math.ceil(e-slack);p<=e+slack;p+=0.5){if(p-out[i-1]>max||p-out[i-1]<min||len-p<min)continue;const c=line(p-band,p+band)*10+Math.abs(p-e);if(c<bc){bc=c;best=p}}best=Math.round(best*2)/2;out.push(best);cut+=line(best-1,best+1)}
  out.push(len);out.cut=cut;return out};
 const seams=(len,max,band,line)=>{const n=Math.ceil(len/max),a=seams1(n,len,max,band,line);if(!a.cut)return a;const b=seams1(n+1,len,max,band,line);return b.cut===0?b:a};
 const xs=B.w>P.w?seams(B.w,maxW,L+3,(a,b)=>cov(a,0,b,B.h)):[0,B.w];
 const ys=B.h>P.h?seams(B.h,maxH,L+3,(a,b)=>cov(0,a,B.w,b)):[0,B.h];
 const tabs=[];
 if(P.dove){
  const place=(p0,p1,foot,first=0)=>{const len=p1-p0,edge=head/2+6;if(len<head+12)return[];const n=Math.max(1,Math.round(len/100)),res=[];// heads stay 3 mm apart, or what is between them breaks off
   for(let k=0;k<n;k++){const e=p0+len*(k+0.5)/n,lo=Math.max(p0+Math.max(edge,first),e-len/n/2+head/2),hi=Math.min(p1-edge,e+len/n/2-head/2);let best=null,bc=1e18;for(let c=lo;c<=hi;c+=1){if(res.length&&c<res[res.length-1]+head+3)continue;const v=foot(c)*10+Math.abs(c-e);if(v<bc){bc=v;best=c}}if(best!=null)res.push(best)}return res};
  for(let i=1;i<xs.length-1;i++)for(let j=0;j<ys.length-1;j++)for(const c of place(ys[j],ys[j+1],c=>cov(xs[i]-2,c-head/2,xs[i]+L+2,c+head/2)))tabs.push({v:true,at:xs[i],c,i,j});
  // two sockets that meet near a piece's corner would cut the corner off: move the second one clear of the first
  const clear=(i,j)=>tabs.some(t=>t.v&&t.i===i&&t.j===j&&t.c-head/2<ys[j]+L+4)?L+4+head/2:0;
  for(let j=1;j<ys.length-1;j++)for(let i=0;i<xs.length-1;i++)for(const c of place(xs[i],xs[i+1],c=>cov(c-head/2,ys[j]-2,c+head/2,ys[j]+L+2),clear(i,j)))tabs.push({v:false,at:ys[j],c,i,j});
 }
 const cuts=(xs.cut||0)+(ys.cut||0);
 return{P,L,head,neck,xs,ys,tabs,cuts,n:(xs.length-1)*(ys.length-1),fits:true};
}
const tileName=(i,j)=>(j>25?String.fromCharCode(64+Math.floor(j/26)):'')+String.fromCharCode(65+j%26)+(i+1);
function tabPoly(t,L,head,neck,grow,base){ // dovetail on a seam; male side is left (vertical seam) or top (horizontal seam); every face moves out by grow
 const k=(head-neck)/2/(L||1),e=neck/2+grow*Math.hypot(1,k),s0=t.at+base,s1=t.at+L+grow,a=e+k*base,b=e+k*(L+grow);
 const pts=[[s0,t.c-a],[s1,t.c-b],[s1,t.c+b],[s0,t.c+a]];return t.v?pts:pts.map(([u,v])=>[v,u])}
function tileShape(plan,i,j){ // returns {x0,y0,x1,y1, draw(ctx)} in board mm
 const{xs,ys,tabs,L,head,neck}=plan,g=plan.P.gap/2,nx=xs.length-1,ny=ys.length-1;
 const x0=xs[i]+(i>0?g:0),x1=xs[i+1]-(i<nx-1?g:0),y0=ys[j]+(j>0?g:0),y1=ys[j+1]-(j<ny-1?g:0);
 const male=tabs.filter(t=>t.v?(t.i===i+1&&t.j===j):(t.i===i&&t.j===j+1)),fem=tabs.filter(t=>t.v?(t.i===i&&t.j===j):(t.i===i&&t.j===j));
 const poly=(x,pts)=>{x.beginPath();pts.forEach((p,k)=>k?x.lineTo(p[0],p[1]):x.moveTo(p[0],p[1]));x.closePath();x.fill()};
 return{name:tileName(i,j),i,j,x0,y0,x1:x1+(male.some(t=>t.v)?L:0),y1:y1+(male.some(t=>!t.v)?L:0),male,fem,
  draw(x){x.fillStyle='#000';x.fillRect(x0,y0,x1-x0,y1-y0);for(const t of male)poly(x,tabPoly(t,L,head,neck,-g,-g-0.5));
   x.save();x.globalCompositeOperation='destination-out';for(const t of fem)poly(x,tabPoly(t,L,head,neck,g,-1));x.restore()}};
}
