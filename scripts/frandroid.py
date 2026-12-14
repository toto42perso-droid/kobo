"""Copie le flux officiel Frandroid dans l'artefact Pages, sans proxy navigateur."""
import json
import re
import sys
import time
import html
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path

FEED = 'https://www.frandroid.com/feed'


def plain(value):
    return html.unescape(re.sub(r'<[^>]*>', ' ', value or '')).strip()


def parse_feed(content):
    root = ET.fromstring(content)
    items = []
    for item in root.findall('./channel/item')[:40]:
        link = item.findtext('link') or ''
        if not link.startswith('https://www.frandroid.com/'):
            continue
        items.append(dict(title=plain(item.findtext('title')),
                          summary=plain(item.findtext('description')),
                          date=item.findtext('pubDate') or '', link=link))
    if not items:
        raise ValueError('Flux Frandroid vide ou invalide')
    return items


def main(output):
    for attempt in range(3):
        try:
            request = urllib.request.Request(FEED, headers={'User-Agent': 'InkOS-RSS/1.0',
                                                           'Accept': 'application/rss+xml, application/xml'})
            with urllib.request.urlopen(request, timeout=30) as response:
                items = parse_feed(response.read(5_000_000))
            result = dict(source=FEED, updatedAt=datetime.now(timezone.utc).isoformat(), items=items)
            path = Path(output)
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(json.dumps(result, ensure_ascii=False), encoding='utf-8')
            return
        except Exception:
            if attempt == 2:
                raise  # Échec explicite ; ne jamais déployer une liste inventée ou vide.
            time.sleep(3)


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'data/frandroid.json')
