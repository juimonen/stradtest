#!/usr/bin/env python3
"""Local test server for the listening test.

Serves the tests in tests/ at http://localhost:8000/listeningtest.html?test=<name>
without PHP or MySQL:

- testconfig.php is answered from tests/<name>/config.json without the sample
  names, and the config.json files are blocked, like on the real server.
- Each audio file in a config.json is served from the test folder if it is
  there, and otherwise replaced by a generated test tone in dev/audio/. Each
  sample has its own pitch, and the pitch rises slowly over the file, so
  later play points sound higher than earlier ones.
- Submitting the form to endoftest.php prints the submitted fields here and
  shows the test's thank you page, like the real script does. Nothing is
  stored.

The config.json files are read again on every request, so edits show up on
reload.

Usage: python3 dev/serve.py [port]
"""

import http.server
import html
import json
import math
import os
import re
import struct
import sys
import urllib.parse
import wave

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TONE_DIR = os.path.join(ROOT, 'dev', 'audio')
TONE_RATE = 8000


def load_config(name):
    """tests/<name>/config.json, or None if there is no such test."""
    if not re.fullmatch(r'[A-Za-z0-9_-]+', name or ''):
        return None
    path = os.path.join(ROOT, 'tests', name, 'config.json')
    if not os.path.exists(path):
        return None
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def test_tone(index, seconds):
    """Path of a generated tone for sample number index, made if missing."""
    path = os.path.join(TONE_DIR, 'tone%02d-%ds.wav' % (index, seconds))
    if os.path.exists(path):
        return path
    os.makedirs(TONE_DIR, exist_ok=True)
    base = 220 * 2 ** (index / 12)  # A3 upwards in semitones, one per sample
    frames = bytearray()
    for n in range(TONE_RATE * seconds):
        t = n / TONE_RATE
        # frequency glides from base to 2 * base over the whole file
        phase = 2 * math.pi * base * (t + t * t / (2 * seconds))
        frames += struct.pack('<h', int(8000 * math.sin(phase)))
    with wave.open(path, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(TONE_RATE)
        w.writeframes(bytes(frames))
    print('generated', os.path.relpath(path, ROOT), 'for sample', index)
    return path


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def send_bytes(self, body, content_type):
        self.send_response(200)
        self.send_header('Content-Type', content_type)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        url = urllib.parse.urlsplit(self.path)
        path = urllib.parse.unquote(url.path)
        if os.path.basename(path) == 'config.json':
            self.send_error(403)
            return
        if path == '/testconfig.php':
            name = urllib.parse.parse_qs(url.query).get('test', [''])[0]
            config = load_config(name)
            if config is None:
                self.send_error(404, 'No such test: %s' % name)
                return
            for sample in config['samples']:
                del sample['name']
            self.send_bytes(json.dumps(config).encode('utf-8'), 'application/json')
            return
        m = re.fullmatch(r'/tests/([^/]+)/(.+)', path)
        config = m and load_config(m.group(1))
        if config and not os.path.exists(os.path.join(ROOT, path.lstrip('/'))):
            for i, sample in enumerate(config['samples']):
                if m.group(2) == sample['file']:
                    seconds = max(60, int(max(sample['points'])) + 15)
                    with open(test_tone(i, seconds), 'rb') as f:
                        self.send_bytes(f.read(), 'audio/wav')
                    return
        super().do_GET()

    def do_POST(self):
        if urllib.parse.urlsplit(self.path).path != '/endoftest.php':
            self.send_error(404)
            return
        length = int(self.headers.get('Content-Length', 0))
        fields = urllib.parse.parse_qs(self.rfile.read(length).decode('utf-8'),
                                       keep_blank_values=True)
        name = fields.get('test', [''])[0]
        config = load_config(name)
        if config is None:
            self.send_error(404, 'No such test: %s' % name)
            return

        print('\n--- %s submitted ---' % name)
        unlinked = config.get('unlinkedFields', [])
        for key, values in fields.items():
            where = ' (unlinked)' if key in unlinked else ''
            print('%-22s %s%s' % (key, ', '.join(values), where))

        names = {s['id']: s['name'] for s in config['samples']}
        ranking = [r.strip() for r in fields.get('ranking', [''])[0].split(',')]
        results = ''.join(html.escape(names[r]) + '<br>\n' for r in ranking if r in names)
        with open(os.path.join(ROOT, 'tests', name, 'thankyou.html'), encoding='utf-8') as f:
            page = f.read().replace('<!-- results -->', results)
        self.send_bytes(page.encode('utf-8'), 'text/html; charset=utf-8')


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    sys.stdout.reconfigure(line_buffering=True)
    for name in sorted(os.listdir(os.path.join(ROOT, 'tests'))):
        load_config(name)  # fail early if a config.json is broken
        print('open http://localhost:%d/listeningtest.html?test=%s' % (port, name))
    http.server.ThreadingHTTPServer(('localhost', port), Handler).serve_forever()
