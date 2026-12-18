# SPDX-License-Identifier: Apache-2.0
import calendar
import hashlib
import json
import math
import re
from functools import lru_cache
from importlib.resources import files

from jsonschema import Draft202012Validator, FormatChecker
from referencing import Registry, Resource

_PREVIEW = "0.1/handoff-preview"
_LIMIT = 262144
_DATA = files("olip_sdk")
_INDEX = json.loads(_DATA.joinpath("catalog.json").read_bytes())
_FORMATS = FormatChecker(formats=[])
_PATTERNS = {k: re.compile(v, re.ASCII | re.I) for k, v in _INDEX["formats"].items()}


@_FORMATS.checks("email")
def _email(s):
    return not isinstance(s, str) or bool(_PATTERNS["email"].fullmatch(s))


@_FORMATS.checks("uri")
def _uri(s):
    return not isinstance(s, str) or bool(_PATTERNS["uri"].fullmatch(s))


# Match the pinned ajv-formats full profile, including UTC offsets and leap seconds.
@_FORMATS.checks("date-time")
def _timestamp(s):
    if not isinstance(s, str):
        return True
    m = re.fullmatch(
        r"(\d{4})-(\d\d)-(\d\d)[t\s](\d\d):(\d\d):(\d\d(?:\.\d+)?)(?:z|([+-])(\d\d)(?::?(\d\d))?)",
        s, re.I | re.ASCII)
    if not m:
        return False
    year, month, day, hour, minute = map(int, m.groups()[:5])
    sec = float(m[6])
    off_h, off_m = int(m[8] or 0), int(m[9] or 0)
    if not 1 <= month <= 12 or not 1 <= day <= calendar.monthrange(year, month)[1]:
        return False
    if off_h > 23 or off_m > 59:
        return False
    if hour <= 23 and minute <= 59 and sec < 60:
        return True
    sign = -1 if m[7] == "-" else 1
    utc_min = minute - off_m * sign
    utc_hour = hour - off_h * sign - (utc_min < 0)
    return utc_hour in (23, -1) and utc_min in (59, -1) and sec < 61


def _patterns(schema):
    # Python's $ otherwise accepts a trailing newline. JS digit classes are ASCII.
    if isinstance(schema, dict):
        if isinstance(schema.get("pattern"), str):
            schema["pattern"] = schema["pattern"].replace(r"\d", "[0-9]").replace("$", r"\Z")
        for item in schema.values():
            _patterns(item)
    if isinstance(schema, list):
        for item in schema:
            _patterns(item)


@lru_cache(maxsize=1)
def _load():
    docs = {}
    for name, meta in _INDEX["schemas"].items():
        raw = _DATA.joinpath(meta["file"]).read_bytes()
        if hashlib.sha256(raw).hexdigest() != meta["sha256"]:
            raise RuntimeError("SCHEMA_INTEGRITY")
        docs[name] = json.loads(raw)
        _patterns(docs[name])
    # A closed registry. The default referencing.Registry has no external retriever.
    registry = Registry().with_resources(
        (d["$id"], Resource.from_contents(d)) for d in docs.values())
    return {k: Draft202012Validator(v, registry=registry, format_checker=_FORMATS)
            for k, v in docs.items() if k != "0.1/common"}


def _report(code, outcome="fail", pointer="", check="structure"):
    return dict(protocolRelease="1.0.0", check=check, outcome=outcome,
                code=code, pointer=pointer, transmitted=False)


class _InputError(ValueError):
    pass


def _pairs(pairs):
    obj = {}
    for key, value in pairs:
        if key in obj:
            raise _InputError("DUPLICATE_KEY")
        obj[key] = value
    return obj


