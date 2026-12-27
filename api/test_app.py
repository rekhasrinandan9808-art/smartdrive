"""Run: python test_app.py"""
import hashlib, hmac, os, tempfile, time
os.environ["SMARTDRIVE_DB"] = os.path.join(tempfile.mkdtemp(), "t.db")
from fastapi.testclient import TestClient
from main import app

c = TestClient(app)
spot = {"lat": 12.97, "lng": 77.59, "size": "large", "reporter": "a"}
assert c.post("/api/hazards", json=spot).json()["confidence"] == 0.33
assert c.post("/api/hazards", json=spot).json()["confidence"] == 0.33
assert c.post("/api/hazards", json={**spot, "reporter": "b"}).json()["confidence"] == 0.67
levels = [c.post("/api/risk", json={"clearance": v, "size": "large", "speed": 30}).json()["level"] for v in (200, 165)]
assert levels == ["medium", "high"], levels
assert c.post("/api/login", json={"pin": "0000"}).status_code == 401
auth = c.post("/api/login", json={"pin": "1234"}).json()
head = {"X-Token": auth["token"]}

def send(cmd, nonce, speed=0, ts=None):
    ts = ts or int(time.time())
    sig = hmac.new(auth["key"].encode(), f"{cmd}|{ts}|{nonce}".encode(), hashlib.sha256).hexdigest()
    return c.post("/api/command", headers=head, json={"command": cmd, "ts": ts, "nonce": nonce, "signature": sig, "speed": speed}).status_code

assert send("open_window", "nonce-0001") == 200
assert send("open_window", "nonce-0001") == 403          # replay
assert send("open_window", "nonce-0002", ts=1) == 403    # expired
assert send("unlock_doors", "nonce-0003", speed=20) == 409
ev = [{"id": "event-0001", "kind": "theft_alert", "happened_at": 1, "lat": 0, "lng": 0}]
assert c.post("/api/events", json=ev).status_code == 401
c.post("/api/events", json=ev, headers=head); c.post("/api/events", json=ev, headers=head)
assert len(c.get("/api/events", headers=head).json()) == 1
print("All checks passed")

# ESP32 forwarding, checked against a stand-in board on this computer
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
got = []

class Board(BaseHTTPRequestHandler):
    def reply(self, text):
        self.send_response(200); self.end_headers(); self.wfile.write(text.encode())
    def do_GET(self):
        self.reply("abc123")
    def do_POST(self):
        got.append(self.rfile.read(int(self.headers["Content-Length"])).decode()); self.reply("ok")
    def log_message(self, *a):
        pass

board = HTTPServer(("127.0.0.1", 0), Board)
threading.Thread(target=board.serve_forever, daemon=True).start()
cfg = {"enabled": True, "address": f"127.0.0.1:{board.server_port}", "key": "k" * 20}
assert c.post("/api/esp32", json=cfg).status_code == 401
assert c.post("/api/esp32", json={**cfg, "address": "8.8.8.8"}, headers=head).status_code == 422
assert "key" not in c.post("/api/esp32", json=cfg, headers=head).json()
assert send("open_window", "nonce-0010") == 200
expected = hmac.new(b"k" * 20, b"abc123|25|1", hashlib.sha256).hexdigest()
assert got == [f"pin=25&on=1&sig={expected}"], got
board.shutdown(); board.server_close()
assert send("close_window", "nonce-0011") == 502
print("ESP32 checks passed")
