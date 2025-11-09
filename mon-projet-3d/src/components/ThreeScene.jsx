import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls, GLTFLoader, RGBELoader } from "three-stdlib";

function ThreeScene() {
  const containerRef = useRef(null);

  const initializedRef = useRef(false);
  const sceneRef = useRef(null);
  const cameraRef = useRef(null);
  const rendererRef = useRef(null);
  const controlsRef = useRef(null);
  const envMapRef = useRef(null);
  const pmremRef = useRef(null);

  const canetteMaterialRef = useRef(null);
  const originalMapRef = useRef(null);
  const maxAnisoRef = useRef(1);

  const [sceneReady, setSceneReady] = useState(false);

  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;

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
    if ("outputColorSpace" in renderer) {
      renderer.outputColorSpace = THREE.SRGBColorSpace;
    } else {
      renderer.outputEncoding = THREE.sRGBEncoding;
    }
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight);
    maxAnisoRef.current = renderer.capabilities.getMaxAnisotropy();
    rendererRef.current = renderer;

    if (containerRef.current) {
      containerRef.current.innerHTML = "";
      containerRef.current.appendChild(renderer.domElement);
    }

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controlsRef.current = controls;

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    pmremGenerator.compileEquirectangularShader();
    pmremRef.current = pmremGenerator;

    new RGBELoader().setPath("/hdr/").load(
      "farmland_overcast_1k.hdr",
      (hdrTexture) => {
        const envMap = pmremGenerator.fromEquirectangular(hdrTexture).texture;
        scene.environment = envMap;
        scene.background = envMap;
        envMapRef.current = envMap;

        hdrTexture.dispose();
      },
      undefined,
      (err) => console.error("HDRI error:", err)
    );

    const loader = new GLTFLoader();
    loader.load(
      "/models/jost.glb",
      (gltf) => {
        const model = gltf.scene;
        model.scale.set(1, 1, 1);

        const box = new THREE.Box3().setFromObject(model);
        const center = box.getCenter(new THREE.Vector3());
        model.position.sub(center);
        model.position.y -= 0.4;

        let found = false;
        model.traverse((child) => {
          if (child.isMesh && child.material) {
            if (!found && child.material.map) {
              canetteMaterialRef.current = child.material;
              originalMapRef.current = child.material.map;
              found = true;
            }
          }
        });
        if (!found) {
          model.traverse((child) => {
            if (!canetteMaterialRef.current && child.isMesh && child.material) {
              canetteMaterialRef.current = child.material;
            }
          });
        }

        scene.add(model);
        setSceneReady(true);
      },
      undefined,
      (err) => console.error("Model error:", err)
    );

    let running = true;
    const animate = () => {
      if (!running) return;
      requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const onResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener("resize", onResize);

    return () => {
      running = false;
      window.removeEventListener("resize", onResize);
      controls.dispose();
      scene.traverse((obj) => {
        if (obj.isMesh) {
          obj.geometry?.dispose?.();
          const mat = obj.material;
          if (mat) {
            if (Array.isArray(mat)) {
              mat.forEach((m) => {
                m.map?.dispose?.();
                m.dispose?.();
              });
            } else {
              mat.map?.dispose?.();
              mat.dispose?.();
            }
          }
        }
      });
      scene.environment = null;
      scene.background = null;
      envMapRef.current?.dispose?.();
      pmremRef.current?.dispose?.();
      renderer.dispose();
      if (containerRef.current && renderer.domElement) {
        containerRef.current.removeChild(renderer.domElement);
      }
      canetteMaterialRef.current = null;
      originalMapRef.current = null;
      initializedRef.current = false;
    };
  }, []);

  // ======== HELPERS ========
  const versionSafeSRGB = (tex) => {
    if (!tex) return;
    if ("colorSpace" in tex) tex.colorSpace = THREE.SRGBColorSpace;
    else tex.encoding = THREE.sRGBEncoding;
  };

  const applyMap = (tex) => {
    const mat = canetteMaterialRef.current;
    const base = originalMapRef.current;
    if (!mat) return;
    versionSafeSRGB(tex);
    tex.flipY = false;
    if (base) {
      tex.wrapS = base.wrapS;
      tex.wrapT = base.wrapT;
      tex.offset.copy(base.offset);
      tex.repeat.copy(base.repeat);
      tex.center.copy(base.center);
      tex.rotation = base.rotation;
      tex.anisotropy = maxAnisoRef.current;
      tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
    }
    if (mat.map && mat.map !== originalMapRef.current) mat.map.dispose?.();
    mat.map = tex;
    mat.color?.set?.(0xffffff);
    mat.needsUpdate = true;
  };

  const setImageTexture = (url) => {
    const loader = new THREE.TextureLoader();
    loader.load(
      url,
      (tex) => applyMap(tex),
      undefined,
      (err) => console.error("Texture load error:", err)
    );
  };

  const setSolidColor = (hex) => {
    const mat = canetteMaterialRef.current;
    if (!mat) return;
    if (mat.map && mat.map !== originalMapRef.current) mat.map.dispose?.();
    mat.map = null;
    mat.color?.set?.(hex);
    if ("metalness" in mat) mat.metalness = 0.05;
    if ("roughness" in mat) mat.roughness = 0.85;
    mat.needsUpdate = true;
  };

  const restoreOriginal = () => {
    const mat = canetteMaterialRef.current;
    const orig = originalMapRef.current;
    if (!mat || !orig) return;
    if (mat.map && mat.map !== orig) mat.map.dispose?.();
    mat.map = orig;
    mat.color?.set?.(0xffffff);
    if ("metalness" in mat) mat.metalness = 0.2;
    if ("roughness" in mat) mat.roughness = 0.6;
    mat.needsUpdate = true;
  };

  // ======== UI ========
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
            alignItems: "center",
            background: "rgba(255,255,255,0.7)",
            padding: "8px 12px",
            borderRadius: 20,
            backdropFilter: "blur(6px)",
          }}
        >
          {/* Lichtpaars */}
          <button
            onClick={restoreOriginal}
            title="Lichtpaars"
            style={{
              width: 40,
              height: 40,
              borderRadius: "50%",
              background: "#e84640ff",
              border: "2px solid #666",
              cursor: "pointer",
            }}
          />
          {/* Lichtblauw */}
          <button
            onClick={() => setSolidColor("#A9D3FF")}
            title="Lichtblauw"
            style={{
              width: 40,
              height: 40,
              borderRadius: "50%",
              background: "#a8df93ff",
              border: "2px solid #666",
              cursor: "pointer",
            }}
          />
          {/* Rood texture */}
          <button
            onClick={() => setImageTexture("/textures/can_red.png")}
            title="Rood texture"
            style={{
              width: 40,
              height: 40,
              borderRadius: "50%",
              background: "#4d5abfff",
              border: "2px solid #666",
              cursor: "pointer",
            }}
          />
          {/* Geel texture */}
          <button
            onClick={() => setImageTexture("/textures/can_yellow.png")}
            title="Geel texture"
            style={{
              width: 40,
              height: 40,
              borderRadius: "50%",
              background: "#9138beff",
              border: "2px solid #666",
              cursor: "pointer",
            }}
          />
          {/* Reset */}
          <button
            onClick={restoreOriginal}
            title="Reset"
            style={{
              padding: "8px 12px",
              borderRadius: 12,
              border: "1px solid #666",
              background: "white",
              cursor: "pointer",
            }}
          >
            Reset
          </button>
        </div>
      )}

      <div
        ref={containerRef}
        style={{
          position: "fixed",
          inset: 0,
          width: "100vw",
          height: "100vh",
          overflow: "hidden",
        }}
      />
    </>
  );
}

export default ThreeScene;
