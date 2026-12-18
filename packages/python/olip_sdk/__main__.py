import json
import sys

from . import check_preview, validate
from ._checks import _report


def main():
    try:
        if len(sys.argv) != 2:
            rows = [_report("USAGE", "indeterminate")]
        else:
            data = sys.stdin.buffer.read(262145)
            rows = check_preview(data) if sys.argv[1] == "preview" else validate(sys.argv[1], data)
    except Exception:
        rows = [_report("CHECK_UNAVAILABLE", "indeterminate")]
    print(json.dumps(rows, separators=(",", ":")))
    outcomes = {r["outcome"] for r in rows}
    return 2 if outcomes & {"unsupported", "indeterminate"} else int("fail" in outcomes)


if __name__ == "__main__":
    sys.exit(main())
