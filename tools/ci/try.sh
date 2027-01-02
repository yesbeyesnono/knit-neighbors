#!/bin/bash
# node env.mjs 로 띄워 둔 시험용 서버에서 시나리오 파일 하나를 돌린다:  ./try.sh ../audit/scen_author.mjs
cd "$(dirname "$0")"; mkdir -p .run; cp ../audit/flows_lib.mjs .run/; cp "$1" .run/; f=$(basename "$1"); n=${f%.mjs}; rm -f ".run/$n.json"
j() { node -p "const e=require('./.run/env.json');const v=e.$1;typeof v==='string'||typeof v==='number'?v:JSON.stringify(v)"; }
cd .run; KN_CI=1 KN_TMP=$PWD KN_OUT=$PWD/$n.json CHROME_PATH=${CHROME_PATH:-/opt/pw-browsers/chromium} KN_USERS=$(cd ..; j users) KN_PW=$(cd ..; j password) KN_ROOM=$(cd ..; j room) KN_ROOMS=$(cd ..; j rooms) KN_SHOP2=$(cd ..; j shop2) timeout ${T:-110} node "$f" "http://127.0.0.1:$(cd ..; j port)/knit.html"; c=$?
node -e "try{for(const r of JSON.parse(require('fs').readFileSync('$n.json')))console.log((r.known?'아는문제 ':r.pass?'통과 ':'실패 ')+r.name+(r.note?'  — '+r.note:''))}catch(e){console.log('끝까지 못 돔 $c')}"
