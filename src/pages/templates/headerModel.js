export const headerOptions = [
    {
        value: 'none',
        label: 'None'
    },
    {
        value: 'text',
        label: 'Text'
    },
    {
        value: 'image',
        label: 'Image'
    },
    {
        value: 'video',
        label: 'Video'
    },
    {
        value: 'document',
        label: 'Document'
    }
];
export const headerLimits = {
    textCharacters: 60,
    textVariables: 1,
    media: {
        image: {
            types: [
                'image/jpeg',
                'image/png'
            ],
            fileTypes: 'JPEG or PNG',
            maxMB: 5
        },
        video: {
            types: [
                'video/mp4',
                'video/3gpp'
            ],
            fileTypes: 'MP4 or 3GP',
            maxMB: 16
        },
        document: {
            types: [
                'application/pdf'
            ],
            fileTypes: 'PDF',
            maxMB: 100
        }
    }
};
export function emptyHeader(format) {
    if (format === 'none') return {
        format
    };
    if (format === 'text') return {
        format,
        text: ''
    };
    return {
        format,
        media: null
    };
}
export function restoreHeader(record) {
    const saved = record.headerContent;
    if (!saved) return record.header ? {
        format: 'text',
        text: record.header
    } : {
        format: 'none'
    };
    if (saved.format === 'none' || saved.format === 'text') return saved;
    return {
        format: saved.format,
        media: saved.media ? {
            source: 'uploaded',
            reference: saved.media
        } : null
    };
}
export function validateMedia(format, media) {
    const limits = headerLimits.media[format];
    if (!limits.types.includes(media.mime)) return 'Choose a ' + limits.fileTypes + ' file.';
    if (!media.size) return 'Choose a file that is not empty.';
    if (media.size > limits.maxMB * 1_000_000) return 'File exceeds the ' + limits.maxMB + ' MB limit.';
    return '';
}
const variablePattern = /{{\s*([a-z][a-z_0-9]*|[1-9][0-9]*)\s*}}/gi;
const headerVariables = (text)=>Array.from(text.matchAll(variablePattern), (match)=>match[1]);
export const characterCount = (text)=>Array.from(text).length;
export function validateHeader(header) {
    if (header.format === 'none') return '';
    if (header.format === 'text') {
        if (!header.text.trim()) return 'Enter header text.';
        if (characterCount(header.text) > headerLimits.textCharacters) return 'Keep the header to ' + headerLimits.textCharacters + ' characters.';
        const plain = header.text.replace(variablePattern, '');
        if (plain.includes('{{') || plain.includes('}}')) return 'Use a variable like {{1}} or {{customer_name}}.';
        if (headerVariables(header.text).length > headerLimits.textVariables) return 'Use at most ' + headerLimits.textVariables + ' header variable.';
        return '';
    }
    if (!header.media) return 'Select a ' + header.format + ' file.';
    const media = header.media.source === 'uploaded' ? header.media.reference : {
        mime: header.media.file.type,
        size: header.media.file.size
    };
    return validateMedia(header.format, media);
}
export async function prepareHeader(header, upload, progress, allowIncomplete = false) {
    const isEmpty = header.format === 'text' ? !header.text.trim() : header.format !== 'none' && !header.media;
    const error = allowIncomplete && (isEmpty || header.format === 'text') ? '' : validateHeader(header);
    if (error) throw Error(error);
    if (header.format === 'none') return {
        format: 'none'
    };
    if (header.format === 'text') return {
        format: 'text',
        text: header.text.trim()
    };
    if (!header.media) return {
        format: header.format,
        media: null
    };
    const media = header.media.source === 'uploaded' ? header.media.reference : await upload(header.format, header.media.file, progress);
    return {
        format: header.format,
        media
    };
}
