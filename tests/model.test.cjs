"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function read(relative)
{
    return fs.readFileSync(path.join(__dirname,"..",relative),"utf8");
}

// Load the same classic script the browser uses, without adding a module wrapper to the app.
vm.runInThisContext(read("res/Plan.js"));
var oCalendar = new Calendar();

function example()
{
    var oPlan = new Plan(oCalendar);
    oPlan.start(JSON.parse(read("data/example.json")));
    return oPlan;
}

test("Dates are inclusive calendar days across leap days and clock changes",function()
{
    assert.equal(oCalendar.day("2024-03-01") - oCalendar.day("2024-02-28"),2);
    assert.equal(oCalendar.day("2026-03-30") - oCalendar.day("2026-03-29"),1);
    assert.ok(!oCalendar.valid("2026-02-29"));
    assert.ok(oCalendar.valid("2000-02-29"));
    assert.ok(!oCalendar.valid("0000-01-01"));
    assert.equal(oCalendar.iso(oCalendar.monday(oCalendar.day("2027-01-03"))),"2026-12-28");
});

test("Built-in sample and clean plans both round-trip as JSON",function()
{
    var oPlan = example();
    for (var data of [oPlan.example(),oPlan.blank("New plan"),oPlan.data()])
    {
        oPlan.start(JSON.parse(JSON.stringify(data)));
        assert.deepEqual(oPlan.data(),data);
        assert.ok(data.dependencies.every(link => !oPlan.violation(link)));
    }
});

test("Separate instances own their mutable state and undo history",function()
{
    var oPlan = example();
    var oPlanOther = example();
    oPlan.colours.pop();
    oPlan.remove("design");
    assert.notEqual(oPlan.colours.length,oPlanOther.colours.length);
    assert.equal(oPlanOther.data().deliverables.length,2);
    assert.equal(oPlanOther.canUndo(),false);
});

test("Null, custom and blank labels have distinct meanings",function()
{
    var oPlan = example();
    var task = oPlan.get("build");
    assert.equal(oPlan.label(task),"Implementation");
    assert.equal(oPlan.label({ ...task, label: "" }),"");
    assert.equal(oPlan.label({ ...task, label: "UI" }),"UI");
});

test("Moving shifts both unconfirmed windows by the same number of days",function()
{
    var oPlan = example();
    var task = oPlan.get("build");
    var a = oCalendar.day(task.start);
    var b = oCalendar.day(task.end);
    var moved = oPlan.retime(task,a - 3,b - 3,true);
    assert.deepEqual(moved.unconfirmed,[
        { start: "2027-01-19", end: "2027-01-21" },
        { start: "2027-01-30", end: "2027-02-02" }
    ]);
    assert.equal(task.start,"2027-01-18");
});

test("Resizing clips partial intervals and keeps unconfirmed edges attached",function()
{
    var oPlan = example();
    var task = oPlan.get("build");
    var clipped = oPlan.retime(task,oCalendar.day("2027-01-24"),oCalendar.day("2027-02-11"),false);
    assert.deepEqual(clipped.unconfirmed,[
        { start: "2027-01-24", end: "2027-01-24" },
        { start: "2027-02-02", end: "2027-02-11" }
    ]);
    var full = { ...task, unconfirmed: [{ start: task.start, end: task.end }] };
    assert.deepEqual(oPlan.retime(full,0,0,false).unconfirmed,[{ start: "1970-01-01", end: "1970-01-01" }]);
});

test("All four dependency types use finish boundaries and signed lag",function()
{
    var oPlan = example();
    var link = oPlan.get("handover");
    assert.equal(oPlan.violation(link),0);
    assert.equal(oPlan.violation({ ...link, lag: 3 }),1);
    assert.equal(oPlan.violation({ ...link, lag: -3 }),0);
    var start = oPlan.get("prototype");
    var end = { start: "2027-01-03", end: "2027-01-09" };
    var expected = { FS: 13, SS: 1, FF: 6, SF: 0 };
    for (var type of Object.keys(expected))
    {
        assert.equal(oPlan.violation({ type: type, lag: 0 },start,end),expected[type]);
    }
    assert.equal(oPlan.get("build").start,"2027-01-18");
});

