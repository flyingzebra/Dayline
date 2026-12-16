"use strict";

// The offline exporter only needs ZIP32 with UTF-8 paths, known file sizes and raw DEFLATE.
function SlidePackage()
{
    var parts = [];
    var central = [];
    var offset = 0;
    var count = 0;
    var types = "";
    var slideIds = "";
    var slideRelations = [];
    var encoder = new TextEncoder();
    var declaration = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    var relNS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
    var ns = ' xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"' +
        ' xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="' + relNS + '"';
    var crcTable = new Uint32Array(256);
    for (var n = 0; n < 256; n++)
    {
        var c = n;
        for (var bit = 0; bit < 8; bit++)
        {
            c = (c >>> 1) ^ ((c & 1) ? 0xedb88320 : 0);
        }
        crcTable[n] = c;
    }

    function crc32(bytes)
    {
        var crc = -1;
        for (var byte of bytes)
        {
            crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255];
        }
        return (crc ^ -1) >>> 0;
    }

    function add(path, xml, type)
    {
        if (type)
        {
            types += '<Override PartName="/' + path + '" ContentType="application/vnd.openxmlformats-officedocument.' +
                (type === "theme" ? "theme" : "presentationml." + type) + '+xml"/>';
        }
        var name = encoder.encode(path);
        var data = encoder.encode(declaration + xml);
        var compressed = pako.deflateRaw(data);
        var header = new DataView(new ArrayBuffer(30));
        header.setUint32(0,0x04034b50,true);
        header.setUint16(4,20,true);
        header.setUint16(6,0x0800,true);
        header.setUint16(8,8,true);
        header.setUint16(12,33,true);
        header.setUint32(14,crc32(data),true);
        header.setUint32(18,compressed.length,true);
        header.setUint32(22,data.length,true);
        header.setUint16(26,name.length,true);
        var directory = new DataView(new ArrayBuffer(46));
        directory.setUint32(0,0x02014b50,true);
        directory.setUint16(4,20,true);
        new Uint8Array(directory.buffer,6).set(new Uint8Array(header.buffer,4));
        directory.setUint32(42,offset,true);
        parts.push(header.buffer,name,compressed);
        central.push(directory.buffer,name);
        offset += 30 + name.length + compressed.length;
    }

    function relations(path, entries)
    {
        var xml = '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">';
        entries.forEach(function([type,target],i)
        {
            xml += '<Relationship Id="rId' + (i + 1) + '" Type="' + relNS + '/' + type + '" Target="' + target + '"/>';
        });
        add(path,xml + '</Relationships>');
    }

    function tree(shapes = "")
    {
        return '<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>' +
            '<p:grpSpPr/>' + shapes + '</p:spTree>';
    }

    function theme()
    {
        var palette = {
            dk1: "192338", lt1: "FFFFFF", dk2: "43516B", lt2: "F3F6FB",
            accent1: "345AED", accent2: "8655E9", accent3: "00A885", accent4: "E85591",
            accent5: "E79421", accent6: "5365DB", hlink: "345AED", folHlink: "8655E9"
        };
        var colours = "";
        for (var [name,hex] of Object.entries(palette))
        {
            colours += '<a:' + name + '><a:srgbClr val="' + hex + '"/></a:' + name + '>';
        }
        var font = '<a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/>';
        var fill = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
        var line = '<a:ln w="12700">' + fill + '<a:prstDash val="solid"/></a:ln>';
        var effect = '<a:effectStyle><a:effectLst/></a:effectStyle>';
        return '<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Dayline">' +
            '<a:themeElements><a:clrScheme name="Dayline">' + colours + '</a:clrScheme>' +
            '<a:fontScheme name="Dayline"><a:majorFont>' + font + '</a:majorFont><a:minorFont>' + font +
            '</a:minorFont></a:fontScheme><a:fmtScheme name="Dayline"><a:fillStyleLst>' + fill.repeat(3) +
            '</a:fillStyleLst><a:lnStyleLst>' + line.repeat(3) + '</a:lnStyleLst><a:effectStyleLst>' +
            effect.repeat(3) + '</a:effectStyleLst><a:bgFillStyleLst>' + fill.repeat(3) +
            '</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>';
    }

    this.slide = function(shapes)
    {
        count++;
        slideIds += '<p:sldId id="' + (255 + count) + '" r:id="rId' + (count + 1) + '"/>';
        var path = "slides/slide" + count + ".xml";
        slideRelations.push(["slide",path]);
        add("ppt/" + path,'<p:sld' + ns + '><p:cSld>' + tree(shapes) +
            '</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>',"slide");
        relations("ppt/slides/_rels/slide" + count + ".xml.rels",[["slideLayout","../slideLayouts/slideLayout1.xml"]]);
    };

    this.blob = function()
    {
        relations("_rels/.rels",[["officeDocument","ppt/presentation.xml"]]);
        add("ppt/presentation.xml",'<p:presentation' + ns + '><p:sldMasterIdLst>' +
            '<p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>' + slideIds +
            '</p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/>' +
            '</p:presentation>',"presentation.main");
        relations("ppt/_rels/presentation.xml.rels",[["slideMaster","slideMasters/slideMaster1.xml"],...slideRelations]);
        add("ppt/slideMasters/slideMaster1.xml",'<p:sldMaster' + ns + '><p:cSld><p:bg><p:bgPr>' +
            '<a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill></p:bgPr></p:bg>' + tree() + '</p:cSld>' +
            '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3"' +
            ' accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>' +
            '<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>',"slideMaster");
        relations("ppt/slideMasters/_rels/slideMaster1.xml.rels",[
            ["slideLayout","../slideLayouts/slideLayout1.xml"],["theme","../theme/theme1.xml"]
        ]);
        add("ppt/slideLayouts/slideLayout1.xml",'<p:sldLayout' + ns + ' type="blank" preserve="1">' +
            '<p:cSld name="Timeline">' + tree() + '</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>',"slideLayout");
        relations("ppt/slideLayouts/_rels/slideLayout1.xml.rels",[["slideMaster","../slideMasters/slideMaster1.xml"]]);
        add("ppt/theme/theme1.xml",theme(),"theme");
        add("[Content_Types].xml",'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
            '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
            '<Default Extension="xml" ContentType="application/xml"/>' + types + '</Types>');
        var end = new DataView(new ArrayBuffer(22));
        end.setUint32(0,0x06054b50,true);
        end.setUint16(8,central.length / 2,true);
        end.setUint16(10,central.length / 2,true);
        end.setUint32(12,central.reduce((size,part) => size + part.byteLength,0),true);
        end.setUint32(16,offset,true);
        return new Blob([...parts,...central,end.buffer],{
            type: "application/vnd.openxmlformats-officedocument.presentationml.presentation"
        });
    };
}
