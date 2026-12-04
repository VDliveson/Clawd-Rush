# Serves the game at http://localhost:8765 (this computer only) and tells the browser
# not to cache, so edits show up on a normal reload.
import functools
import http.server
import os


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


handler = functools.partial(NoCacheHandler, directory=os.path.dirname(os.path.abspath(__file__)))
print("Clawd Jump: http://localhost:8765")
http.server.ThreadingHTTPServer(("127.0.0.1", 8765), handler).serve_forever()
