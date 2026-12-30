import { readdir } from 'node:fs/promises'

export const lessonsRoot = new URL('../src/content/lessons/', import.meta.url)

export async function listLessonFolders(root: URL) {
  const entries = await readdir(root, { withFileTypes: true })
  return entries
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('_'))
    .map((entry) => entry.name)
    .sort()
}
