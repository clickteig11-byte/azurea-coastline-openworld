import * as THREE from 'three';

// The cars ship with independent front steering and wheel pivots.
// Spin only the wheel children so the brake calipers stay fixed.
export function rivalRig(scene: THREE.Object3D) {
  const wheels: THREE.Object3D[] = [], axles: THREE.Object3D[] = [];
  const brake = { value: 0 };
  let radius = .33;
  scene.updateMatrixWorld(true);
  scene.traverse(node => {
    if (node.name.startsWith('wheel-')) {
      wheels.push(node);
      radius = new THREE.Box3().setFromObject(node).getSize(new THREE.Vector3()).y/2 || radius;
    }
    if (node.name.startsWith('steer-')) axles.push(node);
    if (!(node instanceof THREE.Mesh) || !['body','mesh_0'].includes(node.name)) return;
    // Isolate the red rear lens vertices in the existing painted body.
    const material = node.material as THREE.MeshStandardMaterial;
    material.onBeforeCompile = shader => {
      shader.uniforms.uBrake = brake;
      shader.vertexShader = 'varying float lens;\n' + shader.vertexShader.replace('#include <color_vertex>', `
        #include <color_vertex>
        lens = float(position.z < -1.6 && color.r > .06 && color.r > 5. * max(color.g, color.b));
      `);
      shader.fragmentShader = 'uniform float uBrake; varying float lens;\n' +
        shader.fragmentShader.replace('#include <emissivemap_fragment>', `
          #include <emissivemap_fragment>
          totalEmissiveRadiance += vec3(1.,.018,.003) * lens * (.18 + 2.4*uBrake);
        `);
    };
  });
  let lastDistance=NaN, lastYaw=0, lastSpeed=0, steering=0;
  return (distance:number, yaw:number, speed:number, dt:number, held:boolean) => {
    const travel=distance-lastDistance;
    if (held || !(travel>=0 && travel<5)) {
      steering=0;
      brake.value=held ? 1 : 0;
    } else {
      const turn=Math.atan2(Math.sin(yaw-lastYaw), Math.cos(yaw-lastYaw));
      const angle=travel>.001 ? THREE.MathUtils.clamp(Math.atan(2.7*turn/travel),-.52,.52) : 0;
      steering=THREE.MathUtils.damp(steering,angle,14,dt);
      brake.value=THREE.MathUtils.damp(brake.value,speed<.2 || lastSpeed-speed>dt*2 ? 1 : 0,18,dt);
      for(const wheel of wheels) wheel.rotation.x=(wheel.rotation.x+travel/radius)%(2*Math.PI);
    }
    for(const axle of axles) axle.rotation.y=steering;
    lastDistance=distance;
    lastYaw=yaw;
    lastSpeed=speed;
  };
}
