/* ---------- downloads ---------- */
let dl=null;
async function saveFile(name,data,mime){
 if(DESK){try{if(data instanceof Blob)data=await data.arrayBuffer();if(data instanceof ArrayBuffer)data=new Uint8Array(data);const where=await DESK.saveFile(name,data);if(where)toast('Saved '+where);return!!where}catch(e){toast('Could not save: '+e.message);return false}}
 if(window.claude&&claude.use&&!dl){try{dl=await claude.use('downloads')}catch(e){}}
 if(dl){try{await dl.save({filename:name,data});return true}catch(e){if(e.code==='declined')return false;toast('Download unavailable here ('+(e.code||'error')+')');return false}}
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type:mime}));a.download=name;document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},2000);return true;
}

/* ---------- tabs ---------- */
function showTab(t){if($('#tab-'+t).hidden)window.scrollTo(0,0);document.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-selected',b.dataset.tab===t));for(const s of['capture','library','board','cameras'])$('#tab-'+s).hidden=s!==t;if(t==='library')renderLib();if(t==='board'){renderAddList();drawBoard()}if(t==='capture')drawStage();if(t==='cameras')renderCameras()}
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>showTab(b.dataset.tab));

