# -*- coding: utf-8 -*-
"""해외 실 사전의 사진을 Cloudflare 보관함(R2) knitup-yarn-world 로 올린다.
   보관함 안의 자리 = 저장소 안의 자리 그대로 (예: jp/hamanaka/img/3961_main.jpg).
   이미 올라가 있고 크기가 같은 파일은 건너뛴다. 노트북의 파일은 지우지 않는다.

   열쇠는 환경 변수로만(파일·채팅에 적지 않는다):
     R2_ACCOUNT_ID · R2_ACCESS_KEY_ID · R2_SECRET_ACCESS_KEY
   실행: python tools/yarn_world/r2_sync.py [jp|tw|world|jp/hamanaka ...]   (없으면 전부)
         python tools/yarn_world/r2_sync.py --check                        (올리지 않고 개수만)"""
import os, sys, mimetypes
from concurrent.futures import ThreadPoolExecutor
import boto3
from botocore.config import Config

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'resources', 'yarn_world'))
BUCKET = 'knitup-yarn-world'
EXT = ('.jpg', '.jpeg', '.png', '.gif', '.webp')

def client():
    miss = [k for k in ('R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY') if not os.environ.get(k)]
    if miss: sys.exit('환경 변수가 없습니다: ' + ', '.join(miss))
    return boto3.client('s3', endpoint_url='https://%s.r2.cloudflarestorage.com' % os.environ['R2_ACCOUNT_ID'],
                        aws_access_key_id=os.environ['R2_ACCESS_KEY_ID'], aws_secret_access_key=os.environ['R2_SECRET_ACCESS_KEY'],
                        region_name='auto', config=Config(retries={'max_attempts': 5}, max_pool_connections=16))

def local(parts):
    out = {}
    for top in (parts or ['jp', 'tw', 'world', 'cn']):
        base = os.path.join(ROOT, *top.split('/'))
        for dp, dn, fn in os.walk(base):
            dn[:] = [d for d in dn if not d.startswith(('_', '.'))]
            if os.path.basename(dp) != 'img' and 'img' not in os.path.relpath(dp, ROOT).replace('\\', '/').split('/'): continue
            for f in fn:
                if f.lower().endswith(EXT):
                    p = os.path.join(dp, f)
                    out[os.path.relpath(p, ROOT).replace('\\', '/')] = (p, os.path.getsize(p))
    return out

def remote(s3, parts):
    have = {}
    for top in (parts or ['']):
        tok = None
        while True:
            kw = dict(Bucket=BUCKET, Prefix=top.rstrip('/') + '/' if top else '')
            if tok: kw['ContinuationToken'] = tok
            r = s3.list_objects_v2(**kw)
            for o in r.get('Contents', []): have[o['Key']] = o['Size']
            if not r.get('IsTruncated'): break
            tok = r['NextContinuationToken']
    return have

def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    check = '--check' in sys.argv
    loc = local(args)
    size = sum(v[1] for v in loc.values())
    print('노트북: %d장 · %.0f MB' % (len(loc), size / 1e6), flush=True)
    s3 = client(); have = remote(s3, args)
    todo = [(k, p) for k, (p, n) in loc.items() if have.get(k) != n]
    print('보관함: %d장 · 올릴 것 %d장' % (len(have), len(todo)), flush=True)
    if check or not todo: return
    done = [0]; fail = []
    def up(kp):
        k, p = kp
        try:
            s3.upload_file(p, BUCKET, k, ExtraArgs={'ContentType': mimetypes.guess_type(p)[0] or 'application/octet-stream'})
        except Exception as e: fail.append((k, str(e)[:120]))
        done[0] += 1
        if done[0] % 500 == 0: print('  ', done[0], '/', len(todo), flush=True)
    with ThreadPoolExecutor(8) as ex: list(ex.map(up, todo))
    print('올림 %d장 · 실패 %d장' % (len(todo) - len(fail), len(fail)))
    for f in fail[:20]: print('  ', *f)

if __name__ == '__main__': main()
