import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls, GLTFLoader, RGBELoader } from "three-stdlib";

function ThreeScene() {
  const containerRef = useRef(null);

  const sceneRef = useRef(null);
  const cameraRef = useRef(null);
  const rendererRef = useRef(null);
  const controlsRef = useRef(null);

  const canetteMaterialRef = useRef(null);
  const originalMapRef = useRef(null);
  const maxAnisoRef = useRef(1);

  const [sceneReady, setSceneReady] = useState(false);

  // INIT
  useEffect(() => {
    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      75,
      window.innerWidth / window.innerHeight,
      0.1,
      1000
    );
    camera.position.set(0, 0.5, 3);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(window.devicePixelRatio);

    if ("outputColorSpace" in renderer) {
      renderer.outputColorSpace = THREE.SRGBColorSpace;
    }

    rendererRef.current = renderer;
    maxAnisoRef.current = renderer.capabilities.getMaxAnisotropy();

    if (containerRef.current) {
      containerRef.current.innerHTML = "";
      containerRef.current.appendChild(renderer.domElement);
    }

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controlsRef.current = controls;

    // HDRI
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();

    new RGBELoader().setPath("/hdr/").load("shanghai_bund_1k.hdr", (hdr) => {
      const envMap = pmrem.fromEquirectangular(hdr).texture;
      scene.environment = envMap;
      scene.background = envMap;
      hdr.dispose();
      pmrem.dispose();
    });

    // LOAD MODEL
    new GLTFLoader().load("/models/cola.glb", (gltf) => {
      const model = gltf.scene;

      // center model
      const box = new THREE.Box3().setFromObject(model);
      const center = box.getCenter(new THREE.Vector3());
      model.position.sub(center);
      model.position.y -= 0.3;

      // find textured material
      model.traverse((child) => {
        if (
          !canetteMaterialRef.current &&
          child.isMesh &&
          child.material?.map
        ) {
          canetteMaterialRef.current = child.material;
          originalMapRef.current = child.material.map;
        }
      });

      // fallback if no map found
      if (!canetteMaterialRef.current) {
        model.traverse((c) => {
          if (!canetteMaterialRef.current && c.isMesh) {
            canetteMaterialRef.current = c.material;
          }
        });
      }

      // tune material
      const m = canetteMaterialRef.current;
      if (m) {
        m.metalness = 0.7;
        m.roughness = 0.23;
        m.envMapIntensity = 1.0;
      }

      scene.add(model);
      setSceneReady(true);
    });

    // LOOP
    let stop = false;
    const animate = () => {
      if (stop) return;
      requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    // RESIZE
    const onResize = () => {
      const cam = cameraRef.current;
      const rend = rendererRef.current;
      if (!cam || !rend) return;

      cam.aspect = window.innerWidth / window.innerHeight;
      cam.updateProjectionMatrix();
      rend.setSize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener("resize", onResize);

    // CLEANUP
    return () => {
      stop = true;
      window.removeEventListener("resize", onResize);
      controls.dispose();
      renderer.dispose();
    };
  }, []);

  // sRGB helper
  const markSRGB = (tex) => {
    if (!tex) return;
    if ("colorSpace" in tex) tex.colorSpace = THREE.SRGBColorSpace;
  };

  // CHANGE TEXTURE
  const setImageTexture = (url) => {
    const mat = canetteMaterialRef.current;
    if (!mat) return;

    new THREE.TextureLoader().load(url, (tex) => {
      markSRGB(tex);
      tex.flipY = false;

      const base = originalMapRef.current;
      if (base) {
        tex.wrapS = base.wrapS;
        tex.wrapT = base.wrapT;
        tex.offset.copy(base.offset);
        tex.repeat.copy(base.repeat);
        tex.center.copy(base.center);
        tex.rotation = base.rotation;
      }

      tex.anisotropy = maxAnisoRef.current;

      if (mat.map && mat.map !== originalMapRef.current) {
        mat.map.dispose?.();
      }

      mat.map = tex;
      mat.color?.set?.(0xffffff);
      mat.needsUpdate = true;
    });
  };

  // RESTORE ORIGINAL
  const restoreOriginal = () => {
    const mat = canetteMaterialRef.current;
    const orig = originalMapRef.current;
    if (!mat || !orig) return;

    if (mat.map && mat.map !== orig) mat.map.dispose?.();

    mat.map = orig;
    mat.color?.set?.(0xffffff);
    mat.needsUpdate = true;
  };

  return (
    <>
      {sceneReady && (
        <div
          style={{
            position: "absolute",
            top: 16,
            left: "50%",
            transform: "translateX(-50%)",
            display: "flex",
            gap: 12,
            zIndex: 10,
            background: "rgba(255,255,255,0.8)",
            padding: "8px 16px",
            borderRadius: 999,
            backdropFilter: "blur(8px)",
          }}
        >
          <button
            onClick={restoreOriginal}
            style={{
              width: 32,
              height: 32,
              borderRadius: "50%",
              border: "2px solid #666",
              background: "#d7262b",
            }}
          />

          <button
            onClick={() => setImageTexture("/textures/can_pink.png")}
            style={{
              width: 32,
              height: 32,
              borderRadius: "50%",
              border: "2px solid #666",
              background: "#ff9adf",
            }}
          />

          <button
            onClick={() => setImageTexture("/textures/can_yellow.png")}
            style={{
              width: 32,
              height: 32,
              borderRadius: "50%",
              border: "2px solid #666",
              background: "#ffd447",
            }}
          />

          <button
            onClick={() => setImageTexture("/textures/can_blue.png")}
            style={{
              width: 32,
              height: 32,
              borderRadius: "50%",
              border: "2px solid #666",
              background: "#32cfe3ff",
            }}
          />
        </div>
      )}

      <div
        ref={containerRef}
        style={{
          position: "fixed",
          inset: 0,
          width: "100vw",
          height: "100vh",
        }}
      />
    </>
  );
}

export default ThreeScene;
