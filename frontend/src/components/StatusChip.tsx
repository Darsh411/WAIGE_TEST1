interface StatusChipProps {
  label: string
  variant: 'ok' | 'warn' | 'err' | 'muted'
}

export default function StatusChip({ label, variant }: StatusChipProps) {
  return <span className={`chip chip-${variant}`}>{label}</span>
}
