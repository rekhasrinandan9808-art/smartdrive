"""Part B (vehicle and security): owner login, signed commands, event log."""
import hashlib, hmac, os, secrets, time
from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel, Field
import esp32
import store

router = APIRouter(prefix="/api")
PIN = os.environ.get("SMARTDRIVE_PIN", "1234")   # demo PIN: change it
COMMANDS = {"open_window", "close_window", "lock_doors", "unlock_doors", "ac_on", "ac_off"}
sessions, nonces, fails = {}, {}, []              # in memory: restart = log in again


class Login(BaseModel):
    pin: str


@router.post("/login")
def login(q: Login):
    """Checks the owner's PIN and registers this browser with its own signing key."""
    now = time.time()
    fails[:] = [t for t in fails if now - t < 60]
    if len(fails) >= 5:
        raise HTTPException(429, "too many wrong PINs, wait a minute")
    if not hmac.compare_digest(q.pin.encode(), PIN.encode()):
        fails.append(now)
        if len(fails) == 3:       # suspicious activity: shown to the owner after login
            store.put("event", {"kind": "suspicious: 3 wrong PINs", "happened_at": now, "synced_at": now})
        raise HTTPException(401, "wrong PIN")
    token, key = secrets.token_hex(16), secrets.token_hex(32)
    sessions[token] = key
    return {"token": token, "key": key}


def device_key(token):
    if token not in sessions:
        raise HTTPException(401, "log in first")
    return sessions[token]


class Command(BaseModel):
    command: str
    ts: int
    nonce: str = Field(min_length=8, max_length=64)
    signature: str
    speed: float = 0          # reported by the simulator


@router.post("/command")
def command(c: Command, x_token: str = Header("")):
    """The gateway: every check must pass before the simulator is told to act."""
    key = device_key(x_token)
    good = hmac.new(key.encode(), f"{c.command}|{c.ts}|{c.nonce}".encode(), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(good.encode(), c.signature.encode()):
        raise HTTPException(403, "bad signature")
    now = time.time()
    if abs(now - c.ts) > 30:
        raise HTTPException(403, "command expired")
    if c.nonce in nonces:
        raise HTTPException(403, "command already used")
    nonces[c.nonce] = now
    if c.command not in COMMANDS:
        raise HTTPException(422, "unknown command")
    if c.command == "unlock_doors" and c.speed > 0:
        raise HTTPException(409, "doors stay locked while the car is moving")
    hardware = esp32.forward(c.command)
    return {"ok": True, "command": c.command, "hardware": hardware}


class Event(BaseModel):
    id: str = Field(min_length=8, max_length=64)   # made by the car, so resending is harmless
    kind: str
    happened_at: float
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)


@router.post("/events")
def add_events(events: list[Event], x_token: str = Header("")):
    device_key(x_token)
    for e in events:
        if not store.get("event", e.id):
            store.put("event", {**e.model_dump(), "synced_at": time.time()})
    return {"saved": [e.id for e in events]}


@router.get("/events")
def list_events(x_token: str = Header("")):
    device_key(x_token)
    return sorted(store.all_docs("event"), key=lambda e: -e["happened_at"])[:200]
