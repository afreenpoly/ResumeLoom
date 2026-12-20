import { extract } from './engine'
import { parseText, readFile } from './importer'
self.onmessage = async ({ data }) => {
  try {
    postMessage({
      value: data.file
        ? await readFile(data.file)
        : data.job
          ? extract(data.job)
          : parseText(data.text),
    })
  } catch (e) {
    postMessage({ error: String(e) })
  }
}
