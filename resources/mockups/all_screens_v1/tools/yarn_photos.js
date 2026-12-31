// 견본 실 그림 만들기(실제 상품·회원 사진 아님). node yarn_photos.js → tools/yarn/*.jpg
const { chromium } = require('playwright'), fs=require('fs'), out=require('path').join(__dirname,'yarn');
let seed=7; const R=()=>(seed=(seed*16807)%2147483647)/2147483647;
const mix=(h,d)=>{ const n=parseInt(h.slice(1),16); return '#'+[16,8,0].map(s=>Math.max(0,Math.min(255,((n>>s)&255)+d)).toString(16).padStart(2,'0')).join(''); };
// 메리야스 코: 기울어진 타원 두 개가 한 코
function knit(x0,y0,w,h,s,col){ let o=''; for(let r=0,y=y0;y<y0+h;y+=s*.8,r++) for(let c=0,x=x0;x<x0+w;x+=s,c++){ const k=col(c,r), d=Math.round(R()*14-7);
  o+=`<g fill="${mix(k,d)}" stroke="${mix(k,-38)}" stroke-width="${s*.05}"><ellipse cx="${x+s*.27}" cy="${y+s*.5}" rx="${s*.23}" ry="${s*.55}" transform="rotate(-24 ${x+s*.27} ${y+s*.5})"/><ellipse cx="${x+s*.73}" cy="${y+s*.5}" rx="${s*.23}" ry="${s*.55}" transform="rotate(24 ${x+s*.73} ${y+s*.5})"/></g>`; } return o; }
const linen=(w,h,c)=>{ let o=`<rect width="${w}" height="${h}" fill="${c}"/>`; for(let i=0;i<h;i+=5) o+=`<rect y="${i}" width="${w}" height="2" fill="${mix(c,R()*10-8|0)}"/>`; for(let i=0;i<w;i+=5) o+=`<rect x="${i}" width="1.5" height="${h}" fill="${mix(c,-9)}" opacity=".5"/>`; return o; };
const wood=(w,h,c)=>{ let o=`<rect width="${w}" height="${h}" fill="${c}"/>`; for(let i=0;i<h;i+=h/5) o+=`<rect y="${i}" width="${w}" height="3" fill="${mix(c,-40)}"/>`; for(let i=0;i<70;i++){ const y=R()*h; o+=`<path d="M0 ${y}q${w/3} ${R()*18-9} ${w/2} 0t${w/2} 0" stroke="${mix(c,-16)}" stroke-width="${R()*2+.5}" fill="none" opacity=".5"/>`; } return o; };
const sh='<filter id="s" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="6" dy="14" stdDeviation="14" flood-color="#2a2018" flood-opacity=".38"/></filter><radialGradient id="v" cx="38%" cy="28%" r="85%"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#1a120a" stop-opacity=".34"/></radialGradient>';
const wrap=(w,h,b)=>`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs>${sh}</defs>${b}<rect width="${w}" height="${h}" fill="url(#v)"/></svg>`;
let cid=0; const piece=(d,tex)=>{ const i='c'+(++cid); return `<clipPath id="${i}"><path d="${d}"/></clipPath><g filter="url(#s)"><g clip-path="url(#${i})">${tex}</g></g>`; };
const ball=(x,y,r,c)=>{ let o=`<g filter="url(#s)"><circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/></g>`; const i='c'+(++cid); o+=`<clipPath id="${i}"><circle cx="${x}" cy="${y}" r="${r}"/></clipPath><g clip-path="url(#${i})" fill="none" stroke-width="${r*.07}">`; for(let a=0;a<3;a++) for(let k=-6;k<=6;k++) o+=`<ellipse cx="${x+k*r*.09}" cy="${y+k*r*.11}" rx="${r*1.05}" ry="${r*(.42+a*.12)}" transform="rotate(${a*58-35+k*2} ${x} ${y})" stroke="${mix(c,(k%2?-24:14)+a*5)}" opacity=".55"/>`; return o+'</g>'; };
// 띠지를 두른 실타래: 가운데 종이 띠에는 글자 대신 무늬만
const skein=(x,y,r,c)=>{ let o=ball(x,y,r,c); const i='c'+(++cid); return o+`<clipPath id="${i}"><circle cx="${x}" cy="${y}" r="${r*1.01}"/></clipPath><g clip-path="url(#${i})"><path d="M${x-r*1.1} ${y-r*.2}Q${x} ${y+r*.1} ${x+r*1.1} ${y-r*.2}V${y+r*.28}Q${x} ${y+r*.58} ${x-r*1.1} ${y+r*.28}Z" fill="#fbf8f0"/><path d="M${x-r*1.1} ${y+r*.2}Q${x} ${y+r*.5} ${x+r*1.1} ${y+r*.2}" stroke="${c}" stroke-width="${r*.05}" fill="none"/><circle cx="${x}" cy="${y+r*.14}" r="${r*.13}" fill="${c}"/></g>`; };
const P={
 coral(){ return [600,600,wood(600,600,'#d3b48c')+skein(300,310,200,'#d98a73')]; },
 water(){ return [600,450,linen(600,450,'#e9e4d8')+skein(190,240,125,'#7fa9bf')+skein(415,225,125,'#7fa9bf')]; },
 cream(){ return [600,600,linen(600,600,'#a9b8ae')+skein(300,310,200,'#efe3cb')]; },
 moss(){ return [600,750,wood(600,750,'#c9a67a')+skein(215,240,140,'#6f8b5f')+skein(400,400,140,'#7a9569')+skein(210,560,140,'#6f8b5f')]; },
 navy(){ return [600,600,linen(600,600,'#dcd3c4')+skein(300,310,200,'#3a4c74')]; },
 butter(){ return [600,600,linen(600,600,'#c9d5d8')+skein(300,310,200,'#e3bf55')]; },
 group(){ return [600,600,wood(600,600,'#c19a6b')+skein(170,175,115,'#d98a73')+skein(430,170,115,'#e3bf55')+skein(300,330,115,'#efe3cb')+skein(165,470,115,'#6f8b5f')+skein(435,475,115,'#3a4c74')]; } };
(async()=>{ fs.mkdirSync(out,{recursive:true}); const b=await chromium.launch(), p=await b.newPage(); for(const k in P){ const [w,h,s]=P[k](); await p.setViewportSize({width:w,height:h}); await p.setContent(`<body style="margin:0">${wrap(w,h,s)}`); await p.screenshot({path:`${out}/${k}.jpg`,type:'jpeg',quality:74}); } await b.close(); })();
