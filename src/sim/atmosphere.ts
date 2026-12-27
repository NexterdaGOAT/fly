import * as THREE from 'three';
import type { WeatherSpec } from './types';
import { createCloudPuffTexture } from './textures';

export interface AtmosphereSystem {
  skyMesh: THREE.Mesh;
  waterMesh: THREE.Mesh;
  cloudGroup: THREE.Group;
  rainPoints: THREE.Points;
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  rimLight: THREE.DirectionalLight;
  horizonColor: THREE.Color;
  sunDir: THREE.Vector3;
  isNight: boolean;
  setWaterColors: (deepHex: string, shallowHex: string) => void;
  update: (
    dt: number,
    elapsed: number,
    timeOfDay: number,
    weather: WeatherSpec,
    aircraftPos: THREE.Vector3,
    sceneFog: THREE.FogExp2
  ) => void;
  dispose: () => void;
}

const SKY_VERT = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAG = /* glsl */ `
  uniform vec3 uZenithColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uGroundColor;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uStarOpacity;
  uniform float uOvercast;
  uniform float uTime;
  varying vec3 vWorldDir;

  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float y = dir.y;

    // Smooth atmospheric vertical gradient
    float t = pow(clamp(y, 0.0, 1.0), 0.52);
    vec3 sky = mix(uHorizonColor, uZenithColor, t);

    // Below horizon blend to atmospheric ground bounce
    if (y < 0.0) {
      sky = mix(uHorizonColor, uGroundColor, clamp(-y * 3.5, 0.0, 1.0));
    }

    // Mie forward scattering glow around the sun
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    float scatter = pow(sunDot, 10.0) * 0.36 * (1.0 - uOvercast * 0.72);
    float halo = pow(sunDot, 120.0) * 0.75 * (1.0 - uOvercast * 0.85);
    float disc = smoothstep(0.9990, 0.9995, sunDot) * 2.4 * (1.0 - uOvercast * 0.92);
    sky += uSunColor * (scatter + halo + disc);

    // Subtle crisp starfield at dusk/night
    if (uStarOpacity > 0.01 && y > 0.04) {
      vec3 cell = floor(dir * 260.0);
      float h = hash31(cell);
      if (h > 0.9965) {
        float twinkle = 0.75 + 0.25 * sin(uTime * 2.1 + h * 180.0);
        float horizonFade = smoothstep(0.04, 0.28, y);
        sky += vec3(0.92, 0.95, 1.0) * uStarOpacity * horizonFade * twinkle * (1.0 - uOvercast * 0.95);
      }
    }

    // Subtle moon disc opposite sun at night
    vec3 moonDir = normalize(-uSunDir);
    float moonDot = max(dot(dir, moonDir), 0.0);
    float moonDisc = smoothstep(0.9992, 0.9996, moonDot) * uStarOpacity * (1.0 - uOvercast * 0.85);
    sky += vec3(0.75, 0.83, 0.96) * moonDisc * 1.4;

    gl_FragColor = vec4(sky, 1.0);
  }
`;

const WATER_VERT = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorldPos;
  varying float vWave;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    float w1 = sin(wp.x * 0.018 + uTime * 1.1) * cos(wp.z * 0.014 + uTime * 0.8);
    float w2 = sin((wp.x * 0.032 - wp.z * 0.025) + uTime * 1.45) * 0.45;
    wp.y += (w1 + w2) * 0.4;
    vWave = w1 + w2;
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const WATER_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uDeepColor;
  uniform vec3 uShallowColor;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  varying vec3 vWorldPos;
  varying float vWave;

  void main() {
    vec2 p = vWorldPos.xz;
    // Layered procedural wave normal perturbation
    float nx = cos(p.x * 0.055 + uTime * 1.3) * 0.14 + cos(p.x * 0.13 - p.y * 0.09 + uTime * 1.9) * 0.09;
    float nz = sin(p.y * 0.061 + uTime * 1.1) * 0.14 + sin(p.y * 0.12 + p.x * 0.08 - uTime * 1.7) * 0.09;
    vec3 N = normalize(vec3(nx, 1.0, nz));
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);

    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.6);
    float coastHint = smoothstep(-5800.0, -1800.0, vWorldPos.x);
    vec3 base = mix(uDeepColor, uShallowColor, coastHint * 0.45 + vWave * 0.06);
    vec3 col = mix(base, uHorizonColor * 0.92, clamp(fresnel * 0.85, 0.0, 0.88));

    // Crisp sun specular shimmer across ocean waves
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), 140.0) * 1.65;
    float broad = pow(max(dot(N, H), 0.0), 24.0) * 0.18;
    col += uSunColor * (spec + broad) * max(L.y * 3.0 + 0.1, 0.0);

    // Match scene exponential fog seamlessly
    float dist = length(cameraPosition - vWorldPos);
    float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
    col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

    gl_FragColor = vec4(col, 0.96);
  }
