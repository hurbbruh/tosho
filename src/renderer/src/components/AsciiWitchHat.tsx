interface AsciiWitchHatProps {
  className?: string
}

export function AsciiWitchHat({ className }: AsciiWitchHatProps) {
  return (
    <div className={`art-placeholder ascii-hat ${className ?? ''}`} aria-hidden="true">
      <span>Artwork placeholder</span>
    </div>
  )
}
