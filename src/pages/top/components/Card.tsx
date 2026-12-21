/** @format */

import {FC, ReactNode} from "react"
import classNames from "classnames"

interface IProps {
  title: string
  className?: string
  children?: ReactNode
}
const Card: FC<IProps> = (props) => {
  const {children, title, className} = props
  return (
    <div className={classNames("bg-[var(--surface)] rounded-[20px] p-[16px]", className)}>
      <div className="text-[32px] font-[600]  mb-[20px] text-[var(--text-brand)]">{title}</div>
      {children}
    </div>
  )
}

export default Card
