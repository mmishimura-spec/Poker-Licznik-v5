"""Measure JSON record tokens as received, independently from compact reserialization."""

import json
import re

from capacity import COUNT_LIMIT, RECORD_LIMIT

WHITESPACE = re.compile(r"[ \t\r\n]*")
DECODER = json.JSONDecoder()


def skip(source, index):
    return WHITESPACE.match(source, index).end()


def value_end(source, start):
    """Find a value's exclusive end in an already strictly parsed JSON document."""
    if source[start] not in "[{":
        return DECODER.raw_decode(source, start)[1]
    depth = 1
    i = start + 1
    while depth:
        token = source[i]
        if token == '"':
            i = DECODER.raw_decode(source, i)[1]
            continue
        if token in "[{":
            depth += 1
        elif token in "]}":
            depth -= 1
        i += 1
    return i


def members(source, start):
    index = skip(source, start + 1)
    while source[index] != "}":
        key, index = DECODER.raw_decode(source, index)
        index = skip(source, skip(source, index) + 1)
        yield key, index
        index = skip(source, value_end(source, index))
        if source[index] == ",":
            index = skip(source, index + 1)


def check_received_records(payload, *, wrapped=True):
    """Check exact UTF-8 token sizes, retaining whitespace inside each record."""
    source = payload.decode("utf-8")
    initial = skip(source, 0)
    if source[initial] != "{":
        return
    table_map = initial
    if wrapped:
        table_map = next((index for key, index in members(source, initial) if key == "data"), None)
    if table_map is None or source[table_map] != "{":
        return
    count = 0
    table_at = skip(source, table_map + 1)
    while source[table_at] != "}":
        _, key_end = DECODER.raw_decode(source, table_at)
        start = skip(source, skip(source, key_end) + 1)
        if source[start] == "[":
            entry = skip(source, start + 1)
            while source[entry] != "]":
                end = value_end(source, entry)
                if len(source[entry:end].encode("utf-8")) > RECORD_LIMIT:
                    raise ValueError("RECORD_BYTES")
                count += 1
                if count > COUNT_LIMIT:
                    raise ValueError("RECORD_COUNT")
                entry = skip(source, end)
                if source[entry] == ",":
                    entry = skip(source, entry + 1)
            table_at = skip(source, entry + 1)
        else:
            table_at = skip(source, value_end(source, start))
        if source[table_at] == ",":
            table_at = skip(source, table_at + 1)
