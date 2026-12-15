/* ---------- presets ---------- */
const BASE_PRESETS=[{id:'panel',name:'Light panel',w:550,h:550},{id:'letter',name:'Letter 8.5×11 in',w:215.9,h:279.4},{id:'legal',name:'Legal 8.5×14 in',w:215.9,h:355.6},{id:'tabloid',name:'Tabloid 11×17 in',w:279.4,h:431.8},{id:'a4',name:'A4',w:210,h:297},{id:'a3',name:'A3',w:297,h:420},{id:'custom',name:'Custom size',w:200,h:200}];
function presets(){const over=S.prefs.presets||{};const extra=(S.prefs.userPresets||[]);return BASE_PRESETS.map(p=>({...p,...(over[p.id]||{})})).concat(extra)}
function renderPresets(){const cur=S.prefs.preset||'panel';const ps=presets();$('#preset').innerHTML=ps.map(p=>`<option value="${esc(p.id)}">${esc(p.name)} · ${r2(p.w)} × ${r2(p.h)} mm</option>`).join('');$('#preset').value=ps.some(p=>p.id===cur)?cur:'panel';applyPreset(false)}
function calFactor(){return(S.prefs.cal||{})[$('#preset').value]||1}
function renderCal(){const f=calFactor(),el=$('#calhint');if(Math.abs(f-1)<1e-6){el.innerHTML='';return}el.innerHTML=`Scale correction from calibration: ${(f>1?'+':'')+((f-1)*100).toFixed(2)}% (outlines are measured as if this background were ${r2(+$('#bgw').value*f)} × ${r2(+$('#bgh').value*f)} mm). <button class="sm" id="calreset">Reset</button>`;$('#calreset').onclick=()=>{const c={...(S.prefs.cal||{})};delete c[$('#preset').value];S.prefs.cal=c;savePrefs();renderCal();if(C.flat)warp()}}
function applyPreset(save){const p=presets().find(p=>p.id===$('#preset').value);if(!p)return;$('#bgw').value=r2(p.w);$('#bgh').value=r2(p.h);S.prefs.preset=p.id;if(save)savePrefs();$('#panelhint').hidden=p.id!=='panel';if(!shadowSet)$('#shadow').checked=p.id!=='panel';$('#delpreset').disabled=!p.user;renderCal();if(C.flat)warp()}
$('#preset').onchange=()=>applyPreset(true);
for(const id of['bgw','bgh'])$('#'+id).onchange=()=>{if(C.flat)warp()};
$('#savepreset').onclick=()=>{const id=$('#preset').value,w=+$('#bgw').value,h=+$('#bgh').value;if(!(w>0&&h>0))return;const base=BASE_PRESETS.find(p=>p.id===id);
 if(base&&id!=='custom'){S.prefs.presets={...(S.prefs.presets||{}),[id]:{w,h}};toast(base.name+' saved as '+w+' × '+h+' mm')}
 else{const name=`Custom ${w}×${h}`;const np={id:'u'+uid(),name,w,h,user:true};S.prefs.userPresets=(S.prefs.userPresets||[]).concat(np);S.prefs.preset=np.id;toast('Preset saved')}
 savePrefs();renderPresets()};
$('#delpreset').onclick=()=>{const id=$('#preset').value;S.prefs.userPresets=(S.prefs.userPresets||[]).filter(p=>p.id!==id);S.prefs.preset='panel';savePrefs();renderPresets()};

