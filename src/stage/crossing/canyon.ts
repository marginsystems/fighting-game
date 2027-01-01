import type { MovingScenery } from './deck-joinery.ts'
import type { Environment } from '../options.ts'
import * as T from 'three'
import { windArch } from './canyon-arch.ts'
import { bluffs, type Bluff } from './canyon-bluffs.ts'
import { chimneys, monuments, passLength, ravines, skyline, talus } from './canyon-ridges.ts'

interface CanyonOptions extends Partial<Environment> {
  rock: T.MeshStandardMaterialParameters
  low: boolean
}
type Belt = { row: T.Group; period: number; ratio: number }

function sandstone({ rock, blue = { value: 1 }, gain = { value: 1 } }: CanyonOptions) {
  const material = new T.MeshStandardMaterial({
    ...rock,
    vertexColors: true,
    name: 'Sandstone',
    roughness: 0.96,
    aoMap: rock.roughnessMap ?? null,
    aoMapIntensity: 0.6,
    normalScale: new T.Vector2(1.07, 1.07),
    envMapIntensity: 0.13,
  })
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { mistLight: blue, mistGain: gain, erosion: { value: material.roughnessMap } })
    s.vertexShader =
      'uniform sampler2D erosion; varying vec3 strata; varying float rimLight;\n' +
      s.vertexShader.replace(
        '#include <displacementmap_vertex>',
        `
        strata = position;
        rimLight = dot(normal,vec3(-.726,.583,.366));
        float relief = textureLod(erosion, uv, 2.).b - .5;
        transformed += normal * relief * .48;
        `,
      )
    s.fragmentShader =
      'uniform float mistLight, mistGain; varying vec3 strata; varying float rimLight;\n' +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        float d = length(vViewPosition);
        float y = strata.y + .19*sin(.38*strata.x+.11*strata.z) + .074*cos(.93*strata.z);
        float layer = smoothstep(.57,.74,cos(.74*y+.23*sin(2.3*y)));
        float silt = smoothstep(.62,.91,cos(3.3*y+.55*sin(.74*y)));
        vec3 bed = mix(vec3(1.05,.87,.79),vec3(1.27,1.18,1.05),layer);
        float mineral = .94 + .06*sin(.19*strata.x+.24*strata.z+.31*y) - .11*silt;
        float floorAir = max(-strata.y - 1.4 + .72*cos(.12*strata.x+.35*strata.z),0.);
        float depth = 1.-exp(-.0049*max(d-34.,0.)-floorAir*.018);
        vec3 sky = mix(vec3(.14,.155,.23),vec3(.68,.75,.92),smoothstep(40.,208.,d));
        vec3 scatter = mix(sky,vec3(.79,.59,.49),.4*smoothstep(1.,21.,floorAir));
        vec3 shade = mix(vec3(.29,.42,.65),vec3(1.19,1.09,.94),smoothstep(.07,.55,rimLight));
        outgoingLight = mix(outgoingLight*shade*bed*mineral,scatter*mistLight,depth)*mistGain;
        #include <opaque_fragment>`,
      )
  }
  return material
}

function repeat(row: T.Group, geometry: T.BufferGeometry, material: T.Material, period: number) {
  for (let i = -1; i <= 1; i++) {
    const mesh = new T.Mesh(geometry, material)
    mesh.name = row.name
    mesh.position.x = i * period
    row.add(mesh)
  }
}

export function createCanyon(options: CanyonOptions): MovingScenery {
  const group = new T.Group()
  const layers: Belt[] = []
  group.name = 'Painted gorge'
  const material = sandstone(options)
  let seed = 75957
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647

  function belt(name: string, period: number, ratio: number, shapes: Bluff[]) {
    const row = new T.Group()
    row.name = name
    shapes.sort((a, b) => a[0] - b[0])
    for (let i = 0; i < shapes.length; i += 7) {
      repeat(row, bluffs(random, options.low, shapes.slice(i, i + 7)), material, period)
    }
    group.add(row)
    layers.push({ row, period, ratio })
    return row
  }

  belt('Blue rim', 612, 0.14, skyline(random))
  belt('Painted towers', 566, 0.31, monuments(random))
  belt('Ravines', 510, 0.49, ravines(random))
  const archPeriod = passLength * 0.64
  const supports = chimneys(random)
  for (const shape of supports) shape[0] -= 4.8
  const near = belt('Chimneys', archPeriod, 0.64, supports)
  const arch = windArch(random, options.low)
  arch.translate(-4.8, 0, -48)
  for (let i = -1; i <= 1; i++) {
    const rock = new T.Mesh(arch, material)
    rock.name = 'Wind arch'
    rock.position.x = i * archPeriod
    near.add(rock)
  }
  belt('Broken ledges', passLength * 0.87, 0.87, talus())

  function update(distance: number) {
    for (const { row, period, ratio } of layers) {
      const offset = (distance - 101) * ratio
      row.position.x = Math.round(offset / period) * period - offset
    }
  }
  update(0)
  return { group, update }
}
