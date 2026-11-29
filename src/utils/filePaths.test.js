import assert from 'node:assert/strict'
import { test } from 'node:test'
import { normalizeIngestPath, prepareLocalFiles, prepareAnalysisFiles, collectDroppedFiles } from './filePaths.js'

const fakeFile = (name, content, options = {}) => ({
  name,
  size: content.length,
  webkitRelativePath: options.webkitRelativePath || '',
  fullPath: options.fullPath || '',
  text: async () => content,
})

test('normalizeIngestPath handles Windows and Unix separators consistently', () => {
  assert.equal(normalizeIngestPath('src\\components\\App.jsx'), 'src/components/App.jsx')
  assert.equal(normalizeIngestPath('./src/components/App.jsx'), 'src/components/App.jsx')
  assert.equal(normalizeIngestPath('/src/App.jsx'), 'src/App.jsx')
  assert.equal(normalizeIngestPath('C:\\repo\\src\\App.jsx'), 'repo/src/App.jsx')
})

test('normalizeIngestPath rejects traversal and absolute drive paths', () => {
  assert.equal(normalizeIngestPath('../App.jsx'), null)
  assert.equal(normalizeIngestPath('src/../../App.jsx'), null)
  assert.equal(normalizeIngestPath('C:evil/App.jsx'), null)
})

test('prepareLocalFiles preserves nested directories and duplicate basenames', () => {
  const files = [
    fakeFile('index.js', 'a', { webkitRelativePath: 'repo/src/index.js' }),
    fakeFile('index.js', 'b', { webkitRelativePath: 'repo/src/components/index.js' }),
    fakeFile('App.jsx', 'c', { webkitRelativePath: 'repo/src/App.jsx' }),
  ]
  const { prepared, errors } = prepareLocalFiles(files)
  assert.equal(errors.length, 0)
  assert.deepEqual(prepared.map(p => p.path), [
    'src/index.js',
    'src/components/index.js',
    'src/App.jsx',
  ])
})

test('prepareLocalFiles skips empty, unsafe and duplicate canonical paths', () => {
  const { prepared, errors } = prepareLocalFiles([
    fakeFile('a.js', 'x', { webkitRelativePath: 'repo/a.js' }),
    fakeFile('a.js', 'y', { webkitRelativePath: 'repo/a.js' }),
    fakeFile('empty.js', ''),
    fakeFile('bad.js', 'z', { webkitRelativePath: '../bad.js' }),
  ])
  assert.equal(prepared.length, 1)
  assert.equal(errors.length, 3)
})

test('collectDroppedFiles preserves folder hierarchy from drag-and-drop entries', async () => {
  const file = { name: 'App.jsx', size: 4, text: async () => 'code' }
  const entry = {
    isDirectory: true,
    name: 'src',
    createReader: () => {
      let sent = false
      return {
        readEntries: (resolve) => {
          if (sent) {
            resolve([])
            return
          }
          sent = true
          resolve([{ isFile: true, name: 'App.jsx', file: done => done(file) }])
        },
      }
    },
  }
  const result = await collectDroppedFiles({ items: [{ webkitGetAsEntry: () => entry }] })
  assert.equal(result.length, 1)
  assert.equal(result[0].fullPath, 'src/App.jsx')
})

test('prepareAnalysisFiles emits canonical path fields for both engines', async () => {
  const { prepared } = prepareLocalFiles([fakeFile('App.jsx', 'code', { webkitRelativePath: 'repo/src/App.jsx' })])
  const result = await prepareAnalysisFiles(prepared)
  assert.equal(result[0].name, 'repo/src/App.jsx')
  assert.equal(result[0].path, 'repo/src/App.jsx')
  assert.equal(result[0].fullPath, 'repo/src/App.jsx')
  assert.equal(result[0].content, 'code')
})
