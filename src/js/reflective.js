/* ---------- shiny (reflective) tools ----------
 A polished tool on the light panel mirrors the panel along its rounded sides. In the photo its edge then
 shows as a grey band (a halo) around the dark core, and highlights show as bright streaks inside it.
 The normal cut-off puts the outline on the dark core, inside the halo, so the pocket comes out too small.
 haloTrace grows the tool outward from its core through the halo, up to HALO_MAX mm, so the outline
 lands where the halo meets the panel, and fills the streaks. It also measures how wide the halo is and
 how much of the tool is streaked, which is how a tool is guessed to be shiny. */
const HALO_CUT=0.9,   // brightness (panel = 1) below which a pixel next to the tool still counts as tool
 HALO_MAX=4,          // mm the outline may grow past the dark core
 HALO_LOOKS=0.6,      // mean halo width (mm) above which a tool looks shiny
 HALO_STREAKS=0.03,   // share of the tool that is streaked; with a halo of half HALO_LOOKS, also looks shiny
 NOTCH=6;             // mm: on any tool, grey notches up to twice this wide in the dark outline are filled in
/* n: brightness, normalised to the panel (w × h). core: the tool's mask (1 = tool, holes filled), bw × bh,
   whose top-left pixel is at ox,oy in n. blocked(k): true for pixels of n that must not be grown into
   (other tools, the border, the calibration plate). thr: the darkness cut-off. res: pixels per mm.
   soft: mm per pixel of the photo itself. A small photo blurs every edge over a pixel or so, which is not a halo.
   Returns the grown mask in a bigger box (mask, bw, bh, ox, oy), its pixel count, the cut-off for tracing
   its edge, the mean halo width in mm, the streaked share, and looks (whether it looks shiny).
   notch is the same box for a tool traced normally: the dark core with notches filled where a shiny part
   (a polished blade or nose on a plastic tool) meets the edge. Only grey pixels the halo reaches that lie in
   a gap of the core no wider than 2 × NOTCH mm are added, so straight and convex edges don't move. */
function haloTrace(n,w,h,core,cw,ch,cox,coy,thr,res,blocked,soft=0){
 // the box leaves room around the core for the growth (G) and for the notch closing (NOTCH), which needs a margin
 const cut=Math.max(thr,HALO_CUT),G=Math.ceil(HALO_MAX*res),P=Math.max(G,Math.ceil(NOTCH*res))+2,bw=cw+2*P,bh=ch+2*P,ox=cox-P,oy=coy-P;
 const m=new Uint8Array(bw*bh),dist=new Int32Array(bw*bh).fill(-1),q=new Int32Array(bw*bh);let qt=0,coreA=0,perim=0,streak=0,inner=0;
 const nAt=k=>{const X=k%bw+ox,Y=((k/bw)|0)+oy;return X<0||Y<0||X>=w||Y>=h?9:n[Y*w+X]};
 for(let y=0;y<ch;y++)for(let x=0;x<cw;x++){if(!core[y*cw+x])continue;const k=(y+P)*bw+x+P;m[k]=1;dist[k]=0;q[qt++]=k;coreA++;
  const edge=!(x>0&&core[y*cw+x-1]&&x<cw-1&&core[y*cw+x+1]&&y>0&&core[(y-1)*cw+x]&&y<ch-1&&core[(y+1)*cw+x]);
  if(edge)perim++;else{inner++;const v=nAt(k);if(v>=thr&&v<cut)streak++}}
 // grow outward, a pixel ring at a time, through pixels darker than the halo cut-off
 let qh=0;
 while(qh<qt){const k=q[qh++],d=dist[k];if(d>=G)continue;const x=k%bw,y=(k/bw)|0;
  for(const nb of[x>0?k-1:-1,x<bw-1?k+1:-1,y>0?k-bw:-1,y<bh-1?k+bw:-1]){if(nb<0||dist[nb]>=0)continue;
   const X=nb%bw+ox,Y=((nb/bw)|0)+oy;if(X<0||Y<0||X>=w||Y>=h)continue;const K=Y*w+X;
   if(n[K]>=cut||blocked(K)){dist[nb]=-2;continue}
   dist[nb]=d+1;m[nb]=1;q[qt++]=nb}}
 const grown=qt,reach=m.slice();
 // fill what the halo now closes in: streaks that reached the edge and any other gaps
 const out=new Uint8Array(bw*bh);let a=0,b=0;
 for(let x=0;x<bw;x++)for(const y of[0,bh-1]){const k=y*bw+x;if(!m[k]&&!out[k]){out[k]=1;q[b++]=k}}
 for(let y=0;y<bh;y++)for(const x of[0,bw-1]){const k=y*bw+x;if(!m[k]&&!out[k]){out[k]=1;q[b++]=k}}
 while(a<b){const k=q[a++],x=k%bw,y=(k/bw)|0;for(const nb of[x>0?k-1:-1,x<bw-1?k+1:-1,y>0?k-bw:-1,y<bh-1?k+bw:-1])if(nb>=0&&!out[nb]&&!m[nb]){out[nb]=1;q[b++]=nb}}
 let px=0;for(let k=0;k<m.length;k++){m[k]=out[k]?0:1;px+=m[k]}
 const haloW=perim?(grown-coreA)/perim/res:0,streaks=inner?streak/inner:0;
 // notches: the core closed with a NOTCH-mm square (grow, then shrink), kept only where the halo reached
 const c0=new Uint8Array(bw*bh);for(let y=0;y<ch;y++)for(let x=0;x<cw;x++)if(core[y*cw+x])c0[(y+P)*bw+x+P]=1;
 const r=Math.max(1,Math.round(NOTCH*res)),d1=boxMean(c0,bw,bh,r),dil=new Uint8Array(bw*bh);for(let k=0;k<dil.length;k++)dil[k]=d1[k]>0?1:0;
 const d2=boxMean(dil,bw,bh,r),notch=new Uint8Array(bw*bh);let npx=0;
 for(let k=0;k<notch.length;k++){notch[k]=c0[k]||(reach[k]&&d2[k]>0.9999)?1:0}
 {const o=new Uint8Array(bw*bh);let a2=0,b2=0;const Q=new Int32Array(bw*bh);
  for(let k=0;k<bw*bh;k++){const x=k%bw,y=(k/bw)|0;if((x===0||y===0||x===bw-1||y===bh-1)&&!notch[k]){o[k]=1;Q[b2++]=k}}
  while(a2<b2){const k=Q[a2++],x=k%bw,y=(k/bw)|0;for(const nb of[x>0?k-1:-1,x<bw-1?k+1:-1,y>0?k-bw:-1,y<bh-1?k+bw:-1])if(nb>=0&&!o[nb]&&!notch[nb]){o[nb]=1;Q[b2++]=nb}}
  for(let k=0;k<notch.length;k++){notch[k]=o[k]?0:1;npx+=notch[k]}}
 return{mask:m,bw,bh,ox,oy,px,cut,haloW,streaks,notch,notchPx:npx,looks:haloW>=Math.max(HALO_LOOKS,1.3*soft)||(haloW>=Math.max(HALO_LOOKS/2,1.3*soft)&&streaks>=HALO_STREAKS)};
}
