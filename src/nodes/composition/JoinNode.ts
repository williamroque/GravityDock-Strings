import { BaseNode } from '@gravitydock/types';
import type { InputDefinition, OutputDefinition, PropertyDefinition } from '@gravitydock/types';
import { StringsCategory } from '../../category';
import { unescapeString } from '../../utils/stringUtils';

export class JoinNode extends BaseNode {
    readonly typeId = 'string-join';
    readonly displayName = 'Join';
    readonly description = 'Joins an array of strings into a single string separated by a delimiter.';
    readonly category = StringsCategory;
    readonly visible = true;

    readonly inputs: InputDefinition[] = [
        { name: 'Array', acceptsType: 'core:string-array' },
        { name: 'Delimiter', acceptsType: 'core:string' }
    ];

    readonly outputs: OutputDefinition[] = [
        { name: 'Result', outputType: 'core:string' }
    ];

    readonly properties: PropertyDefinition[] = [
        {
            name: 'delimiter',
            label: 'Delimiter',
            description: 'Delimiter to join array items with',
            type: 'string',
            defaultValue: ','
        }
    ];

    async evaluate(inputs: Record<string, any>, properties: Record<string, any>): Promise<Record<string, any>> {
        const rawArray = inputs['Array'];
        let delimiter = inputs['Delimiter'] !== undefined && inputs['Delimiter'] !== null
            ? String(inputs['Delimiter'])
            : String(properties['delimiter'] !== undefined ? properties['delimiter'] : ',');
            
        delimiter = unescapeString(delimiter);

        if (!Array.isArray(rawArray)) {
            return {
                'Result': rawArray !== undefined && rawArray !== null ? String(rawArray) : ''
            };
        }

        const stringItems = rawArray.map(item => item !== undefined && item !== null ? String(item) : '');
        return {
            'Result': stringItems.join(delimiter)
        };
    }
}
