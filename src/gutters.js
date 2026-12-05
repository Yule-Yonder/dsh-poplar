export function measureGutters(frame, flow, seat) {
  if (!frame || !flow || !seat || frame.width < 1 || flow.width < 1 || flow.left < frame.left || flow.right > frame.right || seat.top <= frame.top) return null
  const gap = 16, width = 190
  if (flow.left - frame.left - gap * 2 < width || frame.right - flow.right - gap * 2 - 16 < width) return null
  const top = frame.top + gap, height = seat.top - top - gap
  if (height < 200) return null
  return { left: frame.left + gap, right: flow.right + gap, leftWidth: flow.left - frame.left - gap * 2, rightWidth: frame.right - flow.right - gap * 2 - 16, top, height }
}
