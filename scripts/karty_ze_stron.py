#!/usr/bin/env python3
"""Sprawdza na stronach siłowni (z OpenStreetMap), czy klub sam pisze, że przyjmuje karty sportowe.
Szanuje robots.txt, jedno zapytanie na domenę co 3 s. Zapisuje tylko: adres strony, znalezione karty i krótki fragment tekstu do weryfikacji."""
import json, re, time, urllib.parse, urllib.robotparser, sys
import urllib.request, socket
socket.setdefaulttimeout(15)  # robots.txt i strony: bez wiszenia na martwych serwerach
UA = 'ForgeGymCheck/1.0 (+https://github.com/LinkFour/forge-training-app)'
KARTY = {
  'multisport': r'multi\s?sport',
  'medicover': r'medicover\s?sport',
  'fitprofit': r'fit\s?profit|fitsport',
  'pzu': r'pzu\s?sport',
  'beactive': r'be\s?active',
  'ok_system': r'ok\s?system',
}
robots, last = {}, {}
def allowed(u):
    p = urllib.parse.urlparse(u); base = f'{p.scheme}://{p.netloc}'
    if base not in robots:
        rp = urllib.robotparser.RobotFileParser(); rp.set_url(base + '/robots.txt')
        try: rp.read()
        except Exception: rp = None
        robots[base] = rp
    rp = robots[base]
    return True if rp is None else rp.can_fetch(UA, u)
def get(u):
    if not allowed(u): return None, 'robots'
    host = urllib.parse.urlparse(u).netloc
    w = 3 - (time.time() - last.get(host, 0))
    if w > 0: time.sleep(w)
    last[host] = time.time()
    try:
        r = urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': UA, 'Accept-Language': 'pl'}), timeout=20)
        return r.read(2_000_000).decode('utf-8', 'ignore'), None
    except Exception as e:
        return None, type(e).__name__
def scan(html):
    t = re.sub(r'<script.*?</script>|<style.*?</style>', ' ', html, flags=re.S | re.I)
    alts = ' '.join(re.findall(r'(?:alt|title|src)="([^"]+)"', t, flags=re.I))
    txt = re.sub(r'<[^>]+>', ' ', t); txt = re.sub(r'\s+', ' ', txt)
    out = {}
    for k, rx in KARTY.items():
        m = re.search(rx, txt, flags=re.I)
        if m: out[k] = txt[max(0, m.start() - 60):m.end() + 60].strip()
        else:
            a = re.search(rx, alts, flags=re.I)
            if a: out[k] = '(grafika: ' + a.group(0) + ')'
    title = re.search(r'<title[^>]*>(.*?)</title>', html, flags=re.S | re.I)
    return out, (title.group(1).strip()[:120] if title else '')
def links(html, base, keep):
    s = set()
    for h in re.findall(r'href="([^"#]+)"', html):
        u = urllib.parse.urljoin(base, h)
        if urllib.parse.urlparse(u).netloc == urllib.parse.urlparse(base).netloc and keep(u): s.add(u.split('?')[0].rstrip('/'))
    return sorted(s)
def main():
    d = json.load(open('data/osm-silownie.json'))['elements']
    urls = {}
    for e in d:
        t = e.get('tags', {}); u = t.get('website') or t.get('contact:website')
        if u and u.startswith('http') and 'facebook.com' not in u and 'instagram.com' not in u:
            urls.setdefault(u.rstrip('/'), []).append(e['type'][0] + str(e['id']))
    # sieć Zdrofit: strona z listą klubów -> strony klubów
    keep = lambda u: re.match(r'https://zdrofit\.pl/[a-z0-9-]+/?$', u) and not re.search(r'/(karnety|kontakt|kariera|blog|regulaminy?|zajecia|trenerzy|cennik|faq|kluby-fitness|promocje|polityka[a-z-]*|o-nas|franczyza)$', u)
    s = 'https://zdrofit.pl/kluby-fitness'
    h, err = get(s)
    print('seed', s, err, file=sys.stderr)
    if h:
        for u in links(h, s, keep): urls.setdefault(u, [])
    res = []
    for i, (u, ids) in enumerate(sorted(urls.items())):
        h, err = get(u)
        row = {'url': u, 'osm': ids}
        if h: row['karty'], row['tytul'] = scan(h)
        else: row['blad'] = err
        res.append(row)
        if i % 50 == 0: print(i, len(urls), file=sys.stderr, flush=True)
    json.dump(res, open('data/karty-ze-stron.json', 'w'), ensure_ascii=False, indent=0)
    ok = [r for r in res if r.get('karty')]
    print('stron', len(res), 'z kartami', len(ok))
    for k in KARTY: print(k, sum(1 for r in res if k in r.get('karty', {})))
main()
