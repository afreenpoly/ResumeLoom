import 'fake-indexeddb/auto'
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { repo } from '../src/repo'
import { fresh } from '../src/model'
it('scopes local work, queued saves and conflict forks by owner', async () => {
  const a = fresh()
  a.rev = 1
  a.master.name = 'Alex'
  await repo.write('owner1', a, 0)
  await repo.mark('owner1', { enabled: true, cloud: 3, local: 0 })
  expect((await repo.read('owner2')).master.name).toBe('')
  expect(await repo.sync('owner2')).toBeUndefined()
  await expect(
    repo.write('owner1', { ...a, master: { ...a.master, name: 'Ava' } }, 0),
  ).rejects.toThrow()
  expect((await repo.conflicts('owner1'))[0].value.master.name).toBe('Ava')
  expect(await repo.conflicts('owner2')).toHaveLength(0)
  await repo.clear('owner2')
  expect((await repo.read('owner1')).master.name).toBe('Alex')
})
it('enforces real Postgres RLS for nested content and denies cross-owner writes', async () => {
  const pg = new PGlite()
  const a = crypto.randomUUID(),
    b = crypto.randomUUID()
  try {
    await pg.exec(`create role authenticated;create role anon;create schema auth;create table auth.users(id uuid primary key);
 insert into auth.users values ('${a}'),('${b}');
 create function auth.uid() returns uuid language sql stable as $$select current_setting('app.uid')::uuid$$;
 grant usage on schema auth to authenticated;`)
    await pg.exec(readFileSync('supabase/migrations/001_workspace.sql', 'utf8'))
    await pg.exec(`set role authenticated;set app.uid='${a}';
 insert into workspaces values ('${a}',1,'{"version":2,"groups":[{"title":"private"}]}')`)
    expect((await pg.query('select * from workspaces')).rows).toHaveLength(1)
    await pg.exec(`set app.uid='${b}'`)
    expect((await pg.query('select * from workspaces')).rows).toHaveLength(0)
    expect((await pg.query('delete from workspaces returning owner')).rows).toHaveLength(0)
    expect((await pg.query('update workspaces set revision=2 returning owner')).rows).toHaveLength(
      0,
    )
    await expect(
      pg.exec(`insert into workspaces values ('${a}',1,'{"version":2}')`),
    ).rejects.toThrow(/row-level security/i)
    await pg.exec(`set app.uid='${a}'`)
    await expect(pg.exec('update workspaces set revision=4')).rejects.toThrow(/revision conflict/i)
  } finally {
    await pg.close()
  }
}, 90000)
