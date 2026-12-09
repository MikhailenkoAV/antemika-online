import test from 'node:test';
import assert from 'node:assert/strict';
import {validateGameLayout} from './game-layout.mjs';
const a={schema:1,format:'browser',sections:{rules:'Правила игры',print:'',online:'В разработке'}};
test('browser game layout roundtrips without declaring playable access',()=>assert.deepEqual(validateGameLayout(a),a));
test('rejects printing for browser, online for PnP, unknown keys and oversized rules',()=>{for(const x of [{...a,sections:{...a.sections,print:'print'}},{...a,format:'pnp'},{...a,license:'invented'},{...a,sections:{...a.sections,rules:'a'.repeat(100001)}},{...a,sections:{...a.sections,online:'\x00'}}])assert.throws(()=>validateGameLayout(x),/GAME_LAYOUT_INVALID/);});
test('existing games need no layout, empty optional content is valid',()=>{const x={schema:1,format:'unspecified',sections:{rules:'',print:'',online:''}};assert.deepEqual(validateGameLayout(x),x);});
