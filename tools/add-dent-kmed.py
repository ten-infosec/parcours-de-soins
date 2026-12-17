#!/usr/bin/env python3
"""Add dental clinics/hospitals (치과의원·치과병원) and Korean medicine clinics/hospitals
(한의원·한방병원) from the HIRA open data to the district files in data/seoul/.

Source: 건강보험심사평가원 전국 병의원 및 약국 현황 (2026.9.), data.go.kr dataset 15051059.
Download the zip, unzip it and convert the CSV files to UTF-8 named by their number
(1.csv = 병원정보서비스, 4.csv = 세부정보, 5.csv = 진료과목정보, 6.csv = 교통정보), e.g.

    for f in *.csv; do iconv -f cp949 -t utf-8 -c "$f" > out/$(echo "$f" | cut -d. -f1).csv; done
    python3 tools/add-dent-kmed.py out/

Every field uses the same rules as the existing records (checked against them with --check):
id = 'h' + md5(암호화요양기호)[:8], nearest station by straight line, walk = distance / 75 m per
minute, exit only from a subway note that names that station, floor = first "N층" in the
address. Existing medical (의과) records are kept byte for byte, except that 'dent' or 'kmed'
is appended to the departments of hospitals that list dental (49–61) or Korean medicine
(80–88) subjects. Running it again gives the same result.
"""
import csv, hashlib, json, math, os, re, subprocess, sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
DATA = os.path.join(ROOT, 'data', 'seoul')
NEW_TYPES = {'치과의원': (1, 'dent'), '치과병원': (2, 'dent'), '한의원': (1, 'kmed'), '한방병원': (2, 'kmed')}
DENT_CODES = {str(c) for c in range(49, 62)}
KMED_CODES = {str(c) for c in range(80, 89)}
DAYS = ['일', '월', '화', '수', '목', '금', '토']
EXIT_RE = re.compile(r'(\d+)\s*번\s*(출구|출입구)')
FLOOR_RE = re.compile(r'(지하)?\s?(\d+)\s?층')


def hid(k):
    return 'h' + hashlib.md5(k.encode()).hexdigest()[:8]


def meters(a, b, c, d):
    p = math.pi / 180
    return 6371000 * math.hypot((d - b) * p * math.cos((a + c) / 2 * p), (c - a) * p)


def read_gu(path):
    s = open(path, encoding='utf-8').read()
    m = re.match(r'window\.__gu&&window\.__gu\("(\d+)",(.*)\);\s*$', s, re.S)
    return m.group(1), json.loads(m.group(2))


def write_gu(path, gu, d):
    open(path, 'w', encoding='utf-8').write(
        'window.__gu&&window.__gu("%s",%s);' % (gu, json.dumps(d, ensure_ascii=False, separators=(',', ':'))))


def hours(dt):
    if not dt:
        return 0
    out = []
    for day in DAYS:
        a, b = dt['진료시작시간_' + day + '요일'], dt['진료종료시간_' + day + '요일']
        try:
            a, b = int(a), int(b)
        except ValueError:
            out.append(None); continue
        out.append([a, b] if a and b and b > a else None)  # end before start (e.g. 900–630) is a data error
    return out if any(out) else 0


