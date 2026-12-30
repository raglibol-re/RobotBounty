"""HTTP front for the stacking evaluator.

POST /submissions takes a multipart upload and calls robotics.d2.accept, which replays the
submission and pays it through the bounty contract. GET /health reports the evaluator address
that bounties must name. GET /sample returns a scripted example demonstration, generated on the
evaluator's own machine. Paths are matched by suffix, so the same handler serves /health
locally and /api/health on Vercel.
"""

import argparse
from email.parser import BytesParser
from email.policy import HTTP
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import re
from tempfile import gettempdir

from stellar_sdk import Keypair

from . import testnet
from .d2 import Duplicate, accept
from .stacking import MAX_BYTES, SPEC, TERMS_HASH, Rejected, Stacking, canonical, digest, sample

# Contract errors that can surface while the evaluator calls `release`.
CONTRACT_ERRORS = {
    4: ("rejected", "Bounty not found."),
    7: ("rejected", "The bounty deadline has passed."),
    9: ("duplicate", "This submission was already paid."),
    10: ("rejected", "The bounty budget is used up."),
    11: ("rejected", "The bounty is not funded enough to pay another reward."),
}
CONTRACT_ERROR = re.compile(r"Error\(Contract, #(\d+)\)")


def settings():
    secret = os.environ.get("EVALUATOR_SECRET")
    return {
        "signer": Keypair.from_secret(secret) if secret else None,
        "contract": os.environ.get("ROBOTBOUNTY_CONTRACT", testnet.DEFAULT_CONTRACT),
        "db": Path(os.environ.get("ROBOTBOUNTY_DB", Path(gettempdir()) / "robotbounty-evaluator.sqlite")),
        "origins": [o.strip() for o in os.environ.get("ALLOWED_ORIGINS", "").split(",") if o.strip()],
    }


def health(config):
    if config["signer"] is None:
        return 503, {"ok": False, "error": "EVALUATOR_SECRET is not set."}
    return 200, {
        "ok": True, "evaluator": config["signer"].public_key, "contract": config["contract"],
        "terms_hash": TERMS_HASH, "max_bytes": MAX_BYTES,
    }


def example(query):
    variant = dict(p.split("=", 1) for p in query.split("&") if "=" in p).get("variant", "near")
    if variant not in SPEC["variants"]:
        return 400, {"error": f"variant must be one of {', '.join(SPEC['variants'])}."}
    return 200, canonical(sample(Stacking(), variant))


def form_fields(content_type, body):
    if not content_type or not content_type.startswith("multipart/form-data"):
        raise ValueError("Send the submission as multipart/form-data.")
    message = BytesParser(policy=HTTP).parsebytes(
        f"Content-Type: {content_type}\r\n\r\n".encode() + body
    )
    fields = {}
    for part in message.iter_parts():
        name = part.get_param("name", header="content-disposition")
        if name:
            fields[name] = part.get_payload(decode=True) or b""
    return fields


def submit(config, fields):
    if config["signer"] is None:
        return 503, {"error": "EVALUATOR_SECRET is not set."}
    raw = fields.get("file")
    bounty = fields.get("bounty_id", b"").decode().strip()
    contributor = fields.get("contributor", b"").decode().strip()
    if raw is None or not bounty or not contributor:
        return 400, {"error": "Fields file, bounty_id and contributor are required."}
    if not bounty.isdigit():
        return 400, {"error": "bounty_id must be a non-negative integer."}

    submission_id = digest(raw)
    try:
        receipt = accept(config["db"], config["contract"], int(bounty), contributor, raw, config["signer"])
    except Duplicate as error:
        return 200, {"submission_id": submission_id, "status": "duplicate", "reason": str(error)}
    except Rejected as error:
        return 200, {"submission_id": submission_id, "status": "rejected", "reason": str(error)}
    except Exception as error:  # Stellar RPC and simulation failures
        match = CONTRACT_ERROR.search(str(error))
        if match and int(match.group(1)) in CONTRACT_ERRORS:
            status, reason = CONTRACT_ERRORS[int(match.group(1))]
            return 200, {"submission_id": submission_id, "status": status, "reason": reason}
        return 502, {"submission_id": submission_id, "error": f"Stellar request failed: {error}"}
    return 200, {"submission_id": submission_id, "status": "accepted", "tx_hash": receipt["transaction_hash"]}


class Handler(BaseHTTPRequestHandler):
    def reply(self, status, document):
        body = json.dumps(document).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.cors()
        self.end_headers()
        self.wfile.write(body)

    def cors(self):
        origin = self.headers.get("Origin")
        if origin and origin in settings()["origins"]:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
            self.send_header("Vary", "Origin")

    def route(self):
        return self.path.split("?", 1)[0].rstrip("/").rsplit("/", 1)[-1]

    def do_OPTIONS(self):
        self.send_response(204)
        self.cors()
        self.end_headers()

    def do_GET(self):
        if self.route() == "health":
            self.reply(*health(settings()))
        elif self.route() == "sample":
            status, body = example(self.path.partition("?")[2])
            if status != 200:
                return self.reply(status, body)
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Disposition", 'attachment; filename="stacking-example.json"')
            self.send_header("Content-Length", str(len(body)))
            self.cors()
            self.end_headers()
            self.wfile.write(body)
        else:
            self.reply(404, {"error": "Not found."})

    def do_POST(self):
        if self.route() != "submissions":
            return self.reply(404, {"error": "Not found."})
        length = int(self.headers.get("Content-Length") or 0)
        # Multipart framing adds a little on top of the file itself.
        if length > MAX_BYTES + 64_000:
            return self.reply(413, {"error": f"Submissions are limited to {MAX_BYTES} bytes."})
        try:
            fields = form_fields(self.headers.get("Content-Type"), self.rfile.read(length))
        except ValueError as error:
            return self.reply(400, {"error": str(error)})
        self.reply(*submit(settings(), fields))


def main():
    parser = argparse.ArgumentParser(description="Serve the evaluator over HTTP for local use.")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8787)
    args = parser.parse_args()
    server = ThreadingHTTPServer((args.host, args.port), Handler)
    print(f"Evaluator listening on http://{args.host}:{args.port}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
