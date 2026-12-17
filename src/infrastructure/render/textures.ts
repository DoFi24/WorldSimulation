import * as THREE from 'three/webgpu'

export type TextureName = 'rock' | 'sand' | 'soil' | 'grass' | 'gravel' | 'snow'

export async function loadTextures(): Promise<Record<TextureName, THREE.Texture>> {
  const loader = new THREE.TextureLoader()
  const names: TextureName[] = ['rock', 'sand', 'soil', 'grass', 'gravel', 'snow']
  const entries = await Promise.all(
    names.map(async name => {
      const map = await loader.loadAsync(`assets/textures/${name}/color.jpg`)
      map.wrapS = THREE.RepeatWrapping
      map.wrapT = THREE.RepeatWrapping
      map.colorSpace = THREE.SRGBColorSpace
      map.anisotropy = 8
      return [name, map] as const
    }),
  )
  return Object.fromEntries(entries) as Record<TextureName, THREE.Texture>
}
