"use strict";

// Only the development test build includes this script. It uses a separate storage key.
function InterfaceTests()
{
    var oCalendar = new Calendar();
    var checks = 0;
    var now = oCalendar.today();
    var storage = "dayline.test.v1";

    function one(selector) { return document.querySelector(selector); }
    function count(selector) { return document.querySelectorAll(selector).length; }
    function data() { return JSON.parse(localStorage.getItem(storage)); }
    function task(id) { return data().deliverables.find(item => item.id === id); }
    function bar(id) { return one('.bar[data-id="' + id + '"]'); }
    function rect(node) { return node.getBoundingClientRect(); }
    function modal() { return one("dialog[open]"); }

    function check(test, name)
    {
        if (!test)
        {
            throw new Error(name + (modal() ? " — " + one("#modalTitle").textContent : ""));
        }
        checks++;
    }

    function act(action, scope = "")
    {
        one(scope + ' [data-action="' + action + '"]').click();
    }

    function pop(action) { act(action,"#popup"); }

    function set(key, value)
    {
        var field = one('#dialog [name="' + key + '"]');
        field.value = value;
        field.dispatchEvent(new Event("input",{ bubbles: true }));
        field.dispatchEvent(new Event("change",{ bubbles: true }));
    }

    function submit()
    {
        one("#dialog button[type=submit]").click();
        check(!modal(),"Submit form");
    }

    function context(node)
    {
        node.dispatchEvent(new MouseEvent("contextmenu",{
            bubbles: true, clientX: 502, clientY: 460, cancelable: true
        }));
        check(!one("#popup").hidden,"Open context menu");
    }

    function point(node, kind, x, y)
    {
        node.dispatchEvent(new PointerEvent(kind,{
            bubbles: true, clientX: x, clientY: y, pointerId: 10, button: 0, pointerType: "mouse"
        }));
    }

    function gesture(node, dx = 0, dy = 0)
    {
        var surface = node.closest("#zoneAxis") || one("#plot");
        var box = rect(node);
        var x = box.left + box.width / 2;
        var y = box.top + box.height / 2;
        point(node,"pointerdown",x,y);
        if (dx || dy)
        {
            point(surface,"pointermove",x + dx,y + dy);
        }
        point(surface,"pointerup",x + dx,y + dy);
    }

    function linksForItem()
    {
        context(bar("design"));
        pop("related");
        check(count(".listItem") === 2,"View touching links");
        act("addLink","dialog");
        check(one("[name=from]").value === "design","Add link from related list");
        act("close","dialog");
        context(one(".edgeLabel"));
        pop("edgeLabel");
        check(document.activeElement.name === "label","Focus arrow label");
        act("close","dialog");
    }

    function moveBars()
    {
        var before = data();
        var scale = rect(bar("design")).width / 15;
        var row = rect(one(".row")).height;
        var old = task("design");
        gesture(bar("design"),Math.round(4 * scale),row);
        var moved = task("design");
        check(moved.lineId === "line_2" && oCalendar.day(moved.start) === oCalendar.day(old.start) + 4 &&
            oCalendar.day(moved.unconfirmed[0].start) === oCalendar.day(old.unconfirmed[0].start) + 4,"Move bar and hatch");
        check(rect(one('[data-line="line_2"]')).height > row,"Stack bars");
        act("undo");
        check(JSON.stringify(data()) === JSON.stringify(before),"Undo");
        act("redo");
        check(task("design").lineId === "line_2","Redo");
        act("undo");
        gesture(bar("design").querySelector(".start"),Math.round(2 * scale));
        check(oCalendar.day(task("design").start) === oCalendar.day(old.start) + 2,"Resize start");
        gesture(bar("design").querySelector(".end"),Math.round(3 * scale));
        var resized = task("design");
        check(oCalendar.day(resized.end) === oCalendar.day(old.end) + 3 &&
            resized.unconfirmed[0].end === resized.end,"Resize end");
        act("undo");
        act("undo");
    }

    function editBars()
    {
        var old = task("design");
        gesture(bar("design"));
        check(!one("#popup").hidden,"Primary click");
        pop("editLabel");
        set("label","UI <Test> & 'plan'");
        submit();
        check(bar("design").textContent.includes("UI <Test>"),"Plain text label");
        context(bar("design"));
        pop("hideLabel");
        check(task("design").label === "","Remove label");
        context(bar("design"));
        pop("restoreLabel");
        check(task("design").label === null,"Restore label");
        context(bar("design"));
        pop("colour");
        check(task("design").colour === "#8655E9","Colour");
        context(bar("design"));
        pop("duplicate");
        check(data().deliverables.length === 13,"Duplicate");
        act("undo");
        context(bar("design"));
        pop("hatch");
        set("hatch","all");
        submit();
        check(task("design").unconfirmed[0].start === old.start,"Hatch whole bar");
        context(bar("design"));
        pop("hatch");
        set("hatch","none");
        submit();
        check(task("design").unconfirmed.length === 0,"Clear hatch");
        act("addMenu");
        pop("addTask");
        set("name","Delivery");
        set("lineId","line_1");
        set("start",oCalendar.iso(now - 8));
        set("end",oCalendar.iso(now + 1));
        set("hatch","part");
        set("rangeStart",oCalendar.iso(now - 7));
        set("rangeEnd",oCalendar.iso(now - 5));
        one("#addRange").click();
        submit();
        check(data().deliverables.at(-1).unconfirmed.length === 2,"Multiple intervals");
        act("undo");
    }

    function editLines()
    {
        act("addLine");
        set("name","Reviewers");
        one(".iconChoices input[value=flag]").click();
        submit();
        check(data().lines.at(-1).icon === "flag","Choose line icon");
        var id = data().lines.at(-1).id;
        var row = '[data-line="' + id + '"]';
        act("lineMenu",row);
        pop("lineUp");
        check(data().lines[5].name === "Reviewers","Reorder line");
        act("lineMenu",row);
        pop("editLine");
        set("name","Legal");
        submit();
        check(data().lines[5].name === "Legal","Edit line");
        act("lineMenu",row);
        pop("remove");
        submit();
        check(data().lines.length === 6,"Delete line");
        one("#scroll").scrollTop = 0;
        act("fit");
    }

    function editLinks()
    {
        context(bar("api"));
        pop("startLink");
        gesture(bar("build"));
        check(modal() && one("#modalTitle").textContent === "Add dependency","Connect by clicking bars");
        set("label","Release gate");
        submit();
        var id = data().dependencies.at(-1).id;
        var selector = '.edgeLabel[data-id="' + id + '"]';
        check(data().dependencies.length === 6 && one(selector),"Create link");
        context(one(selector));
        pop("edge");
        set("type","FF");
        set("lag","2");
        set("label","Review");
        submit();
        check(data().dependencies.at(-1).type === "FF" && data().dependencies.at(-1).lag === 2,"Update link");
        context(one(selector));
        pop("clearEdge");
        check(data().dependencies.at(-1).label === "","Clear dependency label");
        context(one('.wire[data-id="' + id + '"] .hit'));
        pop("remove");
        submit();
        check(data().dependencies.length === 5,"Delete dependency");
        act("addMenu");
        pop("addLink");
        set("from","build");
        set("to","brief");
        one("[type=submit]").click();
        check(modal() && one(".error").textContent.includes("circular") && data().dependencies.length === 5,"Reject cycle");
        act("close","dialog");
    }

    function editNotes()
    {
        context(bar("brief"));
        pop("addNote");
        set("author","Test stakeholder");
        set("position","Agreed");
        set("body","Yes <b>safe</b>");
        submit();
        check(data().notes.length === 4 && data().notes.at(-1).targetId === "brief","Record stakeholder note");
        gesture(bar("brief").querySelector(".noteMark"));
        check(!one("#notebook").hidden && count(".note") === 1 && !one(".noteBody b"),"Filter notes and escape text");
        act("noteMenu",".note");
        pop("editNote");
        set("body","Confirm");
        submit();
        check(data().notes.at(-1).body === "Confirm","Edit note");
        act("noteMenu",".note");
        pop("remove");
        submit();
        check(data().notes.length === 3,"Delete note");
        act("timeline");
    }

    function navigate()
    {
        act("next");
        var position = rect(bar("design")).left;
        act("prev");
        check(rect(bar("design")).left > position,"Pan arrows");
        var scale = rect(bar("design")).width;
        act("in");
        check(rect(bar("design")).width > scale,"Zoom in");
        act("out");
        check(Math.abs(rect(bar("design")).width - scale) < 1,"Zoom back");
        var plot = one("#plot");
        var box = rect(plot);
        var before = rect(bar("design")).left;
        point(plot,"pointerdown",box.left + 300,box.top + 4);
        point(plot,"pointermove",box.left + 500,box.top + 4);
        point(plot,"pointerup",box.left + 500,box.top + 4);
        check(Math.abs(rect(bar("design")).left - before - 200) < 1,"Pan by dragging");
        act("fit");
        act("view");
        pop("toggle");
        check(!one("#grid .weekend"),"Weekend toggle");
    }

    function annotations()
    {
        var before = JSON.stringify(data());
        var scale = rect(bar("design")).width / 15;
        act("addMenu");
        pop("addZone");
        set("name","Test freeze");
        set("start",oCalendar.iso(now + 4));
        set("end",oCalendar.iso(now));
        one("dialog [type=submit]").click();
        check(modal() && !one("dialog .error").hidden && JSON.stringify(data()) === before,"Reject reversed zone");
        set("end",oCalendar.iso(now + 10));
        one("dialog [value=hatch]").click();
        submit();
        var zone = data().zones.at(-1);
        var tag = '.zone[data-id="' + zone.id + '"]';
        var band = '.zoneBand[data-id="' + zone.id + '"]';
        check(data().version === 2 && zone.texture === "hatch" && one(band).classList.contains("hatched"),"Hatched zone");
        check(Math.abs(rect(one(band)).width - 7 * scale) < 1 && getComputedStyle(one(band)).opacity === "0.5","Inclusive translucent band");
        check(getComputedStyle(one(band)).pointerEvents === "none","Zone lets clicks through");
        gesture(one(tag),3 * scale);
        check(data().zones.at(-1).start === oCalendar.iso(now + 7),"Move zone");
        gesture(one(tag + " .end"),2 * scale);
        check(data().zones.at(-1).end === oCalendar.iso(now + 15),"Resize zone");
        context(one(tag));
        pop("toggleTexture");
        check(data().zones.at(-1).texture === "plain","Switch texture");
        gesture(one(tag));
        pop("editZone");
        set("name","Release hold");
        submit();
        check(one(tag).textContent.includes("Release hold"),"Edit zone");
        context(one(tag));
        pop("remove");
        submit();
        check(!one(band),"Delete zone");
        act("undo");
        check(!!one(band),"Undo zone deletion");
        act("addMenu");
        pop("addCallout");
        set("text","Check <b>this</b>");
        submit();
        var note = data().callouts.at(-1);
        var label = '.callout[data-id="' + note.id + '"]';
        var pin = '.pin[data-id="' + note.id + '"]';
        check(one(label).textContent === note.text && !one(label + " b"),"Escape callout");
        gesture(one(label),43,58);
        var moved = data().callouts.at(-1);
        check(moved.position.date !== note.position.date && moved.position.y > note.position.y &&
            JSON.stringify(moved.pointer) === JSON.stringify(note.pointer),"Free callout movement");
        gesture(one(pin),-58,33);
        check(data().callouts.at(-1).pointer.y > moved.pointer.y,"Move pointer independently");
        var movedData = JSON.stringify(data());
        var r = rect(one(label));
        point(one(label),"pointerdown",r.x,r.y);
        point(one("#plot"),"pointermove",r.x + 54,r.y);
        document.dispatchEvent(new KeyboardEvent("keydown",{ key: "Escape", bubbles: true }));
        point(one("#plot"),"pointerup",r.x + 54,r.y);
        check(JSON.stringify(data()) === movedData,"Cancel callout drag");
        context(one(label));
        pop("togglePointer");
        check(!one(pin) && data().callouts.at(-1).pointer === null,"Hide pointer");
        gesture(one(label));
        pop("editCallout");
        set("text","Review & approve");
        submit();
        check(one(label).textContent === "Review & approve","Edit callout");
        act("plan");
        pop("annotations");
        check(count("dialog .listItem") === data().zones.length + data().callouts.length,"Browse all annotations");
        act("close","dialog");
        context(one(label));
        pop("remove");
        submit();
        check(!one(label),"Delete callout");
        act("undo");
        check(!!one(label),"Undo callout deletion");
        context(one("#plot"));
        pop("calloutHere");
        check(modal() && one("#modalTitle").textContent === "Add callout","Context callout");
        act("close","dialog");
    }

    async function upload(text)
    {
        var transfer = new DataTransfer();
        transfer.items.add(new File([text],"test.json",{ type: "application/json" }));
        one("#file").files = transfer.files;
        await one("#file").onchange();
    }

    async function exchange()
    {
        var captured;
        var plain;
        var compressed;
        var filename;
        var create = URL.createObjectURL;
        var anchorClick = HTMLAnchorElement.prototype.click;
        try
        {
            // Capture the real exported bytes without saving a test file to Downloads.
            URL.createObjectURL = function(blob)
            {
                captured = blob;
                return create.call(URL,blob);
            };
            HTMLAnchorElement.prototype.click = function() { filename = this.download; };
            act("exportMenu");
            pop("export");
            plain = captured;
            act("exportMenu");
            pop("gzip");
            compressed = captured;
            check(filename.endsWith(".json.gz") && compressed.size < plain.size,"Download compressed JSON");
            act("exportMenu");
            pop("pptx");
            check(filename.endsWith(".pptx") && (await captured.slice(0,2).text()) === "PK","Download editable PowerPoint");
        }
        finally
        {
            HTMLAnchorElement.prototype.click = anchorClick;
            URL.createObjectURL = create;
        }
        var bytes = await plain.text();
        var exported = JSON.stringify(data());
        check(JSON.stringify(JSON.parse(bytes)) === exported,"Export JSON");
        act("plan");
        pop("new");
        set("title","Blank plan");
        submit();
        check(data().lines.length === 0 && one(".startPlan"),"New blank plan");
        act("addMenu");
        pop("addTask");
        set("line","First line");
        set("name","First deliverable");
        submit();
        check(data().lines.length === 1 && data().deliverables.length === 1,"First bar");
        var before = JSON.stringify(data());
        await upload("{}");
        check(one("#modalTitle").textContent === "Plan not imported" &&
            JSON.stringify(data()) === before,"Reject invalid import");
        act("close","dialog");
        await upload(compressed.slice(0,-3));
        check(one("#modalTitle").textContent === "Plan not imported" &&
            JSON.stringify(data()) === before,"Truncated gzip preserves plan");
        act("close","dialog");
        await upload(compressed);
        check(one("#modalTitle").textContent === "Import plan?" && JSON.stringify(data()) === before,"Detect gzip by content");
        submit();
        check(JSON.stringify(data()) === exported,"Compressed round trip with annotations");
        act("undo");
        await upload(bytes);
        check(one("#modalTitle").textContent === "Import plan?" && JSON.stringify(data()) === before,"Preview import");
        submit();
        check(JSON.stringify(data()) === exported,"Round trip export and import");
        act("undo");
        check(JSON.stringify(data()) === before,"Undo import");
        act("redo");
        check(JSON.stringify(data()) === exported,"Redo import");
    }

    this.run = async function()
    {
        var result;
        try
        {
            if (innerWidth < 1100 || innerHeight < 750)
            {
                throw new Error("Run at a desktop viewport of at least 1100 × 750.");
            }
            // Synthetic events do not allocate a native pointer to capture.
            one("#plot").setPointerCapture = function() {};
            one("#zoneAxis").setPointerCapture = function() {};
            check(data().lines.length === 6 && count(".bar") === 12 && count(".wire") === 5,"Initial chart");
            linksForItem();
            moveBars();
            editBars();
            editLines();
            editLinks();
            editNotes();
            navigate();
            annotations();
            await exchange();
            result = "PASS " + checks + " interface checks";
        }
        catch (error)
        {
            result = "FAILED after " + checks + " checks. " + error.message;
            console.error(error);
        }
        finally
        {
            delete one("#plot").setPointerCapture;
            delete one("#zoneAxis").setPointerCapture;
            localStorage.removeItem(storage);
        }
        document.title = result;
        document.body.replaceChildren();
        var heading = document.createElement("h1");
        heading.textContent = result;
        heading.style.margin = "36px";
        document.body.append(heading);
    };
}

var oInterfaceTests = new InterfaceTests();
oInterfaceTests.run();
