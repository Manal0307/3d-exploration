import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls, GLTFLoader, RGBELoader } from "three-stdlib";

function ThreeScene() {
  const containerRef = useRef(null);

  // refs pour le 3D
  const sceneRef = useRef(null);
  const cameraRef = useRef(null);
  const rendererRef = useRef(null);
  const controlsRef = useRef(null);

  // refs pour le matériau de la canette
  const canetteMaterialRef = useRef(null);
  const originalMapRef = useRef(null); // texture rouge d’origine
  const maxAnisoRef = useRef(1);

  const [sceneReady, setSceneReady] = useState(false);

  // === INIT DE LA SCÈNE : 1x ===
  useEffect(() => {
    const scene = new THREE.Scene();
    sceneRef.current = scene;

    // CAMERA
    const camera = new THREE.PerspectiveCamera(
      75,
      window.innerWidth / window.innerHeight,
      0.1,
      1000
    );
    camera.position.set(0, 0.5, 3);
    cameraRef.current = camera;

    // RENDERER
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(window.devicePixelRatio);

    // color management
    if ("outputColorSpace" in renderer) {
      renderer.outputColorSpace = THREE.SRGBColorSpace;
    } else {
      renderer.outputEncoding = THREE.sRGBEncoding;
    }

    rendererRef.current = renderer;
    maxAnisoRef.current = renderer.capabilities.getMaxAnisotropy();

    if (containerRef.current) {
      containerRef.current.innerHTML = "";
      containerRef.current.appendChild(renderer.domElement);
    }

    // ORBIT CONTROLS
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controlsRef.current = controls;

    // HDRI ENVIRONNEMENT
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();

    new RGBELoader().setPath("/hdr/").load(
      "farmland_overcast_1k.hdr",
      (hdr) => {
        const envMap = pmrem.fromEquirectangular(hdr).texture;
        scene.environment = envMap;
        scene.background = envMap;
        hdr.dispose();
        pmrem.dispose();
      },
      undefined,
      (err) => console.error("HDR error:", err)
    );

    // CHARGER LE MODELE UNE FOIS
    const loader = new GLTFLoader();
    loader.load(
      "/models/cola.glb",
      (gltf) => {
        const model = gltf.scene;

        // recentrer la canette
        const box = new THREE.Box3().setFromObject(model);
        const center = box.getCenter(new THREE.Vector3());
        model.position.sub(center);
        model.position.y -= 0.3;

        // trouver le matériau de la canette (celui avec la map)
        let found = false;
        model.traverse((child) => {
          if (child.isMesh && child.material) {
            const mat = child.material;
            if (!found && mat.map) {
              canetteMaterialRef.current = mat;
              originalMapRef.current = mat.map;
              found = true;
              console.log("✔ Material trouvé pour la canette :", mat.name);
            }
          }
        });

        if (!found) {
          console.warn(
            "⚠ Aucun matériau avec map trouvé, on prend le premier mesh comme fallback."
          );
          model.traverse((child) => {
            if (!canetteMaterialRef.current && child.isMesh && child.material) {
              canetteMaterialRef.current = child.material;
            }
          });
        }

        // un peu de tuning PBR
        const m = canetteMaterialRef.current;
        if (m) {
          if ("metalness" in m) m.metalness = 1.0;
          if ("roughness" in m) m.roughness = 0.05;
          if ("envMapIntensity" in m) m.envMapIntensity = 1.0;
        }

        scene.add(model);
        setSceneReady(true);
      },
      undefined,
      (err) => console.error("GLB load error:", err)
    );

    // loop
    let stop = false;
    const animate = () => {
      if (stop) return;
      requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    // resize
    const onResize = () => {
      const cam = cameraRef.current;
      const rend = rendererRef.current;
      if (!cam || !rend) return;
      cam.aspect = window.innerWidth / window.innerHeight;
      cam.updateProjectionMatrix();
      rend.setSize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener("resize", onResize);

    // cleanup
    return () => {
      stop = true;
      window.removeEventListener("resize", onResize);
      controls.dispose();

      scene.traverse((child) => {
        if (child.isMesh) {
          child.geometry?.dispose?.();
          const mat = child.material;
          if (Array.isArray(mat)) {
            mat.forEach((m) => {
              m.map?.dispose?.();
              m.dispose?.();
            });
          } else if (mat) {
            mat.map?.dispose?.();
            mat.dispose?.();
          }
        }
      });

      renderer.dispose();
      if (containerRef.current) containerRef.current.innerHTML = "";
    };
  }, []);

  // helper pour marquer texture en sRGB
  const markSRGB = (tex) => {
    if (!tex) return;
    if ("colorSpace" in tex) {
      tex.colorSpace = THREE.SRGBColorSpace;
    } else {
      tex.encoding = THREE.sRGBEncoding;
    }
  };

  // === CHANGER LA TEXTURE DE LA CANETTE ===
  const setImageTexture = (url) => {
    const mat = canetteMaterialRef.current;
    if (!mat) {
      console.warn("Matériau de la canette pas encore prêt");
      return;
    }

    const loader = new THREE.TextureLoader();
    loader.load(
      url,
      (tex) => {
        markSRGB(tex);
        tex.flipY = false;

        // copier les paramètres de l’original si dispo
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
        tex.generateMipmaps = true;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;

        // libérer ancienne map (sauf l’original qu’on garde)
        if (mat.map && mat.map !== originalMapRef.current) {
          mat.map.dispose?.();
        }

        mat.map = tex;
        mat.color?.set?.(0xffffff);
        mat.needsUpdate = true;
        console.log("🖼️ Nouvelle texture :", url);
      },
      undefined,
      (err) => console.error("Texture load error:", err)
    );
  };

  // === RESTAURER LA TEXTURE ROUGE D’ORIGINE ===
  const restoreOriginal = () => {
    const mat = canetteMaterialRef.current;
    const orig = originalMapRef.current;
    if (!mat || !orig) {
      console.warn("Pas d’original à restaurer");
      return;
    }

    // supprimer éventuellement une texture custom
    if (mat.map && mat.map !== orig) {
      mat.map.dispose?.();
    }

    mat.map = orig;
    mat.color?.set?.(0xffffff);
    if ("metalness" in mat) mat.metalness = 1.0;
    if ("roughness" in mat) mat.roughness = 0.05;
    mat.needsUpdate = true;
    console.log("↩️ Texture originale restaurée");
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
            alignItems: "center",
          }}
        >
          {/* Rouge = map originale */}
          <button
            onClick={restoreOriginal}
            title="Rouge (original)"
            style={{
              width: 32,
              height: 32,
              borderRadius: "50%",
              border: "2px solid #666",
              background: "#d7262b",
              cursor: "pointer",
            }}
          />

          {/* Rose */}
          <button
            onClick={() => setImageTexture("public/textures/can_pink.png")}
            title="Rose"
            style={{
              width: 32,
              height: 32,
              borderRadius: "50%",
              border: "2px solid #666",
              background: "#ff9adf",
              cursor: "pointer",
            }}
          />

          {/* Jaune */}
          <button
            onClick={() => setImageTexture("public/textures/can_yellow.png")}
            title="Jaune"
            style={{
              width: 32,
              height: 32,
              borderRadius: "50%",
              border: "2px solid #666",
              background: "#ffd447",
              cursor: "pointer",
            }}
          />

          {/* Bleu */}
          <button
            onClick={() => setImageTexture("/textures/can_blue.png")}
            title="Bleu"
            style={{
              width: 32,
              height: 32,
              borderRadius: "50%",
              border: "2px solid #666",
              background: "#32cfe3ff",
              cursor: "pointer",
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
          overflow: "hidden",
        }}
      />
    </>
  );
}

export default ThreeScene;
