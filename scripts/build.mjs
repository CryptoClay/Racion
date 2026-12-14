import {stripTypeScriptTypes} from 'node:module';
import {readFileSync,writeFileSync} from 'node:fs';
writeFileSync('client/today.js',stripTypeScriptTypes(readFileSync('src/today.ts','utf8')));
