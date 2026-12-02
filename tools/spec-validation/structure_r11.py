"""Structural evidence inventory for R1.1 and logical index declarations."""

import re

from schemas import DOCS, RECORDS, schema

INDEX_SOURCE = "21-database-integrity-and-data-model.md"
INDEX_LINE = re.compile(r"^### \d+\. (\w+)\n[\s\S]*?^Indeksy: `([^\n]+)`", re.MULTILINE)
CATALOG = {
    table: tuple(declaration.split(", "))
    for table, declaration in INDEX_LINE.findall((DOCS / INDEX_SOURCE).read_text(encoding="utf-8"))
}
ROOTS = (*RECORDS, "HomeSnapshotV1", "HomeBackupV1", "InstallationAuthorityRecordV1")


def nodes(node, path=()):
    """Walk schema keywords. Field names and literal values are not schema nodes."""
    yield path, node
    if not isinstance(node, dict):
        return
    for keyword in ("properties", "dependentSchemas"):
        for name, child in node.get(keyword, {}).items():
            yield from nodes(child, (*path, keyword, name))
    for keyword in ("allOf", "oneOf", "anyOf", "prefixItems"):
        for position, child in enumerate(node.get(keyword, ())):
            yield from nodes(child, (*path, keyword, position))
    for keyword in ("items", "not", "if", "then", "else", "contains", "additionalProperties"):
        if keyword in node:
            yield from nodes(node[keyword], (*path, keyword))


def reachable_names():
    definitions = schema()["$defs"]
    seen = set()
    queue = list(ROOTS)
    while queue:
        name = queue.pop()
        if name in seen:
            continue
        seen.add(name)
        for _, node in nodes(definitions[name]):
            if isinstance(node, dict) and "$ref" in node:
                reference = node["$ref"]
                if not reference.startswith("#/$defs/") or reference[8:] not in definitions:
                    raise ValueError(f"{name}: unresolved reference {reference}")
                queue.append(reference[8:])
    return sorted(seen)


def field_contracts(node, definitions):
    if "$ref" in node:
        return field_contracts(definitions[node["$ref"][8:]], definitions)
    if node.get("type") == "object":
        return [(node["properties"], set(node["required"]))]
    if parts := node.get("oneOf"):
        return [fields for part in parts for fields in field_contracts(part, definitions)]
    if parts := node.get("allOf"):
        # The audit envelope's additional clauses refine the typed envelope, not its keys.
        first, *_ = parts
        return field_contracts(first, definitions)
    raise ValueError("Record root has no object schema")


def allows_null(node, definitions):
    if isinstance(node, bool):
        return node
    if "$ref" in node:
        return allows_null(definitions[node["$ref"][8:]], definitions)
    if node.get("type") == "null":
        return True
    return any(allows_null(child, definitions) for child in node.get("oneOf", ()))


def index_evidence():
    definitions = schema()["$defs"]
    if set(CATALOG) != set(RECORDS):
        raise ValueError("Persistent tables mismatch the normative catalog")
    evidence = {}
    for table, declarations in CATALOG.items():
        shapes = field_contracts(definitions[table], definitions)
        field_union = set.union(*(set(fields) for fields, _ in shapes))
        pk = declarations[0]
        if not all(pk in required for _, required in shapes):
            raise ValueError(f"{table}: primary key must be required in each branch")
        indexes = []
        for term in declarations[1:]:
            unique = term.startswith("&")
            fields = term.removeprefix("&").strip("[]").split("+")
            if not set(fields) <= field_union:
                raise ValueError(f"{table}: unknown indexed fields {fields}")
            sparse = any(
                any(field not in required or allows_null(properties[field], definitions) for field in fields)
                for properties, required in shapes
            )
            indexes.append({"fields": fields, "unique": unique, "sparse": sparse})
        evidence[table] = {"primaryKey": pk, "indexes": indexes,
                           "variantFields": [sorted(fields) for fields, _ in shapes]}
    return evidence


def structural_evidence(test_execution):
    results = {row["test"]: row["status"] for row in test_execution}
    indexes = index_evidence()
    probed_types = {}
    for name in reachable_names():
        test = f"test_r11_structure.R11StructureTests.test_contract_{name}"
        probed_types[name] = {"test": test, "result": results.get(test, "NOT_EVALUATED")}
    records = {}
    for name in sorted(RECORDS):
        test = f"test_r11_structure.R11LogicalKeysTests.test_index_{name}"
        records[name] = {**indexes[name], "structuralProbe": probed_types[name],
                         "indexProbe": {"test": test, "result": results.get(test, "NOT_EVALUATED")}}
    targeted = [
        {"test": name, "result": status}
        for name, status in sorted(results.items())
        if name.startswith("test_r11_structure.") and ".test_contract_" not in name and ".test_index_" not in name
    ]
    baseline_commit = "022373b8edb6f2bb80d5fbd2d7ba0b5b321f4fda"
    return {
        "scope": "FINAL-05-R1.1",
        "baselineCommit": baseline_commit,
        "recordCount": len(records),
        "nestedAndEnvelopeDefinitionCount": len(probed_types) - len(RECORDS),
        "referenceRoots": sorted(ROOTS),
        "records": records,
        "definitions": probed_types,
        "targetedProbes": targeted,
        "gap001": "OPEN",
        "g1": "BLOCKED",
        "inactiveMigrationCatalog": "No adapter is approved for the candidate base under DEC-555",
    }
