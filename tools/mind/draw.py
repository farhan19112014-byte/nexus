"""Draws the pictures of his mind into public/mind (see README.md)."""
import base64, functools, http.server, io, pathlib, subprocess, sys, tempfile, threading
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / 'public' / 'mind'
names = sys.argv[1:] or ['idea', 'wonder', 'garden', 'count', 'story', 'art', 'play', 'heart', 'desk', 'desk-m']
OUT.mkdir(exist_ok=True)
with tempfile.TemporaryDirectory() as tmp:
    subprocess.run([ROOT / 'node_modules/.bin/esbuild', ROOT / 'tools/mind/places.ts', '--bundle', f'--outfile={tmp}/places.js', '--log-level=error'], check=True)
    pathlib.Path(tmp, 'index.html').write_text('<body><script src="places.js"></script>')
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=tmp))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    with sync_playwright() as p:
        b = p.chromium.launch(channel='chrome', args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        for n in names:
            w, h = {'desk': (1920, 640), 'desk-m': (1000, 560)}.get(n, (1600, 900))
            page = b.new_page(); page.on('pageerror', lambda e: print('error', e))
            page.goto(f'http://127.0.0.1:{server.server_port}/?p={n}&w={w * 2}&h={h * 2}'); page.wait_for_function("document.title == 'ok'", timeout=240_000)
            im = Image.open(io.BytesIO(base64.b64decode(page.evaluate('png').split(',')[1]))).crop((0, 0, w * 2, h * 2)).resize((w, h), Image.LANCZOS); page.close()
            if n.startswith('desk'): im.save(OUT / f'{n}.webp', quality=84, method=6)
            else: im.convert('RGB').save(OUT / f'{n}.jpg', quality=84, optimize=True, progressive=True)
            print(n)
        b.close()
