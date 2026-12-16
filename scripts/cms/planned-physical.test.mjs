import test from 'node:test';
import assert from 'node:assert/strict';
import {plannedPhysicalRouteRecords,renderPlannedPhysicalRoute} from '../physical-pages.mjs';
import {routeRecords,renderRoute,sitemap,siteOrigin} from '../seo.mjs';

const game={slug:'pravo-na-oshibku',title:'Право на ошибку',summary:'Карточная игра',pageLayout:{qr:{enabled:true,slug:'pravo-na-oshibku',aliases:[],rules:{}}}};
const route='games/pravo-na-oshibku/physical/v1-0/001/info/';
test('the planned URL exists only for this public game with enabled rules',()=>{
 assert.equal(plannedPhysicalRouteRecords([]).length,0);
 assert.equal(plannedPhysicalRouteRecords([{...game,pageLayout:{}}]).length,0);
 assert.equal(plannedPhysicalRouteRecords([game])[0].route,route);
 assert.equal(plannedPhysicalRouteRecords([game],[{route}]).length,0);
});
test('holding page never claims manufacture, sale or a physical snapshot',()=>{
 const [rec]=plannedPhysicalRouteRecords([game]);
 const html=renderPlannedPhysicalRoute(rec,siteOrigin);
 assert.match(html,/noindex, nofollow/);
 assert.match(html,/Дата выпуска тиража: <time datetime="2026-12-25">/);
 assert.match(html,/Первый тираж №001/);
 assert.match(html,/Игра выпущена/);
 assert.match(html,/Продажи не открыты/);
 assert.doesNotMatch(html,/Плановая дата|Дата изготовления/);
 assert.match(html,/qr\/pravo-na-oshibku\//);
 assert.match(html,/legal\/#license-b/);
 assert.match(html,/legal\/#license-v/);
 assert.doesNotMatch(html,/<script\b|antemika-physical-digest|Количество изготовленных|Купить/);
 assert.ok(!sitemap([rec]).includes(route));
 assert.equal(renderRoute('',rec),html);
});

test('editorial release status/date are scoped to the first lot and never manufacture',()=>{
  const entry={...game,pageLayout:{...game.pageLayout,editionNotice:{editionKey:'v1-0',lotKey:'001',status:'announced',releaseDate:'2027-01-03'}}};
  const [rec]=plannedPhysicalRouteRecords([entry]);
  const html=renderPlannedPhysicalRoute(rec,siteOrigin);
  assert.match(html,/Готовится к выпуску/);
  assert.match(html,/<time datetime="2027-01-03">/);
  assert.doesNotMatch(html,/Дата изготовления|2026-12-25/);
  const [other]=plannedPhysicalRouteRecords([{...entry,pageLayout:{...entry.pageLayout,editionNotice:{...entry.pageLayout.editionNotice,lotKey:'002'}}}]);
  assert.match(renderPlannedPhysicalRoute(other,siteOrigin),/2026-12-25/);
});
