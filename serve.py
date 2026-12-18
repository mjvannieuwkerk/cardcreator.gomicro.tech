#!/usr/bin/env python3
"""Local server for Card Creator.

Like `python3 -m http.server`, but it tells the browser to revalidate every file on
each load (Cache-Control: no-cache), so a reload always picks up updated files.
Plain http.server lets Chrome reuse cached copies, which can mix old and new files.

Usage:  python3 serve.py [port]      (default port 8000, then open http://localhost:8000)
"""
import http.server
import os
import sys


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        '.js': 'text/javascript',
        '.mjs': 'text/javascript',
        '.ttf': 'font/ttf',
        '.svg': 'image/svg+xml',
    }

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()


class Server(http.server.ThreadingHTTPServer):
    # Browsers load ~25 ES modules in parallel. The default listen backlog (5) can drop
    # some of those connections on macOS, which leaves the app half-loaded.
    request_queue_size = 128
    daemon_threads = True


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    server = Server(('127.0.0.1', port), NoCacheHandler)
    print(f'Card Creator running at http://localhost:{port}  (Ctrl+C to stop)')
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == '__main__':
    main()
