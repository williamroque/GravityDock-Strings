import { BaseNode } from '@gravitydock/types';
import type { InputDefinition, OutputDefinition, PropertyDefinition } from '@gravitydock/types';
import { StringsCategory } from '../../category';
import { parseJsonInput, getByPath, isPlainObject, flattenObject } from '../../utils/jsonPath';

export class JsonToDataframeNode extends BaseNode {
    readonly typeId = 'string-json-to-dataframe';
    readonly displayName = 'JSON to Dataframe';
    readonly description = 'Converts a JSON array or object (optionally at a path) into a dataframe with optional nested-object flattening.';
    readonly category = StringsCategory;
    readonly visible = true;

    readonly inputs: InputDefinition[] = [
        { name: 'JSON', acceptsType: ['core:string', 'core:data'] }
    ];

    readonly outputs: OutputDefinition[] = [
        { name: 'Data', outputType: 'core:dataframe' },
        { name: 'Row Count', outputType: 'core:number' },
        { name: 'Success', outputType: 'core:boolean' },
        { name: 'Error', outputType: 'core:string' }
    ];

    readonly properties: PropertyDefinition[] = [
        {
            name: 'path',
            label: 'Path',
            type: 'string',
            defaultValue: '',
            isPrimary: true,
            description: 'Optional dot/bracket path to the array, e.g. data.items'
        },
        {
            name: 'flattenNested',
            label: 'Flatten Nested Objects',
            type: 'boolean',
            defaultValue: true,
            description: 'Flatten nested objects into dotted column names'
        }
    ];

    async evaluate(inputs: Record<string, any>, properties: Record<string, any>): Promise<Record<string, any>> {
        const path = String(properties?.['path'] ?? '').trim();
        const flattenNested = properties?.['flattenNested'] !== false;

        const parsedResult = parseJsonInput(inputs['JSON']);
        if (!parsedResult.ok) {
            return {
                Data: { __arqueroData: [], columns: [] },
                'Row Count': 0,
                Success: false,
                Error: parsedResult.error
            };
        }

        let target: unknown = parsedResult.value;
        if (path) {
            const res = getByPath(target, path);
            if (!res.found) {
                return {
                    Data: { __arqueroData: [], columns: [] },
                    'Row Count': 0,
                    Success: false,
                    Error: `Path not found: ${path}`
                };
            }
            target = res.value;
        }

        let rawRows: unknown[];
        if (Array.isArray(target)) {
            rawRows = target;
        } else if (isPlainObject(target)) {
            rawRows = [target];
        } else {
            return {
                Data: { __arqueroData: [], columns: [] },
                'Row Count': 0,
                Success: false,
                Error: 'Target value must be a JSON array or object'
            };
        }

        const columnSet = new Set<string>();
        const rows: Record<string, any>[] = rawRows.map(item => {
            if (isPlainObject(item)) {
                const row = flattenNested ? flattenObject(item) : { ...item };
                for (const k of Object.keys(row)) columnSet.add(k);
                return row;
            }
            columnSet.add('value');
            return { value: item };
        });

        const columns = Array.from(columnSet);
        const normalizedRows = rows.map(row => {
            const r: Record<string, any> = {};
            for (const col of columns) {
                r[col] = col in row ? row[col] : null;
            }
            return r;
        });

        return {
            Data: { __arqueroData: normalizedRows, columns },
            'Row Count': normalizedRows.length,
            Success: true,
            Error: ''
        };
    }
}
