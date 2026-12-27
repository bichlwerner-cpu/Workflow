/**
 * Umriss um das Haus unter der Maus und das ausgewählte Haus: Maske in einen eigenen Puffer, daraus eine gleich dicke,
 * geglättete Linie mit weichem Schein. Bleibt bei jeder Entfernung gleich breit. Wo ein anderes Haus davorsteht, ist die Linie
 * nur schwach zu sehen, damit niemand sie für den Rahmen des vorderen Hauses hält.
 */
import * as THREE from 'three';

export class Outline {
  constructor(batch) {
    this.batch = batch; this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = false;
    this.target = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter });
    // Maske: rot/grün = Fläche des Hauses (Maus/Auswahl), blau/alpha = davon frei sichtbar; je Bildpunkt gilt der größte Wert
    const shared = this.shared = { uDepth: { value: null }, uSize: { value: new THREE.Vector2(1, 1) }, uRange: { value: new THREE.Vector2(1, 2) } };
    this.items = [[1, 0], [0, 1]].map((c) => {
      const m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ uniforms: { ...shared, uWho: { value: new THREE.Vector2(...c) } }, toneMapped: false, fog: false, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
        vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform highp sampler2D uDepth; uniform vec2 uSize, uRange, uWho; float far(float d){ return uRange.x * uRange.y / (uRange.y - d * (uRange.y - uRange.x)); }
          void main(){ float here = far(gl_FragCoord.z), seen = far(texture2D(uDepth, gl_FragCoord.xy / uSize).x); gl_FragColor = vec4(uWho, uWho * step(here, seen * 1.004 + 1.6)); }` }));
      m.matrixAutoUpdate = false; m.frustumCulled = false; m.visible = false; this.scene.add(m); return m;
    });
    const geo = new THREE.BufferGeometry(); // Lage kommt aus uv
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -999, 0, 0, -999, 0, 0, -999, 0, 0, -999, 0]), 3)); geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2)); geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.material = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false,
      uniforms: { uMask: { value: this.target.texture }, uRect: { value: new THREE.Vector4(-1, -1, 1, 1) }, uPx: { value: new THREE.Vector2() }, uWidth: { value: 2 } },
      vertexShader: 'uniform vec4 uRect; varying vec2 vP; void main(){ vec2 p=mix(uRect.xy,uRect.zw,uv); vP=p*0.5+0.5; gl_Position=vec4(p,0.0,1.0); }',
      fragmentShader: `uniform sampler2D uMask; uniform vec2 uPx; uniform float uWidth; varying vec2 vP;
        void main(){ vec2 c=texture2D(uMask,vP).rg, line=vec2(0.0), dark=vec2(0.0), glow=vec2(0.0), all=vec2(0.0), free=vec2(0.0);
          for(int i=0;i<12;i++){ float a=float(i)*0.5235988; vec2 d=vec2(cos(a),sin(a))*uPx*uWidth; vec4 p=texture2D(uMask,vP+d), q=texture2D(uMask,vP+d*1.75), r=texture2D(uMask,vP+d*4.2); line+=p.rg; dark+=q.rg; glow+=r.rg; all+=p.rg+q.rg+r.rg; free+=p.ba+q.ba+r.ba; }
          vec2 out_=1.0-c, open=mix(vec2(0.26),vec2(1.0),smoothstep(vec2(0.25),vec2(0.6),free/max(all,vec2(0.01)))); line=smoothstep(vec2(0.02),vec2(0.22),line/12.0)*out_*open; dark=smoothstep(vec2(0.02),vec2(0.25),dark/12.0)*out_*open*open*(1.0-line); glow*=out_*open/12.0;
          // helle Linie, dunkle Haarlinie außen (hält auch vor weißem Putz), beim gewählten Haus ein Schein
          vec3 hover=vec3(1.0,0.97,0.86), chosen=vec3(1.0,0.72,0.08), ink=vec3(0.10,0.055,0.02); float l=max(line.x,line.y), k=max(dark.x*0.40,dark.y*0.62)*(1.0-l), s=glow.y*0.42*(1.0-l)*(1.0-k), a=l+k+s;
          if(a<0.01) discard; gl_FragColor=vec4((mix(hover,chosen,step(line.x,line.y))*l+ink*k+chosen*s)/a,a);
          #include <colorspace_fragment>
        }` });
    this.quad = new THREE.Mesh(geo, this.material); this.quad.frustumCulled = false; this.quad.renderOrder = 900; this.quad.visible = false; this.quad.name = 'haus-umriss';
    this.stage = new THREE.Scene(); this.stage.add(this.quad); this.ids = [-1, -1]; this.size = new THREE.Vector2(); this.clear = new THREE.Color();
  }
  /** Hausnummern (Instanzen) oder -1 */
  set(hover, selected) { this.ids = [hover === selected ? -1 : hover, selected]; this.quad.visible = this.ids.some((i) => i >= 0); }
  draw(renderer, camera, depth) {
    if (!this.quad.visible) return;
    const auto = renderer.autoClear; this.shared.uDepth.value = depth; this.mask(renderer, camera); renderer.autoClear = false; renderer.setRenderTarget(null); renderer.render(this.stage, camera); renderer.autoClear = auto;
  }
  mask(renderer, camera) {
    const old = renderer.getRenderTarget(); renderer.getDrawingBufferSize(this.size); this.shared.uSize.value.copy(this.size); this.shared.uRange.value.set(camera.near, camera.far);
    if (this.target.width !== this.size.x || this.target.height !== this.size.y) this.target.setSize(this.size.x, this.size.y);
    const rect = this.material.uniforms.uRect.value.set(1, 1, -1, -1), v = new THREE.Vector3(), up = Math.max(1, this.size.y / 900);
    this.items.forEach((m, i) => {
      const id = this.ids[i]; m.visible = id >= 0; if (id < 0) return; this.batch.aliasInto(m, id);
      const box = this.batch.mesh.getBoundingBoxAt(this.batch.mesh.getGeometryIdAt(id), new THREE.Box3());
      for (let k = 0; k < 8; k++) { v.set(k & 1 ? box.max.x : box.min.x, k & 2 ? box.max.y : box.min.y, k & 4 ? box.max.z : box.min.z).applyMatrix4(m.matrixWorld).applyMatrix4(camera.matrixWorldInverse); if (v.z > -camera.near) { rect.set(-1, -1, 1, 1); break; } v.applyMatrix4(camera.projectionMatrix); rect.set(Math.min(rect.x, v.x), Math.min(rect.y, v.y), Math.max(rect.z, v.x), Math.max(rect.w, v.y)); }
    });
    const mx = 40 / this.size.x, my = 40 / this.size.y; rect.set(Math.max(-1, rect.x - mx), Math.max(-1, rect.y - my), Math.min(1, rect.z + mx), Math.min(1, rect.w + my)); this.material.uniforms.uPx.value.set(1 / this.size.x, 1 / this.size.y); this.material.uniforms.uWidth.value = 2.8 * up;
    const shadow = renderer.shadowMap.autoUpdate, info = renderer.info.autoReset, alpha = renderer.getClearAlpha(), auto = renderer.autoClear; renderer.getClearColor(this.clear);
    renderer.shadowMap.autoUpdate = false; renderer.info.autoReset = false; renderer.autoClear = true; renderer.setRenderTarget(this.target); renderer.setClearColor(0x000000, 0); renderer.render(this.scene, camera);
    renderer.setRenderTarget(old); renderer.setClearColor(this.clear, alpha); renderer.autoClear = auto; renderer.shadowMap.autoUpdate = shadow; renderer.info.autoReset = info;
  }
}
