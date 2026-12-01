const variable = /{{\s*([a-z][a-z_0-9]*|[1-9][0-9]*)\s*}}/gi;
const monospace = /(?<!\x60)\x60{3}(?!\x60)[\s\S]+?(?<!\x60)\x60{3}(?!\x60)/g;
const codeSpan = /(?<!\x60)\x60(?!\x60)[^\x60\r\n]+\x60(?!\x60)/g;
const emphasis = new Map([
    [
        '*',
        'strong'
    ],
    [
        '_',
        'italic'
    ],
    [
        '~',
        'strike'
    ]
]);
const word = (char)=>/[\p{L}\p{M}\p{N}]/u.test(char);
const white = (char)=>/\s/.test(char);
function inline(source, active = '') {
    const nodes = [];
    const tokens = [
        ...source.matchAll(new RegExp([
            monospace.source,
            codeSpan.source,
            variable.source,
            /\x60+|\*+|_+|~+/.source
        ].join('|'), 'gi'))
    ];
    const closings = new Map();
    const nextClosing = tokens.map(()=>undefined);
    for(let index = tokens.length - 1; index >= 0; index--){
        const { 0: marker, index: start } = tokens[index];
        if (!emphasis.has(marker)) continue;
        nextClosing[index] = closings.get(marker);
        if (start > 0 && !white(source[start - 1]) && !word(source[start + 1] ?? '')) closings.set(marker, index);
    }
    let consumed = 0;
    for(let index = 0; index < tokens.length; index++){
        const { 0: marker, 1: name, index: start } = tokens[index];
        const markerLength = marker.startsWith('\x60\x60\x60') ? 3 : 1;
        const code = marker.startsWith('\x60') && /[^\x60]/.test(marker);
        const kind = emphasis.get(marker);
        const endIndex = nextClosing[index];
        if (!name && !code && (!kind || endIndex === undefined || active.includes(marker) || word(source[start - 1] ?? '') || white(source[start + 1] ?? ''))) continue;
        if (start > consumed) nodes.push({
            kind: 'text',
            text: source.slice(consumed, start)
        });
        consumed = start + marker.length;
        if (name) nodes.push({
            kind: 'variable',
            text: marker,
            name
        });
        else if (code) nodes.push({
            kind: markerLength === 3 ? 'monospace' : 'code',
            text: marker.slice(markerLength, -markerLength)
        });
        else if (kind && endIndex !== undefined) {
            const end = tokens[endIndex].index;
            nodes.push({
                kind,
                children: inline(source.slice(consumed, end), active + marker)
            });
            consumed = end + 1;
            index = endIndex;
        }
    }
    if (consumed < source.length) nodes.push({
        kind: 'text',
        text: source.slice(consumed)
    });
    return nodes;
}
export function parseWhatsApp(source) {
    const lines = [];
    let offset = 0;
    let current = '';
    for (const fence of source.matchAll(monospace)){
        const segments = source.slice(offset, fence.index).split(/\r\n|\n|\r/);
        segments[0] = current + segments[0];
        current = segments.pop() + fence[0];
        for (const line of segments)lines.push(line);
        offset = fence.index + fence[0].length;
    }
    const tail = source.slice(offset).split(/\r\n|\n|\r/);
    tail[0] = current + tail[0];
    for (const line of tail)lines.push(line);
    return lines.map((line)=>{
        const prefix = /^([-*]|>|([0-9]+)\.) +(?=\S)/.exec(line);
        if (!prefix) return {
            kind: 'paragraph',
            content: inline(line)
        };
        const content = inline(line.slice(prefix[0].length));
        if (prefix[2]) return {
            kind: 'numbered',
            number: prefix[2],
            content
        };
        return {
            kind: prefix[1] === '>' ? 'quote' : 'bullet',
            content
        };
    });
}
