# -*- coding: utf-8 -*-
"""중국 손뜨개실 추가 후보 목록 → resources/yarn_world/cn/brands_extra.json
   (cn/brands.json 은 다른 수집 작업의 것이라 건드리지 않는다.)
   status: done / partial / blocked / declined(robots) / no-own-shop / skipped / unreachable
   실행: python tools/yarn_world/cn_brands_extra.py"""
import json, os, datetime

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'resources', 'yarn_world', 'cn')
T = datetime.date.today().isoformat()


def count(key):
    p = os.path.join(ROOT, key, 'yarns.json')
    if not os.path.exists(p): return None, None
    d = json.load(open(p, encoding='utf-8'))
    return len(d), sum(len(y['colors']) for y in d)


# (key, brand_zh, brand_en, website, type, company/city, status, reason)
B = [
    ('shangdrok', '北方牧人', 'Shangdrok', 'https://www.shangdrok.com/', '자사몰(Shopline) — 티베트 고원 손방적 야크·양모 + 손염색', '공방·가게는 타이베이(대만), 실은 티베트 고원 산', 'blocked',
     'robots: Crawl-delay 5 · /api/ 금지 → 카테고리·상품 화면만 5초 간격으로 읽다가 상품 화면 59개째(실 상품 약 140개 중)에서 403 → 멈춤. '
     '그때까지 읽은 화면으로 글 규격만 15종(색 이름 223개) 저장, 사진은 받지 않음. 중국 본토 브랜드가 아니라 대만에서 운영(기록의 country 는 TW) — tw/ 로 옮길지 확인 필요'),
    ('smb', None, 'SMB yarn', 'https://www.smbyarn.com/', '제조·수출사 공식 카탈로그(B2B)', 'Shanghai Shingmore Bridge Imports & Exports Co., Ltd. (상하이)', 'partial',
     'sitemap 의 상품 화면 34종. 규격은 상품 이름의 길이/무게뿐 — 혼용률 표·색 이름·색별 사진 없음'),
    ('charmkey', None, 'Charmkey', 'https://www.charmkeytextile.com/', '제조·수출사 공식 카탈로그(B2B)', 'Shanghai Charmkey Textile Co., Ltd. (상하이, 2006~)', 'blocked',
     '상품 화면은 200(브랜드·혼용률·길이·볼 무게·바늘이 표로 있음, 약 100종)이나 사진 주소가 403 → 규칙대로 멈춤. 글 규격만 5종 저장'),
    (None, None, 'Lucky Ball', 'https://www.cnfancyyarn.com/', '자사몰(Shopify) — 코바늘 키트·실', None, 'blocked', '/products.json 이 403 → 멈춤'),
    (None, None, 'Infinite Twist', 'https://infinitetwist.com/', '손염색 공방 자사몰(상하이)', '상하이', 'blocked', 'robots.txt 요청부터 403'),
    (None, '青', 'Qing Fibre', 'https://qingfibre.com/', '손염색 자사몰(런던 + 베이징 공방)', '런던 / 베이징', 'blocked', 'robots.txt 요청부터 403'),
    (None, None, 'Shokay', 'https://shokay.com/', '야크 실 브랜드(상하이 사회적 기업)', '상하이', 'blocked', 'robots.txt 요청부터 403'),
    (None, None, 'Norlha', 'https://norlha.com/', '티베트 고원 야크 아틀리에(주로 완제품)', '간쑤 Ritoma', 'blocked', 'robots.txt 요청부터 403'),
    (None, None, 'KPC Yarn', 'https://www.kpcyarn.com/', '손뜨개실 브랜드(홍콩 Novetex, 공장은 주하이)', '홍콩 / 주하이', 'blocked', 'robots.txt 요청부터 403 · 본토 브랜드 아님(홍콩)'),
    (None, None, 'KnitPal', 'https://knitpal.com/', '자사몰', None, 'blocked', 'robots.txt 요청부터 403'),
    (None, None, 'The Wool Art', 'https://www.thewoolart.com/', '자사몰(청키 실)', None, 'blocked', 'robots.txt 요청부터 403'),
    (None, None, 'BeCozi', 'https://becozi.net/', '자사몰(셔닐 청키 실)', None, 'blocked', 'robots.txt 요청부터 403'),
    (None, None, 'Hearth & Harbor', 'https://hearthandharbor.com/', '자사몰', None, 'blocked', 'robots.txt 요청부터 403'),
    (None, None, 'Clisil', 'https://clisil.com/', '자사 사이트', None, 'blocked', '첫 화면이 403(연결 확인 화면)'),
    (None, None, 'JubileeYarn', 'https://www.jubileeyarn.com/', '자사몰(BambooMN 으로 넘어감, 미국 판매사)', '미국', 'blocked', "첫 화면이 403('Verifying your connection') · 중국 브랜드 아님"),
    (None, None, 'Sun Yarn Studio', 'https://sunyarnstudio.com/', '자사몰(WooCommerce) — 캐시미어·모헤어 등', None, 'declined', 'robots.txt 가 ClaudeBot 을 Disallow: / → 수집하지 않음'),
    (None, None, 'Mooaske', 'https://mooaske.com/', '자사 사이트(셔닐 실)', None, 'declined', 'robots.txt 가 ClaudeBot 을 Disallow: / → 수집하지 않음'),
    (None, None, 'Maoxian', 'https://www.maoxian.com/', 'Squarespace 사이트', None, 'declined', 'robots.txt 에 anthropic-ai·ClaudeBot 묶음이 있음 → 수집하지 않음(실 브랜드인지도 확인 못 함)'),
    (None, None, 'MH (Ningbo MH)', 'https://www.mh-chine.com/', '제조·수출사 공식 카탈로그(B2B, 부자재 종합)', 'Ningbo MH Industry Co., Ltd. (닝보)', 'skipped',
     '손뜨개실 11품목이 있으나 OEM 안내뿐(볼 30~453g 주문 제작, 최소 1톤) — 정해진 볼 규격·색 번호가 없어 수집하지 않음'),
    (None, None, 'Salud Style', 'https://www.saludstyle.com/', '제조사 공식 카탈로그(기계 편직용 팬시 얀)', '둥관', 'skipped', '손뜨개용 볼 상품 없음(콘 실) · Crawl-delay 10'),
    (None, '康赛妮', 'Consinee', 'https://www.consinee.com.cn/', '제조사 사이트(캐시미어 콘 실)', '닝보', 'no-own-shop', '기업 소개뿐, 손뜨개 볼 상품·규격 화면 없음 (consinee.com 은 주차된 도메인)'),
    (None, '新澳', 'Xinao', 'https://www.xinaotex.com/', '제조사 사이트(소모 방적)', '저장 퉁샹', 'no-own-shop', '산업용 실, 손뜨개 상품 없음'),
    (None, None, 'UPW', 'https://www.upwhk.com/', '제조사 사이트', '홍콩 / 둥관', 'no-own-shop', '산업용 실, 손뜨개 상품 없음'),
    (None, '鹿王', 'King Deer', 'https://www.kingdeer.com.cn/', '캐시미어 브랜드 사이트(의류)', '네이멍구 바오터우', 'no-own-shop', '손뜨개실 상품 없음'),
    (None, '珍贝', 'Zhenbei', 'https://www.zhenbei.com/', '캐시미어 브랜드 사이트(의류)', '저장 후저우', 'no-own-shop', '손뜨개실 상품 없음'),
    (None, '阿尔巴斯', 'ARBAS', 'https://www.arbas.cn/', '브랜드 사이트', '네이멍구', 'no-own-shop', '지금 사이트는 양고기·소고기 브랜드 — 실 상품 없음'),
    (None, None, 'Glory Tang', 'https://www.glorytang.com/', '제조·수출사 사이트', '톈진', 'declined', 'robots.txt 가 전체 Disallow: /'),
    (None, None, 'Bangxing (yarn-factory.com)', 'https://www.yarn-factory.com/', '제조사 사이트(홈텍스타일·원단용 실)', None, 'no-own-shop', '손뜨개 상품 없음'),
    (None, None, 'FufuGarden', None, '손염색(본토) — Pinkoi 판매', None, 'no-own-shop', '자체 사이트를 찾지 못함(마켓플레이스 Pinkoi 뿐)'),
    (None, None, 'Gisimo', 'https://gisimo.com/', '네이멍구 캐시미어 손뜨개실(아마존 계열 판매)', None, 'no-own-shop', '도메인은 주차 화면(/lander) — 자사몰 없음'),
    (None, None, 'Looen', 'https://looen.com/', '뜨개 도구·실(아마존 계열)', None, 'no-own-shop', '도메인은 주차 화면(/lander)'),
    (None, None, 'Yarncrafts', 'https://www.yarncrafts.com/', None, None, 'no-own-shop', '도메인은 주차 화면(/lander)'),
    (None, None, 'Yarniss', 'https://yarniss.com/', '뜨개 도구(아마존 계열)', None, 'no-own-shop', '도메인 판매 중'),
    (None, None, 'Dimuni', 'https://www.dimuni.com/', None, None, 'unreachable', '503 "站点正在建设中"(공사 중)'),
    (None, None, 'TEHETE', None, '메리노 실(아마존 계열)', None, 'no-own-shop', 'tehete.com·tehete.cn 연결 안 됨 — 마켓플레이스 전용으로 보임'),
    (None, None, 'YUYOYE', None, '실(아마존 계열)', None, 'no-own-shop', 'yuyoye.com 연결 안 됨 — 마켓플레이스 전용으로 보임'),
    (None, None, 'Yarnyaya', None, '메리노 실(아마존 계열)', None, 'no-own-shop', 'yarnyaya.com 연결 안 됨'),
    (None, None, 'Wool Queen', None, '실(아마존 계열)', None, 'no-own-shop', 'woolqueen.com 연결 안 됨'),
    (None, None, 'Mira Handcrafts', None, '실 세트(아마존 계열)', None, 'no-own-shop', 'mirahandcrafts.com 연결 안 됨'),
    (None, None, 'Bojay', None, '손뜨개실(퉁샹 무역사, B2B 장터 판매)', '저장 퉁샹', 'no-own-shop', '자체 사이트를 찾지 못함(bojay.cn·bojayyarn.com 연결 안 됨)'),
    (None, None, 'Hebei Tianli Yarn', None, '손뜨개실 제조사(B2B 장터 판매)', '허베이', 'no-own-shop', '자체 사이트를 찾지 못함(추측한 주소들은 연결 안 됨·판매 중 도메인)'),
    (None, None, 'Zhangjiagang Aoyang Knitting Yarn', None, '손뜨개실 제조사', '장쑤 장자강', 'no-own-shop', '자체 사이트를 찾지 못함'),
    (None, None, 'Yarn Tubbies', None, '상하이 실 가게', '상하이', 'no-own-shop', '자체 사이트를 찾지 못함(yarntubbies.com 연결 안 됨)'),
    (None, '手工坊', 'Shougongfang', None, '손뜨개 브랜드', None, 'no-own-shop', 'shougongfang.com 은 판매 중 도메인'),
    (None, '雪莲', 'Snow Lotus', None, '캐시미어 브랜드', '베이징', 'unreachable', 'snowlotus.com.cn 연결 안 됨'),
    (None, '维信', 'Viction', None, '캐시미어 브랜드', '네이멍구', 'unreachable', 'viction.com.cn 연결 안 됨'),
    (None, '春风', 'Chunfeng', None, '绒线(손뜨개 모사) 제조 그룹', None, 'no-own-shop', '공식 사이트를 찾지 못함'),
    (None, None, 'M.ORO Cashmere', None, '캐시미어 실 브랜드', None, 'no-own-shop', '공식 사이트를 찾지 못함(morocashmere.com 404)'),
    (None, None, 'Yarnplace', None, '레이스·캐시미어 실 판매사', None, 'unreachable', 'www.yarnplace.com 연결 안 됨'),
]


def main():
    out = []
    for key, zh, en, site, typ, comp, st, why in B:
        n, c = count(key) if key else (None, None)
        out.append({'id': key, 'brand_zh': zh, 'brand_en': en, 'website': site, 'type': typ, 'company_city': comp,
                    'status': st, 'reason': why, 'yarn_count': n, 'color_count': c,
                    'folder': ('cn/%s/' % key) if key and n is not None else None, 'checked_at': T})
    doc = {'country': 'CN', 'updated_at': T,
           'note': '중국 손뜨개실 추가 후보(자체 사이트·자사몰이 있는지 직접 열어 확인). 타오바오·티몰·징둥·핀둬둬·1688·알리바바·아마존 등 장터는 쓰지 않음. '
                   'robots.txt 가 ClaudeBot/anthropic-ai 를 막으면 declined, 403·429·확인 화면이면 blocked(다시 시도하지 않음). cn/brands.json 과 겹치는 브랜드는 넣지 않음.',
           'brands': out}
    json.dump(doc, open(os.path.join(ROOT, 'brands_extra.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    import collections
    print(len(out), dict(collections.Counter(b['status'] for b in out)))


if __name__ == '__main__':
    main()
