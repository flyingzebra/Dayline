"use strict";

function Calendar()
{
    var DAY = 86400000;
    var oCalendar = this;
    var formats = new Map();

    this.day = function(date) { return Date.parse(date + "T00:00:00Z") / DAY; };
    this.iso = function(day) { return new Date(Math.round(day) * DAY).toISOString().slice(0,10); };
    this.date = function(day) { return new Date(Math.floor(day) * DAY); };
    this.first = this.day("0001-01-01");
    this.last = this.day("9999-12-31");

    // Work in whole civil days. Only the user's local definition of today uses local time.
    this.today = function()
    {
        var date = new Date();
        return Date.UTC(date.getFullYear(),date.getMonth(),date.getDate()) / DAY;
    };

    this.valid = function(value)
    {
        if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
        {
            return false;
        }
        var day = this.day(value);
        return day >= this.first && day <= this.last && this.iso(day) === value;
    };

    this.monday = function(day)
    {
        return Math.floor(day) - (this.date(day).getUTCDay() + 6) % 7;
    };

    this.format = function(day, options)
    {
        var key = JSON.stringify(options);
        if (!formats.has(key))
        {
            formats.set(key,new Intl.DateTimeFormat("en-GB",{ ...options, timeZone: "UTC" }));
        }
        return formats.get(key).format(oCalendar.date(day));
    };

    this.short = function(day)
    {
        return this.format(day,{ day: "numeric", month: "short" });
    };

    this.full = function(day)
    {
        return this.format(day,{ day: "numeric", month: "short", year: "numeric" });
    };

    this.span = function(start, end)
    {
        var a = this.day(start);
        var b = this.day(end);
        if (a === b)
        {
            return this.full(a);
        }
        return (start.slice(0,4) === end.slice(0,4) ? this.short(a) : this.full(a)) +
            " – " + this.full(b);
    };
}

