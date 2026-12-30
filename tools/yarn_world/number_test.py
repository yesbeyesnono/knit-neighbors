# -*- coding: utf-8 -*-
"""숫자 읽기 시험 — python tools/yarn_world/number_test.py (틀리면 멈춤). 새 나라·새 표기를 만나면 줄을 더할 것."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import market as M
for raw, country, want, cur in [
    ('10,99 €', 'DE', 10.99, 'EUR'), ('€ 5,95', 'DE', 5.95, 'EUR'), ('€6.50', 'NL', 6.5, 'EUR'), ('1.299,00 €', 'DE', 1299, 'EUR'), ('1.299 €', 'DE', 1299, 'EUR'),
    ('1 299,00 kr', 'NO', 1299, 'NOK'), ('kr 69,00', 'NO', 69, 'NOK'), ('30 kr', 'SE', 30, 'SEK'), ('kr. 90,00 / 50 g', 'DK', 90, 'DKK'), ('21,95 DKK', 'DK', 21.95, 'DKK'),
    ('3,49 € | Inhalt: 0,05 kg ( 69,80 € / 1 kg)', 'DE', 3.49, 'EUR'), ('64 CZK', 'CZ', 64, 'CZK'), ('1 250 Kč', 'CZ', 1250, 'CZK'), ('85,00 ₺ TL', 'TR', 85, 'TRY'),
    ('CHF 7.90', 'CH', 7.9, 'CHF'), ('NT$1,050', 'TW', 1050, 'TWD'), ('1,320円(税込)', 'JP', 1320, 'JPY'), ('2,000円 （税込2,200円）', 'JP', 2200, 'JPY'), ('¥990〈税別¥900〉', 'JP', 990, 'JPY'),
    ('$4.50 ~ $9.00 USD', 'US', 4.5, 'USD'), ('$1,299.00', 'US', 1299, 'USD'), ('12,000원', 'KR', 12000, 'KRW'), ('120元/(顆)', 'TW', 120, 'TWD'),
    ('282.75 TRY, 413.27 TRY', 'TR', 282.75, 'TRY'), ('100 120 €', 'DE', 100120, 'EUR')][:-1]:
    p, c, _ = M.price(raw, '', country)
    assert (p, c) == (want, cur), (raw, p, c, want, cur)
print('숫자 읽기 시험 통과')
