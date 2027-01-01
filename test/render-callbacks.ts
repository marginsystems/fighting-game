import { WebGLRenderer } from 'three'

export const renderer = new Proxy(WebGLRenderer.prototype, {
  get() {
    throw new Error('Unexpected WebGL access from a render callback')
  },
})