def _parse(source, digest):
    if isinstance(source, bytes):
        if len(source) > _LIMIT:
            raise _InputError("INPUT_SIZE")
        try:
            source = source.decode("utf-8")
        except UnicodeError:
            raise _InputError("INVALID_UTF8") from None
    if not isinstance(source, str):
        raise _InputError("INPUT_TYPE")
    if len(source) > _LIMIT or len(source.encode("utf-8", "surrogatepass")) > _LIMIT:
        raise _InputError("INPUT_SIZE")
    escaped = quoted = False
    depth = 0
    for char in source:
        if escaped:
            escaped = False
        elif quoted and char == "\\":
            escaped = True
        elif char == '"':
            quoted = not quoted
        elif not quoted:
            if char in "{[":
                depth += 1
                if depth > 48:
                    raise _InputError("INPUT_DEPTH")
            elif char in "}]":
                depth -= 1
    decimals = False

    def number(token):
        nonlocal decimals
        floating = any(c in token for c in ".eE")
        decimals |= floating
        if not floating and len(token.lstrip("-")) > 16:
            raise _InputError("NUMBER_RANGE")
        value = float(token) if floating else int(token)
        if not math.isfinite(value) or abs(value) > 9007199254740991:
            raise _InputError("NUMBER_RANGE")
        return value

    def invalid(_):
        raise _InputError("INVALID_JSON")

    try:
        value = json.loads(source, object_pairs_hook=_pairs, parse_constant=invalid,
                           parse_int=number, parse_float=number)
        json.dumps(value, ensure_ascii=False).encode("utf-8")
    except UnicodeError:
        raise _InputError("INVALID_UNICODE") from None
    except json.JSONDecodeError:
        raise _InputError("INVALID_JSON") from None
    if digest and decimals:
        raise _InputError("DECIMAL_TOKEN")
    return value


def _inspect(kind, source, digest=False):
    try:
        validators = _load()
    except (ValueError, RuntimeError, OSError):
        return None, [_report("SCHEMA_INTEGRITY", "indeterminate")]
    if not isinstance(kind, str) or kind not in validators:
        return None, [_report("UNKNOWN_SCHEMA", "unsupported")]
    try:
        value = _parse(source, digest)
    except _InputError as exc:
        return None, [_report(str(exc))]
    validator = validators[kind]
    if not validator.is_valid(value):
        missing = next(("/" + k for k in validator.schema["required"]
                        if isinstance(value, dict) and k not in value), "")
        return None, [_report("SCHEMA_INVALID", pointer=missing)]
    rows = [_report("SCHEMA_VALID", "pass")]
    if digest:
        paths = [field["path"] for field in value["shared_fields"]]
        if len(set(paths)) != len(paths):
            rows.append(_report("DUPLICATE_PATH", "fail", "/shared_fields", "preview_digest"))
            return None, rows
    return value, rows


def validate(kind: str, source: str | bytes) -> list[dict]:
    """Validate one unwrapped payload, including formats."""
    return _inspect(kind, source)[1]


def _utf16(text):
    return text.encode("utf-16-be")


def _ordered(value):
    if isinstance(value, list):
        return [_ordered(v) for v in value]
    if isinstance(value, dict):
        return {k: _ordered(value[k]) for k in sorted(value, key=_utf16)}
    return value


def _hash(p):
    projection = {key: p[key] for key in ("olip_version", "casebrief_id", "casebrief_revision",
                                          "purpose", "mode", "notice_version")}
    projection["recipient_id"] = p["recipient"]["professional_id"]
    projection["shared_fields"] = [
        {"path": f["path"], "value": f["value"]}
        for f in sorted(p["shared_fields"], key=lambda f: _utf16(f["path"]))]
    text = json.dumps(_ordered(projection), ensure_ascii=False, separators=(",", ":"))
    return "sha256:" + hashlib.sha256(text.encode("utf-8")).hexdigest()


def check_preview(source: str | bytes) -> list[dict]:
    """Compare a digest without authorizing or transmitting anything."""
    value, rows = _inspect(_PREVIEW, source, True)
    if value is not None:
        ok = _hash(value) == value["consent_digest"]
        rows.append(_report("DIGEST_MATCH" if ok else "DIGEST_MISMATCH",
                            "pass" if ok else "fail", "/consent_digest", "preview_digest"))
    return rows


def consent_digest(source: str | bytes) -> str:
    """Compute the canonical digest. Raises ValueError with a stable code on refusal."""
    value, rows = _inspect(_PREVIEW, source, True)
    if value is None:
        raise ValueError(rows[-1]["code"])
    return _hash(value)
