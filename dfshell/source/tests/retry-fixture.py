from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import sys
from threading import Thread

port = int(sys.argv[1])
evidence = Path(sys.argv[2])


class Handler(BaseHTTPRequestHandler):
    failed_once = False

    def do_GET(self):
        if self.path == "/ready":
            self.send_response(204)
            self.end_headers()
        elif self.path == "/":
            if not Handler.failed_once:
                Handler.failed_once = True
                (evidence / "first-503.txt").write_text("503", encoding="utf-8")
                self.send_error(503)
                return
            html = b"<!doctype html><title>Retry fixture</title><script>fetch('/retried')</script>"
            self.send_response(200)
            self.send_header("Content-Type", "text/html")
            self.send_header("Content-Length", str(len(html)))
            self.end_headers()
            self.wfile.write(html)
        elif self.path == "/retried":
            (evidence / "retried.txt").write_text("retried", encoding="utf-8")
            self.send_response(204)
            self.end_headers()
        else:
            self.send_error(404)

    def log_message(self, *_):
        pass


with ThreadingHTTPServer(("127.0.0.1", port), Handler) as server:
    def monitor_stdin():
        sys.stdin.buffer.read()
        server.shutdown()

    Thread(target=monitor_stdin, daemon=True).start()
    server.serve_forever(poll_interval=0.05)
