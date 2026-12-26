# -*- coding: utf-8 -*-
"""다듬은 해외 실(norm/world_yarns.jsonl · world_colors.jsonl)을 서버 표 world_yarns · world_yarn_colors 에 넣는다.

  python tools/yarn_world/db_put.py key      연결 열쇠를 새로 만들어 노트북에만 저장하고 해시를 출력(해시를 jigi_config.world_yarn_key_hash 에)
  python tools/yarn_world/db_put.py          실 → 색 순서로 넣기(다시 돌려도 같은 줄을 덮어씀)

 열쇠는 resources/yarn_world/.dbkey (올리지 않는 파일). 화면에 찍지 않는다.
"""
import hashlib, json, os, secrets, sys, urllib.request

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'resources', 'yarn_world')
URL = 'https://api.knitup.co.kr/rest/v1/rpc/world_yarn_put'
PUB = 'sb_publishable_lOC6sE1BIpj5JZPnpwPCpg_DxvVvT2y'   # 공개 키(웹 앱에 들어 있는 것)
KEYF = os.path.join(ROOT, '.dbkey')


def call(key, kind, rows):
    body = json.dumps({'p_key': key, 'p_kind': kind, 'p_rows': rows}, ensure_ascii=False).encode('utf-8')
    rq = urllib.request.Request(URL, data=body, headers={'apikey': PUB, 'Authorization': 'Bearer ' + PUB,
                                                         'Content-Type': 'application/json'})
    with urllib.request.urlopen(rq, timeout=120) as r:
        return json.loads(r.read().decode('utf-8'))


def main():
    if sys.argv[1:2] == ['key']:
        if not os.path.isfile(KEYF):
            open(KEYF, 'w').write(secrets.token_urlsafe(40))
        print('hash', hashlib.sha256(open(KEYF).read().strip().encode('utf-8')).hexdigest())
        return
    key = open(KEYF).read().strip()
    for kind, fn, size in (('yarns', 'world_yarns.jsonl', 400), ('colors', 'world_colors.jsonl', 1500)):
        rows = [json.loads(l) for l in open(os.path.join(ROOT, 'norm', fn), encoding='utf-8')]
        done = 0
        for i in range(0, len(rows), size):
            try:
                done += call(key, kind, rows[i:i + size])
            except Exception as e:
                detail = e.read().decode('utf-8', 'replace')[:300] if hasattr(e, 'read') else str(e)
                print('FAIL', kind, i, detail)
                return
            if (i // size) % 10 == 0:
                print(kind, done, '/', len(rows), flush=True)
        print(kind, 'done', done, '/', len(rows))


if __name__ == '__main__':
    main()
