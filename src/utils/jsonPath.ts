import type { OutputDefinition } from '@gravitydock/types';

export type PathToken = string | number | '*';

export function isPlainObject(val: unknown): val is Record<string, any> {
    return val !== null && typeof val === 'object' && !Array.isArray(val);
}

export function parseJsonInput(raw: unknown): { ok: true; value: unknown } | { ok: false; error: string } {
    if (raw === undefined || raw === null) {
        return { ok: false, error: 'Input is empty' };
    }
    if (typeof raw === 'string') {
        const trimmed = raw.trim();
        if (!trimmed) {
            return { ok: false, error: 'Input is empty' };
        }
        try {
            return { ok: true, value: JSON.parse(trimmed) };
        } catch (err: any) {
            return { ok: false, error: err && err.message ? String(err.message) : 'Invalid JSON' };
        }
    }
    return { ok: true, value: raw };
}

export function parsePath(path: string): PathToken[] {
    const tokens: PathToken[] = [];
    const trimmed = path.trim();
    if (!trimmed) return tokens;

    let i = 0;
    const len = trimmed.length;
    while (i < len) {
        if (trimmed[i] === '.') {
            i++;
            continue;
        }
        if (trimmed[i] === '[') {
            i++;
            if (i < len && (trimmed[i] === "'" || trimmed[i] === '"')) {
                const quote = trimmed[i++];
                let key = '';
                while (i < len && trimmed[i] !== quote) {
                    if (trimmed[i] === '\\' && i + 1 < len) {
                        key += trimmed[i + 1];
                        i += 2;
                    } else {
                        key += trimmed[i++];
                    }
                }
                if (i < len && trimmed[i] === quote) i++;
                if (i < len && trimmed[i] === ']') i++;
                tokens.push(key);
            } else {
                let inner = '';
                while (i < len && trimmed[i] !== ']') {
                    inner += trimmed[i++];
                }
                if (i < len && trimmed[i] === ']') i++;
                const t = inner.trim();
                if (t === '*') {
                    tokens.push('*');
                } else if (/^\d+$/.test(t)) {
                    tokens.push(parseInt(t, 10));
                } else if (t) {
                    tokens.push(t);
                }
            }
            continue;
        }
        let key = '';
        while (i < len && trimmed[i] !== '.' && trimmed[i] !== '[') {
            key += trimmed[i++];
        }
        if (key) {
            tokens.push(key);
        }
    }

    return tokens;
}

export function getRootKey(path: string): string | null {
    const tokens = parsePath(path);
    if (tokens.length === 0) return null;
    return typeof tokens[0] === 'string' ? tokens[0] : null;
}

function resolveTokens(current: unknown, tokens: PathToken[], index: number): { found: boolean; value: unknown } {
    if (index >= tokens.length) {
        return { found: true, value: current };
    }
    const token = tokens[index];
    if (token === '*') {
        if (!Array.isArray(current)) return { found: false, value: undefined };
        const projected: unknown[] = [];
        let anyFound = false;
        for (const item of current) {
            const res = resolveTokens(item, tokens, index + 1);
            if (res.found) {
                anyFound = true;
                projected.push(res.value);
            } else {
                projected.push(null);
            }
        }
        return anyFound ? { found: true, value: projected } : { found: false, value: undefined };
    }
    if (typeof token === 'number') {
        if (!Array.isArray(current) || token < 0 || token >= current.length) {
            return { found: false, value: undefined };
        }
        return resolveTokens(current[token], tokens, index + 1);
    }
    if (current === null || current === undefined || typeof current !== 'object') {
        return { found: false, value: undefined };
    }
    if (!Object.prototype.hasOwnProperty.call(current, token)) {
        return { found: false, value: undefined };
    }
    return resolveTokens((current as Record<string, any>)[token], tokens, index + 1);
}

