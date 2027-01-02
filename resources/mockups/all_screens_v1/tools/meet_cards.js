// 모임 공지 카드의 그림 만들기: 앱 서버(supabase/functions/meetup-card/index.ts)의 그리기 코드 svg() 를 그대로 불러 쓴다
// 사진이 있으면 사진 + 오른쪽 위 지도 판, 없으면 올리브 바탕에 큰 지도. 곳 이름과 점의 자리는 지어낸 견본.  node meet_cards.js → tools/yarn/meet_*.jpg
const fs=require('fs'),path=require('path'),{chromium}=require('playwright'),T=__dirname,R=path.join(T,'../../../..');
const ts=fs.readFileSync(R+'/supabase/functions/meetup-card/index.ts','utf8'), cut=(a,b)=>ts.slice(ts.indexOf(a),ts.indexOf(b,ts.indexOf(a)));
const js=require('module').stripTypeScriptTypes(cut('const W = 1020','async function get(')+cut('const esc =','async function make(')), svg=new Function(js+';return svg')();
const prov=JSON.parse(fs.readFileSync(R+'/docs/kr-provinces.json')), J=[['morning','예시동',37.555,126.93],['table','예시동',37.55,126.925],['hook','예시동',37.56,126.935],['scarf','예시동',37.553,126.94],['night','나무동',37.58,126.95],['lake','호수동',37.33,127.2,1],['beanie','언덕동',37.36,126.82],['cable','새벽동',37.9,127.15],['none','예시동',37.555,126.93,1]];
(async()=>{ const b=await chromium.launch(), p=await b.newPage({viewport:{width:1020,height:714}});
  for(const [k,label,lat,lng,no] of J){ const ph=no?null:'data:image/jpeg;base64,'+fs.readFileSync(`${T}/meet_src/${k}.jpg`).toString('base64');
    await p.setContent(`<body style="margin:0">${svg({id:k,lat,lng,label,photo:null},prov,ph).replace(/Noto Sans CJK KR/g,'Pretendard, Noto Sans KR, sans-serif')}`); await p.screenshot({path:`${T}/yarn/meet_${k}.jpg`,type:'jpeg',quality:84}); }
  /* 미리 보기에서 아무 사진 위에나 얹는 지도 판(투명) */
  const o={id:'pin',lat:37.555,lng:126.93,label:'예시동',photo:null}, gif='data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'; await p.setContent(`<body style="margin:0;background:transparent">${svg(o,prov,gif).replace(/Noto Sans CJK KR/g,'Pretendard, Noto Sans KR, sans-serif')}`);
  const r=await p.evaluate(()=>{ const a=[...document.querySelectorAll('svg>rect')].at(-1).getBBox(); return {x:a.x,y:a.y,width:a.width,height:a.height}; }); await p.screenshot({path:`${T}/yarn/pin.png`,omitBackground:true,clip:r}); console.log('pin',r);
  await b.close(); })();
