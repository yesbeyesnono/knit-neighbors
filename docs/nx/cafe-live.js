// knitup cafe 를 서버에 잇는 다리(schema 262) — 카페 화면(docs/cafe/live.js)이 부르는 것만 모았다. Lab(FULL)에서만.
// 서버에 cafe_* 함수가 아직 없거나 닫혀 있으면 카페는 지금까지의 예시 그대로 열린다.
(function(){
if(!FULL || !window.KN_CAFE_HOST) return;
const bad=(w, e)=>{ try{ KN_ERR.put('town', 'cafe '+w+': '+((e && e.message)||e), ''); }catch(x){} };
// 카페 음악: 비공개 보관함 cafe-music(supabase/cafe_music.sql)의 list.json({files, key, gain}). 보관함이 아직 없으면 [음악]은 '준비하고 있어요'
window.KN_CAFE_HOST.music=async()=>{ const B=sb.storage.from('cafe-music'), { data, error }=await B.download('list.json'); if(error || !data) return null; const j=JSON.parse(await data.text());
  j.url=async i=>{ const { data:d, error:e }=await B.createSignedUrl(j.files[i], 600); if(e){ bad('music', e); throw e; } return d.signedUrl; }; return j; };
window.KN_CAFE_HOST.live={
  get ok(){ return !!me; },
  async rpc(fn, args){ const { data, error }=await sb.rpc(fn, args||{}); if(error){ const x=new Error(error.code==='P0001' ? error.message : '연결이 잠시 끊겼어요. 다시 해 주세요'); x.code=error.code; if(error.code!=='P0001' && error.code!=='PGRST202') bad(fn, error); throw x; } return data; },
  // 잠긴 채널: 들어갈 수 있는지는 서버가 정한다(_cafe_rt)
  open(topic, recv, state){ const c=sb.channel(topic, { config:{ private:true, broadcast:{ self:false } } }); c.on('broadcast', { event:'m' }, e=>recv(e.payload)).subscribe(st=>state && state(st));
    return { send:m=>c.send({ type:'broadcast', event:'m', payload:m }), close:()=>sb.removeChannel(c) }; },
  // 사진은 채팅 사진 보관함(비공개)에. 볼 수 있는 분은 서버가 정한다(_cafe_photo_ok)
  async put(url){ const path=`${me.id}/${crypto.randomUUID()}/${Date.now()}.jpg`, b=await (await fetch(url)).blob(); const { error }=await sb.storage.from('chat-photos').upload(path, b, { contentType:'image/jpeg', upsert:false }); if(error){ bad('photo', error); throw new Error('사진을 보내지 못했어요. 다시 해 주세요'); } return path; },
  async photo(path){ const { data, error }=await sb.storage.from('chat-photos').createSignedUrl(path, 3600); if(error) bad('photo url', error); return (data && data.signedUrl) || ''; },
  room(id){ id ? openRoom(id) : go('chats'); },
  dot(){ chatDot(); badgeSync(); } };
})();
