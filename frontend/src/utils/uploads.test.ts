import { describe, expect, it } from 'vitest'
import {
  MAX_UPLOAD_BYTES,
  UPLOAD_ACCEPT,
  validateUpload,
} from './uploads'

/** A File of a given name and size, without allocating the bytes. */
const fileOf = (name: string, size = 1024): File => {
  const f = new File(['x'], name)
  Object.defineProperty(f, 'size', { value: size })
  return f
}

describe('validateUpload — PDF only', () => {
  it('accepts a PDF', () => {
    expect(validateUpload(fileOf('receipt.pdf'))).toBeNull()
  })

  it('matches the extension case-insensitively', () => {
    expect(validateUpload(fileOf('SCAN.PDF'))).toBeNull()
    expect(validateUpload(fileOf('Scan.Pdf'))).toBeNull()
  })

  /* Images and Office files were accepted until forms were restricted to a
     single archivable format. They are ordinary-looking attachments, so each
     is pinned here rather than covered by the executable cases below. */
  it.each([
    'scan.jpg',
    'photo.jpeg',
    'proof.png',
    'bill.webp',
    'shot.heic',
    'form.doc',
    'form.docx',
    'sheet.xls',
    'sheet.xlsx',
    'notes.txt',
    'scan.tiff',
  ])('rejects %s', (name) => {
    expect(validateUpload(fileOf(name))?.message).toContain(
      'not an accepted file type'
    )
  })

  it.each(['payload.exe', 'script.sh', 'archive.zip', 'page.html', 'lib.dll'])(
    'rejects %s',
    (name) => {
      expect(validateUpload(fileOf(name))?.message).toContain(
        'not an accepted file type'
      )
    }
  )

  it('rejects a file with no extension at all', () => {
    expect(validateUpload(fileOf('README'))?.message).toContain(
      'not an accepted file type'
    )
  })

  it('rejects a double extension whose real suffix is executable', () => {
    // The dangerous case: looks like a PDF in a truncated UI, runs as .exe.
    expect(validateUpload(fileOf('invoice.pdf.exe'))?.message).toContain(
      'not an accepted file type'
    )
  })

  it('accepts a double extension that genuinely ends in .pdf', () => {
    expect(validateUpload(fileOf('invoice.2026.pdf'))).toBeNull()
  })

  it('names PDF in the rejection, so the user knows what to attach', () => {
    expect(validateUpload(fileOf('photo.png'))?.message).toContain(
      'Attach a PDF file'
    )
  })

  it('accepts a file exactly on the size limit', () => {
    expect(validateUpload(fileOf('big.pdf', MAX_UPLOAD_BYTES))).toBeNull()
  })

  it('rejects a file over the size limit, naming the limit', () => {
    const problem = validateUpload(fileOf('huge.pdf', MAX_UPLOAD_BYTES + 1))
    expect(problem?.message).toContain('The limit is 5MB')
  })
})

describe('UPLOAD_ACCEPT', () => {
  it('offers PDF to the picker by both extension and MIME type', () => {
    expect(UPLOAD_ACCEPT).toContain('.pdf')
    expect(UPLOAD_ACCEPT).toContain('application/pdf')
  })

  it('offers nothing else', () => {
    for (const ext of ['.jpg', '.png', '.docx', '.xlsx', '.exe']) {
      expect(UPLOAD_ACCEPT).not.toContain(ext)
    }
  })
})
