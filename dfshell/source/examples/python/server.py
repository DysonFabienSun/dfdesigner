import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import re
import sys
from threading import Thread
from urllib.parse import parse_qs, urlsplit

parser = argparse.ArgumentParser(description="DFShell synthetic Python app")
parser.add_argument("port", type=int)
parser.add_argument("--managed", action="store_true")
parser.add_argument("--evidence", type=Path)
args = parser.parse_args()


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        url = urlsplit(self.path)
        if url.path == "/ready":
            self.send_response(204)
            self.end_headers()
        elif url.path == "/":
            self.reply(Path(__file__).with_name("index.html").read_text(encoding="utf-8"), "text/html")
        elif url.path == "/seen" and args.evidence:
            query = parse_qs(url.query)
            label = query.get("run", [""])[0]
            visits = query.get("visits", [""])[0]
            if re.fullmatch(r"[A-Za-z0-9_-]+", label) and re.fullmatch(r"\d+", visits):
                (args.evidence / f"{label}.txt").write_text(visits, encoding="utf-8")
            self.reply("seen")
        else:
            self.send_error(404)

    def reply(self, content, kind="text/plain"):
        data = content.encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", f"{kind}; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, *_):
        pass


with ThreadingHTTPServer(("127.0.0.1", args.port), Handler) as server:
    if args.evidence:
        (args.evidence / "pid.txt").write_text(str(os.getpid()), encoding="utf-8")
    if args.managed:
        def monitor_stdin():
            sys.stdin.buffer.read()
            server.shutdown()

        Thread(target=monitor_stdin, daemon=True).start()
    server.serve_forever(poll_interval=0.05)
