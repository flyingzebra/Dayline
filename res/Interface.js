"use strict";

function Interface()
{
    var glyphs = {
        "timeline": "M4 3v18h17M8 6h6M11 11h9M8 16h6",
        "chat": "M20.5 11.5a8.6 8.6 0 0 1-9 8.5c-1.6 0-3-.3-4.3-1L3 20.5l1.5-4A8.3 8.3 0 0 1 3 11.5 8.6 8.6 0 0 1 11.7 3a8.6 8.6 0 0 1 8.8 8.5Z",
        "zone": "M5 3v18M19 3v18M5 6h14M5 18h14M5 12l6-6M6 18 18 6m-5 12 6-6",
        "callout": "M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-7l-6 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM7 9h10M7 12h6",
        "slide": "M3 4h18v13H3zM12 17v4M8 21h8M7 9h5m-2 3h7",
        "upload": "M12 16V3m-5 5 5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4",
        "download": "M12 3v13m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4",
        "help": "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9.3 9a2.8 2.8 0 1 1 4.5 2.4C12.8 12.2 12 12 12 14m0 3h.01",
        "check": "M5 12l4.5 4.5L19 7",
        "saved": "M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0M7.8 12l3 3 5.7-6",
        "down": "m6 9 6 6 6-6", "up": "m6 15 6-6 6 6",
        "left": "m15 6-6 6 6 6", "right": "m9 6 6 6-6 6",
        "undo": "M9 5 3 11l6 6M3 11h11a6 6 0 0 1 6 6v2",
        "redo": "m15 5 6 6-6 6m6-6H10a6 6 0 0 0-6 6v2",
        "plus": "M12 5v14M5 12h14", "minus": "M5 12h14",
        "close": "M6 6l12 12M6 18 18 6",
        "fit": "M4 4v16M20 4v16M7 12h10M10 9l-3 3 3 3M14 9l3 3-3 3",
        "sliders": "M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0m7 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0",
        "panel": "M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM9 4v16",
        "connector": "M2 5h6a3 3 0 0 1 3 3v8a3 3 0 0 0 3 3h8m-4-4 4 4-4 4",
        "more": "M5 12h.01M12 12h.01M19 12h.01",
        "compass": "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0m-6-4-2.4 5.6L8 16l2.4-5.6L16 8Z",
        "pen": "m12 19 7-7 2 2-7 7-2-2ZM4 4l12 3 1 7-3 3-7-1L4 4Zm0 0 6 6m3 1.4a1.6 1.6 0 1 1-3.2 0 1.6 1.6 0 0 1 3.2 0Z",
        "code": "m7 7-5 5 5 5M17 7l5 5-5 5M14 4l-4 16",
        "megaphone": "M3 10v4a1 1 0 0 0 1 1h5l10 4V5L9 9H4a1 1 0 0 0-1 1ZM6 15l1 5h3l-1-5m0-6v6m13-5v4",
        "shield": "M12 2c-2.4 2-5 3-8 3v6q0 7 8 11 8-4 8-11V5c-3 0-5.6-1-8-3Zm-4 10 2.6 2.6L16 9",
        "rocket": "M9 15 6.5 12C10 6 14 3 21 3c0 7-3 11-9 14.5L9 15Zm-2-4H3l3-4 5-.5M13 17v4l4-3 .5-5M8 17q-3-1-4 4 5-1 4-4Zm9-8a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z",
        "flag": "M5 22V4c5-4 10 4 15 0v10c-5 4-10-4-15 0",
        "layers": "m12 3 10 5-10 5L2 8l10-5ZM2 12l10 5 10-5M2 16l10 5 10-5",
        "briefcase": "M3 7h18v13H3zM8 7V4h8v3M3 12q9 3 18 0m-9 1v2",
        "chart": "M5 20V10m7 10V4m7 16v-7",
        "target": "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0Zm-5 0a5 5 0 1 1-10 0 5 5 0 1 1 10 0Zm-5 0h.01",
        "folder": "M3 5h7l2 3h9v12H3Z",
        "search": "M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5",
        "link": "M10 14a4.5 4.5 0 0 0 6.5-.3l4-4a4.5 4.5 0 0 0-6.4-6.4L12 5M14 10a4.5 4.5 0 0 0-6.5.3l-4 4a4.5 4.5 0 0 0 6.4 6.4L12 19",
        "edit": "m4 16 13-13a1.5 1.5 0 0 1 2 0l2 2a1.5 1.5 0 0 1 0 2L8 20l-5 1 1-5Zm11-11 4 4",
        "trash": "M3 6h18M9 6V3h6v3m-10 0 1 15h12l1-15M10 10v7m4-7v7",
        "copy": "M9 8h12v13H9zM5 16H3V3h12v2",
        "calendar": "M4 5h16v16H4zM4 10h16M8 3v4m8-4v4",
        "warn": "M12 3 1.5 21h21L12 3Zm0 6v5m0 3h.01",
        "hatch": "M3 5h18v14H3ZM3 12l7-7m-6 14L18 5m-6 14 9-9",
        "tag": "M3 3h9l10 10-9 9L3 12ZM8 8h.1",
        "list": "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01",
        "file": "M6 2h8l5 5v15H6ZM14 2v6h5M9 14h7m-3.5-3.5v7"
    };

    this.icon = function(name, size = 18)
    {
        return '<svg aria-hidden="true" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' +
            (name === "more" ? 3.6 : 1.85) + '" stroke-linecap="round" stroke-linejoin="round"><path d="' + glyphs[name] + '"/></svg>';
    };

    this.escape = function(value)
    {
        return String(value).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;")
            .replaceAll('"',"&quot;").replaceAll("'","&#39;");
    };

    this.mix = function(hex, white)
    {
        var channels = hex.slice(1).match(/../g).map(part => parseInt(part,16));
        return "rgb(" + channels.map(n => Math.round(n * (1 - Math.abs(white)) + Math.max(0,white) * 255)).join(",") + ")";
    };

    this.clamp = function(n, min, max) { return Math.min(max,Math.max(min,n)); };
    this.byId = function(id) { return document.getElementById(id); };

    this.installIcons = function()
    {
        for (var item of document.querySelectorAll("i[data-icon]"))
        {
            item.outerHTML = this.icon(item.dataset.icon);
        }
    };

    this.button = function(action, icon, text, id = "", css = "", detail = "")
    {
        return '<button type="button" class="' + css + '" data-action="' + action +
            '" data-id="' + this.escape(id) + '">' + (icon ? this.icon(icon,17) : "") +
            this.escape(text) + (detail ? '<small>' + this.escape(detail) + '</small>' : "") + '</button>';
    };

    this.option = function(value, name, selected)
    {
        return '<option value="' + this.escape(value) + '"' + (selected ? " selected" : "") + '>' +
            this.escape(name) + '</option>';
    };
}
