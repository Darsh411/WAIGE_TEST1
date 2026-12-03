import { useRef } from 'react'
import './ScrollTabs.css'

interface ScrollTabsProps {
  tabs: string[]
  activeTab: number
  onTabChange: (index: number) => void
}

export default function ScrollTabs({ tabs, activeTab, onTabChange }: ScrollTabsProps) {
  const scrollRef = useRef<HTMLDivElement>(null)

  const scroll = (dir: 'left' | 'right') => {
    if (!scrollRef.current) return
    scrollRef.current.scrollBy({ left: dir === 'left' ? -200 : 200, behavior: 'smooth' })
  }

  return (
    <div className="scroll-tabs">
      <div className="scroll-tabs-inner" ref={scrollRef}>
        {tabs.map((tab, i) => (
          <button
            key={tab}
            className={`scroll-tab${activeTab === i ? ' active' : ''}`}
            onClick={() => onTabChange(i)}
          >
            {tab}
          </button>
        ))}
      </div>
      <button className="scroll-tabs-arrow left" onClick={() => scroll('left')} aria-label="Scroll left">
        ‹
      </button>
      <button className="scroll-tabs-arrow right" onClick={() => scroll('right')} aria-label="Scroll right">
        ›
      </button>
    </div>
  )
}
