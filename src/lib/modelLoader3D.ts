import * as THREE from 'three';
import { ThreeMFLoader } from 'three/examples/jsm/loaders/3MFLoader.js';
import { unzipSync } from 'fflate';

export const MAX_3D_FILE_BYTES = 25 * 1024 * 1024; // 25 MB upload cap
const MAX_UNZIPPED_3MF_BYTES = 60 * 1024 * 1024; // 60 MB cumulative unzipped cap (zip-bomb guard)
const MAX_3MF_MODEL_ENTRIES = 64;
const MAX_TRIANGLES = 2_000_000;

export interface LoadedPart {
  id: string;
  label: string;
  group: THREE.Group;
}

export interface LoadedModelResult {
  root: THREE.Group;
  parts: LoadedPart[];
}

function disposeMaterialList(mat: THREE.Material | THREE.Material[] | undefined, keep: THREE.Material): void {
  if (!mat) return;
  const list = Array.isArray(mat) ? mat : [mat];
  for (const m of list) {
    if (m && m !== keep) {
      const std = m as THREE.MeshStandardMaterial;
      std.map?.dispose();
      std.normalMap?.dispose();
      std.roughnessMap?.dispose();
      std.metalnessMap?.dispose();
      m.dispose();
    }
  }
}

/** Apply live material cleanly to every mesh in an Object3D tree, disposing replaced materials */
function applyMaterialToAllMeshes(obj: THREE.Object3D, material: THREE.Material): number {
  let count = 0;
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const mesh = child as THREE.Mesh;
      if (mesh.geometry) {
        if (!mesh.geometry.attributes.normal) {
          mesh.geometry.computeVertexNormals();
        }
        if (mesh.geometry.attributes.color) {
          mesh.geometry.deleteAttribute('color');
        }
      }
      disposeMaterialList(mesh.material, material);
      mesh.material = material;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      count++;
    }
  });
  return count;
}

/** Parse a 3MF XML .model string into a THREE.Group (handles multiple objects & triangles) */
function parseModelXmlToMeshes(xmlText: string, material: THREE.Material): THREE.Group[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  const objectEls = Array.from(doc.getElementsByTagName('object'));
  const groups: THREE.Group[] = [];

  for (const objEl of objectEls) {
    const meshNodes = Array.from(objEl.getElementsByTagName('mesh'));
    if (meshNodes.length === 0) continue;

    const positions: number[] = [];
    for (const meshEl of meshNodes) {
      const vertexEls = Array.from(meshEl.getElementsByTagName('vertex'));
      const verts: [number, number, number][] = vertexEls.map((v) => [
        parseFloat(v.getAttribute('x') || '0'),
        parseFloat(v.getAttribute('y') || '0'),
        parseFloat(v.getAttribute('z') || '0'),
      ]);
      const triEls = Array.from(meshEl.getElementsByTagName('triangle'));
      if (triEls.length > MAX_TRIANGLES) {
        throw new Error('El modelo supera el límite máximo de triángulos permitido.');
      }
      for (const tri of triEls) {
        const v1 = verts[parseInt(tri.getAttribute('v1') || '0', 10)];
        const v2 = verts[parseInt(tri.getAttribute('v2') || '0', 10)];
        const v3 = verts[parseInt(tri.getAttribute('v3') || '0', 10)];
        if (v1 && v2 && v3) {
          positions.push(v1[0], v1[1], v1[2], v2[0], v2[1], v2[2], v3[0], v3[1], v3[2]);
        }
      }
    }

    if (positions.length >= 9) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const g = new THREE.Group();
      g.name = objEl.getAttribute('name') || '';
      g.add(mesh);
      groups.push(g);
    }
  }

  return groups;
}

/** Check if two XZ footprints overlap significantly (> 20% of smaller footprint) */
function boxesOverlapXZ(a: THREE.Box3, b: THREE.Box3): boolean {
  const overlapX = Math.max(0, Math.min(a.max.x, b.max.x) - Math.max(a.min.x, b.min.x));
  const overlapZ = Math.max(0, Math.min(a.max.z, b.max.z) - Math.max(a.min.z, b.min.z));
  const overlapArea = overlapX * overlapZ;
  if (overlapArea <= 0) return false;

  const areaA = Math.max(1e-6, (a.max.x - a.min.x) * (a.max.z - a.min.z));
  const areaB = Math.max(1e-6, (b.max.x - b.min.x) * (b.max.z - b.min.z));
  return overlapArea / Math.min(areaA, areaB) > 0.2;
}

