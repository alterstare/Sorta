import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { openDb, type Db } from '../src/core/db'
import { folderClause, folderCounts, libraryFolders } from '../src/core/library'

let dir: string
let db: Db
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'sorta-'))
  db = openDb(join(dir, 'sorta.db'))
})
afterEach(() => {
  db.close()
  rmSync(dir, { recursive: true, force: true })
})

const src = join('C:', 'pics')
const inner = join(src, 'inner')
const org = join('C:', 'sorted')
const add = (path: string): void => {
  db.prepare("INSERT INTO images (path, sha256, rating, kind, imported_at) VALUES (?, ?, 'general', 'character', 0)").run(path, path)
}
const shown = (hidden: string[]): string[] => {
  const c = folderClause([src, inner, org], hidden)
  return (db.prepare(`SELECT path FROM images i${c ? ` WHERE ${c}` : ''} ORDER BY path`).all() as { path: string }[]).map((r) => r.path)
}

describe('폴더 분류', () => {
  beforeEach(() => {
    add(join(src, 'a.png'))
    add(join(inner, 'b.png'))
    add(join(org, 'Game', 'c.png'))
    add(join('D:', 'elsewhere', 'd.png'))
    add(join('C:', 'pics2', 'e.png')) // a name sharing the folder's prefix is not inside it
  })

  it('lists the folders once and counts each picture in its deepest folder', () => {
    expect(libraryFolders({ sourceDirs: [src, inner, src + '\\'], organizeDir: org })).toEqual([src, inner, org])
    expect(folderCounts(db, [src, inner, org])).toEqual([
      { path: src, count: 1 },
      { path: inner, count: 1 },
      { path: org, count: 1 },
      { path: '', count: 2 }
    ])
  })

  it('hides the unticked folders; a ticked folder inside a hidden one stays', () => {
    expect(folderClause([src, org], [])).toBe('')
    expect(shown([src])).toEqual([join('C:', 'pics2', 'e.png'), join(inner, 'b.png'), join(org, 'Game', 'c.png'), join('D:', 'elsewhere', 'd.png')])
    expect(shown([src, inner, org])).toEqual([join('C:', 'pics2', 'e.png'), join('D:', 'elsewhere', 'd.png')])
    expect(shown([''])).toEqual([join(src, 'a.png'), join(inner, 'b.png'), join(org, 'Game', 'c.png')])
  })
})
