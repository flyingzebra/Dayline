"use strict";

function Timeline(oPlan, oCalendar, oUI, actions)
{
    var oTimeline = this;
    var byId = oUI.byId;
    var esc = oUI.escape;
    var clamp = oUI.clamp;
    var chart = byId("chart");
    var axis = byId("axis");
    var scroll = byId("scroll");
    var board = byId("board");
    var rows = byId("rows");
    var plot = byId("plot");
    var grid = byId("grid");
    var zones = byId("zones");
    var zoneRow = byId("zoneRow");
    var zoneAxis = byId("zoneAxis");
    var callouts = byId("callouts");
    var bars = byId("bars");
    var marker = byId("marker");
    var wires = byId("wires");
    var hint = byId("hint");
    var period = byId("period");
    var summary = byId("summary");
    var scaleButtons = [...document.querySelectorAll(".scales button")];
    var origin = null;
    var scale = 12;
    var width = 0;
    var height = 0;
    var oldHeight = 0;
    var lanes = [];
    var zoneTracks = new Map();
    var boxes = new Map();
    var comments = new Map();
    var selected = null;
    var linkSource = null;
    var drag;
    var touch = new Map();
    var pinch;
    var pending = 0;
    var scrollFrame = 0;
    var lastTap;
    var TRACK = 56;
    var prefs = { weekends: true, dependencies: true, notes: true, today: true };
    var monthYear = { month: "short", year: "numeric" };

    this.view = function() { return { origin: origin, scale: scale, width: width }; };
    this.centre = function() { return origin + width / scale / 2; };
    this.options = function() { return prefs; };
    this.rowFraction = function()
    {
        var last = lanes.at(-1);
        return last && height ? Math.min(1,(last.top + last.h) / height) : 1;
    };
    this.source = function() { return linkSource; };
    this.dragging = function() { return !!drag || !!pinch; };
    this.pointAt = function(clientX, clientY)
    {
        var rect = plot.getBoundingClientRect();
        return oPlan.point(dayAt(clientX - rect.left),(clientY - rect.top) / height);
    };

    this.defaultPoint = function()
    {
        return oPlan.point(oTimeline.centre(),(scroll.scrollTop + scroll.clientHeight / 2) / height);
    };

    this.offsetPoint = function(point, dx, dy)
    {
        var xShift = x(oPlan.dayOf(point)) > width / 2 ? -dx : dx;
        var yShift = point.y * height - scroll.scrollTop > scroll.clientHeight / 2 ? -dy : dy;
        return oPlan.point(oPlan.dayOf(point) + xShift / scale,point.y + yShift / height);
    };

    function x(day) { return (day - origin) * scale; }
    function dayAt(px) { return origin + px / scale; }
    function measure()
    {
        width = plot.clientWidth;
        axis.style.marginRight = chart.clientWidth - scroll.clientWidth + "px";
        zoneAxis.style.marginRight = axis.style.marginRight;
    }

    function constrain()
    {
        scale = clamp(scale,width / (oCalendar.last - oCalendar.first + 1),120);
        origin = clamp(origin,oCalendar.first,oCalendar.last + 1 - width / scale);
    }

    function rescale(pixels, day, pivot)
    {
        scale = clamp(pixels,width / (oCalendar.last - oCalendar.first + 1),120);
        origin = day - pivot / scale;
        constrain();
        render();
    }

    this.pan = function(delta)
    {
        origin += delta / scale;
        constrain();
        render();
    };

    this.goto = function(day) { rescale(scale,day,width / 2); };
    this.zoom = function(factor, pivot = width / 2) { rescale(scale * factor,dayAt(pivot),pivot); };

    this.preset = function(key)
    {
        var days = { day: 18, week: 84, month: 365 }[key];
        var floor = { day: 35, week: 7.5, month: 1.7 }[key];
        rescale(Math.max(floor,width / days),oTimeline.centre(),width / 2);
    };

    this.fit = function()
    {
        var extent = oPlan.extent();
        if (!extent)
        {
            rescale(Math.max(8,width / 84),oCalendar.today() + .5,width / 2);
            return;
        }
        var mid = (extent.start + extent.end) / 2;
        var pixels = Math.min(width / 12,.94 * width / (extent.end - extent.start));
        var space = width / 2 - Math.min(width * .32,116);
        for (var item of oPlan.callouts())
        {
            var delta = Math.abs(oPlan.dayOf(item.position) - mid);
            if (delta > 0)
            {
                pixels = Math.min(pixels,space / delta);
            }
        }
        rescale(pixels,mid,width / 2);
    };

    function laneAt(clientY)
    {
        var y = clientY - plot.getBoundingClientRect().top;
        return lanes.find(row => y >= row.top && y < row.top + row.h);
    }

    function layoutZones()
    {
        var ends = [];
        zoneTracks.clear();
        for (var zone of [...oPlan.zones()].sort((a,b) => a.start.localeCompare(b.start)))
        {
            var track = ends.findIndex(end => end < zone.start);
            if (track < 0)
            {
                track = ends.length;
            }
            ends[track] = zone.end;
            zoneTracks.set(zone.id,track);
        }
        zoneRow.hidden = !ends.length;
        zoneAxis.style.height = 6 + ends.length * 28 + "px";
    }

    function layout()
    {
        var plan = oPlan.data();
        var top = 0;
        var oldScroll = scroll.scrollTop;
        lanes = oPlan.lanes();
        layoutZones();
        boxes.clear();
        comments.clear();
        for (var note of plan.notes)
        {
            comments.set(note.targetId,(comments.get(note.targetId) || 0) + 1);
        }
        var extra = lanes.reduce((sum,lane) => sum + (lane.count - 1) * TRACK,0);
        var available = scroll.clientHeight;
        var base = clamp((available - extra) / (lanes.length || 1),64,106);
        var html = "";
        for (var lane of lanes)
        {
            lane.h = base + (lane.count - 1) * TRACK;
            lane.top = top;
            lane.y = top + base / 2;
            top += lane.h;
            for (var box of lane.entries)
            {
                box.y = lane.y + box.track * TRACK;
                boxes.set(box.item.id,box);
            }
            var r = lane.row;
            var name = esc(r.name);
            html += '<div class="row" data-line="' + r.id + '" style="height:' + lane.h + 'px">' +
                '<div class="rowName"><button class="line" data-action="lineMenu" data-id="' + r.id +
                '" title="' + name + ' · Project line options" aria-haspopup="true">' +
                '<span class="lineIcon" style="color:' + oUI.mix(r.colour,-.09) + ';background:' + oUI.mix(r.colour,.88) + '">' +
                oUI.icon(r.icon,19) + '</span><span class="ellipsis">' + name + '</span></button>' +
                '<button class="square" data-action="lineMenu" data-id="' + r.id +
                '" aria-label="Options for ' + name + '" title="Project line options">' + oUI.icon("more") + '</button></div></div>';
        }
        var annotated = oPlan.zones().length || oPlan.callouts().length;
        if (!annotated && !lanes.length)
        {
            html = '<div class="empty startPlan">' + oUI.icon("timeline",36) + '<h2>Start your timeline</h2>' +
                '<p>Add a project line for a team, a phase or a workstream.</p>' +
                '<button class="primary" data-action="addLine">' + oUI.icon("plus") + 'Add project line</button></div>';
        }
        else if (!annotated && !boxes.size)
        {
            html += '<div class="empty firstBar"><p>Double-click a date on a project line or add a deliverable.</p>' +
                '<button class="outline" data-action="addTask">' + oUI.icon("plus") + 'Add deliverable</button></div>';
        }
        rows.innerHTML = html;
        board.style.height = Math.max(available,Math.ceil(top - .001)) + "px";
        height = board.clientHeight;
        oldHeight = available;
        scroll.scrollTop = oldScroll;
        measure();
    }

    this.refresh = function(reset)
    {
        if (chart.hidden)
        {
            return;
        }
        layout();
        if (reset === "example")
        {
            scale = Math.max(7.5,width / 84);
            origin = oCalendar.monday(oCalendar.today()) - 35;
            if (width / scale < 65)
            {
                origin = oCalendar.today() - width / scale / 2;
            }
        }
        else if (reset === "fit" || origin === null)
        {
            oTimeline.fit();
            return;
        }
        constrain();
        render();
    };

    this.reveal = function(id, force = false)
    {
        var box = boxes.get(id);
        var row = lanes.find(lane => lane.row.id === id);
        var item = oPlan.get(id);
        if (item?.text)
        {
            var day = oPlan.dayOf(item.position);
            var margin = Math.min(110,width / 3);
            if (force || x(day) < margin || x(day) > width - margin)
            {
                oTimeline.goto(day);
            }
            var centre = height * item.position.y;
            if (force || centre < scroll.scrollTop || centre > scroll.scrollTop + scroll.clientHeight)
            {
                scroll.scrollTop = centre - scroll.clientHeight / 2;
            }
            return;
        }
        if (!box && !row && !item?.texture)
        {
            return;
        }
        var y = box ? box.y : row?.y;
        if (item.texture)
        {
            var top = 4 + zoneTracks.get(id) * 28;
            if (top < zoneAxis.scrollTop || top + 24 > zoneAxis.scrollTop + zoneAxis.clientHeight)
            {
                zoneAxis.scrollTop = top - 4;
            }
        }
        else if (y < scroll.scrollTop + 22 || y > scroll.scrollTop + scroll.clientHeight - 22)
        {
            scroll.scrollTop = y - scroll.clientHeight / 2;
        }
        if (box || item.texture)
        {
            var a = oCalendar.day(item.start);
            var b = oCalendar.day(item.end) + 1;
            if (force || x(b) < 10 || x(a) > width - 10)
            {
                var pixels = Math.min(scale,width * .85 / (b - a));
                rescale(pixels,(a + b) / 2,width / 2);
            }
        }
    };

    this.select = function(id)
    {
        selected = id;
        for (var node of chart.querySelectorAll(".selected"))
        {
            node.classList.remove("selected");
        }
        if (id)
        {
            for (var target of chart.querySelectorAll('[data-id="' + id + '"]'))
            {
                target.classList.add("selected");
            }
        }
    };

    this.connect = function(id)
    {
        linkSource = id;
        plot.classList.toggle("linking",!!id);
        oTimeline.select(id);
    };

    function monthDay(index)
    {
        var d = new Date(0);
        d.setUTCFullYear(Math.floor(index / 12),index % 12,1);
        return d.getTime() / 86400000;
    }

    function drawGrid()
    {
        var right = dayAt(width);
        var date = oCalendar.date(origin);
        var ym = date.getUTCFullYear() * 12 + date.getUTCMonth();
        var mode = scale >= 28 ? "day" : scale >= 7 ? "week" : "month";
        var axisHTML = "";
        var gridHTML = "";
        function cell(a, b, text, major, weekend = false)
        {
            var left = x(a);
            var end = x(b);
            var visible = Math.min(width,end) - Math.max(0,left);
            if (visible <= 0)
            {
                return;
            }
            if (major)
            {
                left = Math.max(0,left);
                end = Math.min(end,width);
                if (visible < text.length * 7.1 + 8)
                {
                    text = visible < 40 ? "" : text.split(" ")[0].slice(0,3);
                }
            }
            else
            {
                gridHTML += '<b style="left:' + left + 'px"></b>';
                if (visible < (end - left) * .65)
                {
                    text = "";
                }
            }
            axisHTML += '<span class="tick' + (major ? " major" : "") + (weekend ? " weekend" : "") +
                '" style="left:' + left + 'px;width:' + (end - left) + 'px">' + text + '</span>';
        }
        if (mode !== "month")
        {
            for (var m = ym; monthDay(m) < right; m++)
            {
                cell(monthDay(m),monthDay(m + 1),oCalendar.format(monthDay(m),{ month: "long", year: "numeric" }),true);
            }
            var step = mode === "day" ? 1 : 7;
            for (var day = step === 1 ? Math.floor(origin) : oCalendar.monday(origin); day < right; day += step)
            {
                var weekend = prefs.weekends && step === 1 && day - oCalendar.monday(day) >= 5;
                var text = step === 7 ? oCalendar.short(day) : (scale >= 53 ?
                    oCalendar.format(day,{ weekday: "short" }) + " " : "") + oCalendar.date(day).getUTCDate();
                cell(day,day + step,text,false,weekend);
            }
            if (prefs.weekends)
            {
                for (var sat = oCalendar.monday(origin) + 5; sat < right; sat += 7)
                {
                    gridHTML += '<span class="weekend" style="left:' + x(sat) + 'px;width:' + (2 * scale) + 'px"></span>';
                }
            }
        }
        else
        {
            var months = scale >= 1.55 ? 1 : scale >= .55 ? 3 : 12;
            while (months * 30 * scale < 45)
            {
                months *= 5;
            }
            var group = months === 1 ? 12 : months === 3 ? 12 : months * 5;
            for (var index = ym - ym % group; monthDay(index) < right; index += group)
            {
                var year = index / 12;
                var name = group === 12 ? String(year) : Math.max(1,year) + " – " + Math.min(9999,year + group / 12 - 1);
                cell(monthDay(index),monthDay(index + group),name,true);
            }
            for (var i = ym - ym % months; monthDay(i) < right; i += months)
            {
                var label = months === 1 ? oCalendar.format(monthDay(i),{ month: "short" }) :
                    months === 3 ? "Q" + (1 + i % 12 / 3) : String(Math.max(1,i / 12));
                cell(monthDay(i),monthDay(i + months),label,false);
            }
        }
        var today = x(oCalendar.today() + .5);
        var line = prefs.today && today >= 0 && today <= width ? '<span class="todayLine" style="left:' + today + 'px"></span>' : "";
        marker.innerHTML = line;
        axis.innerHTML = axisHTML + line;
        grid.innerHTML = gridHTML;
        var from = oCalendar.format(origin,monthYear);
        var to = oCalendar.format(Math.ceil(right - .000001) - 1,monthYear);
        period.textContent = from === to ? from : from + " – " + to;
        for (var button of scaleButtons)
        {
            var active = button.dataset.id === mode;
            button.classList.toggle("active",active);
            button.setAttribute("aria-pressed",active);
        }
    }

    function position(box)
    {
        box.left = x(oCalendar.day(box.item.start));
        box.right = x(oCalendar.day(box.item.end) + 1);
    }

    function drawBar(box, moving)
    {
        var task = box.item;
        var left = box.left;
        var right = box.right;
        if (left > width + 10 || right < -10)
        {
            return "";
        }
        var size = Math.max(6,right - left);
        var tone = task.colour;
        var pale = tone.slice(1).match(/../g).reduce((sum,part) => sum + parseInt(part,16),0) > 632;
        var clipped = Math.max(0,-left);
        var visible = Math.min(width,right) - Math.max(0,left);
        var count = comments.get(task.id);
        var showCount = prefs.notes && count && visible >= 82;
        var label = oPlan.label(task);
        var title = esc(task.name + " · " + oCalendar.span(task.start,task.end) + (count ? " · Notes: " + count : ""));
        var style = "left:" + left + "px;top:" + box.y + "px;width:" + size + "px;--tone:" + tone +
            ";--fill:" + oUI.mix(tone,.74) + ";--edge:" + oUI.mix(tone,pale ? -.25 : .53) + ";--text:" + oUI.mix(tone,pale ? -.66 : -.48) +
            ";--stripe:" + oUI.mix(tone,pale ? -.15 : .51);
        var html = '<button class="bar' + (selected === task.id ? " selected" : "") +
            (size < 24 ? " tiny" : "") + (moving ? " drag" : "") + '" data-id="' + task.id +
            '" title="' + title + '" aria-label="' + title + '" aria-haspopup="true" style="' + style + '">' +
            '<span class="barFace">';
        var days = oCalendar.day(task.end) + 1 - oCalendar.day(task.start);
        for (var range of task.unconfirmed)
        {
            var begin = (oCalendar.day(range.start) - oCalendar.day(task.start)) / days * 100;
            var end = (oCalendar.day(task.end) - oCalendar.day(range.end)) / days * 100;
            html += '<span class="hatching" style="left:' + begin + '%;right:' + end + '%"></span>';
        }
        if (visible > 32)
        {
            html += '<span class="ellipsis" style="margin-left:' + clipped + 'px">' + esc(label) + '</span>';
        }
        if (showCount)
        {
            html += '<span class="noteMark" style="margin-right:' + (Math.max(0,right - width) + 8) + 'px" title="Open stakeholder notes">' + oUI.icon("chat",14) + count + '</span>';
        }
        return html + '</span><span class="handle start" data-handle="start" title="Drag start date"></span>' +
            '<span class="handle end" data-handle="end" title="Drag finish date"></span></button>';
    }

    function roundedPath(points)
    {
        var d = "M" + points[0].join(" ");
        for (var i = 1; i < points.length - 1; i++)
        {
            var [a,b] = points[i - 1];
            var [x,y] = points[i];
            var [u,v] = points[i + 1];
            var r = Math.min(6,(Math.abs(x-a) + Math.abs(y-b)) / 2,(Math.abs(u-x) + Math.abs(v-y)) / 2);
            d += " L" + (x + Math.sign(a-x) * r) + " " + (y + Math.sign(b-y) * r) +
                " Q" + x + " " + y + " " + (x + Math.sign(u-x) * r) + " " + (y + Math.sign(v-y) * r);
        }
        return d + " L" + points.at(-1).join(" ");
    }

    function route(link, from, to)
    {
        var exit = link.type[0] === "F" ? 1 : -1;
        var enter = link.type[1] === "S" ? 1 : -1;
        var a = (exit === 1 ? from.right : from.left) + exit;
        var b = (enter === 1 ? to.left : to.right) - 2 * enter;
        var y = from.y;
        var v = to.y;
        var mid = (a + b) / 2;
        var midY = (y + v) / 2;
        var path = [[a,y]];
        var clear = exit === enter && (b - a) * exit >= 7;
        if (clear && y === v && !link.label && !link.lag)
        {
            path.push([b,v]);
        }
        else if (clear && y !== v)
        {
            path.push([mid,y],[mid,v],[b,v]);
        }
        else
        {
            var l = a + exit * 12;
            var r = b - enter * 14;
            var detour = y === v ? (y > 32 ? y - 28 : y + 28) : y + Math.sign(v-y) * Math.min(31,Math.abs(y-v) / 2);
            mid = (l + r) / 2;
            midY = detour;
            path.push([l,y],[l,detour],[r,detour],[r,v],[b,v]);
        }
        return {
            d: roundedPath(path),
            arrow: "M" + b + " " + v + "l" + (-6 * enter) + " -4v8Z",
            x: mid, y: midY
        };
    }

    function previewItem(item)
    {
        return drag?.preview?.id === item.id ? drag.preview : item;
    }

    function drawZones()
    {
        var bands = "";
        var tags = "";
        for (var entry of oPlan.zones())
        {
            var zone = previewItem(entry);
            var a = x(oCalendar.day(zone.start));
            var b = x(oCalendar.day(zone.end) + 1);
            if (a >= width || b <= 0)
            {
                continue;
            }
            var left = Math.max(a,0);
            var size = Math.max(1,Math.min(width,b) - left);
            var style = "left:" + left + "px;width:" + size + "px;--tone:" + zone.colour +
                ";--text:" + oUI.mix(zone.colour,-.58) + ";--fill:" + oUI.mix(zone.colour,.82);
            var state = (zone.texture === "hatch" ? " hatched" : "") +
                (zone.id === selected || zone !== entry ? " selected" : "");
            var title = esc(zone.name + " · " + oCalendar.span(zone.start,zone.end));
            bands += '<div class="zoneBand' + state + '" data-id="' + zone.id + '" style="' + style + '"></div>';
            tags += '<button class="zone' + state + (size < 30 ? " tiny" : "") + '" data-id="' + zone.id +
                '" aria-haspopup="true" aria-label="' + title + '" title="' + title + '" style="' + style +
                ';top:' + (4 + 28 * zoneTracks.get(zone.id)) + 'px"><span class="ellipsis">' + esc(zone.name) + '</span>' +
                (a >= 0 ? '<span class="handle start" data-handle="start" title="Drag start date"></span>' : "") +
                (b <= width ? '<span class="handle end" data-handle="end" title="Drag end date"></span>' : "") + '</button>';
        }
        var oldTop = zoneAxis.scrollTop;
        zoneAxis.innerHTML = tags;
        zoneAxis.scrollTop = oldTop;
        zones.innerHTML = bands;
    }

    function drawCallouts()
    {
        var leaders = "";
        var labels = "";
        var pins = "";
        for (var entry of oPlan.callouts())
        {
            var item = previewItem(entry);
            var left = x(oPlan.dayOf(item.position));
            var y = item.position.y * height;
            var title = esc(item.text);
            var state = selected === item.id || item !== entry ? " selected" : "";
            var style = "--tone:" + item.colour + ";--edge:" + oUI.mix(item.colour,-.2) + ";--fill:" + oUI.mix(item.colour,.91);
            if (item.pointer)
            {
                var tx = x(oPlan.dayOf(item.pointer));
                var ty = item.pointer.y * height;
                leaders += '<line x1="' + left + '" y1="' + y + '" x2="' + tx + '" y2="' + ty +
                    '" stroke="' + oUI.mix(item.colour,-.15) + '" stroke-width="1.7"/>';
                pins += '<span class="pin' + state + '" data-id="' + item.id + '" title="Drag callout pointer" style="' +
                    style + ';left:' + tx + 'px;top:' + ty + 'px"></span>';
            }
            if (left >= 0 && left <= width)
            {
                labels += '<button class="callout' + state + '" data-id="' + item.id + '" aria-haspopup="true" title="' +
                    title + '" style="' + style + ';left:' + left + 'px;top:' + y +
                    'px;--before:' + (-left) + 'px;--after:' + (width - left) +
                    'px;--above:' + (-y) + 'px;--below:' + (height - y) + 'px"><span>' + title + '</span></button>';
            }
        }
        callouts.innerHTML = '<svg width="' + width + '" height="' + height + '">' + leaders + '</svg>' + labels + pins;
    }

    function drawItems()
    {
        var html = "";
        var paths = "";
        var labels = "";
        var draft;
        var conflicts = 0;
        drawZones();
        drawCallouts();
        if (drag?.preview?.lineId)
        {
            draft = { item: drag.preview, y: drag.y };
            position(draft);
        }
        function endpoint(id) { return draft && draft.item.id === id ? draft : boxes.get(id); }
        for (var box of boxes.values())
        {
            position(box);
            if (!draft || box.item.id !== draft.item.id)
            {
                html += drawBar(box,false);
            }
        }
        if (draft)
        {
            html += drawBar(draft,true);
        }
        for (var link of oPlan.data().dependencies)
        {
            var from = endpoint(link.from);
            var to = endpoint(link.to);
            var issue = oPlan.violation(link,from.item,to.item);
            if (issue)
            {
                conflicts++;
            }
            if (!prefs.dependencies || Math.max(from.right,to.right) < -100 || Math.min(from.left,to.left) > width + 100)
            {
                continue;
            }
            var curve = route(link,from,to);
            var title = esc(from.item.name + " → " + to.item.name + " · " + oPlan.types[link.type] +
                (link.label ? " · " + link.label : "") + (issue ? " · " + issue + " days early" : ""));
            var state = (issue ? " issue" : "") + (selected === link.id ? " selected" : "");
            paths += '<g class="wire' + state + '" data-id="' + link.id + '" role="button" tabindex="0" aria-label="' + title + '">' +
                '<title>' + title + '</title><path class="path" fill="none" stroke="currentColor" stroke-width="1.55" d="' + curve.d +
                '"/><path fill="currentColor" d="' + curve.arrow + '"/><path class="hit" fill="none" d="' + curve.d + '"/></g>';
            var label = link.label + (link.lag ? (link.lag > 0 ? " +" : " ") + link.lag + "d" : "");
            if (label || issue)
            {
                labels += '<button class="edgeLabel' + state + '" data-id="' + link.id + '" style="left:' + curve.x +
                    'px;top:' + curve.y + 'px" title="' + title + '">' + (issue ? oUI.icon("warn",13) : "") +
                    '<span class="ellipsis">' + esc(label || issue + "d early") + '</span></button>';
            }
        }
        wires.innerHTML = '<svg width="' + width + '" height="' + height + '">' + paths + '</svg>' + labels;
        bars.innerHTML = html;
        summary.innerHTML = (conflicts ? '<span class="danger">' + conflicts + ' timing conflict' + (conflicts > 1 ? "s" : "") + '</span> · ' : "") +
            boxes.size + ' deliverable' + (boxes.size === 1 ? "" : "s") + ' · ' + oPlan.data().dependencies.length +
            (oPlan.data().dependencies.length === 1 ? " dependency" : " dependencies");
        summary.dataset.action = conflicts ? "issues" : "list";
        summary.title = conflicts ? "Review dependency timing" : "Browse all deliverables";
    }

    function render()
    {
        if (!chart.hidden && width)
        {
            drawGrid();
            drawItems();
        }
    }

    this.toggle = function(option)
    {
        prefs[option] = !prefs[option];
        render();
    };

    function stopMotion()
    {
        cancelAnimationFrame(scrollFrame);
        cancelAnimationFrame(pending);
        pending = scrollFrame = 0;
        drag = null;
        pinch = null;
        hint.hidden = true;
        plot.classList.remove("panning");
        axis.classList.remove("panning");
        zoneAxis.classList.remove("panning");
        for (var row of rows.querySelectorAll(".hoverLine"))
        {
            row.classList.remove("hoverLine");
        }
    }

    this.cancel = function()
    {
        if (drag?.kind === "pan" || drag?.item)
        {
            origin = drag.origin;
            scroll.scrollTop = drag.top;
        }
        stopMotion();
        touch.clear();
        render();
    };

    function preview()
    {
        var item = drag.item;
        if (item.text)
        {
            var field = drag.kind === "pin" ? "pointer" : "position";
            var point = item[field];
            var day = oPlan.dayOf(point) + (drag.cx - drag.x) / scale + origin - drag.origin;
            day = clamp(day,dayAt(1),dayAt(width - 1));
            var y = point.y + (drag.cy - drag.y + scroll.scrollTop - drag.top) / height;
            drag.preview = { ...item, [field]: oPlan.point(day,y) };
            drawCallouts();
            return;
        }
        var line = drag.kind === "move" ? laneAt(drag.cy) : null;
        var a = oCalendar.day(item.start);
        var b = oCalendar.day(item.end);
        var change = Math.round((drag.cx - drag.x) / scale + origin - drag.origin);
        if (drag.kind === "move")
        {
            change = clamp(change,oCalendar.first - a,oCalendar.last - b);
            a += change;
            b += change;
        }
        else if (drag.kind === "start")
        {
            a = clamp(a + change,oCalendar.first,b);
        }
        else
        {
            b = clamp(b + change,a,oCalendar.last);
        }
        if (item.texture)
        {
            drag.preview = { ...item, start: oCalendar.iso(a), end: oCalendar.iso(b) };
            dragHint(item.name,a,b);
            drawZones();
            return;
        }
        var task = oPlan.retime(item,a,b,drag.kind === "move");
        if (line)
        {
            task.lineId = line.row.id;
        }
        drag.y = task.lineId === item.lineId ? boxes.get(task.id).y : line.y;
        drag.preview = task;
        for (var row of rows.children)
        {
            row.classList.toggle("hoverLine",task.lineId !== item.lineId && row.dataset.line === task.lineId);
        }
        dragHint(oPlan.get(task.lineId).name,a,b);
        drawItems();
    }

    function dragHint(name, a, b)
    {
        hint.textContent = name + "  ·  " + oCalendar.span(drag.preview.start,drag.preview.end) + "  ·  " +
            (b - a + 1) + (b === a ? " day" : " days");
        hint.hidden = false;
        hint.style.left = clamp(drag.cx - hint.offsetWidth / 2,6,innerWidth - hint.offsetWidth - 6) + "px";
        hint.style.top = Math.max(5,drag.cy - hint.offsetHeight - 33) + "px";
    }

    function edgeScroll()
    {
        scrollFrame = 0;
        if (!drag || !drag.moved || !drag.item)
        {
            return;
        }
        var bounds = scroll.getBoundingClientRect();
        var left = plot.getBoundingClientRect().left;
        var dx = drag.cx - left < 24 ? Math.max(-12,(drag.cx - left - 24) / 3) :
            bounds.right - drag.cx < 24 ? Math.min(12,(drag.cx - bounds.right + 24) / 3) : 0;
        var dy = drag.cy - bounds.top < 19 ? -6 : bounds.bottom - drag.cy < 19 ? 6 : 0;
        var vertical = !drag.item.texture && (drag.kind === "move" || drag.kind === "pin");
        if (dx || (dy && vertical))
        {
            origin += dx / scale;
            constrain();
            if (vertical)
            {
                scroll.scrollTop += dy;
            }
            drawGrid();
            preview();
            if (!drag.item.lineId)
            {
                drawItems();
            }
            scrollFrame = requestAnimationFrame(edgeScroll);
        }
    }

    function gesture()
    {
        var [a,b] = touch.values();
        return {
            distance: Math.max(10,Math.hypot(a.x - b.x,a.y - b.y)),
            centre: (a.x + b.x) / 2 - plot.getBoundingClientRect().left
        };
    }

    function pointerDown(event)
    {
        if (event.button !== 0 && event.button !== 1)
        {
            return;
        }
        actions.dismiss();
        var surface = event.currentTarget;
        var node = event.target.closest(".bar,.wire,.edgeLabel,.zone,.callout,.pin");
        if (event.pointerType === "touch")
        {
            touch.set(event.pointerId,{ x: event.clientX, y: event.clientY });
        }
        surface.setPointerCapture(event.pointerId);
        if (touch.size >= 2)
        {
            stopMotion();
            var g = gesture();
            pinch = { distance: g.distance, day: dayAt(g.centre), scale: scale };
            drawItems();
            return;
        }
        if (drag)
        {
            return;
        }
        var movable = node && node.matches(".bar,.zone,.callout,.pin");
        var kind = "pan";
        if (event.button === 0 && node)
        {
            kind = movable && !linkSource ? event.target.dataset.handle || (node.matches(".pin") ? "pin" : "move") : "select";
        }
        drag = {
            pointer: event.pointerId, surface: surface, kind: kind,
            id: node && node.dataset.id, item: movable && kind !== "pan" && kind !== "select" ? oPlan.get(node.dataset.id) : null,
            note: !!event.target.closest(".noteMark"), x: event.clientX, y: event.clientY,
            cx: event.clientX, cy: event.clientY, origin: origin, top: scroll.scrollTop, moved: false
        };
    }

    function moveFrame()
    {
        pending = 0;
        if (pinch && touch.size >= 2)
        {
            var g = gesture();
            rescale(pinch.scale * g.distance / pinch.distance,pinch.day,g.centre);
        }
        else if (drag && drag.moved)
        {
            if (drag.item)
            {
                preview();
                if (!scrollFrame)
                {
                    edgeScroll();
                }
            }
            else if (drag.kind === "pan")
            {
                drag.surface.classList.add("panning");
                origin = drag.origin - (drag.cx - drag.x) / scale;
                scroll.scrollTop = drag.top - (drag.cy - drag.y);
                constrain();
                render();
            }
        }
    }

    function pointerMove(event)
    {
        if (touch.has(event.pointerId))
        {
            touch.set(event.pointerId,{ x: event.clientX, y: event.clientY });
        }
        if (drag && event.pointerId === drag.pointer)
        {
            drag.cx = event.clientX;
            drag.cy = event.clientY;
            if (Math.hypot(drag.cx - drag.x,drag.cy - drag.y) >= 4)
            {
                drag.moved = true;
                lastTap = null;
            }
        }
        if (!pending && (pinch || (drag && drag.moved)))
        {
            pending = requestAnimationFrame(moveFrame);
        }
    }

    function pointerUp(event)
    {
        touch.delete(event.pointerId);
        if (pinch)
        {
            if (touch.size < 2)
            {
                stopMotion();
            }
            return;
        }
        if (!drag || drag.pointer !== event.pointerId)
        {
            return;
        }
        if (pending)
        {
            cancelAnimationFrame(pending);
            moveFrame();
        }
        var d = drag;
        stopMotion();
        if (d.moved)
        {
            var t = d.preview;
            if (t && (t.text || t.start !== d.item.start || t.end !== d.item.end || t.lineId !== d.item.lineId))
            {
                actions.saveDrag(t);
            }
            else if (t)
            {
                drawItems();
            }
            return;
        }
        if (event.button !== 0)
        {
            return;
        }
        if (d.id)
        {
            if (d.note && !linkSource)
            {
                actions.notes(d.id);
            }
            else
            {
                actions.item(d.id,d.x,d.y);
            }
        }
        else if (d.surface === plot && !linkSource)
        {
            var line = laneAt(d.y);
            if (line && lastTap && performance.now() - lastTap.time < 400 &&
                Math.hypot(lastTap.x - d.x,lastTap.y - d.y) < 12)
            {
                lastTap = null;
                actions.add(line.row.id,Math.floor(dayAt(d.x - plot.getBoundingClientRect().left)));
            }
            else
            {
                lastTap = { time: performance.now(), x: d.x, y: d.y };
            }
        }
    }

    function context(event)
    {
        event.preventDefault();
        var node = event.target.closest(".bar,.wire,.edgeLabel,.zone,.callout,.pin");
        var row = laneAt(event.clientY);
        if (node)
        {
            actions.item(node.dataset.id,event.clientX,event.clientY);
        }
        else
        {
            var day = Math.floor(dayAt(event.clientX - plot.getBoundingClientRect().left));
            actions.empty(row?.row.id,day,event.clientX,event.clientY);
        }
    }

    function wheel(event)
    {
        if (oTimeline.dragging())
        {
            event.preventDefault();
            return;
        }
        var unit = event.deltaMode ? 22 : 1;
        if (event.currentTarget === zoneAxis && zoneAxis.scrollHeight > zoneAxis.clientHeight &&
            !event.ctrlKey && !event.metaKey && !event.shiftKey && Math.abs(event.deltaY) > Math.abs(event.deltaX))
        {
            actions.dismiss();
            return;
        }
        if (event.ctrlKey || event.metaKey)
        {
            event.preventDefault();
            actions.dismiss();
            oTimeline.zoom(Math.exp(clamp(-event.deltaY * unit * .005,-.55,.55)),event.clientX - plot.getBoundingClientRect().left);
        }
        else if (event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY) ||
            scroll.scrollHeight <= scroll.clientHeight || event.currentTarget === axis)
        {
            event.preventDefault();
            actions.dismiss();
            oTimeline.pan((event.deltaX || event.deltaY) * unit);
        }
    }

    this.init = function(reset)
    {
        if (innerWidth < 680)
        {
            chart.classList.add("compact");
        }
        for (var surface of [plot,axis,zoneAxis])
        {
            surface.addEventListener("pointerdown",pointerDown);
            surface.addEventListener("pointermove",pointerMove);
            surface.addEventListener("pointerup",pointerUp);
            surface.addEventListener("pointercancel",function() { oTimeline.cancel(); });
            surface.addEventListener("wheel",wheel,{ passive: false });
        }
        plot.addEventListener("contextmenu",context);
        zoneAxis.addEventListener("contextmenu",context);
        rows.addEventListener("contextmenu",function(event)
        {
            var row = event.target.closest(".row");
            if (row)
            {
                event.preventDefault();
                actions.line(row.dataset.line,event.clientX,event.clientY);
            }
        });
        function activateItem(event)
        {
            if ((event.key === "Enter" || event.key === " ") && event.target.dataset.id)
            {
                event.preventDefault();
                var rect = event.target.getBoundingClientRect();
                actions.item(event.target.dataset.id,rect.left + rect.width / 2,rect.bottom);
            }
        }
        plot.addEventListener("keydown",activateItem);
        zoneAxis.addEventListener("keydown",activateItem);
        scroll.addEventListener("scroll",function()
        {
            if (!drag)
            {
                actions.dismiss();
            }
        });
        oTimeline.refresh(reset);
        var observer = new ResizeObserver(function()
        {
            if (chart.hidden || !plot.clientWidth || (plot.clientWidth === width && oldHeight === scroll.clientHeight))
            {
                return;
            }
            var centre = oTimeline.centre();
            var previous = width;
            actions.dismiss();
            layout();
            rescale(previous ? scale * width / previous : scale,centre,width / 2);
        });
        observer.observe(scroll);
        observer.observe(plot);
    };
}
