interface DeclarationBlockProps {
  text: string
  agreed: boolean
  onAgreeChange: (agreed: boolean) => void
  onSubmit: () => void
  disabled?: boolean
}

export default function DeclarationBlock({
  text,
  agreed,
  onAgreeChange,
  onSubmit,
  disabled,
}: DeclarationBlockProps) {
  return (
    <>
      <div className="g-card-body">
        <p className="declaration-text">{text}</p>
      </div>
      <div className="declaration-footer">
        <label className="declaration-agree">
          <input
            type="checkbox"
            className="declaration-checkbox"
            checked={agreed}
            onChange={(e) => onAgreeChange(e.target.checked)}
          />
          <span>I Agree</span>
        </label>
        <button
          type="button"
          className="cta-btn declaration-submit"
          disabled={!agreed || disabled}
          onClick={onSubmit}
        >
          Submit
        </button>
      </div>
    </>
  )
}
