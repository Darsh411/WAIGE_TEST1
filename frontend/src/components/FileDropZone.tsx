import { useState, useRef, useCallback } from 'react'
import AppIcon from './AppIcon'
import { UPLOAD_ACCEPT, validateUpload } from '../utils/uploads'
import './FileDropZone.css'

interface FileDropZoneProps {
  onFileSelect?: (file: File) => void
  compact?: boolean
}

export default function FileDropZone({ onFileSelect, compact }: FileDropZoneProps) {
  const [file, setFile] = useState<File | null>(null)
  const [dragging, setDragging] = useState(false)
  const [rejected, setRejected] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const handleFile = useCallback(
    (f: File) => {
      /* Checked here rather than relying on the accept attribute: a drop never
         consults accept, so this is the only gate the drag path passes. */
      const problem = validateUpload(f)
      if (problem) {
        setRejected(problem.message)
        setFile(null)
        if (inputRef.current) inputRef.current.value = ''
        return
      }
      setRejected(null)
      setFile(f)
      onFileSelect?.(f)
    },
    [onFileSelect]
  )

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      setDragging(false)
      const f = e.dataTransfer.files?.[0]
      if (f) handleFile(f)
    },
    [handleFile]
  )

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (f) handleFile(f)
  }

  const removeFile = () => {
    setFile(null)
    if (inputRef.current) inputRef.current.value = ''
  }

  if (file) {
    return (
      <div className="fdz-attached">
        <span className="fdz-name">{file.name}</span>
        <button className="fdz-remove" onClick={removeFile} aria-label="Remove file">
          ×
        </button>
      </div>
    )
  }

  return (
    <div
      className={`fdz${dragging ? ' fdz-active' : ''}${compact ? ' fdz-compact' : ''}`}
      onDragOver={(e) => {
        e.preventDefault()
        setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      onClick={() => inputRef.current?.click()}
    >
      <input
        ref={inputRef}
        type="file"
        className="fdz-input"
        accept={UPLOAD_ACCEPT}
        onChange={handleChange}
      />
      <span className="fdz-text">
        <AppIcon name="paperclip" size={12} /> Upload
      </span>      {rejected && <span className="fdz-error">{rejected}</span>}
    </div>
  )
}
