"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const zlib = require("node:zlib");

function read(relative)
{
    return fs.readFileSync(path.join(__dirname,"..",relative),"utf8");
}

global.pako = require("../res/pako.min.js");
for (var name of ["Plan","PlanFiles","SlideShapes","SlidePackage","PowerPoint"])
{
    vm.runInThisContext(read("res/" + name + ".js"));
}

var oCalendar = new Calendar();
var zone = {
    id: "freeze", name: "Code freeze", colour: "#E79421", texture: "hatch",
    start: "2027-01-03", end: "2027-01-03"
};
var callout = {
    id: "caption", text: "R&D <Review>\nPrüfung 🧭", colour: "#347BF4",
    position: { date: "2027-01-22", offset: .36, y: .25 },
    pointer: { date: "2027-02-11", offset: .8, y: .36 }
};

function example(annotated = true)
{
    var oPlan = new Plan(oCalendar);
    oPlan.start(JSON.parse(read("data/example.json")));
    if (annotated)
    {
        oPlan.upsert("zones",zone);
        oPlan.upsert("callouts",callout);
    }
    return oPlan;
}

test("V1 stays intact until a reversible first annotation",function()
{
    var oPlan = example(false);
    var before = oPlan.copy(oPlan.data());
    assert.equal(before.version,1);
    oPlan.upsert("callouts",{ ...callout, pointer: null });
    assert.equal(oPlan.data().version,2);
    assert.deepEqual(oPlan.zones(),[]);
    oPlan.undo();
    assert.deepEqual(oPlan.data(),before);
    oPlan.redo();
    assert.equal(oPlan.get("caption").pointer,null);
    oPlan.upsert("zones",zone);
    oPlan.remove("design");
    assert.deepEqual(oPlan.get("caption").position,callout.position);
    assert.deepEqual(oPlan.get("freeze"),zone);
    oPlan.remove("freeze");
    assert.equal(oPlan.zones().length,0);
    oPlan.undo();
    assert.deepEqual(oPlan.zones(),[zone]);
});

test("Fit includes point locations, pointer tips and single-day zones",function()
{
    var oPlan = example();
    assert.deepEqual(oPlan.extent(),{ start: oCalendar.day(zone.start), end: oCalendar.day(callout.pointer.date) + 1 });
    var point = oPlan.point(-2.125,-.3);
    assert.equal(point.y,0);
    assert.equal(oPlan.dayOf(point),-2.125);
    assert.equal(oPlan.point(oCalendar.last + 2,1.3).date,"9999-12-31");
    assert.equal(oPlan.point(oCalendar.first - 2,1.3).y,1);
});

for (var [name,mutate] of [
    ["zone missing name",data => data.zones[0].name = "  "],
    ["invalid zone texture",data => data.zones[0].texture = "stripes"],
    ["invalid zone date order",data => data.zones[0].end = "2026-01-01"],
    ["injected zone colour",data => data.zones[0].colour = "rgb(0,0,0)"],
    ["duplicate annotation ID",data => data.callouts[0].id = "prototype"],
    ["empty callout text",data => data.callouts[0].text = ""],
    ["invalid vertical value",data => data.callouts[0].position.y = 1.01],
    ["invalid pointer date",data => data.callouts[0].pointer.date = "2026-02-29"],
    ["invalid day offset",data => data.callouts[0].pointer.offset = 1],
    ["unbounded vertical position",data => data.callouts[0].position.y = NaN],
    ["missing pointer key",data => delete data.callouts[0].pointer],
    ["unknown callout key",data => data.callouts[0].script = true],
    ["incomplete v2",data => delete data.zones],
    ["v1 with v2 fields",data => data.version = 1]
])
{
    test("Reject " + name,((change) => function()
    {
        var oPlan = example();
        var before = JSON.stringify(oPlan.data());
        assert.throws(() => oPlan.change(change));
        assert.equal(JSON.stringify(oPlan.data()),before);
    })(mutate));
}

test("Plain UTF-8, BOM, gzip and zlib use the same validated plan",async function()
{
    for (var oPlan of [example(false),example()])
    {
        var files = new PlanFiles(oPlan);
        var plain = files.encode(false);
        var compressed = files.encode(true);
        var json = await plain.text();
        assert.equal(compressed.type,"application/gzip");
        assert.ok(compressed.size < plain.size);
        assert.equal(zlib.gunzipSync(await compressed.arrayBuffer()).toString(),json);
        for (var file of [plain,compressed,new Blob(["\uFEFF",json]),new Blob([zlib.deflateSync(json)])])
        {
            assert.deepEqual(await files.decode(file),oPlan.data());
        }
    }
});

