"""ESP32 module: settings from the app; approved commands are forwarded to the board."""
import hashlib, hmac, ipaddress, json, urllib.request
from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel, Field
import store

router = APIRouter(prefix="/api/esp32")
# command -> (output, on?)
ACTIONS = {"open_window": ("window", 1), "close_window": ("window", 0), "unlock_doors": ("lock", 1),
           "lock_doors": ("lock", 0), "ac_on": ("ac", 1), "ac_off": ("ac", 0)}


class Config(BaseModel):
    enabled: bool = False
    address: str = ""          # for example 192.168.1.50
    key: str = ""              # same as SHARED_KEY in the sketch; empty keeps the saved one
    pins: dict[str, int] = Field(default_factory=lambda: {"window": 25, "lock": 26, "ac": 27})


def load():
    return store.get("esp32", "config") or {**Config().model_dump(), "id": "config"}


def check_address(address):
    """Only a private network IP, so the server cannot be pointed at internet sites."""
    host, _, port = address.partition(":")
    try:
        ok = ipaddress.ip_address(host).is_private and (not port or 0 < int(port) < 65536)
    except ValueError:
        ok = False
    if not ok:
        raise HTTPException(422, "enter the board's local IP address, like 192.168.1.50")


def call(address, path, data=None):
    try:
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        with opener.open(f"http://{address}{path}", data=data, timeout=3) as res:
            return res.read(200).decode().strip()
    except OSError:
        raise HTTPException(502, "ESP32 did not respond")


def forward(command):
    """Called by the command gateway after all its checks. False = simulator only."""
    c = load()
    if not c["enabled"]:
        return False
    output, on = ACTIONS[command]
    nonce = call(c["address"], "/nonce")                  # one-time value from the board
    message = f"{nonce}|{c['pins'][output]}|{on}"
    sig = hmac.new(c["key"].encode(), message.encode(), hashlib.sha256).hexdigest()
    call(c["address"], "/set", f"pin={c['pins'][output]}&on={on}&sig={sig}".encode())
    return True


def owner(token):
    from car import device_key
    device_key(token)


def public(c):
    return {"enabled": c["enabled"], "address": c["address"], "pins": c["pins"], "has_key": bool(c["key"])}


@router.get("")
def read(x_token: str = Header("")):
    owner(x_token)
    return public(load())


@router.post("")
def save(q: Config, x_token: str = Header("")):
    owner(x_token)
    if q.address:
        check_address(q.address)
    key = q.key or load()["key"]
    if q.enabled and not (q.address and len(key) >= 16):
        raise HTTPException(422, "to enable, set the address and a key of at least 16 characters")
    if set(q.pins) != {"window", "lock", "ac"}:
        raise HTTPException(422, "set pins for window, lock and ac")
    return public(store.put("esp32", {**q.model_dump(), "key": key, "id": "config"}))


@router.get("/status")
def status(x_token: str = Header("")):
    owner(x_token)
    address = load()["address"]
    if not address:
        raise HTTPException(422, "save the board's address first")
    check_address(address)
    return {"reply": call(address, "/ping")}
