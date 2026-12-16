"use strict";

// Coordinates are PowerPoint points on a 960 × 540 slide. Use real DrawingML objects so
// text, pattern fills and connector endpoints remain available in the selection pane.
function SlideShapes()
{
    var next = 2;
    var shapes = [];
    var canvas = typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d");
    this.xml = function() { return shapes.join(""); };
    this.id = function() { return next++; };

    function xml(text)
    {
        return String(text).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g,"")
            .replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
    }

    function emu(pt) { return Math.round(pt * 12700); }

    function colour(hex, alpha = 1)
    {
        return '<a:srgbClr val="' + hex.replace("#","") + '">' +
            (alpha === 1 ? "" : '<a:alpha val="' + Math.round(100000 * alpha) + '"/>') + '</a:srgbClr>';
    }

    function fill(hex, alpha, stripe)
    {
        if (stripe)
        {
            return '<a:pattFill prst="wdUpDiag"><a:fgClr>' + colour(stripe,alpha) +
                '</a:fgClr><a:bgClr>' + colour(hex,alpha) + '</a:bgClr></a:pattFill>';
        }
        return hex ? '<a:solidFill>' + colour(hex,alpha) + '</a:solidFill>' : '<a:noFill/>';
    }

    function transform(x, y, w, h, flip = "", group = false)
    {
        var offset = ' x="' + emu(x) + '" y="' + emu(y) + '"/>';
        var size = ' cx="' + emu(w) + '" cy="' + emu(h) + '"/>';
        return '<a:xfrm' + flip + '><a:off' + offset + '<a:ext' + size +
            (group ? '<a:chOff' + offset + '<a:chExt' + size : "") + '</a:xfrm>';
    }

    function identity(id, name, description = "")
    {
        return '<p:cNvPr id="' + id + '" name="' + xml(name) + '" descr="' + xml(description) + '"/>';
    }

    this.measure = function(text, size, bold)
    {
        if (!canvas)
        {
            return Array.from(text).length * size * (bold ? .56 : .51);
        }
        canvas.font = (bold ? "bold " : "") + size + "px Arial";
        return canvas.measureText(text).width;
    };

    this.fit = function(text, width, size, bold)
    {
        var length = this.measure(text,size,bold);
        return length > width ? Math.max(6,Math.floor(size * width / length * 2) / 2) : size;
    };

    function textBody(opts)
    {
        var pad = emu(opts.pad ?? 0);
        var body = '<p:txBody><a:bodyPr anchor="ctr" wrap="' + (opts.wrap ? "square" : "none") +
            '" lIns="' + pad + '" rIns="' + pad + '" tIns="0" bIns="0" vertOverflow="clip" horzOverflow="clip">' +
            '<a:normAutofit/></a:bodyPr><a:lstStyle/>';
        for (var paragraph of opts.text.split(/\r\n?|\n/))
        {
            body += '<a:p><a:pPr algn="' + (opts.align || "ctr") + '"><a:buNone/></a:pPr>' +
                '<a:r><a:rPr lang="en-GB" sz="' + Math.round(100 * (opts.size || 11)) + '" b="' + (opts.bold ? 1 : 0) +
                '">' + fill(opts.ink || "192338") + '<a:latin typeface="Arial"/></a:rPr><a:t>' +
                xml(paragraph) + '</a:t></a:r></a:p>';
        }
        return body + '</p:txBody>';
    }

    this.box = function(name, x, y, w, h, opts = {})
    {
        var id = opts.id || this.id();
        var outline = opts.edge ? '<a:ln w="9525">' + fill(opts.edge) + '</a:ln>' : '<a:ln><a:noFill/></a:ln>';
        shapes.push('<p:sp><p:nvSpPr>' + identity(id,name,opts.description) + '<p:cNvSpPr/><p:nvPr/></p:nvSpPr>' +
            '<p:spPr>' + transform(x,y,w,h) + '<a:prstGeom prst="' + (opts.geometry || "rect") +
            '"><a:avLst/></a:prstGeom>' + fill(opts.fill,opts.alpha,opts.stripe) + outline +
            '</p:spPr>' + (opts.text ? textBody(opts) : "") + '</p:sp>');
        return id;
    };

    this.group = function(id, name, x, y, w, h, draw)
    {
        shapes.push('<p:grpSp><p:nvGrpSpPr>' + identity(id,name) + '<p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>' +
            '<p:grpSpPr>' + transform(x,y,w,h,"",true) + '</p:grpSpPr>');
        draw();
        shapes.push('</p:grpSp>');
    };

    this.line = function(name, x1, y1, x2, y2, opts = {})
    {
        var flip = (x1 > x2 ? ' flipH="1"' : "") + (y1 > y2 ? ' flipV="1"' : "");
        var elbow = opts.bend != null && x1 !== x2 && y1 !== y2;
        var adjustment = elbow ? '<a:gd name="adj1" fmla="val ' +
            Math.round(100000 * (opts.bend - x1) / (x2 - x1)) + '"/>' : "";
        var bindings = (opts.startId ? '<a:stCxn id="' + opts.startId + '" idx="' + opts.startSide + '"/>' : "") +
            (opts.endId ? '<a:endCxn id="' + opts.endId + '" idx="' + opts.endSide + '"/>' : "");
        shapes.push('<p:cxnSp><p:nvCxnSpPr>' + identity(this.id(),name,opts.description) + '<p:cNvCxnSpPr>' + bindings +
            '</p:cNvCxnSpPr><p:nvPr/></p:nvCxnSpPr><p:spPr>' +
            transform(Math.min(x1,x2),Math.min(y1,y2),Math.abs(x1-x2),Math.abs(y1-y2),flip) +
            '<a:prstGeom prst="' + (elbow ? "bentConnector3" : "line") + '"><a:avLst>' + adjustment +
            '</a:avLst></a:prstGeom><a:ln w="' + emu(opts.weight || .6) + '">' + fill(opts.ink || "DCE2ED") +
            (opts.arrow ? '<a:tailEnd type="' + opts.arrow + '"/>' : "") + '</a:ln></p:spPr></p:cxnSp>');
    };
}
