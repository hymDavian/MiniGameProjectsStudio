/**
 * Semi-transparent skill range preview (Honor-of-Kings style indicators).
 */

export function createSkillAimPreview(THREE, parent) {
  const root = new THREE.Group();
  root.name = 'skillAimPreview';
  root.visible = false;
  parent.add(root);

  const lineMat = new THREE.MeshBasicMaterial({
    color: 0x64b5f6,
    transparent: true,
    opacity: 0.4,
    depthWrite: false,
  });
  const lineMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 0.05, 1), lineMat);
  lineMesh.renderOrder = 8;
  root.add(lineMesh);

  const circleMat = new THREE.MeshBasicMaterial({
    color: 0xffab40,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const circleMesh = new THREE.Mesh(new THREE.CircleGeometry(1, 48), circleMat);
  circleMesh.rotation.x = -Math.PI / 2;
  circleMesh.position.y = 0.05;
  circleMesh.renderOrder = 8;
  root.add(circleMesh);

  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xffe082,
    transparent: true,
    opacity: 0.6,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const ringMesh = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 48), ringMat);
  ringMesh.rotation.x = -Math.PI / 2;
  ringMesh.position.y = 0.07;
  ringMesh.renderOrder = 9;
  root.add(ringMesh);

  const arrowMat = new THREE.MeshBasicMaterial({
    color: 0xe3f2fd,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.6, 4), arrowMat);
  arrow.rotation.z = -Math.PI / 2;
  arrow.position.y = 0.14;
  arrow.renderOrder = 10;
  root.add(arrow);

  let mode = null;

  function hide() {
    root.visible = false;
    mode = null;
  }

  function showLine(x, y, z, aim, range, width) {
    mode = 'line';
    root.visible = true;
    circleMesh.visible = false;
    ringMesh.visible = false;
    lineMesh.visible = true;
    arrow.visible = true;
    const len = Math.max(0.8, range || 3);
    const w = Math.max(0.45, (width || 0.9) * 2);
    lineMesh.scale.set(len, 1, w);
    lineMesh.position.set(Math.cos(aim) * (len * 0.5), 0.06, Math.sin(aim) * (len * 0.5));
    lineMesh.rotation.y = -aim;
    arrow.position.set(Math.cos(aim) * len, 0.14, Math.sin(aim) * len);
    arrow.rotation.y = -aim;
    root.position.set(x, y, z);
  }

  function showCircle(x, y, z, radius, ally) {
    mode = 'circle';
    root.visible = true;
    lineMesh.visible = false;
    arrow.visible = false;
    circleMesh.visible = true;
    ringMesh.visible = true;
    const r = Math.max(0.6, radius || 2);
    circleMesh.scale.setScalar(r);
    ringMesh.scale.setScalar(r);
    circleMat.color.set(ally ? 0x80cbc4 : 0xffab40);
    ringMat.color.set(ally ? 0xb2dfdb : 0xffe082);
    root.position.set(x, y, z);
  }

  function update(x, y, z, aim, range, width) {
    if (!root.visible) return;
    if (mode === 'line') showLine(x, y, z, aim, range, width);
    else if (mode === 'circle') root.position.set(x, y, z);
  }

  return {
    root,
    showLine,
    showCircle,
    update,
    hide,
    get visible() { return root.visible; },
    get mode() { return mode; },
  };
}
