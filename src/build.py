"""Packs everything into one HTML file.  python build.py <output file>"""
import sys, urllib.parse
from pathlib import Path
HERE = Path(__file__).resolve().parent
REPO, SITE, VERSION = 'https://github.com/abhaykpatel4/maps-timeline-to-video/', 'https://abhaykpatel4.github.io/maps-timeline-to-video/', '1.4.0'
r = lambda f: (HERE / f).read_text('utf-8')
safe = lambda s: s.replace('</script', '<\\/script')
ICON = 'data:image/svg+xml,' + urllib.parse.quote(r('icon.svg').strip(), safe=" =:/'(),;")
META = f'''<link rel="canonical" href="{SITE}"><meta property="og:type" content="website"><meta property="og:title" content="Maps Timeline to Video"><meta property="og:description" content="Turn your Google Maps Timeline into a 3D satellite flyover video, in your browser."><meta property="og:url" content="{SITE}"><meta property="og:image" content="{SITE}img/social.jpg"><meta name="twitter:card" content="summary_large_image">'''
h = r('page.html')
for k, v, many in [('/*ICON_URI*/', ICON.replace('"', '%22'), 1), ('/*REPO*/', REPO, 1), ('/*SITE_TEXT*/', SITE[8:].rstrip('/'), 1), ('/*SITE*/', SITE, 1), ('/*VERSION*/', VERSION, 0), ('<!--SITE_META-->', META, 0),
        ('/*ICONS_JS*/', r('icons.js'), 0), ('/*DATA_JS*/', r('data.js'), 0), ('/*SAMPLE_JS*/', r('sample.js') + r('plan.js'), 0), ('/*PLANNER_JS*/', r('planner.js'), 0), ('/*UI_JS*/', r('ui.js'), 0),
        ('/*PLACES*/', safe(r('lib/places.json')), 0), ('/*MUXER_JS*/', safe(r('lib/muxer.js')), 0), ('/*MAPLIBRE_CSS*/', r('lib/maplibre.css'), 0), ('/*MAPLIBRE_JS*/', safe(r('lib/maplibre.js')), 0)]:
    assert h.count(k) >= 1 and (many or h.count(k) == 1), k
    h = h.replace(k, v)
Path(sys.argv[1]).write_text(h, 'utf-8', newline='\n')
print(sys.argv[1], len(h) // 1024, 'KB')
