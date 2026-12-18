import base64
import json
import sys


def offline(event, args):
    if event.startswith("socket."):
        raise AssertionError("Unexpected socket access")


sys.addaudithook(offline)
from olip_sdk import check_preview, consent_digest, validate

answers = []
for v in json.load(sys.stdin):
    data = base64.b64decode(v["encoded"])
    digest = None
    if v["kind"] == "preview":
        rows = check_preview(data)
        try:
            digest = consent_digest(data)
        except ValueError as failure:
            assert str(failure) == rows[-1]["code"]
    else:
        rows = validate(v["kind"], data)
    answers.append(dict(rows=rows, digest=digest))
print(json.dumps(answers))
