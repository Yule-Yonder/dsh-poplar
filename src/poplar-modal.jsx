import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

const CLOSE_MS = 150

/**
 * 白杨模态容器：portal 到 body 的居中独立窗口，所有学习面板共用。
 *
 * - size：'large'（图谱/日历）| 'medium'（闪卡/追加知识）| 'small'（暂存表单）
 * - 关闭四通道：Escape、点击遮罩、× 按钮、外部调用 onClose；出场先播 150ms 退场动画再卸载
 * - 焦点：打开时聚焦关闭钮（安全操作优先），Tab 在窗内循环，关闭后焦点回触发按钮
 * - 不用 <dialog>：与项目既有 div + fixed 结构保持一致
 */
export function PoplarModal({ size = 'medium', icon, title, subtitle, onClose, children, footer, labelledBy }) {
  const [closing, setClosing] = useState(false)
  const containerRef = useRef(null)
  const triggerRef = useRef(null)
  const closingRef = useRef(false)
  const requestClose = () => {
    if (closingRef.current) return
    closingRef.current = true
    setClosing(true)
  }
  useEffect(() => {
    triggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const closeButton = containerRef.current?.querySelector('.poplar-modal-close')
    closeButton?.focus()
    return () => { if (triggerRef.current?.isConnected) triggerRef.current.focus() }
  }, [])
  useEffect(() => {
    if (!closing) return undefined
    const timer = setTimeout(onClose, CLOSE_MS)
    return () => clearTimeout(timer)
  }, [closing, onClose])
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        requestClose()
        return
      }
      if (event.key !== 'Tab' || !containerRef.current) return
      const items = [...containerRef.current.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')]
        .filter((element) => !element.disabled && element.offsetParent !== null)
      if (!items.length) return
      const first = items[0]
      const last = items[items.length - 1]
      if (event.shiftKey && document.activeElement === first) { last.focus(); event.preventDefault() }
      else if (!event.shiftKey && document.activeElement === last) { first.focus(); event.preventDefault() }
    }
    document.addEventListener('keydown', onKeyDown, true)
    return () => document.removeEventListener('keydown', onKeyDown, true)
  }, [])
  return createPortal(<div className="poplar-modal-overlay" data-closing={closing || undefined}
    onMouseDown={(event) => { if (event.target === event.currentTarget) requestClose() }}>
    <section ref={containerRef} className="poplar-modal" data-size={size} data-closing={closing || undefined}
      role="dialog" aria-modal="true" aria-labelledby={labelledBy}>
      <header className="poplar-modal-head">
        {icon && <span className="poplar-modal-emblem" aria-hidden="true">{icon}</span>}
        <div className="poplar-modal-title">
          <strong id={labelledBy}>{title}</strong>
          {subtitle && <span>{subtitle}</span>}
        </div>
        <button type="button" className="poplar-dock-close poplar-modal-close" aria-label="关闭窗口" onClick={requestClose}>×</button>
      </header>
      <div className="poplar-modal-body">{children}</div>
      {footer && <footer className="poplar-modal-foot">{footer}</footer>}
    </section>
  </div>, document.body)
}

/** 画板等内容的原尺寸二级浮层（在模态之内再浮一层，四向滚动查看大图）。 */
export function PoplarLightbox({ src, alt, onClose }) {
  useEffect(() => {
    const onKeyDown = (event) => { if (event.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKeyDown, true)
    return () => document.removeEventListener('keydown', onKeyDown, true)
  }, [onClose])
  return createPortal(<div className="poplar-lightbox" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <button type="button" className="poplar-dock-close poplar-lightbox-close" aria-label="收起原尺寸画板" onClick={onClose}>×</button>
    <img src={src} alt={alt} />
  </div>, document.body)
}