/**
 * Keeps relative build-plate offsets intact when parts do not overlap.
 * If multiple plates/objects share the same origin and overlap, arranges them neatly in an XZ grid.
 */
function arrangePartsIfOverlapping(parts: THREE.Group[]): void {
  if (parts.length < 2) return;

  const boxes = parts.map((p) => {
    p.updateMatrixWorld(true);
    return new THREE.Box3().setFromObject(p);
  });

  let hasOverlap = false;
  for (let i = 0; i < boxes.length && !hasOverlap; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      if (boxesOverlapXZ(boxes[i], boxes[j])) {
        hasOverlap = true;
        break;
      }
    }
  }

  if (!hasOverlap) return;

  const sizes = boxes.map((b) => {
    const s = new THREE.Vector3();
    b.getSize(s);
    return s;
  });

  const maxX = Math.max(...sizes.map((s) => s.x), 1);
  const maxZ = Math.max(...sizes.map((s) => s.z), 1);
  const gapX = maxX * 0.28;
  const gapZ = maxZ * 0.28;
  const cellX = maxX + gapX;
  const cellZ = maxZ + gapZ;
  const cols = Math.ceil(Math.sqrt(parts.length));

  parts.forEach((part, idx) => {
    const box = boxes[idx];
    const center = new THREE.Vector3();
    box.getCenter(center);

    const col = idx % cols;
    const row = Math.floor(idx / cols);

    // Center part on its grid cell XZ and rest its bottom on y = 0
    part.position.x += col * cellX - center.x;
    part.position.z += row * cellZ - center.z;
    part.position.y += -box.min.y;
    part.updateMatrixWorld(true);
  });
}

/** Extract logical top-level parts from a ThreeMFLoader group */
function extractTopLevelParts(loadedGroup: THREE.Group): THREE.Group[] {
  const candidates: THREE.Group[] = [];

  // Unwrap single wrapper groups until we find multiple children or meshes
  let current: THREE.Object3D = loadedGroup;
  while (
    current.children.length === 1 &&
    !(current.children[0] as THREE.Mesh).isMesh &&
    current.children[0].children.length > 0
  ) {
    current = current.children[0];
  }

  for (const child of [...current.children]) {
    const box = new THREE.Box3().setFromObject(child);
    if (box.isEmpty()) continue;

    // Preserve world transform of child when reparenting into a clean part container
    child.updateMatrixWorld(true);
    const partGroup = new THREE.Group();
    partGroup.name = child.name;
    partGroup.attach(child);
    candidates.push(partGroup);
  }

  return candidates;
}

/** Parse .STL (supports both binary STL and multi-solid ASCII STL) */
export function parseSTLToModel(buffer: ArrayBuffer, material: THREE.Material): LoadedModelResult {
  const view = new DataView(buffer);
  let isBinary = false;
  if (buffer.byteLength >= 84) {
    const triCount = view.getUint32(80, true);
    if (84 + triCount * 50 === buffer.byteLength) isBinary = true;
  }

  const partGroups: THREE.Group[] = [];

  if (isBinary) {
    const triCount = view.getUint32(80, true);
    if (triCount > MAX_TRIANGLES) {
      throw new Error('El archivo .STL supera el límite máximo de geometría permitido.');
    }
    const positions = new Float32Array(triCount * 9);
    let offset = 84;
    for (let i = 0; i < triCount; i++) {
      offset += 12;
      for (let v = 0; v < 3; v++) {
        const base = i * 9 + v * 3;
        positions[base] = view.getFloat32(offset, true);
        positions[base + 1] = view.getFloat32(offset + 4, true);
        positions[base + 2] = view.getFloat32(offset + 8, true);
        offset += 12;
      }
      offset += 2;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const g = new THREE.Group();
    g.add(mesh);
    partGroups.push(g);
  } else {
    const text = new TextDecoder().decode(buffer);
    const solidBlocks = text.match(/solid[\s\S]*?endsolid[^\r\n]*/gi) ?? [text];
    const vertRegex =
      /vertex\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)/g;

    for (const block of solidBlocks) {
      const verts: number[] = [];
      let match: RegExpExecArray | null;
      vertRegex.lastIndex = 0;
      while ((match = vertRegex.exec(block)) !== null) {
        verts.push(parseFloat(match[1]), parseFloat(match[2]), parseFloat(match[3]));
        if (verts.length > MAX_TRIANGLES * 9) {
          throw new Error('El archivo .STL supera el límite máximo de geometría permitido.');
        }
      }
      if (verts.length >= 9) {
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
        geometry.computeVertexNormals();
        const mesh = new THREE.Mesh(geometry, material);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const g = new THREE.Group();
        g.add(mesh);
        partGroups.push(g);
      }
    }
  }

  if (partGroups.length === 0) {
    throw new Error('Archivo STL inválido o vacío');
  }

  return normalizePartsToResult(partGroups);
}

