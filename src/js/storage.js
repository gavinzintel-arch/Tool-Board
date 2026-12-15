/* ---------- storage ---------- */
const S={mode:'local',db:null,uid:null,shapes:[],boards:[],prefs:{}};
const LS={get(k,d){try{const v=localStorage.getItem('tbm.'+k);return v?JSON.parse(v):d}catch(e){return d}},set(k,v){try{localStorage.setItem('tbm.'+k,JSON.stringify(v))}catch(e){}}};
function setStore(txt){$('#store').textContent=txt}
const DESK=window.tbmDesktop||null; // set by the Windows desktop app (desktop/preload.js)
function useDisk(d){S.mode='disk';S.folder=d.folder;S.shapes=d.shapes||[];S.diskFolders=d.folders||[];S.boards=d.boards||[];S.prefs=d.prefs||{};$('#diskbar').hidden=false;$('#diskpath').textContent=d.folder;setStore(d.portable?'Storage: portable folder beside the app':'Storage: folder on this PC')}
async function initStore(){
 if(DESK){
  try{
   const d=await DESK.load();useDisk(d);
   // first run: carry over anything saved in this app's browser storage
   if(!d.shapes.length&&!d.boards.length){const ls=LS.get('shapes',[]),lb=LS.get('boards',[]);if(ls.length||lb.length){S.shapes=ls;S.boards=lb;S.prefs={...LS.get('prefs',{}),...S.prefs};for(const x of ls)await DESK.saveShape(x);for(const b of lb)await DESK.saveBoard(b);await DESK.savePrefs(S.prefs)}}
  }catch(e){console.error(e);S.shapes=LS.get('shapes',[]);S.boards=LS.get('boards',[]);S.prefs=LS.get('prefs',{});setStore('Storage: library folder unavailable');toast('Could not open the library folder: '+e.message)}
  afterLoad();return;
 }
 S.shapes=LS.get('shapes',[]);S.boards=LS.get('boards',[]);S.prefs=LS.get('prefs',{});
 setStore('Storage: this browser');afterLoad();
 try{
  if(!window.claude||!claude.use)return;
  const [db,user]=await Promise.all([claude.use('db'),claude.use('user')]);
  const id=user?await user.id():null;
  if(!db||!id)return;
  const base=db.doc('data/users/'+id+'/lib');
  const cols={shapes:base.collection('shapes'),boards:base.collection('boards')},prefs=db.doc('data/users/'+id+'/prefs');
  setStore('Storage: loading your account…');
  const tm=new Promise((_,rej)=>setTimeout(()=>rej(new Error('timeout')),12000));
  const [sh,bo,pr]=await Promise.race([Promise.all([cols.shapes.get(),cols.boards.get(),prefs.get()]),tm]);
  S.db=db;S.cols=cols;S.prefsDoc=prefs;S.mode='db';
  const dbShapes=sh.docs.map(d=>({...d.data(),id:d.id})),dbBoards=bo.docs.map(d=>({...d.data(),id:d.id}));
  // carry over anything saved only in this browser before account storage worked
  const have=new Set(dbShapes.map(s=>s.id));const extra=S.shapes.filter(s=>!have.has(s.id));
  const haveB=new Set(dbBoards.map(s=>s.id));const extraB=S.boards.filter(b=>!haveB.has(b.id)&&b.items&&b.items.length);
  S.shapes=dbShapes.concat(extra);S.boards=dbBoards.concat(extraB);
  if(pr.exists)S.prefs={...S.prefs,...pr.data()};
  for(const s of extra)await saveShape(s,true);for(const b of extraB)await saveBoard(b);
  setStore('Storage: your Claude account');afterLoad();
 }catch(e){setStore(S.mode==='db'?'Storage: your Claude account':'Storage: this browser only');console.warn(e)}
}
async function saveShape(s,quiet){
 if(S.mode==='disk'){try{await DESK.saveShape(s)}catch(e){toast('Could not save to the library folder: '+e.message);return false}return true}
 if(S.mode==='db'){try{await S.cols.shapes.doc(s.id).set(s)}catch(e){toast('Could not save to your account: '+(e.code||e.message));return false}}
 else LS.set('shapes',S.shapes);
 return true;
}
async function deleteShape(id){S.shapes=S.shapes.filter(s=>s.id!==id);picks.delete(id);if(S.mode==='disk'){try{await DESK.deleteShape(id)}catch(e){toast('Delete failed: '+e.message)}}else if(S.mode==='db'){try{await S.cols.shapes.doc(id).delete()}catch(e){toast('Delete failed: '+(e.code||e.message))}}else LS.set('shapes',S.shapes)}
async function saveBoard(b){if(S.mode==='disk'){try{await DESK.saveBoard(JSON.parse(JSON.stringify(b)))}catch(e){toast('Board not saved: '+e.message)}}else if(S.mode==='db'){try{await S.cols.boards.doc(b.id).set(JSON.parse(JSON.stringify(b)))}catch(e){toast('Board not saved: '+(e.code||e.message))}}else LS.set('boards',S.boards)}
async function deleteBoard(id){S.boards=S.boards.filter(b=>b.id!==id);if(S.mode==='disk'){try{await DESK.deleteBoard(id)}catch(e){}}else if(S.mode==='db'){try{await S.cols.boards.doc(id).delete()}catch(e){}}else LS.set('boards',S.boards)}
let prefT;function savePrefs(){clearTimeout(prefT);prefT=setTimeout(async()=>{if(S.mode==='disk'){try{await DESK.savePrefs(JSON.parse(JSON.stringify(S.prefs)))}catch(e){}}else if(S.mode==='db'){try{await S.prefsDoc.set(JSON.parse(JSON.stringify(S.prefs)))}catch(e){}}else LS.set('prefs',S.prefs)},600)}

