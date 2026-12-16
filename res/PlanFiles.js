"use strict";

function PlanFiles(oPlan)
{
    this.encode = function(compress)
    {
        var json = JSON.stringify(oPlan.data(),null,2) + "\n";
        return compress ? new Blob([pako.gzip(json)],{ type: "application/gzip" }) :
            new Blob([json],{ type: "application/json" });
    };

    function inflate(bytes)
    {
        var stream = new pako.Inflate({ chunkSize: 32768 });
        var size = 0;
        var chunks = [];
        stream.onData = function(chunk)
        {
            size += chunk.length;
            if (size > oPlan.limit + 1)
            {
                throw new Error("The uncompressed plan exceeds the 5 MB JSON limit.");
            }
            chunks.push(chunk);
        };
        // Let the gzip or zlib trailer signal completion. Forcing a finish in pako 1.x
        // can accept a stream truncated just before the checksum.
        if (!stream.push(bytes,false) || stream.err || !stream.ended || stream.strm.avail_in)
        {
            throw new Error("This compressed plan is damaged or incomplete.");
        }
        var result = new Uint8Array(size);
        var offset = 0;
        for (var chunk of chunks)
        {
            result.set(chunk,offset);
            offset += chunk.length;
        }
        return result;
    }

    this.decode = async function(file)
    {
        if (file.size > oPlan.limit + 1)
        {
            throw new Error("Please choose a JSON or gzip file of 5 MB or less.");
        }
        var bytes = new Uint8Array(await file.arrayBuffer());
        var gzip = bytes[0] === 31 && bytes[1] === 139;
        var zlib = bytes[0] === 120 && (bytes[0] * 256 + bytes[1]) % 31 === 0;
        if (gzip || zlib)
        {
            bytes = inflate(bytes);
        }
        var json = new TextDecoder("utf-8",{ fatal: true }).decode(bytes);
        return oPlan.validate(JSON.parse(json));
    };
}