/** Parse .3MF supporting multi-plate Metadata/plate_*.model, 3D/Objects/*.model, and ThreeMFLoader */
export function parse3MFToModel(buffer: ArrayBuffer, material: THREE.Material): LoadedModelResult {
  if (buffer.byteLength > MAX_3D_FILE_BYTES) {
    throw new Error('El archivo supera el tamaño máximo permitido (25 MB).');
  }

  // Zip-bomb & path-traversal guard: only decompress safe .model entries within strict size/count bounds
  let totalUnzipped = 0;
  let acceptedModels = 0;
  const files = unzipSync(new Uint8Array(buffer), {
    filter(file) {
      const safePath = !file.name.includes('..') && !file.name.startsWith('/') && !file.name.includes('\\');
      if (!safePath) return false;
      if (!file.name.toLowerCase().endsWith('.model')) return false;
      if (acceptedModels >= MAX_3MF_MODEL_ENTRIES) {
        throw new Error('El archivo .3MF contiene demasiadas sub-mallas.');
      }
      totalUnzipped += file.originalSize || 0;
      if (totalUnzipped > MAX_UNZIPPED_3MF_BYTES) {
        throw new Error('El archivo .3MF excede el límite seguro al descomprimirse.');
      }
      acceptedModels++;
      return true;
    },
  });
  const fileKeys = Object.keys(files);

  const partGroups: THREE.Group[] = [];

  // 1) Explicit slicer plate files (e.g. Metadata/plate_1.model, Metadata/plate_2.model)
  const plateModelKeys = fileKeys
    .filter((k) => /metadata\/plate_\d+\.model$/i.test(k))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  if (plateModelKeys.length > 0) {
    for (const key of plateModelKeys) {
      const xmlText = new TextDecoder().decode(files[key]);
      const meshes = parseModelXmlToMeshes(xmlText, material);
      if (meshes.length > 0) {
        const plateGroup = new THREE.Group();
        meshes.forEach((m) => plateGroup.add(m));
        plateGroup.rotation.x = -Math.PI / 2;
        plateGroup.updateMatrixWorld(true);
        partGroups.push(plateGroup);
      }
    }
  }

  // 2) Standard ThreeMFLoader (handles core spec, transforms, components & build items)
  if (partGroups.length === 0) {
    try {
      const loader = new ThreeMFLoader();
      const loadedGroup = loader.parse(buffer);
      const meshCount = applyMaterialToAllMeshes(loadedGroup, material);

      if (meshCount > 0) {
        loadedGroup.rotation.x = -Math.PI / 2;
        loadedGroup.updateMatrixWorld(true);
        const extracted = extractTopLevelParts(loadedGroup);
        if (extracted.length > 0) {
          partGroups.push(...extracted);
        } else {
          partGroups.push(loadedGroup);
        }
      }
    } catch {
      // Fall through to direct XML extraction below
    }
  }

  // 3) Check for Bambu/OrcaSlicer external object models in 3D/Objects/*.model if ThreeMFLoader missed them
  const objectModelKeys = fileKeys
    .filter((k) => /3d\/objects\/.+\.model$/i.test(k))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  if (objectModelKeys.length > 1 && partGroups.length < objectModelKeys.length) {
    // Dispose partial attempt and load all object sub-models so every plate/object renders
    partGroups.forEach((g) => disposeObjectGeometries(g));
    partGroups.length = 0;

    for (const key of objectModelKeys) {
      const xmlText = new TextDecoder().decode(files[key]);
      const meshes = parseModelXmlToMeshes(xmlText, material);
      if (meshes.length > 0) {
        const g = new THREE.Group();
        meshes.forEach((m) => g.add(m));
        g.rotation.x = -Math.PI / 2;
        g.updateMatrixWorld(true);
        partGroups.push(g);
      }
    }
  }

  // 4) Fallback: parse any remaining .model file directly
  if (partGroups.length === 0) {
    const anyModelKeys = fileKeys.filter((k) => k.toLowerCase().endsWith('.model'));
    for (const key of anyModelKeys) {
      const xmlText = new TextDecoder().decode(files[key]);
      const meshes = parseModelXmlToMeshes(xmlText, material);
      meshes.forEach((m) => {
        m.rotation.x = -Math.PI / 2;
        m.updateMatrixWorld(true);
        partGroups.push(m);
      });
    }
  }

  if (partGroups.length === 0) {
    throw new Error('El archivo .3MF no contiene geometría 3D válida.');
  }

  return normalizePartsToResult(partGroups);
}

