import type { ButtonHTMLAttributes, ReactNode } from 'react'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode
  variant?: 'primary' | 'secondary'
}

const Button = ({ children, variant = 'primary', ...rest }: ButtonProps) => {
  return (
    <button className={`btn btn-${variant}`} {...rest}>
      {children}
    </button>
  )
}

export default Button
