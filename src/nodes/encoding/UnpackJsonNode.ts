import { BaseNode } from '@gravitydock/types';
import type { InputDefinition, OutputDefinition, PropertyDefinition, OutputPinsValue } from '@gravitydock/types';
import { StringsCategory } from '../../category';
import {
    parseJsonInput,
    isPlainObject,
    discoverObjectOutputs,
    getByPath,
    getRootKey,
    coerceValue
} from '../../utils/jsonPath';

export class UnpackJsonNode extends BaseNode {
    readonly typeId = 'string-unpack-json';
    readonly displayName = 'Unpack JSON';
    readonly description = 'Unpacks fields from a JSON object into individual output ports in auto-discovery or pinned mode, plus remaining keys.';
    readonly category = StringsCategory;
    readonly visible = true;

    readonly inputs: InputDefinition[] = [
        { name: 'JSON', acceptsType: ['core:string', 'core:data'] }
    ];

    readonly outputs: OutputDefinition[] = [
        { name: 'Rest', outputType: 'core:data' },
        { name: 'Missing', outputType: 'core:string-array' },
        { name: 'Success', outputType: 'core:boolean' },
        { name: 'Error', outputType: 'core:string' }
    ];

    readonly properties: PropertyDefinition[] = [
        {
            name: 'fields',
            label: 'Fields',
            type: 'output-pins',
            defaultValue: { mode: 'auto', pins: [] } as OutputPinsValue,
            maxAutoOutputs: 50
        },
        {
            name: 'discoveryDepth',
            label: 'Discovery Depth',
            type: 'number',
            defaultValue: 1,
            min: 1,
            step: 1,
            description: 'Maximum object nesting depth for auto-discovered paths (1-4)'
        },
        {
            name: 'coerceTypes',
            label: 'Coerce Types',
            type: 'boolean',
            defaultValue: false,
            description: 'Attempt to coerce values to their pinned port types'
        }
    ];

    async evaluate(inputs: Record<string, any>, properties: Record<string, any>): Promise<Record<string, any>> {
        const rawPins = (properties?.['fields'] && typeof properties['fields'] === 'object')
            ? properties['fields'] as OutputPinsValue
            : { mode: 'auto' as const, pins: [] };
        const mode = rawPins.mode === 'pinned' ? 'pinned' : 'auto';
        const pins = Array.isArray(rawPins.pins) ? rawPins.pins : [];
        const depth = Math.max(1, Math.min(4, Number(properties?.['discoveryDepth'] ?? 1)));
        const shouldCoerce = Boolean(properties?.['coerceTypes']);

        const parsedResult = parseJsonInput(inputs['JSON']);
        if (!parsedResult.ok) {
            const out: Record<string, any> = {
                Rest: null,
                Missing: pins.map(p => p.name),
                Success: false,
                Error: parsedResult.error
            };
            for (const p of pins) {
                out[p.name] = null;
            }
            return out;
        }

        if (!isPlainObject(parsedResult.value)) {
            const out: Record<string, any> = {
                Rest: null,
                Missing: pins.map(p => p.name),
                Success: false,
                Error: 'Expected a JSON object'
            };
            for (const p of pins) {
                out[p.name] = null;
            }
            return out;
        }

        const root = parsedResult.value;
        const discovered = discoverObjectOutputs(root, depth, 50);
        const out: Record<string, any> = {};
        const missing: string[] = [];
        const usedRootKeys = new Set<string>();

        for (const pin of pins) {
            if (!pin?.name) continue;
            const res = getByPath(root, pin.name);
            const rootKey = getRootKey(pin.name);
            if (rootKey) usedRootKeys.add(rootKey);
            if (!res.found) {
                missing.push(pin.name);
                out[pin.name] = null;
            } else {
                out[pin.name] = shouldCoerce ? coerceValue(res.value, pin.outputType) : res.value;
            }
        }

        if (mode === 'auto') {
            for (const d of discovered) {
                if (d.name in out) continue;
                const res = getByPath(root, d.name);
                const rootKey = getRootKey(d.name);
                if (rootKey) usedRootKeys.add(rootKey);
                out[d.name] = res.found ? res.value : null;
            }
        }

        const rest: Record<string, any> = {};
        for (const [k, v] of Object.entries(root)) {
            if (!usedRootKeys.has(k)) {
                rest[k] = v;
            }
        }

        out['Rest'] = rest;
        out['Missing'] = missing;
        out['Success'] = true;
        out['Error'] = '';
        out['_discoveredOutputs'] = discovered;

        return out;
    }
}