function Plan(oCalendar)
{
    var oPlan = this;
    var past = [];
    var future = [];
    var current;
    var dataIndex;
    var MAX_HISTORY = 60;
    var MAX_BYTES = 5000000;

    this.colours = ["#8655E9","#347BF4","#00A885","#E85591","#E79421","#5365DB","#12A8C6","#DF5946","#7B9350","#67748C"];
    this.icons = ["compass","pen","code","megaphone","shield","rocket","flag","layers","briefcase","chart","target","folder"];
    this.positions = ["Comment","Proposed","Agreed","Concern"];
    this.types = {
        "FS": "Finish to start",
        "SS": "Start to start",
        "FF": "Finish to finish",
        "SF": "Start to finish"
    };
    this.collections = ["lines","deliverables","dependencies","notes","zones","callouts"];
    this.limit = MAX_BYTES;
    this.copy = function(value) { return JSON.parse(JSON.stringify(value)); };
    this.data = function() { return current; };
    this.zones = function() { return current.zones || []; };
    this.callouts = function() { return current.callouts || []; };
    this.get = function(id) { return dataIndex.get(id); };
    this.canUndo = function() { return past.length > 0; };
    this.canRedo = function() { return future.length > 0; };

    this.id = function(prefix)
    {
        var bytes = crypto.getRandomValues(new Uint8Array(10));
        return prefix + "_" + Array.from(bytes,b => b.toString(16).padStart(2,"0")).join("");
    };

    this.blank = function(title)
    {
        return {
            "format": "dayline.gantt",
            "version": 1,
            "id": this.id("plan"),
            "title": title,
            "lines": [],
            "deliverables": [],
            "dependencies": [],
            "notes": []
        };
    };

    this.example = function()
    {
        var data = this.blank("Atlas product launch");
        var origin = oCalendar.monday(oCalendar.today()) - 35;
        var rows = ["Strategy","Design","Development","Marketing","Testing & QA","Launch"];
        var tasks = [
            ["discovery",0,"Discovery",2,15],
            ["brief",0,"Project brief",18,30],
            ["wires",1,"Wireframes",10,24],
            ["design",1,"UI design",34,48,44],
            ["api",2,"Core platform",20,38],
            ["build",2,"Web app",51,63],
            ["copy",3,"Messaging",26,40],
            ["campaign",3,"Campaign assets",47,65,57],
            ["test",4,"Test plan",35,47],
            ["qa",4,"QA review",64,73,64],
            ["prep",5,"Launch prep",52,66],
            ["launch",5,"Go live",76,82,76]
        ];
        var links = [
            ["discovery","wires",""],
            ["brief","design","Sign-off"],
            ["design","build","Handoff"],
            ["copy","campaign",""],
            ["qa","launch",""]
        ];
        var feedback = [
            ["discovery","Alex Chen","Agreed","The research scope is agreed. Include the support team in the last round of interviews.",-9],
            ["design","Maya Patel","Proposed","Keep the last five days flexible until the design review is booked.",-2],
            ["campaign","Sam Rivera","Concern","Can we confirm the photography dates before committing to the second half of asset production?",0]
        ];
        function date(offset) { return oCalendar.iso(origin + offset); }
        rows.forEach(function(name, i)
        {
            data.lines.push({ id: "line_" + i, name: name, colour: oPlan.colours[i], icon: oPlan.icons[i] });
        });
        tasks.forEach(function([id,line,name,start,end,pending])
        {
            data.deliverables.push({
                id: id,
                lineId: "line_" + line,
                name: name,
                label: null,
                start: date(start),
                end: date(end),
                colour: oPlan.colours[line],
                unconfirmed: pending === undefined ? [] : [{ start: date(pending), end: date(end) }]
            });
        });
        links.forEach(function([from,to,label], i)
        {
            data.dependencies.push({
                id: "link_" + i, from: from, to: to, type: i === 0 ? "SS" : "FS", label: label, lag: 0
            });
        });
        feedback.forEach(function([targetId,author,position,body,offset], i)
        {
            var time = oCalendar.iso(oCalendar.today() + offset) + "T09:00:00.000Z";
            data.notes.push({
                id: "note_" + i, targetId: targetId, author: author, position: position,
                body: body, createdAt: time, updatedAt: time
            });
        });
        data.version = 2;
        data.zones = [{
            id: "freeze", name: "Code freeze", start: date(64), end: date(73),
            colour: "#E79421", texture: "hatch"
        }];
        data.callouts = [{
            id: "review", text: "Confirm the final colours", colour: "#5365DB",
            position: oPlan.point(origin + 54,.085), pointer: oPlan.point(origin + 46,.215)
        }];
        return data;
    };

    function check(test, message)
    {
        if (!test)
        {
            throw new Error(message);
        }
    }

    function fields(item, keys, where)
    {
        check(item && typeof item === "object" && !Array.isArray(item),where + " must be an object.");
        var list = keys.split(" ");
        for (var key of list)
        {
            check(Object.hasOwn(item,key),where + " is missing “" + key + "”.");
        }
        check(Object.keys(item).length === list.length,where + " contains an unsupported field.");
    }

    function text(value, max, where, optional = false)
    {
        check(typeof value === "string" && (optional || value.trim()) && value.length <= max,
            where + " must be " + (optional ? "0" : "1") + "–" + max + " characters.");
    }

    function colour(value, where)
    {
        check(typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value),where + " needs a #RRGGBB colour.");
    }

    function dates(item, where)
    {
        check(oCalendar.valid(item.start) && oCalendar.valid(item.end),where + " needs valid YYYY-MM-DD dates.");
        check(item.start <= item.end,where + " must end on or after the start date.");
    }

    function point(item, where)
    {
        fields(item,"date offset y",where);
        check(oCalendar.valid(item.date),where + " needs a valid date.");
        check(Number.isFinite(item.offset) && item.offset >= 0 && item.offset < 1,
            where + " needs an offset within the day.");
        check(Number.isFinite(item.y) && item.y >= 0 && item.y <= 1,
            where + " needs a vertical position between 0 and 1.");
    }

    this.point = function(day, y)
    {
        var bounded = Math.min(oCalendar.last + .999999,Math.max(oCalendar.first,day));
        return {
            date: oCalendar.iso(Math.floor(bounded)),
            offset: bounded - Math.floor(bounded),
            y: Math.min(1,Math.max(0,y))
        };
    };

    this.dayOf = function(point) { return oCalendar.day(point.date) + point.offset; };

    this.extent = function()
    {
        var start = Infinity;
        var end = -Infinity;
        function include(a, b)
        {
            start = Math.min(start,oCalendar.day(a));
            end = Math.max(end,oCalendar.day(b) + 1);
        }
        for (var item of [...current.deliverables,...oPlan.zones()])
        {
            include(item.start,item.end);
        }
        for (var callout of oPlan.callouts())
        {
            include(callout.position.date,callout.position.date);
            if (callout.pointer)
            {
                include(callout.pointer.date,callout.pointer.date);
            }
        }
        return isFinite(start) ? { start: start, end: end } : null;
    };

    // Both the interactive chart and slide export use the same tracks for overlapping bars.
    this.lanes = function()
    {
        var grouped = new Map(current.lines.map(row => [row.id,[]]));
        for (var item of current.deliverables)
        {
            grouped.get(item.lineId).push(item);
        }
        return current.lines.map(function(row)
        {
            var ends = [];
            var tasks = grouped.get(row.id);
            tasks.sort((a,b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
            var entries = tasks.map(function(task)
            {
                var track = ends.findIndex(end => end < task.start);
                if (track === -1)
                {
                    track = ends.length;
                }
                ends[track] = task.end;
                return { item: task, track: track };
            });
            return { row: row, entries: entries, count: Math.max(1,ends.length) };
        });
    };

    function checkGraph(nodes, edges)
    {
        var incoming = new Map();
        var outgoing = new Map();
        nodes.forEach(function(node)
        {
            incoming.set(node.id,0);
            outgoing.set(node.id,[]);
        });
        edges.forEach(function(edge)
        {
            incoming.set(edge.to,incoming.get(edge.to) + 1);
            outgoing.get(edge.from).push(edge.to);
        });
        var ready = nodes.filter(item => incoming.get(item.id) === 0).map(item => item.id);
        var count = 0;
        while (ready.length)
        {
            var id = ready.pop();
            count++;
            for (var next of outgoing.get(id))
            {
                incoming.set(next,incoming.get(next) - 1);
                if (incoming.get(next) === 0)
                {
                    ready.push(next);
                }
            }
        }
        check(count === nodes.length,"This would create a circular dependency. Choose a different pair.");
    }

    this.validate = function(data)
    {
        var ids = new Set();
        var lines = new Set();
        var tasks = new Set();
        var targets = new Set([null]);
        var pairs = new Set();
        function register(item, keys, where)
        {
            fields(item,keys,where);
            check(typeof item.id === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(item.id),where + " has an invalid ID.");
            check(!ids.has(item.id),where + " has a duplicate ID.");
            ids.add(item.id);
        }
        check(data && data.format === "dayline.gantt" && [1,2].includes(data.version),
            "Choose a Dayline JSON plan with version 1 or 2.");
        var annotated = data.version === 2;
        register(data,"format version id title lines deliverables dependencies notes" + (annotated ? " zones callouts" : ""),"Plan");
        text(data.title,120,"Plan title");
        for (var key of this.collections.filter(key => Object.hasOwn(data,key)))
        {
            check(Array.isArray(data[key]),key + " must be an array.");
        }
        data.lines.forEach(function(row,i)
        {
            var where = "Project line " + (i + 1);
            register(row,"id name colour icon",where);
            text(row.name,80,where + " name");
            colour(row.colour,where);
            check(oPlan.icons.includes(row.icon),where + " has an unknown icon.");
            lines.add(row.id);
            targets.add(row.id);
        });
        data.deliverables.forEach(function(task,i)
        {
            var where = "Deliverable " + (i + 1);
            register(task,"id lineId name label start end colour unconfirmed",where);
            text(task.name,160,where + " name");
            if (task.label !== null)
            {
                text(task.label,100,where + " label",true);
            }
            colour(task.colour,where);
            check(lines.has(task.lineId),where + " refers to a missing project line.");
            dates(task,where);
            check(Array.isArray(task.unconfirmed),where + " needs a list of unconfirmed periods.");
            var lastEnd = "";
            for (var range of task.unconfirmed)
            {
                fields(range,"start end","Unconfirmed period");
                dates(range,"Unconfirmed period");
                check(range.start >= task.start && range.end <= task.end,
                    "Unconfirmed periods must fall within the deliverable dates.");
                check(range.start > lastEnd,"Unconfirmed periods must be in order and cannot overlap.");
                lastEnd = range.end;
            }
            tasks.add(task.id);
            targets.add(task.id);
        });
        data.dependencies.forEach(function(link,i)
        {
            var where = "Dependency " + (i + 1);
            register(link,"id from to type label lag",where);
            check(tasks.has(link.from) && tasks.has(link.to),where + " refers to a missing deliverable.");
            check(link.from !== link.to,"A deliverable cannot depend on itself.");
            check(Object.keys(oPlan.types).includes(link.type),"Choose a valid dependency type.");
            check(Number.isInteger(link.lag) && Math.abs(link.lag) <= 36500,"Lag must be a whole number between −36500 and 36500.");
            text(link.label,80,where + " label",true);
            var pair = link.from + "/" + link.to + "/" + link.type;
            check(!pairs.has(pair),"A dependency of this type already exists between these deliverables.");
            pairs.add(pair);
            targets.add(link.id);
        });
        checkGraph(data.deliverables,data.dependencies);
        (data.zones || []).forEach(function(zone,i)
        {
            var where = "Zone " + (i + 1);
            register(zone,"id name start end colour texture",where);
            text(zone.name,100,where + " name");
            dates(zone,where);
            colour(zone.colour,where);
            check(["plain","hatch"].includes(zone.texture),where + " needs a plain or hatched fill.");
        });
        (data.callouts || []).forEach(function(callout,i)
        {
            var where = "Callout " + (i + 1);
            register(callout,"id text position pointer colour",where);
            text(callout.text,500,where + " text");
            colour(callout.colour,where);
            point(callout.position,where);
            if (callout.pointer !== null)
            {
                point(callout.pointer,where + " pointer");
            }
        });
        data.notes.forEach(function(note,i)
        {
            var where = "Note " + (i + 1);
            register(note,"id targetId author position body createdAt updatedAt",where);
            check(targets.has(note.targetId),where + " refers to a missing item.");
            text(note.author,100,"Stakeholder");
            text(note.body,6000,"Note text");
            check(oPlan.positions.includes(note.position),"Select a valid stakeholder position.");
            for (var time of [note.createdAt,note.updatedAt])
            {
                check(typeof time === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(time) &&
                    Number.isFinite(Date.parse(time)) && new Date(time).toISOString() === time,where + " needs valid UTC timestamps.");
            }
            check(note.updatedAt >= note.createdAt,"An edit cannot predate the original note.");
        });
        check(new Blob([JSON.stringify(data,null,2)]).size <= MAX_BYTES,"This plan exceeds the 5 MB JSON limit.");
        return data;
    };

    function install(data)
    {
        current = data;
        dataIndex = new Map();
        for (var key of oPlan.collections)
        {
            for (var item of data[key] || [])
            {
                dataIndex.set(item.id,item);
            }
        }
    }

    this.start = function(data)
    {
        this.validate(data);
        past = [];
        future = [];
        install(data);
    };

    this.replace = function(data)
    {
        this.validate(data);
        past.push(current);
        if (past.length > MAX_HISTORY)
        {
            past.shift();
        }
        future = [];
        install(data);
    };

    this.change = function(mutate)
    {
        var next = this.copy(current);
        mutate(next);
        this.replace(next);
    };

    this.upsert = function(key, item)
    {
        this.change(function(next)
        {
            // Keep existing plans readable by v1 clients until the first annotation.
            if (next.version === 1 && (key === "zones" || key === "callouts"))
            {
                next.version = 2;
                next.zones = [];
                next.callouts = [];
            }
            var list = next[key];
            var index = list.findIndex(entry => entry.id === item.id);
            if (index < 0)
            {
                list.push(item);
            }
            else
            {
                list[index] = item;
            }
        });
    };

    this.undo = function()
    {
        if (past.length)
        {
            future.push(current);
            install(past.pop());
        }
    };

    this.redo = function()
    {
        if (future.length)
        {
            past.push(current);
            install(future.pop());
        }
    };

    this.removeSet = function(id)
    {
        var removed = new Set([id]);
        for (var task of current.deliverables)
        {
            if (removed.has(task.lineId))
            {
                removed.add(task.id);
            }
        }
        for (var link of current.dependencies)
        {
            if (removed.has(link.from) || removed.has(link.to))
            {
                removed.add(link.id);
            }
        }
        for (var note of current.notes)
        {
            if (removed.has(note.targetId))
            {
                removed.add(note.id);
            }
        }
        return removed;
    };

    this.remove = function(id)
    {
        var removed = this.removeSet(id);
        this.change(function(next)
        {
            for (var key of oPlan.collections)
            {
                if (next[key])
                {
                    next[key] = next[key].filter(item => !removed.has(item.id));
                }
            }
        });
    };

    this.label = function(task) { return task.label === null ? task.name : task.label; };

    this.violation = function(link, from = this.get(link.from), to = this.get(link.to))
    {
        // Finish is the boundary just after the inclusive last day.
        function endpoint(task, side)
        {
            return side === "S" ? oCalendar.day(task.start) : oCalendar.day(task.end) + 1;
        }
        return Math.max(0,endpoint(from,link.type[0]) + link.lag - endpoint(to,link.type[1]));
    };

    this.retime = function(task, start, end, move)
    {
        var a = oCalendar.day(task.start);
        var b = oCalendar.day(task.end);
        var ranges = [];
        for (var range of task.unconfirmed)
        {
            var left = oCalendar.day(range.start);
            var right = oCalendar.day(range.end);
            if (move)
            {
                left += start - a;
                right += start - a;
            }
            else
            {
                // A tentative edge stays attached to the handle being resized.
                left = left === a ? start : Math.max(left,start);
                right = right === b ? end : Math.min(right,end);
            }
            if (left <= right)
            {
                ranges.push({ start: oCalendar.iso(left), end: oCalendar.iso(right) });
            }
        }
        return { ...task, start: oCalendar.iso(start), end: oCalendar.iso(end), unconfirmed: ranges };
    };
}
