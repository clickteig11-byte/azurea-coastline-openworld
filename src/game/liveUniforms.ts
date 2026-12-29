import type { IUniform, ShaderMaterial } from 'three';

// Fiber copies the entries of a declarative uniforms prop. Scalar updates
// then land on detached wrappers. Bind the simulation's actual map instead.
export function liveUniforms(uniforms:Record<string,IUniform>){
  return (material:ShaderMaterial)=>{ material.uniforms=uniforms; };
}
