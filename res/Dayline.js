"use strict";

function Dayline()
{
    var oCalendar = new Calendar();
    var oPlan = new Plan(oCalendar);
    var oUI = new Interface();
    var oPlanFiles = new PlanFiles(oPlan);
    var oPowerPoint = new PowerPoint(oPlan,oCalendar);
    var byId = oUI.byId;
    var esc = oUI.escape;
    var icon = oUI.icon;
    var option = oUI.option.bind(oUI);
    var button = oUI.button.bind(oUI);
    var popup = byId("popup");
    var modal = byId("dialog");
    var notebook = byId("notebook");
    var chart = byId("chart");
    var connect = byId("connect");
    var status = byId("status");
    var filter = byId("noteFilter");
    var search = byId("noteSearch");
    var stance = byId("stanceFilter");
    var file = byId("file");
    var STORAGE = "dayline.local.v1";
    var timer;
    var popupDay;
    var popupPoint;
    var storageBlocked = false;
    var noteMode = false;
    var oTimeline = new Timeline(oPlan,oCalendar,oUI,{
        dismiss: dismiss,
        item: itemMenu,
        empty: emptyMenu,
        line: lineMenu,
        notes: notes,
        saveDrag: saveDrag,
        add: function(line, date) { oEditors.task(null,line,date); }
    });
    var oEditors = new Editors(oPlan,oCalendar,oUI,oTimeline,{
        dismiss: dismiss,
        changed: changed,
        toast: toast,
        replace: replace,
        target: target,
        targetOptions: targetOptions,
        noteSaved: noteSaved
    });

    function toast(message, undo = false)
    {
        var node = byId("toast");
        clearTimeout(timer);
        node.hidden = false;
        node.innerHTML = esc(message) + (undo ? button("undo","undo","Undo") : "");
        timer = setTimeout(function() { node.hidden = true; },undo ? 5000 : 3200);
    }

    function target(id)
    {
        if (id === null)
        {
            return "Whole plan";
        }
        var obj = oPlan.get(id);
        if (!obj)
        {
            return "";
        }
        return obj.from ? oPlan.get(obj.from).name + " → " + oPlan.get(obj.to).name : obj.name;
    }

    function targetOptions(current)
    {
        var html = option("@","Whole plan",current === null);
        var groups = { lines: "Project lines", deliverables: "Deliverables", dependencies: "Dependencies" };
        for (var key of Object.keys(groups))
        {
            if (oPlan.data()[key].length)
            {
                html += '<optgroup label="' + groups[key] + '">';
                for (var item of oPlan.data()[key])
                {
                    var detail = item.lineId ? " · " + oPlan.get(item.lineId).name : item.from ? " · " + (item.label || item.type) : "";
                    html += option(item.id,target(item.id) + detail,item.id === current);
                }
                html += '</optgroup>';
            }
        }
        return html;
    }

    function renderNotes()
    {
        var html = "";
        var terms = search.value.toLowerCase().trim();
        var list = [...oPlan.data().notes].sort((a,b) => b.updatedAt.localeCompare(a.updatedAt));
        for (var note of list)
        {
            var name = target(note.targetId);
            if (filter.value && filter.value !== (note.targetId || "@"))
            {
                continue;
            }
            if (stance.value && note.position !== stance.value)
            {
                continue;
            }
            if (terms && ![note.author,note.body,note.position,name].join(" ").toLowerCase().includes(terms))
            {
                continue;
            }
            var date = new Date(note.updatedAt).toLocaleString("en-GB",{ day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
            var initials = note.author.trim().split(/\s+/).slice(0,2).map(s => Array.from(s)[0]).join("").toUpperCase();
            html += '<article class="note"><span class="avatar">' + esc(initials) + '</span><div class="noteBody"><div class="byline"><strong>' +
                esc(note.author) + '</strong><span class="position ' + note.position + '">' + note.position +
                '</span><time>' + (note.createdAt !== note.updatedAt ? "Edited " : "") + esc(date) + '</time></div><p>' + esc(note.body) +
                '</p>' + button("locate","timeline",name,note.targetId || "","noteTarget") + '</div>' +
                '<button class="square" title="Note options" aria-label="Note options" data-action="noteMenu" data-id="' + note.id +
                '">' + icon("more") + '</button></article>';
        }
        byId("noteList").innerHTML = html || '<div class="empty">' + icon("chat",32) + '<h2>' +
            (list.length ? "No matching notes" : "No stakeholder notes yet") + '</h2><p>' +
            (list.length ? "Change your filters or add a note for this item." : "Record a proposal, a concern or an agreement.") +
            '</p>' + (list.length ? button("notes","","Clear filters","","outline") : "") +
            button("addNote","plus","Add note","","primary") + '</div>';
    }

    function save()
    {
        var saved = false;
        try
        {
            if (!storageBlocked)
            {
                localStorage.setItem(STORAGE,JSON.stringify(oPlan.data()));
                saved = true;
            }
        }
        catch (error)
        {
            saved = false;
        }
        status.innerHTML = icon(saved ? "saved" : "warn",16) + (saved ? "Saved locally" : "Export to save");
        status.classList.toggle("unsafe",!saved);
        status.title = saved ? "This browser holds one plan. Export JSON to keep a backup." :
            "Browser storage is unavailable or full. Export JSON before closing.";
    }

    function update(reset)
    {
        byId("planTitle").textContent = oPlan.data().title;
        byId("planButton").title = oPlan.data().title + " · Plan options";
        document.title = oPlan.data().title + " · Dayline";
        byId("noteCount").textContent = oPlan.data().notes.length;
        document.querySelector('[data-action="undo"]').disabled = !oPlan.canUndo();
        document.querySelector('[data-action="redo"]').disabled = !oPlan.canRedo();
        if (noteMode)
        {
            var selection = filter.value;
            filter.innerHTML = option("","All items",!selection) + targetOptions(selection === "@" ? null : selection);
            renderNotes();
        }
        else
        {
            oTimeline.refresh(reset);
        }
    }

    function setPage(showNotes)
    {
        noteMode = showNotes;
        chart.hidden = showNotes;
        notebook.hidden = !showNotes;
        for (var tab of document.querySelectorAll("nav button"))
        {
            var active = tab.dataset.action === (showNotes ? "notes" : "timeline");
            tab.classList.toggle("active",active);
            if (active)
            {
                tab.setAttribute("aria-current","page");
            }
            else
            {
                tab.removeAttribute("aria-current");
            }
        }
    }

    function cancelLink()
    {
        oTimeline.connect(null);
        connect.hidden = true;
    }

    function changed(reveal, reset)
    {
        dismiss();
        cancelLink();
        byId("toast").hidden = true;
        if (reveal || reset)
        {
            setPage(false);
        }
        update(reset);
        if (reveal)
        {
            oTimeline.reveal(reveal);
        }
        save();
    }

    function replace(reset)
    {
        byId("scroll").scrollTop = 0;
        changed(null,reset);
    }

    function restore(redo)
    {
        var id = oPlan.data().id;
        if (redo)
        {
            oPlan.redo();
        }
        else
        {
            oPlan.undo();
        }
        changed(null,id === oPlan.data().id ? null : "fit");
    }

    function saveDrag(item)
    {
        try
        {
            oPlan.upsert(item.texture ? "zones" : item.text ? "callouts" : "deliverables",item);
            changed(item.lineId ? item.id : null);
        }
        catch (error)
        {
            oTimeline.refresh();
            oEditors.problem("Could not move item",error.message);
        }
    }

    function notes(id = "")
    {
        cancelLink();
        setPage(true);
        search.value = stance.value = "";
        update();
        filter.value = id;
        byId("noteList").scrollTop = 0;
        renderNotes();
    }

    function noteSaved(item)
    {
        changed();
        if (noteMode)
        {
            if (filter.value && filter.value !== (item.targetId || "@"))
            {
                filter.value = item.targetId || "@";
            }
            stance.value = search.value = "";
            renderNotes();
            byId("noteList").scrollTop = 0;
        }
        toast("Stakeholder note saved");
    }

    function dismiss()
    {
        popup.hidden = true;
        oTimeline.select(oTimeline.source());
    }

    function menu(html, x, y, top, anchor)
    {
        var rect = anchor && anchor.getBoundingClientRect();
        popup.innerHTML = html;
        popup.hidden = false;
        popup.scrollTop = 0;
        var w = popup.offsetWidth;
        var h = popup.offsetHeight;
        if (rect)
        {
            x = rect.left > innerWidth * .6 ? rect.right - w : rect.left;
            y = rect.bottom;
            top = rect.top;
        }
        var left = oUI.clamp(x,8,innerWidth - w - 8);
        var above = (top ?? y) - h - 7;
        var down = y + 7;
        popup.style.left = left + "px";
        popup.style.top = oUI.clamp(down + h > innerHeight - 8 && above >= 8 ? above : down,8,innerHeight - h - 8) + "px";
        if (anchor && anchor.matches(":focus-visible"))
        {
            popup.querySelector("button")?.focus({ preventScroll: true });
        }
    }

    function menuHeading(name, detail = "")
    {
        return '<div class="menuHead"><strong>' + esc(name) + '</strong>' + (detail ? '<small>' + esc(detail) + '</small>' : "") + '</div>';
    }

    function notesActions(id)
    {
        var count = oPlan.data().notes.filter(note => note.targetId === id).length;
        return button("addNote","chat","Add note",id) + (count ? button("readNotes","list","View notes",id,"",String(count)) : "");
    }

    function itemMenu(id, x, y)
    {
        var item = oPlan.get(id);
        var source = oTimeline.source();
        if (source)
        {
            if (!item.lineId || source === id)
            {
                toast("Choose a different deliverable");
                return;
            }
            cancelLink();
            oEditors.link(null,source,id);
            return;
        }
        oTimeline.select(id);
        var html;
        if (item.texture)
        {
            html = menuHeading(item.name,oCalendar.span(item.start,item.end)) +
                button("editZone","edit","Edit zone",id) +
                button("toggleTexture","hatch",item.texture === "plain" ? "Use hatching" : "Use plain colour",id) +
                "<hr>" + button("remove","trash","Delete zone",id,"danger");
        }
        else if (item.text)
        {
            html = menuHeading(item.text,oCalendar.full(oPlan.dayOf(item.position))) +
                button("editCallout","edit","Edit callout",id) +
                button("togglePointer","target",item.pointer ? "Remove pointer" : "Add pointer",id) +
                "<hr>" + button("remove","trash","Delete callout",id,"danger");
        }
        else if (item.from)
        {
            html = menuHeading(target(id),oPlan.types[item.type] + (item.label ? " · " + item.label : "")) +
                button("edge","edit","Edit dependency",id) +
                button("edgeLabel","tag",item.label ? "Edit label" : "Add label",id) +
                (item.label ? button("clearEdge","close","Remove label",id) : "") +
                "<hr>" + notesActions(id) + "<hr>" + button("remove","trash","Delete dependency",id,"danger");
        }
        else
        {
            var linkCount = oPlan.data().dependencies.filter(link => link.from === id || link.to === id).length;
            var days = oCalendar.day(item.end) - oCalendar.day(item.start) + 1;
            html = menuHeading(item.name,oCalendar.span(item.start,item.end) + " · " + days + (days === 1 ? " day" : " days")) +
                '<div class="quickColours">';
            for (var tone of oPlan.colours)
            {
                html += '<button class="swatch" style="--colour:' + tone + '" data-action="colour" data-id="' + id + '" data-value="' +
                    tone + '" aria-label="Set colour ' + tone + '" title="Set colour ' + tone + '" aria-pressed="' +
                    (tone === item.colour.toUpperCase()) + '">' + icon("check",13) + '</button>';
            }
            html += '</div><hr>' + button("editTask","edit","Edit deliverable",id) +
                button("editLabel","tag",item.label === "" ? "Add label" : "Edit label",id) +
                (item.label === "" ? button("restoreLabel","tag","Use name as label",id) : button("hideLabel","close","Remove label",id)) +
                button("hatch","hatch","Hatching & agreement",id) +
                button("startLink","link","Add dependency",id) +
                (linkCount ? button("related","connector","View dependencies",id,"",String(linkCount)) : "") +
                notesActions(id) + "<hr>" +
                button("duplicate","copy","Duplicate",id) + button("remove","trash","Delete deliverable",id,"danger");
        }
        menu(html,x + 4,y);
    }

    function lineMenu(id, x, y, anchor)
    {
        var line = oPlan.get(id);
        var lines = oPlan.data().lines;
        var html = menuHeading(line.name) + button("addTask","plus","Add deliverable",id) +
            button("editLine","edit","Edit project line",id) + notesActions(id) + "<hr>" +
            (lines[0] !== line ? button("lineUp","up","Move up",id) : "") +
            (lines.at(-1) !== line ? button("lineDown","down","Move down",id) : "") +
            button("remove","trash","Delete project line",id,"danger");
        menu(html,x,y,null,anchor);
    }

    function emptyMenu(id, date, x, y)
    {
        popupDay = date;
        popupPoint = oTimeline.pointAt(x,y);
        var html = id ? menuHeading(oPlan.get(id).name,oCalendar.full(date)) + button("addHere","plus","Add deliverable here",id) : "";
        html += button("zoneHere","zone","Start zone here") + button("calloutHere","callout","Add callout here");
        var day = oCalendar.iso(date);
        for (var zone of oPlan.zones())
        {
            if (zone.start <= day && day <= zone.end)
            {
                html += button("editZone","edit","Edit zone · " + zone.name,zone.id);
            }
        }
        menu(html + button("addLine","layers","Add project line") + button("addNote","chat","Add note",id || ""),x,y);
    }

    function viewMenu(anchor)
    {
        var names = { weekends: "Shade weekends", dependencies: "Dependency arrows", notes: "Note counts", today: "Today marker" };
        var html = menuHeading("View options");
        for (var key of Object.keys(names))
        {
            html += '<button data-action="toggle" data-id="' + key + '" class="toggle" aria-pressed="' +
                oTimeline.options()[key] + '">' + names[key] + '<b></b></button>';
        }
        menu(html + "<hr>" + button("list","list","All deliverables") + button("links","connector","All dependencies") +
            button("annotations","callout","Zones and callouts"),0,0,null,anchor);
    }

    function duplicate(id)
    {
        var task = oPlan.get(id);
        var start = oCalendar.day(task.end) + 2;
        var end = start + oCalendar.day(task.end) - oCalendar.day(task.start);
        var copy = end <= oCalendar.last ? oPlan.retime(task,start,end,true) : oPlan.copy(task);
        copy.name = task.name.slice(0,153) + " (copy)";
        copy.id = oPlan.id("bar");
        oPlan.upsert("deliverables",copy);
        changed(copy.id);
        toast("Duplicated deliverable",true);
    }

    function moveLine(id, step)
    {
        oPlan.change(function(data)
        {
            var index = data.lines.findIndex(line => line.id === id);
            var row = data.lines.splice(index,1)[0];
            data.lines.splice(index + step,0,row);
        });
        changed(id);
    }

    function locate(id)
    {
        modal.close();
        setPage(false);
        update();
        if (!id)
        {
            oTimeline.fit();
            return;
        }
        var obj = oPlan.get(id);
        if (obj.from)
        {
            oEditors.link(id);
            return;
        }
        oTimeline.reveal(id,true);
        var node = chart.querySelector('[data-id="' + id + '"]');
        if (node)
        {
            var rect = node.getBoundingClientRect();
            if (obj.lineId || obj.text || obj.texture)
            {
                itemMenu(id,rect.left + rect.width / 2,rect.bottom);
            }
            else
            {
                lineMenu(id,0,0,node);
            }
        }
    }

    function download(blob, extension)
    {
        var data = oPlan.data();
        var url = URL.createObjectURL(blob);
        var a = document.createElement("a");
        a.href = url;
        a.download = (data.title.replace(/[^\p{L}\p{N}_-]+/gu,"-").slice(0,80) || "Dayline") + extension;
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(function() { URL.revokeObjectURL(url); },30000);
    }

    async function importPlan()
    {
        var incoming = file.files[0];
        file.value = "";
        if (!incoming)
        {
            return;
        }
        try
        {
            oEditors.importPlan(await oPlanFiles.decode(incoming));
        }
        catch (error)
        {
            oEditors.problem("Plan not imported",error.message + " Your open plan is unchanged.");
        }
    }

    function dispatch(action, id, node)
    {
        dismiss();
        if (!["startLink","prev","next","in","out","fit","today","scale","collapse"].includes(action))
        {
            cancelLink();
        }
        switch (action)
        {
            case "timeline":
                setPage(false);
                update();
                break;
            case "notes": notes(); break;
            case "plan":
                menu(button("rename","edit","Rename plan") + button("new","file","New plan") + "<hr>" +
                    button("list","list","All deliverables") + button("links","connector","All dependencies") +
                    button("annotations","callout","Zones and callouts") +
                    "<hr>" + button("example","timeline","Load example plan"),0,0,null,node);
                break;
            case "new": oEditors.name(true); break;
            case "rename": oEditors.name(false); break;
            case "example": oEditors.example(); break;
            case "undo": restore(false); break;
            case "redo": restore(true); break;
            case "import": file.click(); break;
            case "exportMenu":
                menu(button("export","file","JSON plan","","",".json") +
                    button("gzip","download","Compressed JSON","","",".json.gz") +
                    "<hr>" + button("pptx","slide","Editable PowerPoint","","",".pptx"),0,0,null,node);
                break;
            case "export": download(oPlanFiles.encode(false),".json"); break;
            case "gzip": download(oPlanFiles.encode(true),".json.gz"); break;
            case "pptx": download(oPowerPoint.exportPlan(oTimeline.rowFraction()),".pptx"); break;
            case "close": modal.close(); break;
            case "help": oEditors.help(); break;
            case "today": oTimeline.goto(oCalendar.today() + .5); break;
            case "date": oEditors.date(); break;
            case "prev": oTimeline.pan(-oTimeline.view().width / 4); break;
            case "next": oTimeline.pan(oTimeline.view().width / 4); break;
            case "in": oTimeline.zoom(1.4); break;
            case "out": oTimeline.zoom(1 / 1.4); break;
            case "fit": oTimeline.fit(); break;
            case "scale": oTimeline.preset(id); break;
            case "view": viewMenu(node); break;
            case "toggle":
                oTimeline.toggle(id);
                viewMenu(document.querySelector('[data-action="view"]'));
                break;
            case "collapse":
                chart.classList.toggle("compact");
                node.title = chart.classList.contains("compact") ? "Show project names" : "Collapse project names";
                break;
            case "create":
                if (noteMode)
                {
                    oEditors.note(null,filter.value === "@" ? null : filter.value);
                }
                else
                {
                    oEditors.task();
                }
                break;
            case "addMenu":
                menu(button("addTask","timeline","Deliverable") + button("addLine","layers","Project line") +
                    button("addLink","link","Dependency") + "<hr>" +
                    button("addZone","zone","Zone") + button("addCallout","callout","Callout") +
                    "<hr>" + button("addNote","chat","Stakeholder note"),0,0,null,node);
                break;
            case "annotations": oEditors.annotations(); break;
            case "zoneHere": oEditors.zone(null,popupDay); break;
            case "addZone": oEditors.zone(); break;
            case "editZone": oEditors.zone(id); break;
            case "toggleTexture":
                var zone = oPlan.get(id);
                oPlan.upsert("zones",{ ...zone, texture: zone.texture === "plain" ? "hatch" : "plain" });
                changed();
                break;
            case "calloutHere": oEditors.callout(null,popupPoint); break;
            case "addCallout":
                if (noteMode)
                {
                    setPage(false);
                    update();
                }
                oEditors.callout();
                break;
            case "editCallout": oEditors.callout(id); break;
            case "togglePointer":
                var callout = oPlan.get(id);
                var pointer = callout.pointer ? null : oTimeline.offsetPoint(callout.position,85,60);
                oPlan.upsert("callouts",{ ...callout, pointer: pointer });
                changed();
                break;
            case "addHere": oEditors.task(null,id,popupDay); break;
            case "addTask": oEditors.task(null,id); break;
            case "editTask": oEditors.task(id); break;
            case "editLabel": oEditors.task(id,null,null,"label"); break;
            case "hideLabel":
            case "restoreLabel":
                oPlan.upsert("deliverables",{ ...oPlan.get(id), label: action === "hideLabel" ? "" : null });
                changed();
                break;
            case "hatch": oEditors.task(id,null,null,"hatch"); break;
            case "duplicate": duplicate(id); break;
            case "remove": oEditors.remove(id); break;
            case "colour":
                oPlan.upsert("deliverables",{ ...oPlan.get(id), colour: node.dataset.value });
                changed();
                break;
            case "addLine": oEditors.line(); break;
            case "lineMenu": lineMenu(id,0,0,node); break;
            case "editLine": oEditors.line(id); break;
            case "lineUp": moveLine(id,-1); break;
            case "lineDown": moveLine(id,1); break;
            case "startLink":
                if (oPlan.data().deliverables.length < 2)
                {
                    oEditors.link();
                    break;
                }
                oTimeline.connect(id);
                connect.querySelector("span").textContent = "From “" + target(id) + "” · Select the next bar";
                connect.hidden = false;
                break;
            case "cancelLink": cancelLink(); break;
            case "addLink": oEditors.link(null,id); break;
            case "edgeLabel": oEditors.link(id,null,null,true); break;
            case "related": oEditors.list(true,false,id); break;
            case "edge": oEditors.link(id); break;
            case "clearEdge":
                oPlan.upsert("dependencies",{ ...oPlan.get(id), label: "" });
                changed();
                break;
            case "list": oEditors.list(false); break;
            case "links": oEditors.list(true); break;
            case "issues": oEditors.list(true,true); break;
            case "addNote": oEditors.note(null,id || (noteMode && filter.value !== "@" ? filter.value : null)); break;
            case "readNotes": notes(id); break;
            case "noteMenu":
                menu(button("editNote","edit","Edit note",id) + button("remove","trash","Delete note",id,"danger"),0,0,null,node);
                break;
            case "editNote": oEditors.note(id); break;
            case "locate": locate(id); break;
        }
    }

    function keydown(event)
    {
        if (modal.open || event.defaultPrevented)
        {
            return;
        }
        if (event.key === "Escape")
        {
            if (oTimeline.dragging())
            {
                oTimeline.cancel();
            }
            dismiss();
            cancelLink();
            return;
        }
        if (event.target.closest("input,textarea,select") || oTimeline.dragging() || event.altKey)
        {
            return;
        }
        if (!popup.hidden && ["ArrowDown","ArrowUp"].includes(event.key))
        {
            var buttons = [...popup.querySelectorAll("button")];
            var index = buttons.indexOf(document.activeElement);
            var delta = event.key === "ArrowUp" ? -1 : 1;
            buttons[(index + delta + buttons.length) % buttons.length]?.focus();
            event.preventDefault();
            return;
        }
        var cmd = event.ctrlKey || event.metaKey;
        var key = event.key.toLowerCase();
        var action;
        if (cmd)
        {
            action = { s: "export", z: event.shiftKey ? "redo" : "undo", y: "redo" }[key];
        }
        else
        {
            action = { n: "create", "?": "help" }[key];
            if (!noteMode)
            {
                action = action || { f: "fit", t: "today", "=": "in", "+": "in", "-": "out", arrowleft: "prev", arrowright: "next" }[key];
            }
        }
        if (action)
        {
            event.preventDefault();
            dispatch(action);
        }
    }

    this.start = function()
    {
        oUI.installIcons();
        var reset = "example";
        var data;
        var invalid = false;
        try
        {
            var saved = localStorage.getItem(STORAGE);
            if (saved)
            {
                data = oPlan.validate(JSON.parse(saved));
                reset = "fit";
            }
        }
        catch (error)
        {
            storageBlocked = true;
            invalid = !!saved;
        }
        oPlan.start(data || oPlan.example());
        stance.innerHTML = option("","All positions",true) + oPlan.positions.map(name => option(name,name,false)).join("");
        filter.onchange = stance.onchange = search.oninput = renderNotes;
        file.onchange = importPlan;
        document.addEventListener("pointerdown",function(event)
        {
            if (!popup.hidden && !popup.contains(event.target))
            {
                dismiss();
            }
        },true);
        document.addEventListener("click",function(event)
        {
            var node = event.target.closest("[data-action]");
            if (node && !node.disabled && !oTimeline.dragging())
            {
                try
                {
                    dispatch(node.dataset.action,node.dataset.id,node);
                }
                catch (error)
                {
                    oEditors.problem("Unable to make this change",error.message);
                }
            }
        });
        document.addEventListener("keydown",keydown);
        byId("noteList").addEventListener("scroll",dismiss);
        window.addEventListener("resize",dismiss);
        window.addEventListener("blur",function()
        {
            if (oTimeline.dragging())
            {
                oTimeline.cancel();
            }
        });
        oTimeline.init(reset);
        update(reset);
        save();
        if (invalid)
        {
            oEditors.problem("Stored plan could not be opened","The saved copy has been left untouched. You are viewing the example. Export JSON to keep any changes in this session.");
        }
    };
}

var oDayline = new Dayline();
oDayline.start();
