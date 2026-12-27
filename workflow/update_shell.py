"""Update or verify the campus service worker's offline file list."""
import argparse
import hashlib
import json
from pathlib import Path
import re
from urllib.parse import urlsplit

BASE = Path(__file__).resolve().parents[1]
START = '// BEGIN generated shell'
END = '// END generated shell'

def build(root):
    names = {'./', 'study/', 'campus/map.html', 'mark.svg', 'campus/mark.svg',
             'campus/campus.svg', 'manifest.webmanifest'}
    for name in ('index.html', 'studio.css', 'study/index.html', 'campus/map.html'):
        p = root/name
        text = p.read_text(encoding='utf-8')
        for value in re.findall(r'''(?:src=|href=|url\()\s*["']?([^"'\s)]+)''', text):
            url = urlsplit(value)
            if url.scheme or url.netloc or not url.path.endswith(('.css','.js','.woff2','.svg','.webp','.png')):
                continue
            target = (p.parent/url.path).resolve().relative_to(root).as_posix()
            names.add(target+('?' + url.query if url.query else ''))
        if name == 'index.html':
            names.update(re.findall(r'assets/[\w-]+\.(?:png|webp|woff2)', text))
        if name == 'campus/map.html':
            names.update('assets/'+key+'-sm.webp' for key in re.findall(
                r",\s*-?\d+(?:\.\d+)?,\s*-?\d+(?:\.\d+)?,\s*'([\w-]+)',", text))
    sw = (root/'sw.js').read_text(encoding='utf-8')
    head, body = sw.split(START)
    _, tail = body.split(END)
    digest = hashlib.sha256((head+tail).encode())
    size = 0
    for name in sorted(names):
        key = urlsplit(name).path
        file = root/key
        if file.is_dir():
            file = file/'index.html'
        data = file.read_bytes()
        if len(data)>1536*1024:
            raise ValueError('Oversized asset '+name)
        size += len(data)
        if file.suffix in {'.js','.css','.html','.webmanifest','.svg'}:
            data = data.replace(b'\r\n',b'\n')
        digest.update(name.encode()+b'\0'+hashlib.sha256(data).digest())
    if size>4*1024*1024:
        raise ValueError('Offline shell exceeds 4 MiB')
    version=digest.hexdigest()[:16]
    manifest=json.dumps(sorted(names),ensure_ascii=False,indent=2)
    print(f'Offline shell {version}: {len(names)} files, {size} bytes')
    return f"{head}{START}\nconst REVISION = '{version}';\nconst PRECACHE = {manifest};\n{END}{tail}"

if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--check', action='store_true')
    flags=ap.parse_args()
    file=BASE/'sw.js'
    expected=build(BASE)
    if flags.check:
        if file.read_text(encoding='utf-8') != expected:
            raise SystemExit('Offline manifest out of date. Run workflow/update_shell.py')
    else:
        file.write_text(expected, encoding='utf-8',newline='\n')
