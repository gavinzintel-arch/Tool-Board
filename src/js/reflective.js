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
 HALO_STREAKS=0.03;   // share of the tool that is streaked; with a halo of half HALO_LOOKS, also looks shiny
/* n: brightness, normalised to the panel (w × h). core: the tool's mask (1 = tool, holes filled), bw × bh,
   whose top-left pixel is at ox,oy in n. blocked(k): true for pixels of n that must not be grown into
   (other tools, the border, the calibration plate). thr: the darkness cut-off. res: pixels per mm.
   Returns the grown mask in a bigger box (mask, bw, bh, ox, oy), its pixel count, the cut-off for tracing
   its edge, the mean halo width in mm, the streaked share, and looks (whether it looks shiny). */
function haloTrace(n,w,h,core,cw,ch,cox,coy,thr,res,blocked){
 const cut=Math.max(thr,HALO_CUT),G=Math.ceil(HALO_MAX*res),bw=cw+2*G,bh=ch+2*G,ox=cox-G,oy=coy-G;
 const m=new Uint8Array(bw*bh),dist=new Int32Array(bw*bh).fill(-1),q=new Int32Array(bw*bh);let qt=0,coreA=0,perim=0,streak=0,inner=0;
 const nAt=k=>{const X=k%bw+ox,Y=((k/bw)|0)+oy;return X<0||Y<0||X>=w||Y>=h?9:n[Y*w+X]};
 for(let y=0;y<ch;y++)for(let x=0;x<cw;x++){if(!core[y*cw+x])continue;const k=(y+G)*bw+x+G;m[k]=1;dist[k]=0;q[qt++]=k;coreA++;
  const edge=!(x>0&&core[y*cw+x-1]&&x<cw-1&&core[y*cw+x+1]&&y>0&&core[(y-1)*cw+x]&&y<ch-1&&core[(y+1)*cw+x]);
  if(edge)perim++;else{inner++;const v=nAt(k);if(v>=thr&&v<cut)streak++}}
 // grow outward, a pixel ring at a time, through pixels darker than the halo cut-off
 let qh=0;
 while(qh<qt){const k=q[qh++],d=dist[k];if(d>=G)continue;const x=k%bw,y=(k/bw)|0;
  for(const nb of[x>0?k-1:-1,x<bw-1?k+1:-1,y>0?k-bw:-1,y<bh-1?k+bw:-1]){if(nb<0||dist[nb]>=0)continue;
   const X=nb%bw+ox,Y=((nb/bw)|0)+oy;if(X<0||Y<0||X>=w||Y>=h)continue;const K=Y*w+X;
   if(n[K]>=cut||blocked(K)){dist[nb]=-2;continue}
   dist[nb]=d+1;m[nb]=1;q[qt++]=nb}}
 const grown=qt;
 // fill what the halo now closes in: streaks that reached the edge and any other gaps
 const out=new Uint8Array(bw*bh);let a=0,b=0;
 for(let x=0;x<bw;x++)for(const y of[0,bh-1]){const k=y*bw+x;if(!m[k]&&!out[k]){out[k]=1;q[b++]=k}}
 for(let y=0;y<bh;y++)for(const x of[0,bw-1]){const k=y*bw+x;if(!m[k]&&!out[k]){out[k]=1;q[b++]=k}}
 while(a<b){const k=q[a++],x=k%bw,y=(k/bw)|0;for(const nb of[x>0?k-1:-1,x<bw-1?k+1:-1,y>0?k-bw:-1,y<bh-1?k+bw:-1])if(nb>=0&&!out[nb]&&!m[nb]){out[nb]=1;q[b++]=nb}}
 let px=0;for(let k=0;k<m.length;k++){m[k]=out[k]?0:1;px+=m[k]}
 const haloW=perim?(grown-coreA)/perim/res:0,streaks=inner?streak/inner:0;
 return{mask:m,bw,bh,ox,oy,px,cut,haloW,streaks,looks:haloW>=HALO_LOOKS||(haloW>=HALO_LOOKS/2&&streaks>=HALO_STREAKS)};
}
