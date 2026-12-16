"use strict";

function Editors(oPlan, oCalendar, oUI, oTimeline, actions)
{
    var oEditors = this;
    var esc = oUI.escape;
    var button = oUI.button.bind(oUI);
    var option = oUI.option.bind(oUI);
    var byId = oUI.byId;
    var modal = byId("dialog");
    var form;

    function field(name, label, value, max, required = true, placeholder = "")
    {
        return '<label>' + label + '<input name="' + name + '" value="' + esc(value) + '" maxlength="' +
            max + '" placeholder="' + esc(placeholder) + '"' + (required ? " required" : "") + '></label>';
    }

    function dateField(name, label, date)
    {
        return '<label>' + label + '<input type="date" name="' + name + '" min="0001-01-01" max="9999-12-31" required value="' +
            date + '"></label>';
    }

    function select(name, label, options)
    {
        return '<label>' + label + '<select required name="' + name + '">' + options + '</select></label>';
    }

    function pair(left, right) { return '<div class="pair">' + left + right + '</div>'; }
    function info(text) { return '<p class="subtle">' + esc(text) + '</p>'; }
    function value(name) { return form.elements.namedItem(name).value.trim(); }

    function show(title, body, submit, handler, options = {})
    {
        actions.dismiss();
        if (modal.open)
        {
            modal.close();
        }
        modal.className = options.size || "";
        modal.innerHTML = '<form><div class="modalHeader"><h2 id="modalTitle">' + esc(title) + '</h2>' +
            '<button type="button" class="square" data-action="close" title="Close" aria-label="Close">' + oUI.icon("close",20) +
            '</button></div><div class="body">' + body + '</div><div class="error" role="alert" hidden></div>' +
            '<div class="modalFooter">' + (options.extra || "") + '<span class="spring"></span>' +
            button("close","",submit ? "Cancel" : "Close","","outline") + (submit ?
                '<button type="submit" class="primary' + (options.destructive ? " destructive" : "") + '">' + esc(submit) + '</button>' : "") +
            '</div></form>';
        form = modal.querySelector("form");
        form.onsubmit = function(event)
        {
            event.preventDefault();
            try
            {
                if (handler)
                {
                    handler();
                }
                modal.close();
            }
            catch (error)
            {
                var message = form.querySelector(".error");
                message.textContent = error.message;
                message.hidden = false;
            }
        };
        modal.showModal();
        var input = form.querySelector(".body input:not([type=hidden],[type=radio],[type=checkbox],[type=color]), .body textarea");
        if (input && innerWidth > 640)
        {
            input.focus({ preventScroll: true });
            if (input.type === "text")
            {
                input.select();
            }
        }
        form.querySelector(".body").scrollTop = 0;
    }

    function confirm(title, text, submit, handler, destructive = false)
    {
        show(title,'<p class="explain">' + esc(text) + '</p>',submit,handler,{ destructive: destructive, size: "small" });
    }

    function choices(key, id, label = "name")
    {
        return oPlan.data()[key].map(item => option(item.id,item[label],item.id === id)).join("");
    }

    function tasks(id)
    {
        return oPlan.data().deliverables.map(function(item)
        {
            return option(item.id,item.name + " · " + oPlan.get(item.lineId).name + " · " + oCalendar.short(oCalendar.day(item.start)),item.id === id);
        }).join("");
    }

    this.name = function(create)
    {
        var title = create ? "New plan" : "Rename plan";
        var body = field("title","Plan name",create ? "" : oPlan.data().title,120,true,"e.g. Autumn release");
        if (create)
        {
            body += field("line","First project line","",80,false,"Optional, e.g. Design") +
                info("This replaces the open plan. Export it first to keep a separate copy. You can also undo this change.");
        }
        show(title,body,create ? "Create plan" : "Save changes",function()
        {
            if (create)
            {
                var data = oPlan.blank(value("title"));
                if (value("line"))
                {
                    data.lines.push({ id: oPlan.id("line"), name: value("line"), colour: oPlan.colours[0], icon: oPlan.icons[0] });
                }
                oPlan.replace(data);
                actions.replace("fit");
            }
            else
            {
                oPlan.change(function(data) { data.title = value("title"); });
                actions.changed();
            }
        });
    };

    this.example = function()
    {
        confirm("Load example plan?","This replaces the open plan with an editable example. You can undo the change or export your current plan first.",
            "Load example",function()
            {
                oPlan.replace(oPlan.example());
                actions.replace("example");
            });
    };

    this.date = function()
    {
        show("Go to date",dateField("date","Centre the timeline on",oCalendar.iso(Math.floor(oTimeline.centre()))),"Go to date",function()
        {
            oTimeline.goto(oCalendar.day(value("date")));
        },{ size: "small" });
    };

    this.importPlan = function(data)
    {
        var text = "“" + data.title + "” contains " + data.lines.length + " project lines, " + data.deliverables.length +
            " deliverables, " + data.dependencies.length + " dependencies, " + (data.zones?.length || 0) +
            " zones, " + (data.callouts?.length || 0) + " callouts and " + data.notes.length +
            " notes. Importing replaces the open plan. You can undo this change.";
        confirm("Import plan?",text,"Import plan",function()
        {
            oPlan.replace(data);
            actions.replace("fit");
            actions.toast("Plan imported");
        });
    };

    this.problem = function(title, text)
    {
        show(title,'<p class="explain">' + esc(text) + '</p>',null,null,{ size: "small" });
    };

    this.remove = function(id)
    {
        var obj = oPlan.get(id);
        var what = obj.texture ? "zone" : obj.text ? "callout" : obj.lineId ? "deliverable" :
            obj.from ? "dependency" : obj.author ? "note" : "project line";
        var label = obj.name || obj.text || obj.author || actions.target(id);
        var removed = oPlan.removeSet(id);
        var counts = [];
        for (var key of ["deliverables","dependencies","notes"])
        {
            var n = oPlan.data()[key].filter(item => item.id !== id && removed.has(item.id)).length;
            if (n)
            {
                counts.push(n + " " + (n === 1 ? { deliverables: "deliverable", dependencies: "dependency", notes: "note" }[key] : key));
            }
        }
        var detail = counts.length ? " This also removes " + counts.join(", ") + "." : "";
        confirm("Delete " + what + "?","Remove “" + label + "”?" + detail + " You can undo this change.","Delete",function()
        {
            oPlan.remove(id);
            actions.changed();
            actions.toast("Deleted " + what,true);
        },true);
    };

    function palette(colour)
    {
        var html = '<div><div class="label">Colour</div><div class="swatches">';
        for (var tone of oPlan.colours)
        {
            html += '<button type="button" class="swatch" style="--colour:' + tone + '" data-colour="' + tone +
                '" title="' + tone + '" aria-label="Colour ' + tone + '">' + oUI.icon("check",15) + '</button>';
        }
        return html + '<input name="colour" type="color" value="' + colour + '" title="Choose any colour" aria-label="Custom colour"></div></div>';
    }

    function bindPalette(update)
    {
        var picker = form.elements.colour;
        var swatches = form.querySelectorAll(".swatch");
        function sync()
        {
            for (var node of swatches)
            {
                node.setAttribute("aria-pressed",node.dataset.colour === picker.value.toUpperCase());
            }
            if (update)
            {
                update(picker.value);
            }
        }
        for (var node of swatches)
        {
            node.onclick = function()
            {
                picker.value = this.dataset.colour;
                picker.dispatchEvent(new Event("input"));
            };
        }
        picker.oninput = sync;
        sync();
    }

    this.zone = function(id, date)
    {
        var a = oUI.clamp(date ?? Math.floor(oTimeline.centre()) - 3,oCalendar.first,oCalendar.last);
        var zone = oPlan.get(id) || {
            id: oPlan.id("zone"), name: "", colour: "#E79421", texture: "plain",
            start: oCalendar.iso(a), end: oCalendar.iso(Math.min(oCalendar.last,a + 6))
        };
        var body = field("name","Zone name",zone.name,100,true,"e.g. Change freeze") +
            pair(dateField("start","Start date",zone.start),dateField("end","End date (inclusive)",zone.end)) +
            palette(zone.colour) + '<div class="textures">';
        for (var texture of ["plain","hatch"])
        {
            body += '<label><input type="radio" name="texture" value="' + texture + '"' +
                (zone.texture === texture ? " checked" : "") + '><span><b class="sample ' + texture + '"></b>' +
                (texture === "plain" ? "Plain colour" : "Hatched") + '</span></label>';
        }
        body += '</div>' + info("The zone shades every project line at 50% opacity. Drag its label to move it or pull an edge to change the dates.");
        show(id ? "Edit zone" : "Add zone",body,id ? "Save changes" : "Add zone",function()
        {
            oPlan.upsert("zones",{
                id: zone.id, name: value("name"), start: value("start"), end: value("end"),
                colour: value("colour").toUpperCase(), texture: value("texture")
            });
            actions.changed(zone.id);
        },{ extra: id ? button("remove","trash","Delete",id,"danger") : "" });
        bindPalette(function(tone) { form.style.setProperty("--tone",tone); });
    };

    this.callout = function(id, here)
    {
        var old = oPlan.get(id);
        var centre = here || oTimeline.defaultPoint();
        var position = old ? old.position : here ? oTimeline.offsetPoint(here,85,60) : centre;
        var pointer = old ? old.pointer : here || oTimeline.offsetPoint(centre,85,60);
        var body = '<label>Callout text<textarea name="text" rows="3" maxlength="500" required placeholder="e.g. Final approval needed">' +
            esc(old?.text || "") + '</textarea></label>' + palette(old?.colour || "#5365DB") +
            pair(dateField("date","Label date",position.date),
                '<label>Vertical position (%)<input type="number" name="vertical" min="0" max="100" step="any" value="' +
                Number((position.y * 100).toFixed(2)) + '" required></label>') +
            '<label class="pointerChoice"><input type="checkbox" name="pointer"' + (pointer ? " checked" : "") +
            '>Show pointer</label>' + info("Drag the text anywhere on the timeline. Drag the dot separately to point to a date or bar.");
        show(id ? "Edit callout" : "Add callout",body,id ? "Save changes" : "Add callout",function()
        {
            var y = Number(value("vertical"));
            var next = {
                ...position, date: value("date"),
                y: y === Number((position.y * 100).toFixed(2)) ? position.y : y / 100
            };
            var callout = {
                id: id || oPlan.id("callout"), text: value("text"), position: next,
                pointer: form.elements.pointer.checked ? pointer || oTimeline.offsetPoint(next,85,60) : null,
                colour: value("colour").toUpperCase()
            };
            oPlan.upsert("callouts",callout);
            actions.changed(callout.id);
        },{ extra: id ? button("remove","trash","Delete",id,"danger") : "" });
        bindPalette();
    };

    this.annotations = function()
    {
        var html = '<div class="itemList">';
        var items = [...oPlan.zones(),...oPlan.callouts()];
        for (var item of items)
        {
            var zone = !!item.texture;
            var range = zone ? oCalendar.span(item.start,item.end) : oCalendar.full(oPlan.dayOf(item.position));
            html += '<button type="button" class="listItem" data-action="locate" data-id="' + item.id + '">' +
                '<b class="colourDot" style="background:' + item.colour + '"></b><span><strong>' +
                esc(zone ? item.name : item.text) + '</strong><small>' + (zone ? "Zone" : "Callout") + " · " +
                esc(range) + '</small></span>' + oUI.icon("right",16) + '</button>';
        }
        html += '</div>';
        show("Zones and callouts",items.length ? html : info("This plan has no zones or callouts yet."),null,null,{
            extra: button("addZone","zone","Zone","","outline") + button("addCallout","callout","Callout","","outline")
        });
    };

    this.line = function(id)
    {
        var row = oPlan.get(id);
        var index = oPlan.data().lines.length;
        var colour = row ? row.colour : oPlan.colours[index % oPlan.colours.length];
        var icon = row ? row.icon : oPlan.icons[index % oPlan.icons.length];
        var body = field("name","Name",row ? row.name : "",80,true,"e.g. Engineering") +
            '<div><div class="label">Line icon</div><div class="iconChoices">';
        for (var name of oPlan.icons)
        {
            body += '<label title="' + name + '"><input type="radio" name="icon" aria-label="' + name + '" value="' +
                name + '"' + (icon === name ? " checked" : "") + '><span>' + oUI.icon(name,19) + '</span></label>';
        }
        body += '</div></div>' + palette(colour) + info("The line colour is the default for new deliverables. Existing bars keep their colours.");
        show(row ? "Edit project line" : "Add project line",body,row ? "Save changes" : "Add line",function()
        {
            var line = {
                id: id || oPlan.id("line"), name: value("name"),
                colour: value("colour").toUpperCase(), icon: value("icon")
            };
            oPlan.upsert("lines",line);
            actions.changed(line.id);
        });
        bindPalette(function(tone) { form.style.setProperty("--tone",tone); });
    };

    function rangeRow(range)
    {
        return '<div class="rangeRow">' + dateField("rangeStart","From",range.start) + dateField("rangeEnd","To",range.end) +
            '<button type="button" class="square removeRange" title="Remove period" aria-label="Remove period">' +
            oUI.icon("trash",16) + '</button></div>';
    }

    function readRanges()
    {
        var result = [];
        for (var row of form.querySelectorAll(".rangeRow"))
        {
            result.push({
                start: row.querySelector("[name=rangeStart]").value,
                end: row.querySelector("[name=rangeEnd]").value
            });
        }
        return result.sort((a,b) => a.start.localeCompare(b.start));
    }

    function bindDates(task)
    {
        var start = form.elements.start;
        var end = form.elements.end;
        var mode = form.elements.hatch;
        var ranges = byId("ranges");
        var lastStart = task.start;
        var lastEnd = task.end;
        var partial = byId("partial");
        function setRanges(list)
        {
            ranges.innerHTML = list.map(rangeRow).join("");
        }
        function addRange()
        {
            var list = readRanges();
            var a = oCalendar.day(start.value);
            var b = oCalendar.day(end.value);
            var offset = list.length ? oCalendar.day(list.at(-1).end) + 1 : Math.round((a + b) / 2);
            if (!Number.isFinite(a + b + offset) || a > b)
            {
                start.focus();
                return;
            }
            ranges.insertAdjacentHTML("beforeend",rangeRow({ start: oCalendar.iso(offset > b ? a : offset), end: end.value }));
        }
        function syncMode()
        {
            partial.hidden = mode.value !== "part";
            if (!partial.hidden && !ranges.children.length)
            {
                addRange();
            }
            for (var input of ranges.querySelectorAll("input"))
            {
                input.disabled = partial.hidden;
            }
        }
        function changed()
        {
            if (!oCalendar.valid(start.value) || !oCalendar.valid(end.value))
            {
                return;
            }
            if (start.value > end.value)
            {
                return;
            }
            var list = readRanges();
            if (list.every(range => oCalendar.valid(range.start) && oCalendar.valid(range.end)))
            {
                var current = { start: lastStart, end: lastEnd, unconfirmed: list };
                var updated = oPlan.retime(current,oCalendar.day(start.value),oCalendar.day(end.value),false);
                setRanges(updated.unconfirmed);
                if (!updated.unconfirmed.length && mode.value === "part")
                {
                    mode.value = "none";
                    syncMode();
                }
            }
            lastStart = start.value;
            lastEnd = end.value;
        }
        setRanges(task.unconfirmed);
        ranges.onclick = function(event)
        {
            var remove = event.target.closest(".removeRange");
            if (remove)
            {
                remove.parentElement.remove();
                if (!ranges.children.length)
                {
                    mode.value = "none";
                    syncMode();
                }
            }
        };
        byId("addRange").onclick = addRange;
        mode.onchange = syncMode;
        start.onchange = end.onchange = changed;
        syncMode();
    }

    this.task = function(id, lineId, date, focus)
    {
        var old = oPlan.get(id);
        var line = oPlan.get(lineId) || oPlan.data().lines[0];
        var a = date ?? Math.floor(oTimeline.centre()) - 4;
        a = oUI.clamp(a,oCalendar.first,oCalendar.last);
        var task = old || {
            id: oPlan.id("bar"), name: "", label: null,
            lineId: line ? line.id : oPlan.id("line"),
            colour: line ? line.colour : oPlan.colours[0],
            start: oCalendar.iso(a), end: oCalendar.iso(Math.min(oCalendar.last,a + 9)), unconfirmed: []
        };
        var all = task.unconfirmed.length === 1 && task.unconfirmed[0].start === task.start &&
            task.unconfirmed[0].end === task.end;
        var mode = all ? "all" : task.unconfirmed.length ? "part" : "none";
        var body = field("name","Deliverable name",task.name,160,true,"e.g. Final design") +
            pair(line ? select("lineId","Project line",choices("lines",task.lineId)) : field("line","New project line","Project line 1",80),
                select("labelMode","Bar label",option("name","Use name",task.label === null) +
                    option("custom","Custom label",!!task.label) + option("hide","No label",task.label === ""))) +
            '<div id="customLabel">' + field("label","Text inside bar",task.label || "",100) + '</div>' +
            pair(dateField("start","Start date",task.start),dateField("end","End date (inclusive)",task.end)) +
            palette(task.colour) +
            select("hatch","Planning agreement",option("none","Confirmed · solid bar",mode === "none") +
                option("all","Unconfirmed · hatch entire bar",mode === "all") +
                option("part","Partly confirmed · hatch specific dates",mode === "part")) +
            '<div id="partial"><div id="ranges"></div><button type="button" id="addRange">' + oUI.icon("plus",16) +
            'Add unconfirmed period</button>' + info("Each hatched period must be inside the bar. Periods may not overlap.") + '</div>';
        show(old ? "Edit deliverable" : "Add deliverable",body,old ? "Save changes" : "Add deliverable",function()
        {
            var label = { name: null, custom: value("label"), hide: "" }[value("labelMode")];
            var hatch = value("hatch");
            var ranges = hatch === "part" ? readRanges() : hatch === "all" ? [{ start: value("start"), end: value("end") }] : [];
            if (value("labelMode") === "custom" && !label)
            {
                throw new Error("Enter a label or choose No label.");
            }
            var item = {
                ...task,
                name: value("name"), label: label, lineId: line ? value("lineId") : task.lineId,
                start: value("start"), end: value("end"),
                colour: value("colour").toUpperCase(), unconfirmed: ranges
            };
            if (line)
            {
                oPlan.upsert("deliverables",item);
            }
            else
            {
                oPlan.change(function(next)
                {
                    next.lines.push({ id: task.lineId, name: value("line"), icon: oPlan.icons[0], colour: item.colour });
                    next.deliverables.push(item);
                });
            }
            actions.changed(item.id);
        },{ extra: old ? button("remove","trash","Delete",id,"danger") : "" });
        var labelMode = form.elements.labelMode;
        labelMode.onchange = function()
        {
            byId("customLabel").hidden = labelMode.value !== "custom";
            form.elements.label.disabled = labelMode.value !== "custom";
        };
        labelMode.onchange();
        var initialColour = task.colour;
        bindPalette();
        if (!old && line)
        {
            form.elements.lineId.onchange = function()
            {
                if (value("colour").toUpperCase() === initialColour.toUpperCase())
                {
                    initialColour = oPlan.get(value("lineId")).colour;
                    form.elements.colour.value = initialColour;
                    form.elements.colour.dispatchEvent(new Event("input"));
                }
            };
        }
        bindDates(task);
        if (focus === "label")
        {
            labelMode.value = "custom";
            labelMode.onchange();
            form.elements.label.value = task.label || task.name.slice(0,100);
            form.elements.label.select();
        }
        if (focus === "hatch")
        {
            form.elements.hatch.focus();
        }
    };

    this.link = function(id, source, target, focusLabel = false)
    {
        if (oPlan.data().deliverables.length < 2)
        {
            oEditors.problem("Add a second deliverable","A dependency connects two different bars. Create at least two deliverables first.");
            return;
        }
        var from = source || oPlan.data().deliverables[0].id;
        var link = oPlan.get(id) || {
            id: oPlan.id("dep"), from: from, to: target || oPlan.data().deliverables.find(task => task.id !== from).id,
            label: "", type: "FS", lag: 0
        };
        var body = select("from","From · predecessor",tasks(link.from)) +
            select("to","To · successor",tasks(link.to)) +
            pair(select("type","Dependency",Object.keys(oPlan.types).map(type => option(type,oPlan.types[type],type === link.type)).join("")),
                '<label>Lag in days<input type="number" step="1" name="lag" min="-36500" max="36500" value="' + link.lag + '" required></label>') +
            field("label","Arrow label (optional)",link.label,80,false,"e.g. Handoff") +
            '<p class="timing" id="timing"></p>' +
            info("A finish falls just after the last day. Negative lag permits overlap. Links flag conflicts and leave dates unchanged.");
        function read()
        {
            return {
                id: link.id, from: value("from"), to: value("to"), type: value("type"),
                lag: Number(value("lag")), label: value("label")
            };
        }
        show(id ? "Edit dependency" : "Add dependency",body,id ? "Save changes" : "Add dependency",function()
        {
            var edited = read();
            oPlan.upsert("dependencies",edited);
            if (!oTimeline.options().dependencies)
            {
                oTimeline.toggle("dependencies");
            }
            actions.changed(edited.from);
        },{ extra: id ? button("remove","trash","Delete",id,"danger") : "" });
        function timing()
        {
            var obj = read();
            var issue = oPlan.violation(obj);
            var same = obj.from === obj.to;
            var target = byId("timing");
            target.classList.toggle("issue",same || issue > 0);
            target.textContent = same ? "Choose two different deliverables." : issue ?
                "Timing conflict · successor is " + issue + (issue === 1 ? " day" : " days") + " early." : "These dates satisfy the dependency.";
        }
        form.oninput = timing;
        timing();
        if (focusLabel)
        {
            form.elements.label.focus();
            form.elements.label.select();
        }
    };

    this.note = function(id, targetId)
    {
        var note = oPlan.get(id);
        var selected = note ? note.targetId : targetId || null;
        var body = pair(field("author","Stakeholder",note ? note.author : "",100,true,"Name or team"),
            select("position","Position",oPlan.positions.map(pos => option(pos,pos,note && note.position === pos)).join(""))) +
            select("target","About",actions.targetOptions(selected)) +
            '<label>Note<textarea name="body" rows="5" maxlength="6000" placeholder="What was agreed or still needs discussion?" required>' +
            esc(note ? note.body : "") + '</textarea></label>' +
            info("Notes are recorded in this plan and included in its JSON export.");
        show(note ? "Edit stakeholder note" : "Add stakeholder note",body,note ? "Save changes" : "Add note",function()
        {
            var time = new Date().toISOString();
            var item = {
                id: id || oPlan.id("note"), targetId: value("target") === "@" ? null : value("target"),
                author: value("author"), position: value("position"), body: value("body"),
                createdAt: note ? note.createdAt : time, updatedAt: note && note.createdAt > time ? note.createdAt : time
            };
            oPlan.upsert("notes",item);
            actions.noteSaved(item);
        },{ extra: note ? button("remove","trash","Delete",id,"danger") : "" });
    };

    this.list = function(links, issues = false, related = "")
    {
        var source = links ? oPlan.data().dependencies : oPlan.data().deliverables;
        var html = '<label class="search">' + oUI.icon("search",16) + '<input id="findItem" type="search" placeholder="Search ' +
            (links ? "dependencies" : "deliverables") + '" aria-label="Search"></label><div class="itemList">';
        for (var item of source)
        {
            var issue = links && oPlan.violation(item);
            if ((issues && !issue) || (related && item.from !== related && item.to !== related))
            {
                continue;
            }
            var detail = links ? oPlan.types[item.type] + (item.label ? " · " + item.label : "") + (issue ? " · " + issue + "d early" : "") :
                oPlan.get(item.lineId).name + " · " + oCalendar.span(item.start,item.end) + (item.label ? " · " + item.label : "");
            html += '<button type="button" class="listItem" data-action="' + (links ? "edge" : "locate") + '" data-id="' + item.id + '">' +
                (links ? oUI.icon(issue ? "warn" : "link") : '<b class="colourDot" style="background:' + item.colour + '"></b>') +
                '<span><strong>' + esc(actions.target(item.id)) + '</strong><small class="' + (issue ? "danger" : "") + '">' +
                esc(detail) + '</small></span>' + oUI.icon("right",16) + '</button>';
        }
        html += '</div><p class="subtle" id="emptyList" hidden>No matching items.</p>';
        var extra = links ? button("addLink","plus","Add dependency",related,"primary") :
            button("addTask","plus","Add deliverable","","primary");
        if (related)
        {
            html = info("Links to and from “" + oPlan.get(related).name + "”") + html;
        }
        show(issues ? "Timing conflicts" : links ? "Dependencies" : "Deliverables",html,null,null,{ extra: extra });
        var filter = byId("findItem");
        filter.oninput = function()
        {
            var any = false;
            for (var line of form.querySelectorAll(".listItem"))
            {
                line.hidden = !line.textContent.toLowerCase().includes(filter.value.toLowerCase());
                any = any || !line.hidden;
            }
            byId("emptyList").hidden = any;
        };
        filter.oninput();
    };

    this.help = function()
    {
        var topics = [
            ["timeline","Plan and navigate","Open the title menu to rename the plan, start a blank one or load the example. Drag empty space to pan. Use the wheel to pan or scroll, Ctrl/⌘ + wheel or pinch to zoom. Click the date range to jump to a date."],
            ["calendar","Edit a deliverable","Double-click a blank date to create a bar. Drag the middle to move it to another date or line. Drag either edge to resize. Dates include both the start and end. Press Esc to cancel a drag."],
            ["zone","Mark a period","Use Add → Zone to shade a date range. Drag the label above the chart to move the zone or pull an edge to resize. A zone is a visual marker and leaves the schedule unchanged."],
            ["callout","Annotate the timeline","Use Add → Callout or right-click a date. Drag the text and pointer independently. Click either to edit or delete the callout. Find all annotations in the plan title menu."],
            ["hatch","Colour, labels and agreement","Click or right-click a bar to change its colour, label or hatched dates. A line’s menu lets you rename, reorder or delete it. Bars that overlap stack automatically."],
            ["link","Dependencies","Click a bar, choose Add dependency, then pick the target bar. Click an arrow or its label to edit it. Use Dependencies below the chart to reach every link. Orange indicates a timing conflict. Dates stay under your control."],
            ["chat","Stakeholder notes","Use Notes to record feedback for the plan, a project line, a deliverable or a dependency. The speech bubble in a bar opens its notes. Entries are editable local records. They do not authenticate the author."],
            ["download","Save and exchange","Export plain or compressed JSON for a complete backup including notes. Import checks either format and asks before replacing your plan. PowerPoint exports the whole timeline as editable shapes and omits stakeholder notes."],
            ["undo","Keyboard shortcuts","N adds a deliverable or a note in Notes. T centres today. F fits the timeline. + and − zoom. Arrows pan. Ctrl/⌘ + Z undoes, Shift + Ctrl/⌘ + Z redoes and Ctrl/⌘ + S exports JSON. Use ? for help."]
        ];
        var html = topics.map(function([icon,title,text])
        {
            return '<div class="topic">' + oUI.icon(icon,19) + '<div><h3>' + title + '</h3><p>' + text + '</p></div></div>';
        }).join("");
        show("Using Dayline",html,null,null,{ size: "wide" });
    };
}
