# Three.js Can Scene (React)

Dit project is gebouwd met **React + Vite** en gebruikt **Three.js** om een interactief 3D can-model weer te geven.  
De scene maakt gebruik van een **HDRI environment map** voor realistische belichting en laat toe om dynamisch de **texture** van de can te veranderen via knoppen.

## Features

- Three.js scene setup (Scene, PerspectiveCamera, WebGLRenderer)
- OrbitControls voor rotatie en zoom
- GLTFLoader voor het laden van een `.glb` 3D-model
- HDRI belichting met RGBELoader
- Dynamisch wisselen van textures
- Automatische resize handling
- Correcte cleanup om memory leaks te vermijden

## Gebruikte code en bronnen

1. `import * as THREE from "three";`  
   → Basis van Three.js (scene, camera, renderer, material, etc.)  
   🔗 https://threejs.org/docs/

2. `import { OrbitControls } from "three-stdlib";`  
   → Laat toe om de camera te bewegen met muis (draaien, zoomen)  
   🔗 https://threejs.org/docs/#examples/en/controls/OrbitControls

3. `import { GLTFLoader } from "three-stdlib";`  
   → Voor het laden van `.glb` modellen zoals de can  
   🔗 https://threejs.org/docs/#examples/en/loaders/GLTFLoader

4. `const pmrem = new THREE.PMREMGenerator(renderer);`  
   → Converteert HDR naar environment map bruikbaar met PBR  
   🔗 https://threejs.org/docs/#api/en/extras/PMREMGenerator

5. `new THREE.TextureLoader().load("/textures/can_pink.png");`  
   → Laadt een nieuwe texture voor het label van het blikje  
   🔗 https://threejs.org/docs/#api/en/loaders/TextureLoader

6. `scene.environment = envMap;`  
   → Maakt reflecties mogelijk via de HDRI in PBR-materialen  
   🔗 https://threejs.org/docs/#api/en/scenes/Scene.environment

7. 🎥 **Leer Three.js (video tutorial)**  
   → Uitgebreide uitleg over Three.js en scene setup  - HDR/ Color space ect
   🔗 https://youtu.be/6XvqaokjuYU?si=0wPivIzPxduGVi9o
