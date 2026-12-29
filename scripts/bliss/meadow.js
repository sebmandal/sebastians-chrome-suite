import {
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  DoubleSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  PlaneGeometry,
  RedFormat,
  RepeatWrapping,
  ShaderMaterial,
} from "three";

function ridge(x, depth) {
  const crest =
    5.15 + 1.45 * Math.cos((x + 9) * 0.094) + 0.24 * Math.sin(x * 0.13);
  const distance = depth - 22 - Math.sin(x * 0.106) * 4;
  return crest - distance * distance * 0.022;
}

function randomField() {
  const values = new Uint8Array(512 * 512);
  for (let i = 0; i < values.length; i++) values[i] = Math.random() * 256;
  const map = new DataTexture(values, 512, 512, RedFormat);
  map.wrapS = map.wrapT = RepeatWrapping;
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = map.needsUpdate = true;
  return map;
}

const landscapeVertex = `
  varying vec3 point;
  varying float tip;
  uniform float wind;
  #ifdef GRASS
    attribute float blade;
  #endif
  void main() {
    point = position;
    tip = 0.;
    #ifdef GRASS
      tip = blade;
      point.x += tip * (.014 + .012*sin(wind + position.z*1.3 + position.x*.63));
    #endif
    gl_Position = projectionMatrix * viewMatrix * vec4(point, 1.);
  }
`;
const landscapeColor = `
  uniform sampler2D noiseMap;
  uniform float wind;
  varying vec3 point;
  varying float tip;
  float noise(vec2 p) {
    return texture2D(noiseMap,p/512.).r - .5;
  }
  void main() {
    vec2 p=point.xz;
    float d = distance(cameraPosition,point);
    float streaks = noise(p*vec2(2.8,.66))*.07 + noise(p*6.)*.09 + noise(p*18.)*.16;
    float specks = noise(p*55.)*.25 + noise(p*112.)*.33;
    float light = .52+.25*sin(p.x*.14+p.y*.17)+.19*cos(p.y*.32-p.x*.08);
    light += noise(p*.28)*.23 + noise(p*.73)*.10 + streaks + specks;
    float shade = smoothstep(.12,.46, noise(p*.081+wind*.009)+noise(p*.17)*.16);
    vec3 color = mix(vec3(.11,.32,.025),vec3(.63,.85,.065),light);
    color *= 1.-.21*shade;
    color += tip*.08;
    color *= .87+.13*smoothstep(10.,24.,d);
    #ifdef FAR
      color=mix(vec3(.08,.23,.37),vec3(.27,.45,.28),light);
    #endif
    float mist = smoothstep(22.,110.,d);
    gl_FragColor = vec4(mix(color,vec3(.72,.86,.98),mist*.80),1.);
  }
`;

export function addMeadow(scene, wind) {
  const uniforms = { wind, noiseMap: { value: randomField() } };
  function add(geometry, defines) {
    const material = new ShaderMaterial({
      defines,
      uniforms,
      side: DoubleSide,
      vertexShader: landscapeVertex,
      fragmentShader: landscapeColor,
    });
    scene.add(new Mesh(geometry, material));
  }

  function surface(width, near, far, elevation) {
    const plane = new PlaneGeometry(width, far - near, 360, 86);
    const vertices = plane.attributes.position;
    for (let i = 0; i < vertices.count; i++) {
      const x = vertices.getX(i);
      const depth = vertices.getY(i) + (far + near) / 2;
      vertices.setXYZ(i, x, elevation(x, depth), -depth);
    }
    return plane;
  }
  add(surface(180, 2, 42, ridge), {});
  add(
    surface(
      460,
      40,
      130,
      (x, d) =>
        3.4 +
        2.65 * Math.sin(x * 0.085 + d * 0.05) +
        0.78 * Math.sin(0.23 * x - 0.27 * d) +
        0.26 * Math.sin(x * 0.81 + d * 0.43) -
        0.005 * (d - 82) ** 2,
    ),
    { FAR: 1 },
  );

  // The far slope uses the same grass color as the blades in the foreground.
  const count = 95000;
  const positions = new Float32Array(count * 9);
  const tips = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const depth = 9 + Math.random() * 18;
    const x = (Math.random() - 0.5) * 74;
    const y = ridge(x, depth) - 0.012;
    const length = 0.016 + Math.random() * 0.055;
    positions.set(
      [x - 0.014, y, -depth, x + 0.014, y, -depth, x, y + length, -depth],
      i * 9,
    );
    tips[i * 3 + 2] = 1;
  }
  const grass = new BufferGeometry();
  grass.setAttribute("position", new BufferAttribute(positions, 3));
  grass.setAttribute("blade", new BufferAttribute(tips, 1));
  add(grass, { GRASS: 1 });
}
