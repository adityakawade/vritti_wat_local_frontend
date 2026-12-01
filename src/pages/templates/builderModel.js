export const languageOptions = [
    {
        value: 'en',
        label: 'English'
    },
    {
        value: 'hi',
        label: 'Hindi'
    },
    {
        value: 'mr',
        label: 'Marathi'
    },
    {
        value: 'gu',
        label: 'Gujarati'
    },
    {
        value: 'kn',
        label: 'Kannada'
    }
];
export const categoryDescriptions = {
    Marketing: 'Promotions, offers and product announcements.',
    Utility: 'Account, order and service updates.',
    Authentication: 'One-time verification codes.'
};
export const builderLimits = {
    body: 1024,
    footer: 60,
    label: 25,
    code: 20,
    buttons: 10,
    url: 2000
};
export const buttonTypes = [
    {
        value: 'QUICK_REPLY',
        label: 'Quick Reply',
        icon: '↩'
    },
    {
        value: 'URL',
        label: 'Visit Website',
        icon: '↗'
    },
    {
        value: 'PHONE_NUMBER',
        label: 'Call Phone Number',
        icon: '☎'
    },
    {
        value: 'COPY_CODE',
        label: 'Copy Code',
        icon: '▣'
    }
];
export function newButton(type, id, label = '') {
    if (type === 'URL') return {
        id,
        type,
        label,
        url: '',
        sample: ''
    };
    if (type === 'PHONE_NUMBER') return {
        id,
        type,
        label,
        phone: ''
    };
    if (type === 'COPY_CODE') return {
        id,
        type,
        code: ''
    };
    return {
        id,
        type,
        label
    };
}
export function restoreButtons(buttons) {
    return (buttons ?? []).map((item, index)=>typeof item !== 'string' ? item : newButton(item.toLowerCase() === 'copy code' ? 'COPY_CODE' : 'QUICK_REPLY', 'legacy-' + index, item));
}
export function buttonLabel(button) {
    return button.type === 'COPY_CODE' ? 'Copy Code' : button.label;
}
const textVariable = /{{\s*([a-z][a-z_0-9]*|[1-9][0-9]*)\s*}}/gi;
export function variablesIn(value) {
    return [
        ...new Set(Array.from(value.matchAll(textVariable), (match)=>match[1]))
    ];
}
export function variableError(value) {
    const plain = value.replace(textVariable, '');
    if (/[{}]/.test(plain)) return 'Use variables such as {{1}} or {{order_id}}.';
    const variables = variablesIn(value);
    const ids = variables.filter((id)=>/^\d+$/.test(id)).map(Number).sort((a, b)=>a - b);
    if (ids.length && ids.length !== variables.length) return 'Use either all positional or all named body variables.';
    return ids.some((id, index)=>id !== index + 1) ? 'Number body variables consecutively from {{1}}.' : '';
}
export function sampleValue(samples, id) {
    return Object.hasOwn(samples, id) ? samples[id] : '';
}
export function interpolate(value, samples = {}) {
    return value.replace(textVariable, (token, id)=>sampleValue(samples, id).trim() || token);
}
export function activeSamples(ids, samples) {
    return Object.fromEntries(ids.filter((id)=>sampleValue(samples, id).trim()).map((id)=>[
            id,
            sampleValue(samples, id).trim()
        ]));
}
function validUrl(value) {
    if (value.length > builderLimits.url) return false;
    if (!/^https?:\/\/\S+$/i.test(value)) return false;
    try {
        const parsed = new URL(value);
        return Boolean(parsed.hostname) && !parsed.username && !parsed.password;
    } catch  {
        return false;
    }
}
export function buttonError(button, category) {
    if (button.type === 'COPY_CODE') {
        if (![
            'Marketing',
            'Authentication'
        ].includes(category)) return {
            field: 'type',
            message: 'Copy Code is available for marketing or authentication.'
        };
        if (!button.code.trim() || button.code.trim().length > builderLimits.code) {
            return {
                field: 'code',
                message: 'Enter a sample code of up to ' + builderLimits.code + ' characters.'
            };
        }
        return;
    }
    if (!button.label.trim() || Array.from(button.label).length > builderLimits.label) {
        return {
            field: 'label',
            message: 'Enter a button label of up to ' + builderLimits.label + ' characters.'
        };
    }
    if (button.type === 'PHONE_NUMBER' && !/^\+[1-9]\d{1,14}$/.test(button.phone.trim())) {
        return {
            field: 'phone',
            message: 'Enter an international number, e.g. +919876543210.'
        };
    }
    if (button.type === 'URL') {
        const url = button.url.trim();
        const dynamic = url.endsWith('{{1}}');
        const base = dynamic ? url.slice(0, -5) : url;
        if (/[{}]/.test(base) || !validUrl(base)) return {
            field: 'url',
            message: 'Enter an HTTP or HTTPS URL. An optional {{1}} must be at the end.'
        };
        if (dynamic && (!button.sample.trim() || !validUrl(base + button.sample.trim()))) {
            return {
                field: 'sample',
                message: 'Enter a URL example suffix.'
            };
        }
    }
}
export function buttonGroupError(buttons) {
    for (const [type, count] of [
        [
            'URL',
            2
        ],
        [
            'PHONE_NUMBER',
            1
        ],
        [
            'COPY_CODE',
            1
        ]
    ]){
        if (buttons.filter((button)=>button.type === type).length > count) {
            return 'Use at most ' + count + ' ' + buttonTypes.find((option)=>option.value === type)?.label + ' button(s).';
        }
    }
    if (buttons.length > builderLimits.buttons) return 'Use at most ' + builderLimits.buttons + ' buttons.';
    const groups = buttons.map((button)=>button.type === 'QUICK_REPLY' ? 'Q' : 'A').join('');
    if (!/^(?:Q*A*|A*Q*)$/.test(groups)) return 'Keep Quick Reply and other buttons in separate groups.';
    return '';
}
export function cleanButtons(buttons) {
    return buttons.map((button)=>{
        if (button.type === 'URL') return {
            ...button,
            sample: button.url.trim().endsWith('{{1}}') ? button.sample.trim() : ''
        };
        return button;
    });
}
