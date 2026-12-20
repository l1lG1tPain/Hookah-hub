"""Добавляет новые бренды/линейки/табаки и внешние оценки. Без --apply только считает. Запуск из корня репозитория."""
import csv, json, sys, urllib.request

env = dict(l.strip().split('=', 1) for l in open('.env', encoding='utf-8') if '=' in l and not l.startswith('#'))
url, key = env['SUPABASE_URL'].strip('"'), env['SUPABASE_SERVICE_ROLE'].strip('"')
apply = '--apply' in sys.argv


def req(path, body=None, prefer=None):
    h = {'apikey': key, 'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json'}
    if prefer:
        h['Prefer'] = prefer
    r = urllib.request.Request(f'{url}/rest/v1/{path}', json.dumps(body).encode() if body is not None else None, h)
    with urllib.request.urlopen(r) as res:
        t = res.read()
        return json.loads(t) if t else None


def every(table, cols):
    out = []
    while True:
        page = req(f'{table}?select={cols}&order=id&limit=1000&offset={len(out)}')
        out += page
        if len(page) < 1000:
            return out


def add(table, rows):
    if not apply:
        return [dict(r, id=f'new-{table}-{i}') for i, r in enumerate(rows)]
    out = []
    for i in range(0, len(rows), 500):
        out += req(table, rows[i:i + 500], 'return=representation')
    return out


def read(path):
    return list(csv.DictReader(open(path, encoding='utf-8-sig'), delimiter=';'))


def norm(s):
    return ' '.join((s or '').split()).lower()


new = read('supabase/seed/20261220_new_brands.csv')
ratings = read('supabase/seed/20261220_tobaccos_ratings.csv')

brands = {norm(b['name']): b['id'] for b in every('brands', 'id,name')}
for b in add('brands', [{'name': n} for n in sorted({r['brand'] for r in new}) if norm(n) not in brands]):
    brands[norm(b['name'])] = b['id']
    print('бренд', b['name'])

lines = {(l['brand_id'], norm(l['name'])): l['id'] for l in every('lines', 'id,brand_id,name')}
need = sorted({(brands[norm(r['brand'])], r['line']) for r in new if r['line']})
for l in add('lines', [{'brand_id': b, 'name': n} for b, n in need if (b, norm(n)) not in lines]):
    lines[(l['brand_id'], norm(l['name']))] = l['id']

tob = {(t['brand_id'], norm(t['name'])): t for t in every('tobaccos', 'id,brand_id,line_id,name')}
rows, clash = [], []
for r in new:
    b = brands[norm(r['brand'])]
    l = lines[(b, norm(r['line']))] if r['line'] else None
    name = r['name']
    old = tob.get((b, norm(name)))
    if old and old['line_id'] != l and r['line']:
        name = f"{name} ({r['line']})"
        old = tob.get((b, norm(name)))
    if old:
        clash.append(name)
        continue
    row = {'brand_id': b, 'line_id': l, 'name': name, 'description': r['description'],
           'taste_tags': [x.strip() for x in r['tastes'].split(',') if x.strip()]}
    tob[(b, norm(name))] = row
    rows.append(row)
for t in add('tobaccos', rows):
    tob[(t['brand_id'], norm(t['name']))] = t
print('новых табаков', len(rows), 'уже были', len(clash))

found, missing = {}, []
for r in ratings:
    if not r['rating']:
        continue
    b = brands.get(norm(r['brand']))
    l = lines.get((b, norm(r['line']))) if r['line'] else None
    for name in [r['name']] + ([f"{r['name']} ({r['line']})"] if r['line'] else []):
        t = tob.get((b, norm(name)))
        if t and t['line_id'] == l:
            found[t['id']] = {'tobacco_id': t['id'], 'rating': float(r['rating']),
                              'ratings_count': int(r['ratings_count']), 'reviews_count': int(r['reviews_count'] or 0),
                              'checked_at': r['checked_at']}
            break
    else:
        missing.append((r['brand'], r['line'], r['name']))
print('оценок сопоставлено', len(found), 'не найдено', len(missing), missing[:15])
if apply and '--no-ratings' not in sys.argv:
    vals = list(found.values())
    for i in range(0, len(vals), 500):
        req('tobacco_external_ratings?on_conflict=tobacco_id', vals[i:i + 500], 'resolution=merge-duplicates,return=minimal')
    print('записано')