def main(src, check=False):
    stn = json.loads(subprocess.check_output(['node', '-e',
        'global.window={};require(process.argv[1]);console.log(JSON.stringify(window.SEOUL.stn))',
        os.path.join(DATA, 'index.js')]))
    stl = [(k, v['lat'], v['lng'], v['ko']) for k, v in stn.items()]
    base = {}
    for r in csv.DictReader(open(os.path.join(src, '1.csv'), encoding='utf-8')):
        if r['시도코드명'] == '서울':
            base[hid(r['암호화요양기호'])] = r
    det, trans, codes = {}, {}, {}
    for r in csv.DictReader(open(os.path.join(src, '4.csv'), encoding='utf-8')):
        i = hid(r['암호화요양기호'])
        if i in base: det[i] = r
    for r in csv.DictReader(open(os.path.join(src, '6.csv'), encoding='utf-8')):
        i = hid(r['암호화요양기호'])
        if i in base: trans.setdefault(i, []).append(r)
    for r in csv.DictReader(open(os.path.join(src, '5.csv'), encoding='utf-8')):
        i = hid(r['암호화요양기호'])
        if i in base: codes.setdefault(i, set()).add(r['진료과목코드'])

    def record(i, t, lv, dept):
        r, dt = base[i], det.get(i)
        lat, lng = round(float(r['좌표(Y)']), 6), round(float(r['좌표(X)']), 6)
        st, slat, slng, sko = min(stl, key=lambda s: meters(lat, lng, s[1], s[2]))
        ex = ''
        for tr in trans.get(i, []):
            if tr['교통편명'] != '지하철' or not (tr['하차지점'] or '').startswith(sko): continue
            for k in ('하차지점', '방향', '거리', '비고'):
                m = EXIT_RE.search(tr[k] or '')
                if m: ex = m.group(1); break
            if ex: break
        fm = FLOOR_RE.search(r['주소'])
        return {'id': i, 'n': r['요양기관명'], 't': t, 'lv': lv, 'lat': lat, 'lng': lng, 'addr': r['주소'],
                'tel': r['전화번호'], 'doc': int(r['총의사수'] or 0), 'd': dept, 'h': hours(dt),
                'lunch': (dt or {}).get('점심시간_평일') or None,
                'er': bool(dt and (dt['응급실_주간_운영여부'] == 'Y' or dt['응급실_야간_운영여부'] == 'Y')),
                'st': st, 'exit': ex, 'walk': max(1, round(meters(lat, lng, slat, slng) / 75)),
                'fl': ((fm.group(1) or '') + fm.group(2)) if fm else ''}

    files = sorted(f for f in os.listdir(DATA) if re.match(r'^\d+\.js$', f))
    if check:  # rebuild the existing medical records with these rules and count differences
        diff, total = {}, 0
        for f in files:
            gu, d = read_gu(os.path.join(DATA, f))
            for h in d['h']:
                if h['t'] in NEW_TYPES: continue
                total += 1
                mine = record(h['id'], h['t'], h['lv'], [x for x in h['d'] if x not in ('dent', 'kmed')])
                for k in mine:
                    if k != 'd' and mine[k] != h[k]: diff[k] = diff.get(k, 0) + 1
        print('checked', total, 'existing records; fields that differ:', diff or 'none')
        return

    added, tagged = {}, 0
    meta = open(os.path.join(DATA, 'index.js'), encoding='utf-8').read()
    for f in files:
        gu, d = read_gu(os.path.join(DATA, f))
        keep = []
        for h in d['h']:
            if h['t'] in NEW_TYPES: continue  # re-added below
            h['d'] = [x for x in h['d'] if x not in ('dent', 'kmed')]
            cs = codes.get(h['id'], set())
            if cs & DENT_CODES: h['d'].append('dent'); tagged += 1
            if cs & KMED_CODES: h['d'].append('kmed'); tagged += 1
            keep.append(h)
        for i, r in base.items():
            if r['시군구코드'] == gu and r['종별코드명'] in NEW_TYPES:
                lv, dept = NEW_TYPES[r['종별코드명']]
                keep.append(record(i, r['종별코드명'], lv, [dept]))
                added[r['종별코드명']] = added.get(r['종별코드명'], 0) + 1
        keep.sort(key=lambda h: h['n'])
        d['h'] = keep
        write_gu(os.path.join(DATA, f), gu, d)
        meta = re.sub(r'("%s":\{"name":"[^"]+","bbox":\[[^\]]+\],"n":)\d+' % gu, r'\g<1>%d' % len(keep), meta)
    open(os.path.join(DATA, 'index.js'), 'w', encoding='utf-8').write(meta)
    print('added', added, '; departments tagged on existing hospitals:', tagged)


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    if not args: sys.exit(__doc__)
    main(args[0], check='--check' in sys.argv)
