import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls, GLTFLoader, RGBELoader } from "three-stdlib";

let canetteMaterial = null;

function ThreeScene() {
  const containerRef = useRef();
  const [sceneReady, setSceneReady] = useState(false);

  useEffect(() => {
    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(
      75,
      window.innerWidth / window.innerHeight,
      0.1,
      1000
    );
    camera.position.set(0, 0.5, 3);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.outputEncoding = THREE.sRGBEncoding;

    containerRef.current.innerHTML = "";
    containerRef.current.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    pmremGenerator.compileEquirectangularShader();

    new RGBELoader().setPath("/hdr/").load(
      "farmland_overcast_1k.hdr",
      (hdrTexture) => {
        const envMap = pmremGenerator.fromEquirectangular(hdrTexture).texture;
        scene.environment = envMap;
        scene.background = envMap;

        hdrTexture.dispose();
        pmremGenerator.dispose();
      },
      undefined,
      (err) => {
        console.error("Erreur HDRI :", err);
      }
    );

    const loader = new GLTFLoader();
    loader.load("/models/jost.glb", (gltf) => {
      const model = gltf.scene;
      model.scale.set(1, 1, 1);

      const box = new THREE.Box3().setFromObject(model);
      const center = box.getCenter(new THREE.Vector3());
      model.position.sub(center);
      model.position.y -= 0.4;

      model.traverse((child) => {
        if (child.isMesh && child.material) {
          // On garde la texture ! 👇
          child.material.color.set("white"); // teinte de base
          child.material.envMapIntensity = 1.5;
          child.material.needsUpdate = true;

          // On sauvegarde le matériau pour le modifier plus tard
          if (!canetteMaterial) {
            canetteMaterial = child.material;
          }
        }
      });

      scene.add(model);
      setSceneReady(true);
    });

    const animate = () => {
      requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener("resize", handleResize);

    return () => {
      if (containerRef.current && renderer.domElement) {
        containerRef.current.removeChild(renderer.domElement);
      }
      window.removeEventListener("resize", handleResize);
    };
  }, []);

  const changeCanColor = (color) => {
    if (canetteMaterial) {
      canetteMaterial.color.set(color); // applique une teinte
      canetteMaterial.needsUpdate = true;
    }
  };

  return (
    <>
      {/* Boutons couleur */}
      {sceneReady && (
        <div
          style={{
            position: "absolute",
            top: "20px",
            left: "50%",
            transform: "translateX(-50%)",
            display: "flex",
            gap: "12px",
            zIndex: 10,
          }}
        >
          <div
            onClick={() => changeCanColor("pink")}
            style={{
              width: "40px",
              height: "40px",
              borderRadius: "50%",
              backgroundColor: "pink",
              cursor: "pointer",
              border: "2px solid #aaa",
              boxShadow: "0 2px 4px rgba(0,0,0,0.2)",
            }}
          />
          <div
            onClick={() => changeCanColor("yellow")}
            style={{
              width: "40px",
              height: "40px",
              borderRadius: "50%",
              backgroundColor: "yellow",
              cursor: "pointer",
              border: "2px solid #aaa",
              boxShadow: "0 2px 4px rgba(0,0,0,0.2)",
            }}
          />
        </div>
      )}

      {/* Scène 3D */}
      <div
        ref={containerRef}
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          width: "100vw",
          height: "100vh",
          overflow: "hidden",
        }}
      />
    </>
  );
}

export default ThreeScene;
