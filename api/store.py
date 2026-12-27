"""Tiny SQLite store: each row is a JSON document. Swap for Supabase/PostGIS later."""
import json, os, sqlite3, urllib.parse, urllib.request, uuid

DB = os.environ.get("SMARTDRIVE_DB", os.path.join(os.path.dirname(__file__), "smartdrive.db"))


# Set both variables to store data in Supabase (run supabase.sql there first).
URL, KEY = os.environ.get("SUPABASE_URL"), os.environ.get("SUPABASE_SERVICE_KEY")


def _supabase(query, body=None):
    headers = {"apikey": KEY, "Authorization": f"Bearer {KEY}", "Content-Type": "application/json",
               "Prefer": "resolution=merge-duplicates"}
    req = urllib.request.Request(f"{URL}/rest/v1/docs{query}", headers=headers,
                                 data=None if body is None else json.dumps(body).encode())
    with urllib.request.urlopen(req, timeout=10) as res:
        return json.loads(res.read() or "[]")


def _con():
    con = sqlite3.connect(DB)
    con.execute("create table if not exists docs(kind text, id text, body text, primary key(kind,id))")
    return con


def put(kind, doc):
    doc.setdefault("id", uuid.uuid4().hex)
    if URL and KEY:
        _supabase("", {"kind": kind, "id": doc["id"], "body": doc})
        return doc
    con = _con()
    with con:
        con.execute("insert or replace into docs values(?,?,?)", (kind, doc["id"], json.dumps(doc)))
    con.close()
    return doc


def all_docs(kind):
    if URL and KEY:
        query = "?select=body&order=id&limit=1000&kind=eq." + urllib.parse.quote(kind)
        rows = []
        while True:                               # Supabase returns at most 1000 rows at a time
            page = _supabase(f"{query}&offset={len(rows)}")
            rows += page
            if len(page) < 1000:
                return [r["body"] for r in rows]
    con = _con()
    rows = con.execute("select body from docs where kind=?", (kind,)).fetchall()
    con.close()
    return [json.loads(r[0]) for r in rows]


def get(kind, id):
    if URL and KEY:
        rows = _supabase(f"?select=body&kind=eq.{urllib.parse.quote(kind)}&id=eq.{urllib.parse.quote(id, safe='')}")
        return rows[0]["body"] if rows else None
    return next((d for d in all_docs(kind) if d["id"] == id), None)
