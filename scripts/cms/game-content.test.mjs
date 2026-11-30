import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseContent} from './game-content.mjs';
const fh=['feature_id','title','description','sort_order','publish'];
const ph=['block_id','edition_id','format_id','block_type','content','sort_order','publish'];
test('features are ordered and unpublished rows excluded',()=>assert.deepEqual(parseContent([fh,['b','B','B',2,true],['a','A','A',1,true],['c','C','C',0,false]],'features').map(x=>x.id),['a','b']));
test('duplicate feature identifiers rejected',()=>assert.throws(()=>parseContent([fh,['a','A','A',1,true],['a','B','B',2,false]],'features')));
test('print tables must be rectangular',()=>assert.throws(()=>parseContent([ph,['a','e1','pnp','table','[["a","b"],["c"]]',1,true]],'print')));
test('unsafe links rejected',()=>assert.throws(()=>parseContent([ph,['a','e1','pnp','link','{"label":"A","url":"javascript:alert(1)"}',1,true]],'print')));
test('print blocks preserve edition binding and omit unpublished',()=>assert.deepEqual(parseContent([ph,['a','e1','pnp','list','["A","B"]',1,true],['b','e2','pnp','paragraph','Hidden',2,false]],'print'),[{id:'a',editionId:'e1',formatId:'pnp',type:'list',content:['A','B'],order:1}]));

test('versioned edition IDs with dots are accepted without loosening block IDs',()=>{
 const row=['print-settings','game-1.0','pnp','table','[["Paper","A4"]]',1,true];
 assert.equal(parseContent([ph,row],'print')[0].editionId,'game-1.0');
 assert.deepEqual(parseContent([ph,[...row.slice(0,6),false]],'print'),[]);
 assert.throws(()=>parseContent([ph,['print.settings',...row.slice(1)]],'print'));
 assert.throws(()=>parseContent([ph,[row[0],'../game',...row.slice(2)]],'print'));
});
