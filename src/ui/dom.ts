export { clamp } from '../math.ts'

type Child = Node | string | number | false | null | undefined
type Content = Child | Child[]
type Attribute = string | number | boolean | undefined | null
type Click = (event: MouseEvent) => void
type Key = (event: KeyboardEvent) => void
interface Props {
  [name: string]: Attribute | Click | Key
  onclick?: Click
  onkeydown?: Key
}

function isNode(value: Props | Node): value is Node {
  return typeof value.nodeType === 'number'
}

export function el(tag: string, props?: Props | Content, ...kids: Content[]): HTMLElement {
  const [name, ...cls] = tag.split('.'),
    e = document.createElement(name || 'div')
  if (cls.length) e.className = cls.join(' ')
  if (props && typeof props === 'object' && !Array.isArray(props) && !isNode(props)) {
    if (props.onclick) e.addEventListener('click', props.onclick)
    if (props.onkeydown) e.addEventListener('keydown', props.onkeydown)
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false || typeof v === 'function') continue
      if (k === 'style') e.style.cssText = String(v)
      else e.setAttribute(k, v === true ? '' : String(v))
    }
  } else if (props) kids.unshift(props)
  for (const k of kids.flat()) if (k != null && k !== false) e.append(typeof k === 'number' ? String(k) : k)
  return e
}

export function element(node: Node | null): HTMLElement {
  if (!(node instanceof HTMLElement)) throw new Error('Expected an HTML element')
  return node
}
