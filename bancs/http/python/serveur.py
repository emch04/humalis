"""La même route JSON avec la bibliothèque standard de Python (un fil par connexion). Usage : PORT=3103 python3 serveur.py"""
import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

CORPS = json.dumps([{"id": "1", "texte": "Bonjour"}], ensure_ascii=False).encode()


class Route(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def do_GET(self):
        if self.path == "/api/messages":
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(CORPS)))
            self.end_headers()
            self.wfile.write(CORPS)
        else:
            self.send_response(404)
            self.send_header("Content-Length", "0")
            self.end_headers()

    def log_message(self, *args):
        pass


port = int(os.environ.get("PORT", "3103"))
print(f"prêt : {port}", flush=True)
ThreadingHTTPServer(("127.0.0.1", port), Route).serve_forever()