test("Cascading removal is reversible as one edit",function()
{
    var oPlan = example();
    var before = oPlan.copy(oPlan.data());
    oPlan.remove("design");
    assert.deepEqual(oPlan.data().deliverables.map(task => task.id),["build"]);
    assert.equal(oPlan.data().notes.length,0);
    assert.equal(oPlan.data().dependencies.length,0);
    oPlan.undo();
    assert.deepEqual(oPlan.data(),before);
    oPlan.redo();
    assert.equal(oPlan.get("prototype"),undefined);
    oPlan.undo();
    oPlan.remove("feedback");
    assert.equal(oPlan.canRedo(),false);
    assert.ok(oPlan.get("handover"));
});

test("Whole-plan, project line, bar and dependency notes survive a round trip",function()
{
    var oPlan = example();
    var note = oPlan.get("feedback");
    for (var targetId of [null,"design","build"])
    {
        oPlan.upsert("notes",{ ...note, targetId: targetId, id: oPlan.id("note") });
    }
    oPlan.replace(oPlan.copy(oPlan.data()));
    oPlan.remove("design");
    assert.deepEqual(oPlan.data().notes.map(item => item.targetId),[null,"build"]);
});

test("Longer cycles are rejected even with negative lag",function()
{
    var oPlan = example();
    var link = oPlan.get("handover");
    oPlan.upsert("deliverables",{ ...oPlan.get("build"), id: "third" });
    oPlan.upsert("dependencies",{ ...link, id: "next", from: "build", to: "third" });
    assert.throws(function()
    {
        oPlan.upsert("dependencies",{ ...link, id: "last", from: "third", to: "prototype", lag: -120 });
    },/circular/);
    assert.equal(oPlan.data().dependencies.length,2);
});

var invalid = [
    ["unsupported version",data => data.version = 3],
    ["extra property",data => data.notes[0].extra = "unsupported"],
    ["invalid calendar date",data => data.deliverables[0].start = "2026-02-30"],
    ["reversed dates",data => data.deliverables[0].end = "2026-01-01"],
    ["malformed colour",data => data.lines[0].colour = "silver"],
    ["missing line",data => data.deliverables[1].lineId = "unknown"],
    ["duplicate IDs",data => data.notes[0].id = data.lines[0].id],
    ["duplicate arrow",data => data.dependencies.push({ ...data.dependencies[0], id: "other" })],
    ["invalid endpoint",data => data.dependencies[0].to = "unknown"],
    ["self-link",data => data.dependencies[0].to = "prototype"],
    ["invalid relation",data => data.dependencies[0].type = "XY"],
    ["fractional lag",data => data.dependencies[0].lag = 1.5],
    ["invalid note target",data => data.notes[0].targetId = "missing"],
    ["invalid timestamp",data => data.notes[0].updatedAt = "2026-01-01"],
    ["invalid edit order",data => data.notes[0].updatedAt = "2025-01-01T10:00:00.000Z"],
    ["missing required label",data => delete data.deliverables[0].label],
    ["out-of-bounds hatch",data => data.deliverables[1].unconfirmed[0].start = "2026-12-01"],
    ["overlapping hatches",data => data.deliverables[1].unconfirmed[0].end = "2027-02-02"]
];

for (var [name,mutate] of invalid)
{
    test("Reject " + name + " without changing the open plan or history",rejectChange(mutate));
}

function rejectChange(mutate)
{
    return function()
    {
        var oPlan = example();
        var before = JSON.stringify(oPlan.data());
        assert.throws(() => oPlan.change(mutate));
        assert.equal(JSON.stringify(oPlan.data()),before);
        assert.equal(oPlan.canUndo(),false);
    };
}
