import { AfterViewInit, Component, ElementRef, OnDestroy, ViewChild } from '@angular/core';

@Component({
  selector: 'app-strategy-scene',
  template: `<div #host class="scene" aria-hidden="true"></div>`,
  styles: [`
    :host { display: block; width: 100%; height: 100%; }
    .scene { width: 100%; height: 100%; min-height: 320px; }
  `]
})
export class StrategySceneComponent implements AfterViewInit, OnDestroy {
  @ViewChild('host', { static: true }) host!: ElementRef<HTMLDivElement>;

  private destroyed = false;
  private cleanup: () => void = () => {};

  ngAfterViewInit() { this.init(); }
  ngOnDestroy() { this.destroyed = true; this.cleanup(); }

  private async init() {
    const THREE = await import('three');
    if (this.destroyed) return;

    const el = this.host.nativeElement;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

    let renderer: InstanceType<typeof THREE.WebGLRenderer>;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      return;
    }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    camera.position.set(0, 2.8, 10.5);
    camera.lookAt(0, 1.7, 0);

    scene.add(new THREE.AmbientLight(0xffffff, 0.9));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(4, 8, 6);
    scene.add(sun);
    const glow = new THREE.PointLight(0x7a3bff, 80, 22);
    glow.position.set(-4, 3, 3);
    scene.add(glow);

    const root = new THREE.Group();
    scene.add(root);

    const colors = ['#7a3bff', '#5b6cff', '#3a8bff', '#18a0ff', '#00b4ff'];
    const heights = [1, 1.7, 2.4, 3.2, 4.1];
    const bars = heights.map((h, i) => {
      const geo = new THREE.BoxGeometry(0.75, h, 0.75);
      geo.translate(0, h / 2, 0);
      const mat = new THREE.MeshStandardMaterial({ color: colors[i], roughness: 0.3, metalness: 0.25 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.x = (i - 2) * 1.1;
      mesh.scale.y = reduce ? 1 : 0.001;
      root.add(mesh);
      return mesh;
    });

    const pts = heights.map((h, i) => new THREE.Vector3((i - 2) * 1.1, h + 0.6, 0));
    const curve = new THREE.CatmullRomCurve3(pts);
    const lineMat = new THREE.MeshStandardMaterial({
      color: '#ffffff', emissive: '#00b4ff', emissiveIntensity: 0.7, transparent: true, opacity: reduce ? 1 : 0
    });
    root.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 60, 0.05, 8), lineMat));
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.5, 16), lineMat);
    head.position.copy(pts[pts.length - 1]);
    head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), curve.getTangent(1).normalize());
    root.add(head);

    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(3.7, 3.7, 0.1, 64),
      new THREE.MeshStandardMaterial({ color: '#1a1f5c', roughness: 0.6, transparent: true, opacity: 0.7 })
    );
    base.position.y = -0.05;
    root.add(base);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(3.3, 0.03, 12, 120),
      new THREE.MeshStandardMaterial({ color: '#00b4ff', emissive: '#00b4ff', emissiveIntensity: 0.8 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.07;
    root.add(ring);

    const orbiters = [0, 1, 2, 3].map(() => {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(0.13, 16, 16),
        new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#7a3bff', emissiveIntensity: 1 })
      );
      root.add(m);
      return m;
    });

    let mx = 0, my = 0;
    const onMove = (e: PointerEvent) => {
      mx = e.clientX / innerWidth - 0.5;
      my = e.clientY / innerHeight - 0.5;
    };
    addEventListener('pointermove', onMove);

    const resize = () => {
      const w = el.clientWidth, h = el.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();

    const clock = new THREE.Clock();
    const clamp = (v: number) => Math.min(1, Math.max(0, v));
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const t = reduce ? 10 : clock.getElapsedTime();

      bars.forEach((b, i) => {
        const p = clamp((t - i * 0.15) / 0.9);
        b.scale.y = Math.max(0.001, 1 - Math.pow(1 - p, 3));
      });
      lineMat.opacity = clamp((t - 1.3) / 0.6);

      orbiters.forEach((o, i) => {
        const a = t * 0.8 + (i * Math.PI) / 2;
        o.position.set(Math.cos(a) * 3.3, 0.2, Math.sin(a) * 3.3);
      });
      ring.scale.setScalar(1 + Math.sin(t * 2) * 0.015);

      root.rotation.y = Math.sin(t * 0.35) * 0.5 + mx * 0.6;
      root.rotation.x = my * 0.12;
      root.position.y = Math.sin(t * 1.2) * 0.08;

      renderer.render(scene, camera);
    };
    loop();

    this.cleanup = () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      removeEventListener('pointermove', onMove);
      scene.traverse((o: any) => {
        if (o.isMesh) {
          o.geometry.dispose();
          o.material.dispose();
        }
      });
      renderer.dispose();
      renderer.domElement.remove();
    };
  }
}