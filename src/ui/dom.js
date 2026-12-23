// Small helpers to build the page: el('div.name', { role: 'x' }, child, 'text')
export function el(tag, props, ...kids) {
  const [name, ...cls] = tag.split('.'), e = document.createElement(name || 'div'); if (cls.length) e.className = cls.join(' ')
  if (props && (props.nodeType || Array.isArray(props) || typeof props !== 'object')) { kids.unshift(props); props = null }
  for (const k in props) { const v = props[k]; if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'style') e.style.cssText = v; else e.setAttribute(k, v === true ? '' : v) }
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k)
  return e
}
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x)
