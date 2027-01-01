import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Scene } from 'three'
import { Optics, type OpticalRenderer } from '../src/view/optics.ts'

function renderer(samples: (format: number) => readonly number[], seen: boolean[] = []): OpticalRenderer {
  return {
    getContext: () => ({
      RGBA16F: 1,
      DEPTH_COMPONENT24: 2,
      RENDERBUFFER: 3,
      SAMPLES: 4,
      getInternalformatParameter: (_target, format) => samples(format),
      drawElements() {},
      drawArrays() {},
    }),
    shadowMap: { autoUpdate: true },
    info: { render: { triangles: 0 } },
    setRenderTarget() {},
    clear() {},
    render(scene) {
      seen.push(scene.matrixWorldAutoUpdate)
    },
  }
}

test('the floor mirror follows the main image through resize, with MSAA or supersampling', () => {
  for (const supported of [true, false]) {
    const optics = new Optics(renderer((format) => (supported || format === 1 ? [4] : [])))
    for (const [w, h] of [
      [1280, 720],
      [393, 851],
    ]) {
      optics.size(w, h)
      const scale = supported ? 1 : 2
      for (const target of [optics.main, optics.mirror]) {
        assert.deepEqual([target.width, target.height, target.samples], [w * scale, h * scale, supported ? 4 : 0])
      }
    }
    optics.dispose()
  }
})

test('phones: the mirror is half as wide and high, and nothing is drawn larger than the screen', () => {
  for (const [has, samples] of [
    [[2, 4], 2],
    [[4], 0],
    [[], 0],
  ] as const) {
    const optics = new Optics(
      renderer(() => has),
      { samples: 2, light: true },
    )
    optics.size(645, 1397)
    assert.deepEqual([optics.main.width, optics.main.height, optics.main.samples], [645, 1397, samples])
    assert.deepEqual([optics.mirror.width, optics.mirror.height], [323, 699])
    optics.dispose()
  }
})

test('a computer that cannot hold the full picture mirrors half as much, any other one everything', () => {
  const optics = new Optics(renderer(() => [4])),
    size = () => [optics.main.width, optics.main.height, optics.mirror.width, optics.mirror.height]
  optics.size(1920, 1080)
  assert.deepEqual(size(), [1920, 1080, 1920, 1080])
  optics.size(1728, 972, true)
  assert.deepEqual(size(), [1728, 972, 864, 486])
  optics.size(1920, 1080)
  assert.deepEqual(size(), [1920, 1080, 1920, 1080])
  optics.dispose()
})

test('the main picture does not work out again where everything stands, the mirror has just done it', () => {
  const seen: boolean[] = [],
    optics = new Optics(renderer(() => [4], seen)),
    scene = new Scene(),
    cam = new PerspectiveCamera()
  cam.position.y = 1
  cam.updateMatrixWorld()
  optics.draw(scene, cam, { visible: true })
  assert.deepEqual(seen, [true, false])
  assert.equal(scene.matrixWorldAutoUpdate, true)
  seen.length = 0
  optics.draw(scene, cam, null)
  assert.deepEqual(seen, [true])
  optics.dispose()
})

test('phones: two pictures of the film share a mirror, one that was only prepared shares nothing', () => {
  const drawn: string[] = []
  const gl = renderer(() => [4])
  gl.setRenderTarget = (target) => {
    drawn.push(target === optics.mirror ? 'mirror' : 'main')
  }
  const optics = new Optics(gl, { samples: 0, light: true })
  const scene = new Scene()
  const cam = new PerspectiveCamera()
  const ground = { visible: true }
  const picture = (steady: boolean) => {
    drawn.length = 0
    optics.draw(scene, cam, ground, steady)
    return drawn.join(' ')
  }
  cam.position.y = 1
  assert.equal(picture(true), 'mirror main')
  assert.equal(picture(true), 'main')
  assert.equal(picture(true), 'mirror main')
  assert.equal(picture(false), 'mirror main')
  assert.equal(picture(true), 'mirror main', 'what was prepared is not shown')
  assert.equal(picture(true), 'main')
  optics.dispose()
})