`;

const _zenithDay = new THREE.Color('#2c6bb8');
const _zenithSunset = new THREE.Color('#2d3a68');
const _zenithNight = new THREE.Color('#071021');
const _horizonDay = new THREE.Color('#bdd8f2');
const _horizonSunset = new THREE.Color('#f09c64');
const _horizonNight = new THREE.Color('#132238');
const _sunDay = new THREE.Color('#fff5e0');
const _sunSunset = new THREE.Color('#ff8e4b');
const _sunNight = new THREE.Color('#4a6ea8');
const _overcastTint = new THREE.Color('#8c98a6');
const _stormTint = new THREE.Color('#3b4554');
const _tempZenith = new THREE.Color();
const _tempHorizon = new THREE.Color();
const _tempSunCol = new THREE.Color();

export function createAtmosphereSystem(scene: THREE.Scene, isSoftwareGl: boolean): AtmosphereSystem {
  // 1. Sky Dome
  const skyGeo = new THREE.SphereGeometry(22000, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenithColor: { value: _zenithDay.clone() },
      uHorizonColor: { value: _horizonDay.clone() },
      uGroundColor: { value: new THREE.Color('#2c3a47') },
      uSunDir: { value: new THREE.Vector3(0.4, 0.6, -0.5).normalize() },
      uSunColor: { value: _sunDay.clone() },
      uStarOpacity: { value: 0 },
      uOvercast: { value: 0 },
      uTime: { value: 0 },
    },
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.frustumCulled = false;
  skyMesh.renderOrder = -10;
  scene.add(skyMesh);

  // 2. Animated Shimmering Ocean / Bay Water Plane
  const waterGeo = new THREE.PlaneGeometry(34000, 34000, isSoftwareGl ? 24 : 44, isSoftwareGl ? 24 : 44);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = new THREE.ShaderMaterial({
    vertexShader: WATER_VERT,
    fragmentShader: WATER_FRAG,
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.4, 0.6, -0.5).normalize() },
      uSunColor: { value: _sunDay.clone() },
      uHorizonColor: { value: _horizonDay.clone() },
      uDeepColor: { value: new THREE.Color('#0c2f4f') },
      uShallowColor: { value: new THREE.Color('#195d7d') },
      uFogColor: { value: _horizonDay.clone() },
      uFogDensity: { value: 0.00014 },
    },
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.y = 0;
  scene.add(waterMesh);

  // 3. Layered Volumetric-Style Cloud Deck
  const cloudGroup = new THREE.Group();
  const cloudTex = createCloudPuffTexture();
  const cloudMat = new THREE.MeshBasicMaterial({
    map: cloudTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.72,
    side: THREE.DoubleSide,
    color: new THREE.Color('#f7f9fc'),
  });
  const cloudGeo = new THREE.PlaneGeometry(1, 1);
  const cloudCount = isSoftwareGl ? 30 : 46;
  const cloudData: Array<{
    mesh: THREE.Mesh;
    baseX: number;
    baseZ: number;
    alt: number;
    scaleX: number;
    scaleY: number;
    driftSpeed: number;
    layerOffset: number;
  }> = [];

  for (let i = 0; i < cloudCount; i++) {
    const angle = (i * 2.39996) % (Math.PI * 2);
    const radius = 900 + Math.sqrt((i + 1) / cloudCount) * 9500;
    const baseX = Math.cos(angle) * radius;
    const baseZ = Math.sin(angle) * radius;
    const alt = i % 3 === 0 ? 1450 + (i % 7) * 95 : 880 + (i % 5) * 110;
    const scaleX = 1100 + ((i * 197) % 900);
    const scaleY = 560 + ((i * 131) % 380);
    const mesh = new THREE.Mesh(cloudGeo, cloudMat);
    mesh.position.set(baseX, alt, baseZ);
    mesh.scale.set(scaleX, scaleY, 1);
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = (i * 1.17) % (Math.PI * 2);
    cloudGroup.add(mesh);

    // Add a vertical soft cross puff on every 3rd cloud for 3D parallax with much lower overdraw
    if (i % 3 === 0) {
      const puff2 = new THREE.Mesh(cloudGeo, cloudMat);
      puff2.position.set(0, 0, 55);
      puff2.rotation.x = Math.PI / 2.2;
      puff2.scale.set(0.75, 0.55, 1);
      mesh.add(puff2);
    }

    cloudData.push({
      mesh,
      baseX,
      baseZ,
      alt,
      scaleX,
      scaleY,
      driftSpeed: 12 + (i % 6) * 4,
      layerOffset: i * 17,
    });
  }
  scene.add(cloudGroup);
  const _cloudDarkTmp = new THREE.Color('#5a6675');
  const _cloudNightTmp = new THREE.Color('#1c2a3e');

  // 4. Rain particle volume around aircraft
  const rainCount = isSoftwareGl ? 600 : 1200;
  const rainPositions = new Float32Array(rainCount * 3);
  for (let i = 0; i < rainCount; i++) {
    rainPositions[i * 3] = (Math.random() - 0.5) * 160;
    rainPositions[i * 3 + 1] = (Math.random() - 0.5) * 100;
    rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 160;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainMat = new THREE.PointsMaterial({
    color: 0xcbd5e1,
    size: 0.45,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const rainPoints = new THREE.Points(rainGeo, rainMat);
  rainPoints.frustumCulled = false;
  scene.add(rainPoints);

  // 5. Three-Point Outdoor Lighting Rig (Warm Sun Key + Cool Sky/Ground Hemisphere + Subtle Rim)
  const sunLight = new THREE.DirectionalLight('#fff5e0', 2.4);
  sunLight.position.set(1200, 1800, -1000);
  sunLight.castShadow = !isSoftwareGl;
  if (!isSoftwareGl) {
    sunLight.shadow.mapSize.width = 1024;
    sunLight.shadow.mapSize.height = 1024;
    const d = 80;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 360;
    sunLight.shadow.bias = -0.0004;
    sunLight.shadow.normalBias = 0.03;
  }
  scene.add(sunLight);
  scene.add(sunLight.target);

  const hemiLight = new THREE.HemisphereLight('#9ec7f5', '#4c5c3e', 0.95);
  scene.add(hemiLight);

  const rimLight = new THREE.DirectionalLight('#8ab4f8', 0.45);
  rimLight.position.set(-400, 260, 400);
  scene.add(rimLight);

  const horizonColor = _horizonDay.clone();
  const sunDir = new THREE.Vector3(0.4, 0.6, -0.5).normalize();

  let currentNight = false;

  const update = (
    dt: number,
    elapsed: number,
    timeOfDay: number,
    weather: WeatherSpec,
    aircraftPos: THREE.Vector3,
    sceneFog: THREE.FogExp2
  ) => {
    // Solar arc: sunrise ~6:00, solar noon ~12:30, sunset ~19:00
    const hourAngle = ((timeOfDay - 6.0) / 13.0) * Math.PI;
    const elev = Math.sin(hourAngle); // -1 midnight .. +1 noon
    const azimX = Math.cos(hourAngle) * 0.85;
    const azimZ = -0.45;
    sunDir.set(azimX, Math.max(-0.55, elev * 0.92), azimZ).normalize();

    const dayFactor = THREE.MathUtils.clamp(THREE.MathUtils.smoothstep(elev, -0.1, 0.28), 0, 1);
    const sunsetFactor = THREE.MathUtils.clamp(1 - Math.abs(elev - 0.08) / 0.28, 0, 1);
    const nightFactor = THREE.MathUtils.clamp(1 - THREE.MathUtils.smoothstep(elev, -0.18, 0.08), 0, 1);
    currentNight = elev < 0.06;

    // Sky colors blending day / golden hour / night
    _tempZenith.copy(_zenithNight).lerp(_zenithDay, dayFactor).lerp(_zenithSunset, sunsetFactor * 0.65);
    _tempHorizon.copy(_horizonNight).lerp(_horizonDay, dayFactor).lerp(_horizonSunset, sunsetFactor * 0.88);
    _tempSunCol.copy(_sunNight).lerp(_sunDay, dayFactor).lerp(_sunSunset, sunsetFactor * 0.85);

    // Weather cloud/overcast/storm tinting
    const stormAmt = weather.cloudDarkness;
    if (stormAmt > 0.01) {
      const targetTint = stormAmt > 0.55 ? _stormTint : _overcastTint;
      _tempZenith.lerp(targetTint, stormAmt * (0.45 + 0.45 * dayFactor));
      _tempHorizon.lerp(targetTint, stormAmt * (0.35 + 0.5 * dayFactor));
    }

    horizonColor.copy(_tempHorizon);
    if (scene.background instanceof THREE.Color) {
      scene.background.copy(_tempHorizon);
    } else {
      scene.background = _tempHorizon.clone();
    }

    // Update Sky Dome uniforms & center on aircraft
    skyMesh.position.copy(aircraftPos);
    skyMat.uniforms.uZenithColor.value.copy(_tempZenith);
    skyMat.uniforms.uHorizonColor.value.copy(_tempHorizon);
    skyMat.uniforms.uSunDir.value.copy(sunDir);
    skyMat.uniforms.uSunColor.value.copy(_tempSunCol);
    skyMat.uniforms.uStarOpacity.value = nightFactor;
    skyMat.uniforms.uOvercast.value = weather.cloudDarkness;
    skyMat.uniforms.uTime.value = elapsed;

    // Update Fog seamlessly matched to horizon
    sceneFog.color.copy(_tempHorizon);
    const baseFog = 0.000105;
    sceneFog.density = baseFog * weather.fogMultiplier;

    // Update Lights (tracking aircraft shadow frustum closely for crisp plane shadow on runway!)
    const lightDist = 110;
    sunLight.position.set(
      aircraftPos.x + sunDir.x * lightDist,
      aircraftPos.y + Math.max(sunDir.y, 0.12) * lightDist,
      aircraftPos.z + sunDir.z * lightDist
    );
    sunLight.target.position.copy(aircraftPos);
    sunLight.color.copy(_tempSunCol);
    sunLight.intensity = (0.32 + 2.35 * dayFactor) * weather.sunDim;

    hemiLight.color.copy(_tempHorizon).lerp(new THREE.Color('#c8dff8'), dayFactor * 0.4);
    hemiLight.intensity = 0.28 + 0.72 * dayFactor * (0.7 + 0.3 * weather.sunDim);

    rimLight.intensity = 0.2 + 0.32 * (1 - dayFactor * 0.3);

    // Update Water Shader
    waterMat.uniforms.uTime.value = elapsed;
    waterMat.uniforms.uSunDir.value.copy(sunDir);
    waterMat.uniforms.uSunColor.value.copy(_tempSunCol);
    waterMat.uniforms.uHorizonColor.value.copy(_tempHorizon);
    waterMat.uniforms.uFogColor.value.copy(_tempHorizon);
    waterMat.uniforms.uFogDensity.value = sceneFog.density;

    // Update Clouds opacity, tint, and wind drift (zero per-frame Color allocations)
    cloudMat.opacity = weather.cloudOpacity * (0.35 + 0.65 * dayFactor + 0.2 * sunsetFactor);
    cloudMat.color
      .setHex(0xf7f9fc)
      .lerp(_sunSunset, sunsetFactor * 0.42)
      .lerp(_cloudDarkTmp, weather.cloudDarkness * 0.85)
      .lerp(_cloudNightTmp, nightFactor * 0.88);

    const windRad = (weather.windDirDeg * Math.PI) / 180;
    const windVx = -Math.sin(windRad) * weather.windSpeedKts * 0.65;
    const windVz = Math.cos(windRad) * weather.windSpeedKts * 0.65;
    for (let i = 0; i < cloudData.length; i++) {
      const c = cloudData[i];
      const px = ((c.baseX + windVx * elapsed + 11000) % 22000) - 11000;
      const pz = ((c.baseZ + windVz * elapsed + 11000) % 22000) - 11000;
      c.mesh.position.x = px;
      c.mesh.position.z = pz;
    }

    // Update Rain around aircraft
    rainMat.opacity = weather.rainIntensity * 0.52;
    rainPoints.visible = weather.rainIntensity > 0.05;
    if (rainPoints.visible) {
      rainPoints.position.copy(aircraftPos);
      const posArr = (rainGeo.attributes.position as THREE.BufferAttribute).array as Float32Array;
      const fallSpeed = 62 * dt;
      for (let i = 0; i < rainCount; i++) {
        let ry = posArr[i * 3 + 1] - fallSpeed;
        if (ry < -50) ry += 100;
        posArr[i * 3 + 1] = ry;
      }
      (rainGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
  };

  const setWaterColors = (deepHex: string, shallowHex: string) => {
    waterMat.uniforms.uDeepColor.value.set(deepHex);
    waterMat.uniforms.uShallowColor.value.set(shallowHex);
  };

  const dispose = () => {
    skyGeo.dispose();
    skyMat.dispose();
    waterGeo.dispose();
    waterMat.dispose();
    cloudGeo.dispose();
    cloudMat.dispose();
    cloudTex.dispose();
    rainGeo.dispose();
    rainMat.dispose();
  };

  return {
    skyMesh,
    waterMesh,
    cloudGroup,
    rainPoints,
    sunLight,
    hemiLight,
    rimLight,
    horizonColor,
    sunDir,
    get isNight() {
      return currentNight;
    },
    setWaterColors,
    update,
    dispose,
  };
}
