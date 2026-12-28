# -*- coding: utf-8 -*-
"""대만 실 브랜드·가게 목록(resources/yarn_world/tw/brands.json)을 쓴다 — 수집한 곳은 yarns.json 에서 수를 센다.
   실행: python tools/yarn_world/tw_brands.py"""
import json, os
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'resources', 'yarn_world', 'tw')

# key 가 있으면 수집한 곳(tools/yarn_world/tw_<key>.py)
L = [
    dict(key='excelcraft', name='智廣實業 Excelcraft (SO EASY手藝世界)', website='https://www.excelcraft.com.tw/', type='maker/importer',
         note='自有: 蘇菲亞·EXCEL·MIT羊媽媽 / 代理進口: LANG·WoolAddicts·ROWAN·DIA·DMC·KID·新雅·蝴蝶牌·法爾拉·白貓·飛爾達·ON line·MEZ. 規格 표 있음, 색은 색 견본 그림 한 장'),
    dict(key='muscraft', name='毛線球牧場 MU/s craft', website='https://www.muscraft.tw/', type='maker(house brand)+shop',
         note='자사 이름 실(대만산 + 수입) · 색별 사진·색 이름 있음'),
    dict(key='aislon', name='愛絲龍 Aislon (黃合成)', website='https://www.twaislon.com/', type='maker',
         note='鹿港 공장 직영 MIT. 規格 표 있음, 색은 번호만 + 색 견본 그림'),
    dict(key='no1', name='第一手編物', website='https://www.no1-handknitting.com.tw/', type='shop/importer',
         note='Hamanaka·Rich More 수입 + Sea Queen·Home Made. 規格 표 + 색별 견본 사진'),
    dict(key='iocraft', name='我愛手藝 iocraft', website='https://www.iocraft.com.tw/', type='shop',
         note='Shopline. 智廣 계열 상품(LANG·DIA·蘇菲亞 등)의 소매가·색 번호. robots Crawl-delay 5'),
    dict(key='bearmama', name='小熊媽媽 Bear Mama', website='https://www.bearmama.com.tw/', type='shop',
         note='Cyberbiz. 타이베이 수예 재료점 — 제조사 표기가 거의 없음(제목 앞 괄호는 공급처 표시)'),
    dict(key='tingknitting', name='織物學 Ting Knitting', website='https://shop.tingknitting.design/', type='shop',
         note='Shopline. 대만 손염색 玄染 Sevenfold + 수입 인디 브랜드(Isager·Woolfolk·Habu 등). 색별 사진 있음'),
    dict(key='tomoknitfever', name='TOMO KNIT FEVER 編織狂熱工作室', website='https://www.tomoknitfever.com/', type='shop',
         note='EasyStore. 손염색 수입 실이 많음(색 하나가 상품 하나 → 같은 실로 묶음)'),
    dict(key='grandpaknits', name='Grandpa Knits', website='https://www.grandpaknits.com/', type='shop',
         note='EasyStore. LAMANA·Garthenor·Nurturing Fibres 등 수입'),
    dict(key='lucidisletknit', name='Lucid Islet Knit', website='https://www.lucidisletknit.com/', type='shop',
         note='EasyStore. Gabo Wool·mYak·Nomadnoos·Lanivendole 등 수입'),
    # 수집하지 않은 곳
    dict(name='毛線森林 Yarn Forest', website='https://yarnforest.waca.tw/', type='shop', status='blocked', reason='403 (CloudFront 가 자동 접근 거절) — 돌아가지 않음'),
    dict(name='azukigo', website='https://www.azukigo.com/', type='shop', status='blocked', reason='403 (CloudFront)'),
    dict(name='knitshop (boutir)', website='https://knitshop.boutir.com/', type='shop', status='blocked', reason='403 + 봇 확인 화면(Cloudflare)'),
    dict(name='上鶴毛線批發舖', website='https://sulan.p8.com.tw/', type='shop/wholesale', status='blocked', reason='https 연결 안 됨, http 는 상품 대신 접속자 IP·브라우저만 돌려줌'),
    dict(name='琦舖毛線坊', website='http://wands2914.webdiy.com.tw/', type='shop', status='skipped', reason='자사 사이트 410(없어짐) — 지금은 쇼피만'),
    dict(name='瑞山手藝 REDSUN', website='https://www.redsun.com.tw/', type='shop', status='skipped', reason='91APP — 상품이 화면 스크립트로만 뜸(공개 목록 없음). 시간상 하지 않음'),
    dict(name='北方牧人 Shangdrok', website='https://www.shangdrok.com/', type='maker(yak wool brand)', status='skipped', reason='Shopline — _tw_shopline.py 로 읽을 수 있음. 시간상 하지 않음, 다음 후보'),
    dict(name='手作森林 handmori', website='https://www.handmori.com/', type='shop', status='skipped', reason='재봉 중심, 실은 6종뿐(台灣製 1oz 毛線·DMC·Himalaya·Olympus)'),
    dict(name='線人 xianner', website='https://www.xianner.com/', type='maker(threads/cords)', status='skipped', reason='끈·재봉실 중심(뜨개실은 手混線 일부)'),
    dict(name='台孟牌', website='http://www.ribbonbraid.com/', type='maker(cords/threads)', status='skipped', reason='끈·재봉실·마크라메 중심'),
    dict(name='台灣喜佳 CCES', website='https://www.cces.com.tw/', type='shop', status='skipped', reason='재봉 중심(Cyberbiz — tw_bearmama.py 방식으로 읽을 수 있음)'),
]


def main():
    out = []
    for b in L:
        b = dict(b)
        k = b.pop('key', None)
        if k:
            p = os.path.join(ROOT, k, 'yarns.json')
            d = json.load(open(p, encoding='utf-8')) if os.path.exists(p) else []
            b.update(key=k, script='tools/yarn_world/tw_%s.py' % ('easystore' if k in ('tomoknitfever', 'grandpaknits', 'lucidisletknit') else k), status='done' if d else 'partial', reason=None,
                     yarn_count=len(d), with_g_and_m=sum(1 for y in d if y['ball_g'] and y['ball_m']),
                     with_fibers=sum(1 for y in d if y['fibers']), colors=sum(len(y['colors']) for y in d),
                     swatch_images=sum(1 for y in d for c in y['colors'] if c.get('img_file')),
                     brands_in_data=sorted({y['brand'] for y in d if y.get('brand')}))
        else:
            b.setdefault('yarn_count', 0)
        out.append(b)
    json.dump(out, open(os.path.join(ROOT, 'brands.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    for b in out:
        print(b['name'], '|', b['status'], '|', b.get('yarn_count'))


if __name__ == '__main__':
    main()