test("Reject a truncated gzip, wrong checksum, invalid JSON, invalid contract and oversized input",async function()
{
    var oPlan = example();
    var before = oPlan.copy(oPlan.data());
    var files = new PlanFiles(oPlan);
    var gzip = new Uint8Array(await files.encode(true).arrayBuffer());
    var bad = gzip.slice();
    bad[bad.length - 7] ^= 16;
    for (var bytes of [gzip.slice(0,-1),gzip.slice(0,12),bad,zlib.gzipSync("not JSON"),zlib.gzipSync("{}")])
    {
        await assert.rejects(files.decode(new Blob([bytes])));
    }
    var large = " ".repeat(oPlan.limit + 2);
    for (var input of [large,zlib.gzipSync(large)])
    {
        await assert.rejects(files.decode(new Blob([input])),/5 MB/);
    }
    assert.deepEqual(oPlan.data(),before);
});

// Independently inflate the ZIP entries. Verify central-directory offsets as well as payloads.
async function exportParts(oPlan)
{
    var ppt = new PowerPoint(oPlan,oCalendar);
    var file = ppt.exportPlan();
    assert.match(file.type,/presentationml.presentation/);
    var bytes = Buffer.from(await file.arrayBuffer());
    var end = bytes.length - 22;
    assert.equal(bytes.readUInt32LE(end),0x06054b50);
    var index = bytes.readUInt32LE(end + 16);
    var parts = {};
    while (index < end)
    {
        assert.equal(bytes.readUInt32LE(index),0x02014b50);
        var size = bytes.readUInt32LE(index + 20);
        var nameSize = bytes.readUInt16LE(index + 28);
        var name = bytes.toString("utf8",index + 46,index + 46 + nameSize);
        var pos = bytes.readUInt32LE(index + 42);
        assert.equal(bytes.readUInt32LE(pos),0x04034b50);
        var start = pos + 30 + nameSize;
        var content = zlib.inflateRawSync(bytes.subarray(start,start + size));
        assert.equal(zlib.crc32(content),bytes.readUInt32LE(index + 16));
        parts[name] = content.toString();
        index += 46 + nameSize;
    }
    assert.equal(index,end);
    assert.equal(Object.keys(parts).length,bytes.readUInt16LE(end + 10));
    return parts;
}

test("PowerPoint contains editable text, connectors, partial hatching and zones, without stakeholder notes",async function()
{
    var oPlan = example();
    var parts = await exportParts(oPlan);
    var xml = parts["ppt/slides/slide1.xml"];
    assert.ok(parts["[Content_Types].xml"] && parts["ppt/presentation.xml"]);
    assert.match(xml,/R&amp;D &lt;Review&gt;/);
    assert.match(xml,/Prüfung 🧭/);
    assert.match(xml,/Code freeze/);
    assert.match(xml,/a:alpha val="50000"/);
    assert.match(xml,/p:grpSp>/);
    assert.match(xml,/a:pattFill/);
    assert.match(xml,/a:tailEnd type="triangle"/);
    assert.match(xml,/a:tailEnd type="oval"/);
    assert.match(xml,/Prototype/);
    assert.doesNotMatch(Object.values(parts).join(""),/Design team|Allow two calendar days|<p:pic>/);
    var ids = [...xml.matchAll(/p:cNvPr id="(\d+)"/g)].map(m => m[1]);
    assert.equal(new Set(ids).size,ids.length);
    for (var match of xml.matchAll(/a:(?:st|end)Cxn id="(\d+)"/g))
    {
        assert.ok(ids.includes(match[1]));
    }
});

test("PowerPoint covers empty and multi-page plans, including cross-page dependencies",async function()
{
    var oPlan = example(false);
    oPlan.change(function(data)
    {
        for (var i = 0; i < 10; i++)
        {
            data.lines.splice(1,0,{ ...data.lines[0], id: "extra_" + i });
        }
    });
    var parts = await exportParts(oPlan);
    assert.match(parts["ppt/slides/slide2.xml"],/Implementation/);
    assert.match(parts["ppt/slides/slide3.xml"],/Sign-off/);
    oPlan.start(oPlan.blank("Empty & new"));
    assert.match((await exportParts(oPlan))["ppt/slides/slide1.xml"],/Empty &amp; new/);
});
