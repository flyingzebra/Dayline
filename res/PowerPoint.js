"use strict";

function PowerPoint(oPlan, oCalendar)
{
    var LEFT = 151;
    var RIGHT = 934;
    var BOTTOM = 499;
    var TRACKS = 9;
    var INK = "192338";
    var MUTED = "51627B";

    function clamp(value, min, max) { return Math.min(max,Math.max(min,value)); }

    function tint(hex, white)
    {
        return hex.slice(1).match(/../g).map(function(pair)
        {
            var n = parseInt(pair,16) * (1 - Math.abs(white)) + Math.max(0,white) * 255;
            return Math.round(n).toString(16).padStart(2,"0").toUpperCase();
        }).join("");
    }

    function calendar()
    {
        var extent = oPlan.extent();
        var today = oCalendar.today();
        var a = extent?.start ?? today - 14;
        var b = extent?.end ?? today + 15;
        var padding = Math.max(1,Math.ceil(.018 * (b - a)));
        var first = Math.max(oCalendar.first,a - padding);
        var last = Math.min(oCalendar.last + 1,b + padding);
        var length = last - first;
        var ticks = [];
        function x(day) { return LEFT + (day - first) * (RIGHT - LEFT) / length; }
        if (length <= 112)
        {
            var step = length <= 16 ? 1 : 7;
            for (var day = step === 1 ? first : oCalendar.monday(first); day < last; day += step)
            {
                if (day >= first)
                {
                    ticks.push({ x: x(day), text: oCalendar.short(day) });
                }
            }
        }
        else
        {
            var months = length < 450 ? 1 : length < 1250 ? 3 : 12;
            while (months * 30 * 14 < length)
            {
                months *= 2;
            }
            var date = oCalendar.date(first);
            var index = date.getUTCFullYear() * 12 + date.getUTCMonth();
            for (var m = index - index % months; ; m += months)
            {
                var d = new Date(0);
                d.setUTCFullYear(Math.floor(m / 12),m % 12,1);
                var value = d.getTime() / 86400000;
                if (value >= last)
                {
                    break;
                }
                if (value >= first)
                {
                    var year = String(d.getUTCFullYear());
                    var text = months === 1 ? oCalendar.format(value,{ month: "short", year: "2-digit" }) :
                        months === 3 ? "Q" + (1 + m % 12 / 3) + " " + year : year;
                    ticks.push({ x: x(value), text: text });
                }
            }
        }
        return {
            x: x, ticks: ticks, from: date => x(oCalendar.day(date)), to: date => x(oCalendar.day(date) + 1),
            dates: oCalendar.span(oCalendar.iso(a),oCalendar.iso(b - 1))
        };
    }

    function schedule()
    {
        var tracks = [];
        for (var lane of oPlan.lanes())
        {
            var start = tracks.length;
            for (var i = 0; i < lane.count; i++)
            {
                tracks.push({ row: lane.row, bars: [] });
            }
            for (var entry of lane.entries)
            {
                tracks[start + entry.track].bars.push(entry.item);
            }
        }
        return tracks;
    }

    function header(oSlideShapes, time, top, page, pages)
    {
        var title = oPlan.data().title;
        var size = oSlideShapes.fit(title,660,23,true);
        oSlideShapes.box("Title",26,11,665,42,{
            text: title, align: "l", bold: true, size: size, wrap: size < 12
        });
        oSlideShapes.box("Date range",700,14,234,37,{ text: time.dates, align: "r", size: 12, ink: MUTED });
        oSlideShapes.box("Calendar heading",26,60,908,28,{ fill: "F1F4FA" });
        oSlideShapes.box("Project lines",34,60,112,28,{ text: "Project lines", align: "l", size: 10, bold: true });
        oSlideShapes.line("Project column",LEFT,60,LEFT,BOTTOM);
        var previous = 0;
        for (var tick of time.ticks)
        {
            var width = oSlideShapes.measure(tick.text,9,false) + 7;
            var left = clamp(tick.x - width / 2,LEFT + 2,RIGHT - width);
            oSlideShapes.line("Date grid",tick.x,87,tick.x,BOTTOM,{ ink: "E5EAF3" });
            if (left > previous + 1)
            {
                oSlideShapes.box("Date",left,60,width,28,{ text: tick.text, size: 9, ink: MUTED });
                previous = left + width;
            }
        }
        oSlideShapes.line("Header edge",26,top,RIGHT,top);
        if (oPlan.data().deliverables.length)
        {
            oSlideShapes.box("Confirmed key",27,513,19,10,{ fill: "CDDCFF", edge: "91ACEE" });
            oSlideShapes.box("Confirmed",52,506,75,24,{ text: "Confirmed", align: "l", size: 10, ink: MUTED });
            oSlideShapes.box("Unconfirmed key",136,513,19,10,{ fill: "EBF0FF", stripe: "91ACEE", edge: "91ACEE" });
            oSlideShapes.box("Unconfirmed",161,506,95,24,{ text: "Unconfirmed", align: "l", size: 10, ink: MUTED });
        }
        if (pages > 1)
        {
            oSlideShapes.box("Project line page",810,506,124,24,{ text: (page + 1) + " / " + pages, align: "r", size: 10, ink: MUTED });
        }
    }

    function zoneLabels(oSlideShapes, time)
    {
        var rows = [];
        var labels = [];
        for (var zone of [...oPlan.zones()].sort((a,b) => a.start.localeCompare(b.start)))
        {
            var x = time.from(zone.start);
            var w = time.to(zone.end) - x;
            var width = Math.min(256,Math.max(38,oSlideShapes.measure(zone.name,9,true) + 14));
            var left = clamp(x + w / 2 - width / 2,LEFT,RIGHT - width);
            var track = rows.findIndex(end => end + 4 < left);
            if (track < 0)
            {
                track = rows.length;
            }
            rows[track] = left + width;
            labels.push({ zone, x, w, left, width, track });
        }
        return { labels, count: rows.length };
    }

    function zones(oSlideShapes, layout, top, details)
    {
        if (layout.count)
        {
            oSlideShapes.box("Zones",34,88,100,top - 88,{ text: "Zones", align: "l", size: 10, bold: true });
        }
        for (var entry of layout.labels)
        {
            var { zone, x, w, left, width, track } = entry;
            var hatch = zone.texture === "hatch";
            oSlideShapes.box("Zone - " + zone.name,x,top,w,BOTTOM - top,{
                fill: hatch ? tint(zone.colour,.82) : zone.colour, stripe: hatch ? zone.colour : null,
                alpha: .5, description: oCalendar.span(zone.start,zone.end)
            });
            if (track >= 3 || oSlideShapes.measure(zone.name,8,true) > width - 6)
            {
                details.push(["Zone",zone.name,oCalendar.span(zone.start,zone.end)]);
                continue;
            }
            oSlideShapes.box("Zone label",left,91 + track * 21,width,17,{
                text: zone.name, bold: true, size: 9, fill: tint(zone.colour,.8), ink: tint(zone.colour,-.63)
            });
        }
    }

    function rows(oSlideShapes, lines, top, step, time)
    {
        var boxes = new Map();
        for (var i = 0; i < lines.length; i++)
        {
            var lane = lines[i];
            var row = lane.row;
            var y = top + i * step;
            if (i === 0 || lines[i-1].row !== row)
            {
                var n = 1;
                while (lines[i+n]?.row === row)
                {
                    n++;
                }
                oSlideShapes.box("Line colour",27,y + step * n / 2 - 9,4,18,{ fill: row.colour });
                var size = oSlideShapes.fit(row.name,105,11,true);
                oSlideShapes.box("Line - " + row.name,39,y + 1,107,step * n - 2,{
                    text: row.name, align: "l", bold: true, size: size, wrap: size < 10
                });
                oSlideShapes.line("Row edge",26,y + n * step,RIGHT,y + n * step);
            }
            for (var item of lane.bars)
            {
                var x = time.from(item.start);
                var end = time.to(item.end);
                boxes.set(item.id,{ item, x, end, y: y + step / 2, id: oSlideShapes.id() });
            }
        }
        return boxes;
    }

    function bar(oSlideShapes, time, box, height, details)
    {
        var { item, id, x, end } = box;
        var y = box.y - height / 2;
        var w = end - x;
        var tone = item.colour;
        var label = oPlan.label(item);
        var size = oSlideShapes.fit(label,w - 8,10.5,true);
        var name = "Deliverable - " + item.name;
        var description = item.name + ", " + oCalendar.span(item.start,item.end);
        if (label && oSlideShapes.measure(label,size,true) > w - 5)
        {
            details.push([oPlan.get(item.lineId).name,label,oCalendar.span(item.start,item.end)]);
            label = "";
        }
        var style = {
            id, text: label, description, fill: tint(tone,.73), edge: tint(tone,.42),
            size, bold: true, ink: tint(tone,-.55)
        };
        var intervals = item.unconfirmed;
        if (intervals.length === 1 && intervals[0].start === item.start && intervals[0].end === item.end)
        {
            style.stripe = tint(tone,.46);
        }
        if (!intervals.length || style.stripe)
        {
            oSlideShapes.box(name,x,y,w,height,style);
            return;
        }
        // Keep a partial hatch and its editable text together when the bar is moved.
        oSlideShapes.group(id,name,x,y,w,height,function()
        {
            oSlideShapes.box("Base",x,y,w,height,{ fill: style.fill });
            for (var interval of intervals)
            {
                var start = time.from(interval.start);
                oSlideShapes.box("Unconfirmed dates",start,y,time.to(interval.end) - start,height,{
                    fill: style.fill, stripe: tint(tone,.46)
                });
            }
            oSlideShapes.box("Bar label",x,y,w,height,{ ...style, id: null, fill: null });
        });
    }

    function dependencies(oSlideShapes, boxes, links, step, details)
    {
        for (var link of links)
        {
            var a = boxes.get(link.from);
            var b = boxes.get(link.to);
            var label = link.label + (link.lag ? (link.lag > 0 ? " +" : " ") + link.lag + "d" : "");
            var issue = oPlan.violation(link);
            var ink = issue ? "BA4C25" : "788BA7";
            if (issue && !label)
            {
                label = issue + "d early";
            }
            if (!b)
            {
                details.push([oPlan.types[link.type],a.item.name + " → " + oPlan.get(link.to).name,label]);
                continue;
            }
            var startSide = link.type[0] === "F" ? 3 : 1;
            var endSide = link.type[1] === "S" ? 1 : 3;
            var x1 = startSide === 3 ? a.end : a.x;
            var x2 = endSide === 1 ? b.x : b.end;
            var mid = (x1 + x2) / 2;
            var middle = (a.y + b.y) / 2;
            var name = "Dependency - " + a.item.name + " to " + b.item.name;
            var opts = { ink, weight: 1.15, arrow: "triangle", description: oPlan.types[link.type] };
            var forward = startSide !== endSide && (startSide === 3 ? x2 > x1 : x2 < x1);
            if (a.y === b.y && !forward)
            {
                var out = x1 + (startSide === 3 ? 8 : -8);
                var into = x2 + (endSide === 3 ? 8 : -8);
                middle -= step * .36;
                oSlideShapes.line(name,x1,a.y,out,middle,{ ink, weight: 1.15, bend: out });
                oSlideShapes.line(name,out,middle,into,middle,{ ink, weight: 1.15 });
                oSlideShapes.line(name,into,middle,x2,b.y,{ ...opts, bend: into });
            }
            else
            {
                if (startSide === endSide)
                {
                    mid = startSide === 1 ? Math.min(x1,x2) - 9 : Math.max(x1,x2) + 9;
                }
                oSlideShapes.line(name,x1,a.y,x2,b.y,{
                    ...opts, bend: mid, startId: a.id, endId: b.id, startSide, endSide
                });
                if (a.y === b.y)
                {
                    middle -= step * .36;
                }
            }
            if (label)
            {
                var w = clamp(oSlideShapes.measure(label,8.5,false) + 12,24,200);
                var h = Math.min(15,step * .38);
                if (oSlideShapes.measure(label,6,false) > w - 4)
                {
                    details.push(["Dependency",label,a.item.name + " → " + b.item.name]);
                    continue;
                }
                oSlideShapes.box("Dependency label",clamp(mid - w / 2,LEFT,RIGHT - w),middle - h / 2,w,h,{
                    text: label.trim(), fill: "FFFFFF", ink: issue ? ink : MUTED,
                    size: oSlideShapes.fit(label,w - 4,8.5,false)
                });
            }
        }
    }

    function callouts(oSlideShapes, time, top, start, end, details)
    {
        function y(point) { return top + (point.y - start) / (end - start) * (BOTTOM - top); }
        function x(point) { return time.x(oPlan.dayOf(point)); }
        for (var item of oPlan.callouts())
        {
            if (item.position.y < start || (end < 1 && item.position.y >= end))
            {
                continue;
            }
            var lines = item.text.split(/\r\n?|\n/);
            var lengths = lines.map(line => oSlideShapes.measure(line,10,true));
            var w = clamp(Math.max(...lengths) + 24,62,222);
            var rows = lengths.reduce((n,len) => n + Math.max(1,Math.ceil(len / (w - 20))),0);
            var h = Math.min(142,rows * 14 + 12);
            var left = clamp(x(item.position) - w / 2,LEFT,RIGHT - w);
            var above = clamp(y(item.position) - h / 2,top,BOTTOM - h);
            var ink = tint(item.colour,-.22);
            if (item.pointer)
            {
                oSlideShapes.line("Callout pointer",left + w / 2,above + h / 2,x(item.pointer),clamp(y(item.pointer),top,BOTTOM),{
                    ink, weight: 1.4, arrow: "oval"
                });
            }
            if (rows > 9)
            {
                details.push(["Callout",item.text,item.position.date]);
            }
            oSlideShapes.box("Callout",left,above,w,h,{
                text: rows > 9 ? lines[0].slice(0,100) + "…" : item.text, fill: tint(item.colour,.91),
                ink: INK, wrap: true, pad: 6, size: 10, bold: true, edge: ink
            });
        }
    }

    function detailSlides(oSlidePackage, details)
    {
        for (var i = 0; i < details.length; i += 6)
        {
            var oSlideShapes = new SlideShapes();
            oSlideShapes.box("Title",26,12,908,43,{ text: "Timeline details", size: 23, bold: true, align: "l" });
            for (var [j,[name,text,extra]] of details.slice(i,i + 6).entries())
            {
                var y = 62 + j * 75;
                oSlideShapes.line("Detail row",26,y,934,y);
                oSlideShapes.box("Item",26,y + 1,133,72,{ text: name, bold: true, size: 10, wrap: true, align: "l" });
                oSlideShapes.box("Detail",175,y + 1,500,72,{
                    text: text.replace(/\s+/g," "), size: text.length > 200 ? 9 : 11, wrap: true, align: "l"
                });
                oSlideShapes.box("Dates or relationship",690,y + 1,244,72,{
                    text: extra, size: extra.length > 85 ? 8 : 10, wrap: true, align: "l", ink: MUTED
                });
            }
            oSlidePackage.slide(oSlideShapes.xml());
        }
    }

    this.exportPlan = function(rowFraction = 1)
    {
        var oSlidePackage = new SlidePackage();
        var time = calendar();
        var tracks = schedule();
        var pages = Math.max(1,Math.ceil(tracks.length / TRACKS));
        var details = [];
        var outgoing = new Map(tracks.flatMap(track => track.bars.map(task => [task.id,[]])));
        for (var link of oPlan.data().dependencies)
        {
            outgoing.get(link.from).push(link);
        }
        for (var page = 0; page < pages; page++)
        {
            var oSlideShapes = new SlideShapes();
            var index = page * TRACKS;
            var lines = tracks.slice(index,index + TRACKS);
            var layout = zoneLabels(oSlideShapes,time);
            var top = 88 + Math.min(3,layout.count) * 21 + (layout.count ? 2 : 0);
            // On a short schedule there may be free space below the rows for callouts.
            var occupied = pages === 1 && oPlan.callouts().length ? rowFraction : 1;
            var fullStep = (BOTTOM - top) / Math.max(1,lines.length);
            var step = Math.min(fullStep,Math.max(40,fullStep * occupied));
            header(oSlideShapes,time,top,page,pages);
            zones(oSlideShapes,layout,top,page === 0 ? details : []);
            var boxes = rows(oSlideShapes,lines,top,step,time);
            dependencies(oSlideShapes,boxes,[...boxes.keys()].flatMap(id => outgoing.get(id)),step,details);
            for (var box of boxes.values())
            {
                bar(oSlideShapes,time,box,Math.min(31,step * .51),details);
            }
            callouts(oSlideShapes,time,top,index / (tracks.length || 1),
                (index + lines.length) / (tracks.length || 1) || 1,details);
            oSlidePackage.slide(oSlideShapes.xml());
        }
        detailSlides(oSlidePackage,details);
        return oSlidePackage.blob();
    };
}
