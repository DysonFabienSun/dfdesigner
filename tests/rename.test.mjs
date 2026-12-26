import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { createProjects, readApps } from '../src/projects.mjs';
import { createRegistry } from '../src/registry.mjs';
import { createState } from '../src/state.mjs';

test('renames and joins preserve every pass, former names, built-in keys and sidebar state', async t => {
  const scratch=path.resolve('.scratch/2026-12-26-031-sidebar-and-settings');
  await mkdir(scratch,{recursive:true});
  const data=await mkdtemp(path.join(scratch,'rename-'));
  t.after(()=>rm(data,{recursive:true,force:true}));
  const projects=createProjects(data),registry=createRegistry(data),state=createState(data);
  await projects.set({name:'Website',color:'#123456',aliases:['web-folder']});
  await registry.register('D:/fixture/a/board',{}, {project:'Website'});
  await state.setOrder(['Website','DFlow']);await state.set('collapsed','project:Website',true);
  await projects.rename('Website','DF Website');
  assert.equal((await registry.list({}))[0].project,'DF Website');
  assert.deepEqual((await state.read()).order,['DF Website','DFlow']);
  assert.deepEqual((await state.read()).collapsed,['project:DF Website']);
  assert.equal((await projects.list()).find(project => project.name === 'DF Website').color, '#123456');
  await projects.rename('DF Website', 'Website');
  assert.equal((await projects.list()).find(project => project.name === 'Website').color, '#123456');
  await projects.rename('Website', 'DF Website');
  await projects.set({name:'website',color:'#345678'});
  assert.equal((await projects.list()).find(p=>p.name==='DF Website').color,'#345678');
  await projects.rename('DFlow','Flow');
  assert.equal((await readApps(data)).dflow.name,'Flow');
  await projects.rename('Flow','DFlow');
  assert.equal((await readApps(data)).dflow.name,'DFlow');
  assert(!(await readApps(data)).dflow.formerNames.includes('DFlow'));
  await registry.register('D:/fixture/b/board',{}, {project:'DFlow'});
  await projects.rename('DF Website','DFlow');
  const passes=await registry.list({});
  assert.equal(passes.length,2);assert.equal(new Set(passes.map(p=>p.id)).size,2);
  assert(passes.every(p=>p.project==='DFlow'));
  assert.equal((await projects.list()).find(p=>p.name==='DFlow').color,'#BD423A');
  assert.equal((await registry.register('D:/fixture/c/board',{}, {project:'Website'})).project,'DFlow');
});


test('owner board name survives re-show and empty restores the agent title', async t => {
  const scratch=path.resolve('.scratch/2026-12-26-031-sidebar-and-settings');
  await mkdir(scratch,{recursive:true});const data=await mkdtemp(path.join(scratch,'board-name-'));
  t.after(()=>rm(data,{recursive:true,force:true}));
  const registry=createRegistry(data);
  const pass=await registry.register('D:/fixture/board',{}, {title:'D3 Original'});
  await registry.rename(pass.id,'Main window');
  const shown=await registry.register('D:/fixture/board',{}, {title:'D4 Other'});
  assert.equal(shown.ownerTitle,'Main window');assert.equal(shown.title,'D4 Other');
  assert.equal(shown.ownerTag,'D4');
  const revised=await registry.register('D:/fixture/board',{}, {title:'D4b Other'});
  assert.equal(revised.ownerTag,'D4b');
  await registry.rename(pass.id,'');assert.equal((await registry.get(pass.id,{})).ownerTitle,undefined);
});
