# Dayline

[Open Dayline](https://flyingzebra.github.io/Dayline/) or open `index.html` from a local checkout with the adjacent `res/` folder. This browser-based Gantt editor also works offline. To make a portable, single-file copy, run `python3 tools/build.py` and open `Dayline.html`. The built-in example shows a code freeze and an editable callout.

## Start a plan

1. Open the menu beside **Atlas product launch** and choose **New plan**. Give the plan a title and optionally name the first project line.
2. Use **Add project line** to create a line for each team, project or phase. Use the line name or ••• menu to change its name, colour, icon or position.
3. Double-click an empty date in a line to place a bar or choose **Add → Deliverable**. The first deliverable can create the first line.
4. Drag a bar by its middle to move it. Drop it on another line to change its assignment. Pull either end to change its dates. Dragging near the edge scrolls the timeline. Overlapping items stack within a line.
5. Click or right-click a bar to see its dates and actions. Its name stays available even if you hide the label or give it a shorter one. Zoom in to read small bars in full.
6. Use **Hatching & agreement** to hatch the whole bar or set one or more unconfirmed periods. The ranges must be inside the bar and cannot overlap.
7. Choose **Export → JSON plan** or **Export → Compressed JSON** to save a portable copy. Use **Import** and review the counts before replacing the open plan.

## Mark a period or add a callout

Choose **Add → Zone**, name the period and set the inclusive dates, colour and texture. Plain and hatched zones shade all project lines at 50% opacity. A zone is a visual marker. It leaves the schedule and dependencies unchanged.

- Drag the zone label below the date header to move the period. Pull either end to change its dates. Click the label to edit, change texture or delete it.
- Choose **Add → Callout** for a text box. Drag the box to position it freely, and drag the dot to point to a particular spot. The label and pointer can move independently. Click either to edit or delete the callout. You can also remove the pointer.
- Right-click empty chart space to start a zone or place a callout pointer at that spot. Click the plan title and choose **Zones and callouts** to find off-screen items and overlapping annotations.
- Undo, redo, local storage and both JSON formats include zones and callouts. Adding the first annotation upgrades a version 1 plan to version 2. Export a copy beforehand if someone needs to open the plan in an older editor.

## Choose an export

| Export menu | Contents | Open with |
| --- | --- | --- |
| JSON plan | Complete plan and stakeholder notes in UTF-8 | Dayline or a text editor |
| Compressed JSON | The same JSON compressed with gzip using the bundled pako script | Import directly into Dayline, or use a gzip utility |
| Editable PowerPoint | The full timeline as native shapes, text and connectors, without stakeholder notes | Open the .pptx file directly in PowerPoint |

PowerPoint export uses the full date range, including dates outside the current view. It splits long charts after nine tracks per slide. Overlapping deliverables occupy separate tracks. Extra slides list links across pages and labels that are too long for the chart. A partially hatched bar is a group. Select its text within the group to edit the label, or ungroup it to adjust the fill segments.

Keep a JSON backup for future scheduling. PowerPoint edits remain in the presentation. Dayline imports the plain or compressed JSON plan, including all notes and dates.

## Navigate

| Action | Controls |
| --- | --- |
| Pan | Drag the background or date header. A horizontal wheel or Shift + wheel also pans. |
| Scroll project lines | Scroll vertically when the lines exceed the visible area. |
| Zoom | Use + and −, Ctrl/⌘ + wheel at the pointer or a two-finger pinch. |
| Change scale | Day, Week or Month sets the initial zoom. The date header adapts as you zoom. |
| Jump | Click the date range or use Today. Press F to fit the whole timeline. |
| Find an item | Use the plan title menu for all deliverables or dependencies. Selecting a deliverable centres it and opens its menu. |
| Change the view | Use the sliders to toggle weekends, dependency arrows, note counts and the today marker. The panel icon collapses line names. |
| Keyboard | N adds an item, T centres today, arrow keys pan and Esc cancels an active drag or linking step. Press ? for help. |
| History | Ctrl/⌘ + Z undoes. Ctrl/⌘ + Shift + Z redoes. The last 60 changes are available until the page closes or reloads. |
| Backup | Ctrl/⌘ + S exports the complete JSON plan. |

## Manage dependencies

Select a bar, choose **Add dependency**, then select its successor. You can also choose both ends from **Add → Dependency**. Set the relationship, lag and optional text. Select an arrow or label to edit it, remove the label, attach a note or delete the link.

**View dependencies** on a bar lists both incoming and outgoing links. **Dependencies** below the chart lists every link even when arrows are hidden. An orange warning means that the successor is too early. Select the conflict count to review affected links. Adjust dates manually to resolve conflicts.

## Record stakeholder feedback

Use **Add note** on a bar, line or dependency, or use the **Notes** tab to record a comment, proposal, agreement or concern. Each entry has a stakeholder, position, text, target and timestamps. The speech bubble in a bar opens just its notes. Search or filter in **Notes** and use ••• to edit or delete a record.

One person can record decisions during a meeting. To collect feedback asynchronously, pass an exported copy to the next reviewer, have them import it and export the updated plan. Each import replaces the open plan. There is no automatic merge, live collaboration, identity verification or signature function.

## Storage

Dayline attempts to save one working plan in this browser. Storage for local HTML files varies by browser, file location and private mode. A different file path or a cleared browser profile may no longer show an earlier copy. Export a JSON backup before closing, moving the HTML file or opening another plan. Use one editing tab at a time. **Export to save** means the browser could not persist the working plan.

Browser storage and plain JSON contain readable text. Compression provides no encryption. Both types of JSON backup include every note and stakeholder name. Share them only with people who should see the complete plan.

## Source and verification

- `index.html` is the development entry point. Keep the adjacent `res/` directory intact. The scripts and CSS are included statically in dependency order.
- `res/Plan.js` owns the calendar, contract validation, schedule operations and undo history. `res/Timeline.js` handles layout, SVG arrows and pointer gestures. `res/Editors.js`, `res/Interface.js` and `res/Dayline.js` supply the forms, shared interface helpers and application controls.
- `res/PlanFiles.js` validates plain and compressed imports. `res/PowerPoint.js` lays out the slides. `res/SlideShapes.js` creates editable DrawingML elements and `res/SlidePackage.js` packages them using the same offline pako dependency.
- `docs/CONTRACT.md`, `dayline-v1.schema.json` and `dayline-v2.schema.json` describe the exchange formats. Use `data/example.json` to test an older plan. The built-in example uses version 2.
- `Dayline.tests.html` runs the interface checks in a separate test copy. Open it at a desktop viewport of at least 1100 × 750 with local storage enabled. The page shows the result. It uses synthetic pointer events and in-memory file transfers, so it does not require access to Downloads. It uses a dedicated storage key.
- Inter font subsets are bundled under the SIL Open Font License. See `docs/Inter-Licence.txt`. The pako licence is in `docs/Pako-Licence.txt`.

### Rebuild and test

The application itself needs no development tools. To rebuild with Python 3 or run the model tests with Node.js 22 or later, use the following commands at the root of the extracted folder.

```sh
python3 tools/build.py
python3 tools/build.py --tests
node --test tests/*.test.cjs
```

The build script reads the static entry point and inlines the CSS, fonts and classic scripts. Edit the sources and rebuild to keep both entry points aligned. The production HTML excludes all development tests.
