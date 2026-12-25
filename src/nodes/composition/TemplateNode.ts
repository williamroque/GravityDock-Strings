import { BaseNode } from '@gravitydock/types';
import type { InputDefinition, OutputDefinition, PropertyDefinition } from '@gravitydock/types';
import { StringsCategory } from '../../category';

export class TemplateNode extends BaseNode {
    readonly typeId = 'string-template';
    readonly displayName = 'Template';
    readonly description = 'Interpolates input values into a text template using placeholders like {1} or {value_1}, supporting array vectorization.';
    readonly category = StringsCategory;
    readonly visible = true;
    readonly allowVectorizeAny = true;

    readonly inputs: InputDefinition[] = [
        { name: 'Value 1', acceptsType: 'core:any' }
    ];

    readonly dynamicInputs = { baseName: 'Value', acceptsType: 'core:any' };

    readonly outputs: OutputDefinition[] = [
        { name: 'Result', outputType: 'core:string' }
    ];

    readonly properties: PropertyDefinition[] = [
        {
            name: 'template',
            label: 'Template',
            description: 'Template with placeholders like {1}, {value_1}, or {Value 1}',
            type: 'text',
            defaultValue: '{1}'
        }
    ];

    async evaluate(inputs: Record<string, any>, properties: Record<string, any>): Promise<Record<string, any>> {
        const templateStr = String(properties['template'] || '');

        const renderSingle = (sliceInputs: Record<string, any>): string => {
            let res = templateStr;
            for (let i = 1; i <= 100; i++) {
                const key = 'Value ' + i;
                if (sliceInputs[key] !== undefined && sliceInputs[key] !== null) {
                    const val = typeof sliceInputs[key] === 'object' ? JSON.stringify(sliceInputs[key]) : String(sliceInputs[key]);
                    const patterns = [
                        new RegExp('\\{' + i + '\\}', 'g'),
                        new RegExp('\\{value_' + i + '\\}', 'gi'),
                        new RegExp('\\{value' + i + '\\}', 'gi'),
                        new RegExp('\\{Value\\s+' + i + '\\}', 'gi')
                    ];
                    for (const p of patterns) {
                        res = res.replace(p, val);
                    }
                }
            }
            return res;
        };

        const isExternalVector = typeof inputs['_vectorIndex'] === 'number';
        let vecLength = -1;
        let hasArray = false;
        if (!isExternalVector) {
            for (let i = 1; i <= 100; i++) {
                const key = 'Value ' + i;
                if (Array.isArray(inputs[key])) {
                    hasArray = true;
                    if (vecLength === -1 || inputs[key].length < vecLength) {
                        vecLength = inputs[key].length;
                    }
                }
            }
        }

        if (!isExternalVector && hasArray && vecLength >= 0) {
            const results: string[] = [];
            for (let idx = 0; idx < vecLength; idx++) {
                const sliceInputs: Record<string, any> = {};
                for (const [k, v] of Object.entries(inputs)) {
                    sliceInputs[k] = Array.isArray(v) ? v[idx] : v;
                }
                results.push(renderSingle(sliceInputs));
            }
            return { 'Result': results };
        }

        return { 'Result': renderSingle(inputs) };
    }
}