export function getByPath(obj: unknown, path: string): { found: boolean; value: unknown } {
    const tokens = parsePath(path);
    if (tokens.length === 0) {
        return { found: true, value: obj };
    }
    return resolveTokens(obj, tokens, 0);
}

export function formatPathSegment(parent: string, key: string): string {
    const needsBracket = /[.\[\]'"\s]/.test(key);
    const segment = needsBracket
        ? `['${key.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}']`
        : key;
    if (!parent) return segment;
    return needsBracket ? `${parent}${segment}` : `${parent}.${segment}`;
}

export function inferOutputType(val: unknown): string {
    if (val === null || val === undefined) return 'core:any';
    if (typeof val === 'string') return 'core:string';
    if (typeof val === 'number') return 'core:number';
    if (typeof val === 'boolean') return 'core:boolean';
    if (Array.isArray(val)) {
        let elemType: string | null = null;
        for (const item of val) {
            if (item === null || item === undefined) continue;
            const t = typeof item;
            if (t !== 'string' && t !== 'number' && t !== 'boolean') {
                return 'core:array';
            }
            if (elemType === null) {
                elemType = t;
            } else if (elemType !== t) {
                return 'core:array';
            }
        }
        if (elemType === 'string') return 'core:string-array';
        if (elemType === 'number') return 'core:number-array';
        if (elemType === 'boolean') return 'core:boolean-array';
        return 'core:array';
    }
    if (isPlainObject(val)) return 'core:data';
    return 'core:any';
}

export function discoverObjectOutputs(
    obj: Record<string, any>,
    maxDepth = 1,
    maxFields = 50
): OutputDefinition[] {
    const outputs: OutputDefinition[] = [];
    const safeDepth = Math.max(1, Math.min(4, Math.floor(maxDepth || 1)));
    const safeMax = Math.max(1, Math.floor(maxFields || 50));

    const walk = (current: Record<string, any>, prefix: string, depth: number) => {
        for (const [key, val] of Object.entries(current)) {
            if (outputs.length >= safeMax) return;
            const path = formatPathSegment(prefix, key);
            if (depth < safeDepth && isPlainObject(val) && Object.keys(val).length > 0) {
                walk(val, path, depth + 1);
            } else {
                outputs.push({ name: path, outputType: inferOutputType(val) });
            }
        }
    };

    walk(obj, '', 1);
    return outputs;
}

export function coerceValue(val: unknown, targetType: string): unknown {
    if (val === undefined || val === null) return null;
    if (!targetType || targetType === 'core:any' || targetType === 'core:data') return val;
    if (targetType === 'core:string') {
        if (typeof val === 'string') return val;
        if (typeof val === 'object') return JSON.stringify(val);
        return String(val);
    }
    if (targetType === 'core:number') {
        if (typeof val === 'number') return Number.isFinite(val) ? val : null;
        if (typeof val === 'boolean') return val ? 1 : 0;
        if (typeof val === 'string' && val.trim() !== '') {
            const n = Number(val);
            return Number.isFinite(n) ? n : null;
        }
        return null;
    }
    if (targetType === 'core:boolean') {
        if (typeof val === 'boolean') return val;
        if (typeof val === 'number') return val !== 0;
        if (typeof val === 'string') {
            const s = val.trim().toLowerCase();
            if (s === 'true' || s === '1') return true;
            if (s === 'false' || s === '0' || s === '') return false;
        }
        return null;
    }
    if (targetType === 'core:array' || targetType.endsWith('-array')) {
        return Array.isArray(val) ? val : [val];
    }
    return val;
}

export function flattenObject(obj: Record<string, any>, prefix = '', out: Record<string, any> = {}): Record<string, any> {
    for (const [key, val] of Object.entries(obj)) {
        const colName = prefix ? `${prefix}.${key}` : key;
        if (isPlainObject(val) && Object.keys(val).length > 0) {
            flattenObject(val, colName, out);
        } else {
            out[colName] = val;
        }
    }
    return out;
}
