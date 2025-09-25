import { useEffect, useRef, useState } from "react";
import * as THREE from 'three';
import { useIsMobile } from "@/hooks/use-mobile";

interface AIHologramFaceProps {
  isStreaming?: boolean;
  isListening?: boolean;
  chatType?: "general" | "private" | "design" | "wholesale";
}

export default function AIHologramFace({ 
  isStreaming = false, 
  isListening = false,
  chatType = "wholesale" 
}: AIHologramFaceProps) {
  const isMobile = useIsMobile();
  const mountRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene>();
  const rendererRef = useRef<THREE.WebGLRenderer>();
  const cameraRef = useRef<THREE.PerspectiveCamera>();
  const headGroupRef = useRef<THREE.Group>();
  const animationFrameRef = useRef<number>();
  const materialRef = useRef<THREE.ShaderMaterial>();
  const wireframeMaterialRef = useRef<THREE.LineBasicMaterial>();
  const clockRef = useRef(new THREE.Clock());
  const [isInitialized, setIsInitialized] = useState(false);
  const resourcesRef = useRef<(THREE.BufferGeometry | THREE.Material | THREE.Texture)[]>([]);

  // Create simple holographic head geometry
  const createSimpleHolographicHead = () => {
    // Simple sphere with minimal human head proportions for hologram
    const headGeometry = new THREE.SphereGeometry(1.0, 32, 24); // Reduced complexity
    
    const positions = headGeometry.attributes.position;
    const vertices = positions.array as Float32Array;
    
    // Minimal modifications for basic head shape
    for (let i = 0; i < vertices.length; i += 3) {
      let x = vertices[i];
      let y = vertices[i + 1];
      let z = vertices[i + 2];
      
      const length = Math.sqrt(x * x + y * y + z * z);
      const ny = y / length;
      const nz = z / length;
      
      // Simple head proportions - just basic shape
      if (nz > 0 && ny > -0.3) {
        // Slightly flatten the face
        z *= 0.85;
      }
      
      // Taper bottom for neck area
      if (ny < -0.7) {
        const neckFactor = Math.max(0.4, 1 + (ny + 0.7) * 2);
        x *= neckFactor;
        z *= neckFactor;
      }
      
      vertices[i] = x;
      vertices[i + 1] = y;
      vertices[i + 2] = z;
    }
    
    positions.needsUpdate = true;
    headGeometry.computeVertexNormals();
    
    return headGeometry;
  };



  // Optimized holographic material with clear horizontal scanning lines
  const createHolographicScanlineMaterial = () => {
    const vertexShader = `
      varying vec3 vWorldPosition;
      varying vec3 vNormal;
      varying vec2 vUv;
      
      void main() {
        vUv = uv;
        vNormal = normalize(normalMatrix * normal);
        vWorldPosition = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `;
    
    const fragmentShader = `
      uniform float time;
      uniform vec3 color;
      uniform float opacity;
      uniform float scanlineIntensity;
      uniform float scanlineFrequency;
      
      varying vec3 vWorldPosition;
      varying vec3 vNormal;
      varying vec2 vUv;
      
      void main() {
        // Clean horizontal scanning lines like in reference image
        float scanY = vWorldPosition.y + time * 0.5;
        float scanline = step(0.5, sin(scanY * scanlineFrequency));
        
        // Create bright scanning bands that move down
        float movingScan = step(0.8, sin((vWorldPosition.y - time * 2.0) * 8.0));
        
        // Fresnel effect for holographic glow
        vec3 viewDirection = normalize(cameraPosition - vWorldPosition);
        float fresnel = pow(1.0 - dot(vNormal, viewDirection), 3.0);
        
        // Base color with fresnel glow
        vec3 baseColor = color * (0.4 + fresnel * 0.6);
        
        // Apply scanning effects
        vec3 finalColor = baseColor * (1.0 + scanline * scanlineIntensity);
        finalColor += color * movingScan * 1.5; // Bright moving scan lines
        
        // Clean output without excessive flicker
        float alpha = opacity * (0.8 + scanline * 0.2 + movingScan * 0.3);
        
        gl_FragColor = vec4(finalColor, alpha);
      }
    `;
    
    const material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        time: { value: 0.0 },
        color: { value: new THREE.Color(0x00ccff) }, // Bright cyan like reference
        opacity: { value: 0.3 },
        scanlineIntensity: { value: 1.0 },
        scanlineFrequency: { value: 20.0 } // More frequent lines like reference
      },
      transparent: true,
      blending: THREE.AdditiveBlending, // Better glow effect
      side: THREE.DoubleSide
    });
    
    resourcesRef.current.push(material);
    return material;
  };

  // Enhanced wireframe material for holographic effect
  const createEnhancedWireframeMaterial = () => {
    const material = new THREE.LineBasicMaterial({
      color: 0x00ccff, // Bright cyan like the reference image
      transparent: true,
      opacity: 0.9, // More visible
      linewidth: 2.0 // Thicker lines
    });
    
    resourcesRef.current.push(material);
    return material;
  };

  // Initialize the scene
  useEffect(() => {
    if (!mountRef.current || isInitialized) return;

    try {
      // Scene setup
      const scene = new THREE.Scene();
      sceneRef.current = scene;

      // Camera with better positioning
      const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 1000);
      camera.position.set(0, 0.1, 2.5);
      camera.lookAt(0, 0, 0);
      cameraRef.current = camera;

      // Renderer with enhanced settings
      const renderer = new THREE.WebGLRenderer({ 
        antialias: true, 
        alpha: true,
        powerPreference: "high-performance"
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      rendererRef.current = renderer;

      // Create simple holographic head geometry
      const headGeometry = createSimpleHolographicHead();
      resourcesRef.current.push(headGeometry);
      const holographicMaterial = createHolographicScanlineMaterial();
      const wireframeMaterial = createEnhancedWireframeMaterial();
      
      materialRef.current = holographicMaterial;
      wireframeMaterialRef.current = wireframeMaterial;

      // Basic material doesn't need camera position

      // Create head group
      const headGroup = new THREE.Group();
      
      // Solid holographic mesh with reduced opacity to emphasize wireframe
      const solidHead = new THREE.Mesh(headGeometry, holographicMaterial);
      headGroup.add(solidHead);
      
      // Wireframe overlay using EdgesGeometry for holographic effect
      const wireframeGeometry = new THREE.EdgesGeometry(headGeometry, 15); // Only show significant edges
      const wireframeHead = new THREE.LineSegments(wireframeGeometry, wireframeMaterial);
      headGroup.add(wireframeHead);
      
      resourcesRef.current.push(wireframeGeometry);
      
      // No facial features needed for hologram - only wireframe contours
      
      // Position and scale
      headGroup.scale.set(0.6, 0.6, 0.6);
      headGroup.position.set(0, -0.05, 0);
      
      headGroupRef.current = headGroup;
      scene.add(headGroup);

      // Simplified holographic lighting - minimal setup for better wireframe visibility
      const ambientLight = new THREE.AmbientLight(0x001133, 0.2);
      scene.add(ambientLight);
      
      // Single main light for wireframe illumination
      const mainLight = new THREE.DirectionalLight(0x00ccff, 0.4);
      mainLight.position.set(0, 1, 2);
      mainLight.target.position.set(0, 0, 0);
      mainLight.castShadow = false;
      scene.add(mainLight);
      scene.add(mainLight.target);

      mountRef.current.appendChild(renderer.domElement);
      setIsInitialized(true);

      // Enhanced animation loop
      const animate = () => {
        if (!renderer || !scene || !camera) return;

        animationFrameRef.current = requestAnimationFrame(animate);

        const time = clockRef.current.getElapsedTime();
        
        // Update shader uniforms for holographic effects
        if (holographicMaterial) {
          holographicMaterial.uniforms.time.value = time;
          
          // Update based on state - reduced opacity to emphasize wireframe
          if (isStreaming) {
            holographicMaterial.uniforms.opacity.value = 0.3;
            holographicMaterial.uniforms.scanlineIntensity.value = 1.2;
          } else if (isListening) {
            holographicMaterial.uniforms.opacity.value = 0.2;
            holographicMaterial.uniforms.scanlineIntensity.value = 1.0;
          } else {
            holographicMaterial.uniforms.opacity.value = 0.15;
            holographicMaterial.uniforms.scanlineIntensity.value = 0.8;
          }
        }
        
        // Sophisticated life-like animations
        if (headGroup) {
          // Natural idle head movement - very subtle
          const idleMovement = {
            rotationY: Math.sin(time * 0.2) * 0.05 + Math.sin(time * 0.7) * 0.02,
            rotationX: Math.sin(time * 0.15) * 0.025 + Math.cos(time * 0.6) * 0.015,
            rotationZ: Math.sin(time * 0.3) * 0.008
          };
          
          // Enhanced breathing cycle - more realistic
          const breathCycle = time * 0.8;
          const inhale = (Math.sin(breathCycle) + 1) / 2; // 0 to 1
          const breathScale = 1 + (inhale * 0.015 + Math.sin(breathCycle * 2) * 0.003);
          
          // Micro movements for realism
          const microMovements = {
            posY: Math.sin(time * 1.2) * 0.008 + Math.sin(time * 0.9) * 0.005,
            posX: Math.sin(time * 0.4) * 0.003,
            posZ: Math.sin(time * 0.35) * 0.002
          };
          
          // Apply all movements
          headGroup.rotation.y = idleMovement.rotationY;
          headGroup.rotation.x = idleMovement.rotationX;
          headGroup.rotation.z = idleMovement.rotationZ;
          
          headGroup.position.set(
            microMovements.posX,
            -0.05 + microMovements.posY,
            microMovements.posZ
          );
          
          headGroup.scale.set(
            0.6 * breathScale,
            0.6 * breathScale,
            0.6 * breathScale
          );
          
          // No facial feature animations needed for hologram
        }
        
        // Simplified lighting animation - no flicker for clean hologram effect
        // Holographic lighting should be stable for better wireframe visibility

        renderer.render(scene, camera);
      };

      animate();

    } catch (error) {
      console.error('Error initializing hologram:', error);
    }

    // Cleanup
    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      
      resourcesRef.current.forEach(resource => {
        if ('dispose' in resource) {
          resource.dispose();
        }
      });
      
      if (rendererRef.current && mountRef.current?.contains(rendererRef.current.domElement)) {
        mountRef.current.removeChild(rendererRef.current.domElement);
        rendererRef.current.dispose();
      }
    };
  }, []);

  // Handle resize
  useEffect(() => {
    const handleResize = () => {
      if (!rendererRef.current || !cameraRef.current || !mountRef.current) return;
      
      const width = mountRef.current.clientWidth;
      const height = mountRef.current.clientHeight;
      
      cameraRef.current.aspect = width / height;
      cameraRef.current.updateProjectionMatrix();
      rendererRef.current.setSize(width, height);
    };

    const resizeObserver = new ResizeObserver(handleResize);
    if (mountRef.current) {
      resizeObserver.observe(mountRef.current);
      handleResize();
    }

    return () => resizeObserver.disconnect();
  }, [isInitialized]);

  // Update material based on props and chat type
  useEffect(() => {
    if (materialRef.current && wireframeMaterialRef.current) {
      // Set colors based on chat type
      let color = new THREE.Color(0x00ffff);
      switch (chatType) {
        case "wholesale":
          color = new THREE.Color(0x00ffff); // Cyan for wholesale
          break;
        case "design":
          color = new THREE.Color(0xff00ff); // Magenta for design
          break;
        case "private":
          color = new THREE.Color(0x00ff00); // Green for private
          break;
        default:
          color = new THREE.Color(0x0099ff); // Blue for general
      }
      
      materialRef.current.uniforms.color.value = color;
      wireframeMaterialRef.current.color = color;
    }
  }, [isStreaming, isListening, chatType]);

  return (
    <div className="w-full h-full relative">
      <div 
        ref={mountRef} 
        className="w-full h-full overflow-hidden"
        style={{ 
          minHeight: isMobile ? '200px' : '300px',
          maxHeight: isMobile ? '250px' : '500px',
          background: 'radial-gradient(circle at center, rgba(0,50,100,0.2) 0%, rgba(0,0,0,0.95) 100%)'
        }}
      />
      
      {/* Enhanced status indicator */}
      <div className={`absolute bottom-2 left-2 ${isMobile ? 'text-xs' : 'text-xs'} text-red-400 opacity-70 font-mono`}>
        {isStreaming ? "● ПЕРЕДАЧА ДАННЫХ" : isListening ? "● АНАЛИЗ СИГНАЛА" : "● ТЕСТ ОБНОВЛЕНИЯ"}
      </div>
      
      {/* Hologram quality indicator */}
      <div className={`absolute top-2 right-2 ${isMobile ? 'text-xs' : 'text-xs'} text-red-400 opacity-50 font-mono`}>
        🚨 ФАЙЛ ОБНОВЛЕН 🚨
      </div>
    </div>
  );
}