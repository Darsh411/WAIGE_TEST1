import './BrandLogo.css'

type BrandLogoProps = {
  className?: string
}

/**
 * The endorsement lockup (brand guidelines p.13): the "waige" wordmark leads,
 * a fixed divider separates, and PayAzzure endorses under an "A PRODUCT BY"
 * label. Waige is never shown next to PayAzzure without this byline.
 *
 * The lockup is exposed as a single image to assistive tech — the parts are
 * stylized typography (including a dotless "ı" that carries a drawn gold dot),
 * so reading the raw glyphs aloud would be worse than the label. The label
 * itself uses the wording the guidelines mandate for first mention in copy:
 * "Waige, a PayAzzure product".
 */
export default function BrandLogo({ className = '' }: BrandLogoProps) {
  return (
    <span
      className={`brand-logo ${className}`.trim()}
      role="img"
      aria-label="Waige, a PayAzzure product"
    >
      <span className="brand-waige" aria-hidden="true">
        wa<span className="brand-waige-i">ı</span>ge
      </span>

      <span className="brand-rule" aria-hidden="true" />

      <span className="brand-endorse" aria-hidden="true">
        <span className="brand-endorse-label">A product by</span>
        <span className="brand-payazzure">
          <span className="brand-logo-pay">Pay</span>
          <span className="brand-logo-azz">Azz</span>
          <span className="brand-logo-u">u</span>
          <span className="brand-logo-re">re</span>
        </span>
      </span>
    </span>
  )
}
