import * as THREE from 'three';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader';

const DEPTH = 1.2; // in SVG units
const LAYER_STEP = 0.15; // each later layer sits a little proud of the one before

// Turns a flat multi-colour SVG logo into a small 3D medallion in its own canvas.
// Each filled shape is extruded in its own colour and stacked in document order,
// so the logo reads as raised relief. Leaves the <img> fallback alone if WebGL fails.
export function createLogo3D(container, url) {
  if (!container) return;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch {
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 1, 1000);
  const key = new THREE.DirectionalLight(0xffffff, 0.9);
  key.position.set(-3, 4, 6);
  scene.add(key, new THREE.AmbientLight(0xffffff, 0.55));

  const pivot = new THREE.Group();
  scene.add(pivot);

  new SVGLoader().load(url, ({ paths }) => {
    const logo = new THREE.Group();
    let layer = 0;

    for (const path of paths) {
      const { style } = path.userData;
      const z = -layer * LAYER_STEP - DEPTH;

      if (style.fill && style.fill !== 'none') {
        const shapes = SVGLoader.createShapes(path);
        if (!shapes.length) continue;
        const geometry = new THREE.ExtrudeGeometry(shapes, {
          depth: DEPTH,
          bevelEnabled: false,
          curveSegments: 10,
        });
        // SVG is y-down: turning it over flips y (and z, hence the negative z)
        geometry.translate(0, 0, z);
        geometry.rotateX(Math.PI);
        logo.add(
          new THREE.Mesh(
            geometry,
            new THREE.MeshStandardMaterial({
              color: new THREE.Color().setStyle(style.fill),
              roughness: 0.45,
              metalness: 0.1,
            })
          )
        );
        layer++;
      }

      if (style.stroke && style.stroke !== 'none') {
        // outlines stay flat, laid on the front of the relief
        const material = new THREE.MeshBasicMaterial({
          color: new THREE.Color().setStyle(style.stroke),
          side: THREE.DoubleSide,
        });
        for (const subPath of path.subPaths) {
          const geometry = SVGLoader.pointsToStroke(subPath.getPoints(), style);
          if (!geometry) continue;
          geometry.translate(0, 0, z - 0.05);
          geometry.rotateX(Math.PI);
          logo.add(new THREE.Mesh(geometry, material));
        }
      }
    }

    // centre it and fit the camera to it
    const box = new THREE.Box3().setFromObject(logo);
    const centre = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    logo.position.sub(centre);
    pivot.add(logo);
    const fit = Math.max(size.x, size.y) / 2 / Math.tan(THREE.MathUtils.degToRad(15));
    camera.position.z = fit * 1.12;
    camera.far = fit * 4;
    camera.updateProjectionMatrix();

    container.appendChild(renderer.domElement);
    container.classList.add('is-3d');
    resize();
    visible = true;
  });

  function resize() {
    const { width, height } = container.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);

  // hovering (or tapping) spins it round once, like the skill tiles
  let turn = 0;
  let turnTarget = 0;
  container.addEventListener('pointerenter', () => (turnTarget += Math.PI * 2));

  // only draw while it is on screen
  let visible = false;
  new IntersectionObserver(([entry]) => (visible = entry.isIntersecting)).observe(container);

  const clock = new THREE.Clock();
  (function frame() {
    requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 1 / 30);
    if (!visible || !pivot.children.length) return;
    const t = clock.elapsedTime;
    turn += (turnTarget - turn) * Math.min(1, dt * 5);
    pivot.rotation.set(Math.sin(t * 0.8) * 0.12, Math.sin(t * 0.6) * 0.5 + turn, 0);
    renderer.render(scene, camera);
  })();
}
