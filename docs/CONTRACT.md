# Dayline JSON contracts

A UTF-8 JSON object represents a complete plan. Use **Export → JSON plan** to download one or open `data/example.json` to see a small plan with two lines, two bars, two hatched periods, a dependency and a stakeholder note.

The root schemas `dayline-v1.schema.json` and `dayline-v2.schema.json` use JSON Schema Draft 2020-12. The application also checks the cross-record rules below. The schemas are for external tooling. No file is fetched at runtime.

A new blank plan starts at version 1. Adding its first zone or callout upgrades it to version 2. Version 2 includes all the fields below and requires two more arrays, `zones` and `callouts`. Both can be empty. Deleting the last annotation keeps version 2. Undoing the first addition restores version 1.

## Minimal version 1 plan

```json
{
    "format": "dayline.gantt",
    "version": 1,
    "id": "plan_1",
    "title": "Project plan",
    "lines": [],
    "deliverables": [],
    "dependencies": [],
    "notes": []
}
```

All fields in the schema are required. Use empty arrays for empty collections. Dayline rejects unrecognised fields to avoid silently discarding data on the next export. The file limit is 5 MB and applies to the formatted JSON as well. Text limits in the editor use JavaScript UTF-16 code units.

## IDs and ordering

- Every ID, including the plan ID, is unique across the document. Use 1–80 ASCII letters, digits, underscores or hyphens. References use the exact same case.
- A project line is a row. Its array position sets the display order. Its colour supplies the default for new bars. Changing the line colour does not recolour existing bars.
- Deliverables refer to a line by `lineId`. Overlap is valid. Display tracks, current zoom, menu state, filters and undo history are calculated or session-specific and are omitted from the contract.
- Dependencies refer to deliverable IDs. Notes use the ID of a line, deliverable or dependency, or `null` for the whole plan.
- Removing a line removes its deliverables. Removing a deliverable removes its incoming and outgoing links. Removing any target removes its notes. A single undo restores the entire change.

## Timing, labels and hatching

Dates are calendar days in `YYYY-MM-DD` form, with years 0001 through 9999. Both bounds are inclusive. Start and end may be equal for a one-day bar. Elapsed days include weekends. Shade settings never change calculations.

| Field | Meaning |
| --- | --- |
| `name` | Required deliverable name, retained in lists and menus |
| `label` | `null` displays the name, `""` hides the text, any other string supplies custom text |
| `colour` | Hexadecimal `#RRGGBB` accent used to derive the fill, outline, stripes and text |
| `unconfirmed` | List of inclusive date ranges, each with `start` and `end` |

An empty list means confirmed. A range covering the entire item hatches the entire bar. Other ranges hatch just those dates. Ranges must be sorted by start, contained in the deliverable and disjoint. Moving a bar shifts all periods by the same number of days. Dragging an endpoint clips periods outside the new bounds and extends any period attached to the endpoint.

## Version 2 annotations

These are independent items. Moving, reordering or removing deliverables and their lines leaves annotations in the plan. Annotation IDs must be unique across the document. Annotations cannot be endpoints of dependencies or targets of stakeholder notes.

```json
{
    "zones": [
        {
            "id": "freeze",
            "name": "Code freeze",
            "start": "2027-01-22",
            "end": "2027-01-24",
            "colour": "#E79421",
            "texture": "hatch"
        }
    ],
    "callouts": [
        {
            "id": "approval",
            "text": "Confirm the release date",
            "colour": "#5365DB",
            "position": { "date": "2027-01-19", "offset": 0.25, "y": 0.3 },
            "pointer": { "date": "2027-01-22", "offset": 0.5, "y": 0.55 }
        }
    ]
}
```

Zone names are 1–100 characters. Each zone spans all project lines from `start` through `end` inclusive. A zone can overlap other zones. The texture is `plain` or `hatch`. Both use 50% opacity.

Callout text is 1–500 characters. Each point has a calendar date, a fractional offset within that date (0 inclusive to 1 exclusive), and a vertical fraction of the full chart height (0 at the top, 1 at the bottom). The offset specifies a horizontal position and has no time zone. `position` anchors the label. `pointer` anchors the dot and can be `null` to hide the line and dot.

## Dependencies

Each link has `from`, `to`, `type`, `lag`, `label` and its own `id`. The two endpoints must be different existing deliverables. The directed graph must have no cycle. Only one link of a given type is allowed for each ordered pair. An empty label hides the custom wording.

Define S as the start of the first calendar day and F as the start of the day **after** the last calendar day. Lag is an integer from −36500 to 36500 days.

| Type | Required timing |
| --- | --- |
| FS | Successor S ≥ predecessor F + lag |
| SS | Successor S ≥ predecessor S + lag |
| FF | Successor F ≥ predecessor F + lag |
| SF | Successor F ≥ predecessor S + lag |

For example, if the predecessor ends on Friday, a zero-lag FS link permits a Saturday start. A lag of two days permits a Monday start. Negative lag permits an earlier event. Timing conflicts are permitted in the plan and highlighted for review. The editor never reschedules other items in response.

## Stakeholder notes

`position` is one of `Comment`, `Proposed`, `Agreed` and `Concern`. The `author` and `body` fields are plain text. `createdAt` and `updatedAt` are UTC instants with milliseconds, for example `2026-12-10T09:00:00.000Z`. The update must be at or after creation.

A note documents a position. It does not change confirmation ranges. A user can therefore record a concern and an agreement about the same item before deciding which dates to confirm.

## Import behaviour

**Compressed JSON** writes a single gzip member with the same UTF-8 content and trailing newline as plain JSON. The suggested extension is `.json.gz`. Import recognises the gzip header regardless of the filename. A zlib-wrapped pako stream is accepted as well. A ZIP archive is a different transport.

The formatted plan limit is 5,000,000 bytes. Input allows one extra byte for the final newline. The reader checks the file size and counts decompressed bytes while inflating. It rejects a truncated stream or checksum error before parsing JSON.

Import parses the entire file and validates it before showing the replacement confirmation. An error or cancellation preserves the open plan. A successful import is reversible during the session. Exported files contain only the plan, with all current IDs and notes.
