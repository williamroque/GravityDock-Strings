import { BaseNode } from '@gravitydock/types';
import type { InputDefinition, OutputDefinition, PropertyDefinition } from '@gravitydock/types';
import { StringsCategory } from '../../category';
import { parseJsonInput, getByPath, coerceValue } from '../../utils/jsonPath';

export class JsonGetNode extends BaseNode {
    readonly typeId = 'string-json-get';
    readonly displayName = 'JSON Get';
    readonly description = 'Reads a value from JSON text or data by dot/bracket path with optional type coercion and fallback default.';
    readonly category = StringsCategory;
    readonly visible = true;

    readonly inputs: InputDefinition[] = [
        { name: 'JSON', acceptsType: ['core:string', 'core:data'] }
    ];

    readonly outputs: OutputDefinition[] = [
        { name: 'Value', outputType: 'core:any', outputTypeProperty: 'outputType' },
        { name: 'Found', outputType: 'core:boolean' },
        { name: 'Error', outputType: 'core:string' }
    ];

    readonly properties: PropertyDefinition[] = [
        {
            name: 'path',
            label: 'Path',
            type: 'string',
            defaultValue: '',
            isPrimary: true,
            description: 'Dot/bracket path, e.g. user.name, items[0].price, items[*].id'
        },
        {
            name: 'outputType',
            label: 'Output Type',
            type: 'select',
            defaultValue: 'core:any',
            options: [
                { label: 'Any', value: 'core:any' },
                { label: 'String', value: 'core:string' },
                { label: 'Number', value: 'core:number' },
                { label: 'Boolean', value: 'core:boolean' },
                { label: 'String[]', value: 'core:string-array' },
                { label: 'Number[]', value: 'core:number-array' },
                { label: 'Array', value: 'core:array' },
                { label: 'Data', value: 'core:data' }
            ]
        },
        {
            name: 'defaultValue',
            label: 'Default Value',
            type: 'string',
            defaultValue: '',
            description: 'Optional fallback when the path is not found'
        }
    ];

    async evaluate(inputs: Record<string, any>, properties: Record<string, any>): Promise<Record<string, any>> {
        const path = String(properties?.['path'] ?? '');
        const outputType = String(properties?.['outputType'] ?? 'core:any');
        const defaultRaw = properties?.['defaultValue'];
        const hasDefault = defaultRaw !== undefined && defaultRaw !== null && String(defaultRaw) !== '';

        const parsedResult = parseJsonInput(inputs['JSON']);
        if (!parsedResult.ok) {
            const fallback = hasDefault ? coerceValue(defaultRaw, outputType) : null;
            return { Value: fallback, Found: false, Error: parsedResult.error };
        }

        const res = getByPath(parsedResult.value, path);
        if (!res.found) {
            const fallback = hasDefault ? coerceValue(defaultRaw, outputType) : null;
            return { Value: fallback, Found: false, Error: '' };
        }

        return {
            Value: outputType === 'core:any' ? res.value : coerceValue(res.value, outputType),
            Found: true,
            Error: ''
        };
    }
}
