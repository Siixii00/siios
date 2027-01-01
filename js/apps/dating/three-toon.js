// 3D 人物共用的 Q 版上色與描邊。Three.js 由呼叫端傳進來（THREE）。

// 平塗加一層柔和陰影和暖色邊光（不吃舞台燈光，膚色和髮色才不會被打髒）。
// edge 是明暗交界的位置、width 是交界糊開多寬、tint 是暗面乘上的顏色；shine 讓有 aShine 屬性的地方多一道亮光（頭髮用）
export function cel(THREE, opts, edge = 0.1, { tint = [0.84, 0.75, 0.76], width = 0.4, shine = false } = {}) {
    const f = n => n.toFixed(2);
    const shade = `vec3 celN = normalize(vCel);
outgoingLight *= mix(vec3(${tint.map(f)}), vec3(1.0), smoothstep(${f(edge - width * 0.3)}, ${f(edge + width * 0.7)}, dot(celN, vec3(0.45, 0.55, 0.70))));
outgoingLight += gl_FrontFacing ? vec3(0.09, 0.07, 0.05) * smoothstep(-0.6, 0.1, celN.y) * pow(1.0 - clamp(celN.z, 0.0, 1.0), 3.0) : vec3(0.0);
${shine ? 'outgoingLight += vec3(0.13, 0.11, 0.09) * vShine;\n' : ''}`;
    const m = new THREE.MeshBasicMaterial(opts);
    const vary = 'varying vec3 vCel;\n' + (shine ? 'varying float vShine;\n' : '');
    m.onBeforeCompile = s => {
        s.vertexShader = vary + (shine ? 'attribute float aShine;\n' : '') + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvCel = normalize(normalMatrix * normal);' + (shine ? '\nvShine = aShine;' : ''));
        s.fragmentShader = vary + s.fragmentShader.replace('#include <opaque_fragment>', shade + '#include <opaque_fragment>');
    };
    m.customProgramCacheKey = () => ['cel', edge, width, tint, shine].join();
    return m;
}

// 描邊：複製一層沿法線往外推、只畫背面
export function outline(THREE, mesh, width) {
    const geo = mesh.geometry.clone(), p = geo.attributes.position, n = geo.attributes.normal;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * width, p.getY(i) + n.getY(i) * width, p.getZ(i) + n.getZ(i) * width);
    const line = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#6e4438', side: THREE.BackSide }));
    line.raycast = () => {}; // 只是線條，不算模型的一部分
    mesh.add(line);
    return mesh;
}

export const lathe = (THREE, points, segments = 40, start = 0, length = Math.PI * 2) => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segments, start, length);

// 兩個顏色混在一起（t 是 b 的比例），回傳 #rrggbb
export const mix = (THREE, a, b, t) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();