/** Arranges overlapping plates, normalizes the entire assembly to ~2.4 units, and centers at origin */
function normalizePartsToResult(partGroups: THREE.Group[]): LoadedModelResult {
  arrangePartsIfOverlapping(partGroups);

  const rawRoot = new THREE.Group();
  partGroups.forEach((p) => rawRoot.add(p));
  rawRoot.updateMatrixWorld(true);

  const fullBox = new THREE.Box3().setFromObject(rawRoot);
  if (fullBox.isEmpty()) {
    disposeObjectGeometries(rawRoot);
    throw new Error('El modelo 3D no contiene geometría visible.');
  }

  const fullCenter = new THREE.Vector3();
  const fullSize = new THREE.Vector3();
  fullBox.getCenter(fullCenter);
  fullBox.getSize(fullSize);
  const maxDim = Math.max(fullSize.x, fullSize.y, fullSize.z) || 1;
  const scale = 2.4 / maxDim;

  const normalizedRoot = new THREE.Group();
  const parts: LoadedPart[] = partGroups.map((partGroup, idx) => {
    const wrapper = new THREE.Group();
    partGroup.position.sub(fullCenter);
    partGroup.position.multiplyScalar(scale);
    partGroup.scale.multiplyScalar(scale);
    wrapper.add(partGroup);
    normalizedRoot.add(wrapper);

    return {
      id: `plate-${idx + 1}`,
      label: `Plancha ${idx + 1}`,
      group: wrapper,
    };
  });

  normalizedRoot.updateMatrixWorld(true);
  return { root: normalizedRoot, parts };
}

/**
 * Computes ideal camera distance so the target bounding box fits comfortably inside
 * the perspective camera on both Desktop and Mobile without clipping.
 */
export function computeFitCameraDistance(
  box: THREE.Box3,
  camera: THREE.PerspectiveCamera,
  padding = 1.48
): number {
  const size = new THREE.Vector3();
  box.getSize(size);

  const sphereRadius = Math.max(0.25, size.length() * 0.5);
  const vFovRad = THREE.MathUtils.degToRad(camera.fov);
  const hFovRad = 2 * Math.atan(Math.tan(vFovRad / 2) * Math.max(0.5, camera.aspect));
  const limitingFov = Math.min(vFovRad, hFovRad);

  const dist = (sphereRadius / Math.sin(limitingFov / 2)) * padding;
  return THREE.MathUtils.clamp(dist, 2.5, 9.5);
}

export function disposeObjectGeometries(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const mesh = child as THREE.Mesh;
      mesh.geometry?.dispose();
    }
  });
}
